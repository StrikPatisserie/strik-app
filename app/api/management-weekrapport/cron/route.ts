import { hasCronAuthorization } from "@/app/lib/auth/cron";
import { amsterdamCalendar } from "@/app/productie/weeklyArchive";
import { latestWeekReport } from "@/app/management/weekrapport/report.server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!hasCronAuthorization(request)) return Response.json({ message: "Geen toegang." }, { status: 403, headers });
  if (process.env.VERCEL_ENV !== "production") return Response.json({ message: "Alleen op de live app." }, { status: 409, headers });
  const now = new Date();
  if (amsterdamCalendar(now).hour !== 20) return Response.json({ updated: false }, { headers });
  try {
    const report = await latestWeekReport(now, true);
    return Response.json({ weekStart: report.start, revision: report.revision }, { headers });
  } catch {
    return Response.json({ message: "Weekrapport tijdelijk niet beschikbaar." }, { status: 503, headers });
  }
}
