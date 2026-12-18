import { NextResponse, type NextRequest } from "next/server";
import { isPublicPath, updateSession } from "./app/lib/supabase/middleware";

export async function proxy(request: NextRequest) {
  const { pathname, searchParams, origin } = request.nextUrl;
  if (pathname === "/_next/image") {
    // De beeldcache is openbaar. Interne beelden gaan rechtstreeks naar de ingelogde browser.
    const source = searchParams.get("url");
    if (source) {
      try {
        const imagePath = decodeURIComponent(new URL(source, origin).pathname);
        if (/^\/(?:api\/teamnieuws|magazijn|winkelpresentatie|klantlogos|evaluaties|61771 - Gasterij de Arend)(?:\/|$)/i.test(imagePath)) {
          return new NextResponse(null, {status: 404, headers: {"Cache-Control": "private, no-store", "X-Robots-Tag": "noindex"}});
        }
      } catch {
        // Next valideert ongeldige afbeeldingsadressen zelf.
      }
    }
    return NextResponse.next();
  }

  const response = await updateSession(request);
  if (!isPublicPath(pathname) || ["/login", "/reset-password", "/update-password"].includes(pathname) || pathname.startsWith("/auth/")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
  return response;
}

export const config = {
  matcher: [
    "/_next/image",
    "/magazijn/:path*",
    "/winkelpresentatie/:path*",
    "/klantlogos/:path*",
    "/evaluaties/:path*",
    "/61771%20-%20Gasterij%20de%20Arend/:path*",
    "/((?!_next/static|_next/image|favicon.ico|icon.png|apple-icon.png|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
