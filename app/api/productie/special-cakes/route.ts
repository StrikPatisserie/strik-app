import { getCurrentProfile } from "@/app/lib/auth/session";
import { productionDepartments } from "@/app/productie/access";
import { addDays, mondayOf } from "@/app/productie/planning";
import { specialCakeWeek } from "@/app/productie/specialCakePlanning";
import { loadProductionB2BOrders } from "@/app/sinterklaas/sinterklaasServerApi";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const profile = await getCurrentProfile();
  if (!productionDepartments(profile).length) return Response.json({ message: "Geen toegang tot productie." }, { status: 403, headers });
  let week: string;
  try { week = mondayOf(new URL(request.url).searchParams.get("week") || ""); }
  catch { return Response.json({ message: "Kies een geldige week." }, { status: 400, headers }); }
  try {
    const years = [...new Set([week.slice(0, 4), addDays(week, 6).slice(0, 4)])];
    const orders = (await Promise.all(years.map(loadProductionB2BOrders))).flat();
    return Response.json({ ...specialCakeWeek(orders, week), updatedAt: new Date().toISOString() }, { headers });
  } catch {
    return Response.json({ message: "Bijzondere taarten konden niet worden vernieuwd. Controleer de B2B-lijst." }, { status: 503, headers });
  }
}
