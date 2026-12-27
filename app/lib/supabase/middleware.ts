import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./types";
import type { UserProfile } from "./types";
import { getSupabasePublicConfig } from "./config";
import { canAccessPath, getDefaultPathForProfile, hasFullAccess, isVierdaagsePath } from "../auth/access";
import { hasRecentMfa } from "../auth/mfa";
import { hasCronAuthorization } from "../auth/cron";

const PUBLIC_PATHS = new Set([
  "/robots.txt",
  "/login",
  "/reset-password",
  "/update-password",
  "/auth/mfa",
  "/auth/callback",
  "/auth/signout",
  "/sint-voor-bedrijven",
  "/kerst-voor-bedrijven",
  // Only the published product clips are public, just like the folder itself.
  "/Kerst/kerststol-zo-maken-we-hem.mp4",
  "/Kerst/tulband-zo-maken-we-hem.mp4",
  "/Kerst/bonbons-zo-maken-we-ze.mp4",
  "/oud-en-nieuw/oliebollen-eigen-bakkerij-v1.mp4",
  "/lettershop",
  "/oliebollenshop",
  "/zakelijk",
  "/zakelijk/voorbeeld",
  "/bruidstaart",
  "/bruidstaart/afspraak",
]);

// These endpoints either contain no private data or perform their own
// request authentication. Every other API route requires a Supabase session.
const PUBLIC_API_PATHS = new Set([
  "/api/app-version",
  "/api/business-folder-signup",
  "/api/business-folder-quote",
  "/api/lettershop/checkout",
  "/api/oliebollenshop/checkout",
  "/api/oliebollenshop/reminders",
  "/api/oliebollenshop/avondoverzicht",
  "/api/oliebollenshop/large-orders",
  "/api/lettershop/mail-retry",
  "/api/bakkerij-logistiek",
  "/api/bakkerij-logistiek/import",
  "/api/bakkerij-logistiek/webshop-images/import",
  "/api/bakkerij-logistiek/webshop-images/prepare",
  "/api/persoonlijke-noot/mail-import",
  "/api/management-revenue/day-import",
  "/api/management-weekrapport/cash-it",
  "/api/kerstmatrix/import",
  "/api/personnel-sheet-agenda",
  "/api/personnel-mail-orders/cron",
  "/api/business-order-reminders",
  "/api/wedding-appointments/availability",
  "/api/wedding-appointments/book",
  "/api/wedding-appointments/mail-retry",
  "/api/bruidstaart-payment-request/webhook",
  "/api/management-payment-requests/webhook",
  "/api/management-payment-requests/cron",
]);

export function isPublicPath(pathname: string) {
  return (
    (process.env.NODE_ENV === "development" && pathname === "/preview/oliebollen") ||
    (process.env.NODE_ENV === "development" && pathname === "/preview/lent-emballage") ||
    (process.env.NODE_ENV === "development" && pathname === "/preview/winkelpresentatie") ||
    (process.env.NODE_ENV === "development" && pathname === "/preview/productie") ||
    (process.env.NODE_ENV === "development" && (pathname === "/preview/b2b-productie" || pathname === "/preview/b2b-invoer")) ||
    (process.env.NODE_ENV === "development" && pathname === "/preview/persoonlijk") ||
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith("/auth/callback/") ||
    pathname.startsWith("/fonts/") ||
    pathname.startsWith("/_next/") ||
    pathname === "/favicon.ico"
  );
}

function redirectToLogin(request: NextRequest, status?: string) {
  const url = request.nextUrl.clone();
  const loginUrl = new URL("/login", url.origin);
  loginUrl.searchParams.set("next", `${url.pathname}${url.search}`);
  if (status) loginUrl.searchParams.set("status", status);

  return NextResponse.redirect(loginUrl);
}

export async function updateSession(request: NextRequest) {
  const config = getSupabasePublicConfig();
  let response = NextResponse.next({
    request,
  });

  if (!config.isConfigured) {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { message: "Authenticatie is niet geconfigureerd." },
        { status: 503 }
      );
    }

    return response;
  }

  const supabase = createServerClient<Database>(
    config.url,
    config.publishableKey,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({ request });

          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });

          Object.entries(headers).forEach(([key, value]) => {
            response.headers.set(key, value);
          });
        },
      },
    }
  );

  const pathname = request.nextUrl.pathname;
  const isApi = pathname.startsWith("/api/");
  const productionCron = (pathname === "/api/feestdagen/kerstchecklist" || pathname === "/api/oliebollenshop/dagoverzicht" || pathname === "/api/sinterklaas-letter-production" || pathname === "/api/productie/weekarchief/cron" || pathname === "/api/management-weekrapport/cron" || pathname === "/api/winkel/lent-emballage/cron" || pathname === "/api/christmas-store-orders/cron" || pathname === "/api/business-invoices/cron") && request.method === "GET" && hasCronAuthorization(request);
  const isPublic = isPublicPath(pathname) || PUBLIC_API_PATHS.has(pathname) || productionCron;
  function withSessionCookies(result: NextResponse) {
    // A redirect/403 must carry refreshed cookies too. Otherwise the browser
    // keeps a spent refresh token and loses its already verified MFA session.
    if (result !== response) {
      response.cookies.getAll().forEach(cookie => result.cookies.set(cookie));
      for (const name of ["cache-control", "expires", "pragma"]) {
        const value = response.headers.get(name);
        if (value) result.headers.set(name, value);
      }
    }
    if (!isPublic) result.headers.set("Cache-Control", "private, no-store");
    return result;
  }
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const isAuthenticated = Boolean(claims && !error);

  if (!isAuthenticated) {
    if (isPublic) return response;

    return withSessionCookies(isApi
      ? NextResponse.json({ message: "Niet ingelogd." }, { status: 401 })
      : redirectToLogin(request));
  }

  if (isPublic && pathname === "/login") {
    return withSessionCookies(NextResponse.redirect(new URL("/", request.url)));
  }

  if (!isPublic && claims) {
    const userId = claims.sub;
    const { data: profile } = await supabase
      .from("profiles")
      .select("id,full_name,email,role,store,permissions,active,avatar_url,created_at")
      .eq("id", userId)
      .maybeSingle();

    if (!profile || !profile.active) {
      await supabase.auth.signOut();
      return withSessionCookies(redirectToLogin(request, "inactive"));
    }

    const currentProfile = profile as UserProfile | null;
    if (currentProfile && (pathname==="/persoonlijk" || pathname.startsWith("/persoonlijk/") || pathname==="/api/persoonlijk" || pathname.startsWith("/api/persoonlijk/"))) {
      const {data:owner,error:ownerError}=await supabase.from("personal_workspace_owners").select("enabled").eq("owner_id",currentProfile.id).maybeSingle();
      currentProfile.personal_workspace=!ownerError && owner?.enabled===true;
    }
    const manager = hasFullAccess(currentProfile);
    if (manager && !hasRecentMfa(claims)) {
      if (isApi) return withSessionCookies(NextResponse.json({ message: "Bevestig je tweede verificatiestap.", code: "MFA_REQUIRED" }, { status: 403, headers: { "Cache-Control": "no-store" } }));
      const mfaUrl = new URL("/auth/mfa", request.url);
      mfaUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
      return withSessionCookies(NextResponse.redirect(mfaUrl));
    }
    if (isApi && currentProfile?.role === "bezorger" && pathname !== "/api/bezorgritten") {
      return withSessionCookies(NextResponse.json({message:"Deze gegevens horen niet bij je bezorgrit."},{status:403}));
    }
    const managementApi =
      pathname === "/api/management-payment-requests" ||
      pathname === "/api/productie/transfer" ||
      pathname === "/api/management-dashboard" ||
      pathname === "/api/management-revenue" || pathname.startsWith("/api/management-revenue/") ||
      pathname === "/api/tamigo-labor-costs" || pathname === "/api/tamigo-week-schedule" || pathname === "/api/tamigo-hours-review" || pathname.startsWith("/api/tamigo-hours-review/") ||
      pathname === "/api/christmas-letters" || pathname.startsWith("/api/christmas-letters/") ||
      (pathname === "/api/price-cards" || pathname.startsWith("/api/price-cards/")) ||
      pathname === "/api/leat-insights" || pathname === "/api/wordpress-status" ||
      pathname === "/api/recepturen/data-import" ||
      (pathname === "/api/tamigo-employees" && (request.nextUrl.searchParams.get("view") === "management" || request.nextUrl.searchParams.get("mode") === "connection"));
    if (isApi && managementApi && !manager) return withSessionCookies(NextResponse.json({ message: "Alleen managers hebben toegang tot deze gegevens." }, { status: 403, headers: { "Cache-Control": "no-store" } }));
    if (!manager && (isVierdaagsePath(pathname) || pathname === "/api/vierdaagse-orders" || pathname === "/api/vierdaagse-products")) {
      const { getHolidaySelection } = await import("../../feestdagen/visibility.server");
      if (!(await getHolidaySelection()).ids.includes("vierdaagse")) {
        return withSessionCookies(isApi
          ? NextResponse.json({ message: "Vierdaagse staat uit." }, { status: 403 })
          : NextResponse.redirect(new URL("/feestdagen", request.url)));
      }
    }
    if (!isApi && !canAccessPath(currentProfile, pathname)) {
      const fallbackPath = getDefaultPathForProfile(currentProfile);
      const fallbackUrl = new URL(fallbackPath, request.url);

      if (fallbackUrl.pathname !== pathname) {
        return withSessionCookies(NextResponse.redirect(fallbackUrl));
      }
    }
  }

  return withSessionCookies(response);
}
