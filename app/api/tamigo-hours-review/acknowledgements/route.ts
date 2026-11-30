import { getCurrentProfile } from "@/app/lib/auth/session";
import { hasFullAccess } from "@/app/lib/auth/access";
import { getTamigoHoursReviewMonth } from "@/app/management/urencontrole/reviewServer";
import { buildHoursReview, validateConfig } from "@/app/management/urencontrole/reviewRules";
import { monthBounds, reviewPeriodBounds } from "@/app/management/urencontrole/reviewTime";
import { isRecord } from "@/app/management/urencontrole/reviewSource";
import { canAcknowledgeRow, reviewAcknowledgementRevision } from "@/app/management/urencontrole/reviewAcknowledgements";
import { saveAcknowledgement, revokeAcknowledgement } from "@/app/management/urencontrole/acknowledgementStorage";
import { correctionAuditOverview } from "@/app/management/urencontrole/correctionStorage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store", Pragma: "no-cache" };
const json = (body: unknown, status = 200) => Response.json(body, { status, headers });

export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!hasFullAccess(profile)) return json({ message: "Alleen bevoegde beheerders kunnen urencontroles afvinken." }, 403);
  if (request.headers.get("origin") !== new URL(request.url).origin || (request.headers.get("sec-fetch-site") && request.headers.get("sec-fetch-site") !== "same-origin")) return json({ message: "Open de urencontrole opnieuw in de Strik-app." }, 403);
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") return json({ message: "Ongeldig verzoek." }, 415);
  try {
    const text = await request.text();
    if (new TextEncoder().encode(text).length > 64000) return json({ message: "Het verzoek is te groot." }, 413);
    let body: unknown;
    try { body = JSON.parse(text); } catch { return json({ message: "Ongeldig verzoek." }, 400); }
    if (!isRecord(body) || typeof body.rowId !== "string" || !body.rowId || body.rowId.length > 250 || typeof body.revision !== "string" || body.revision.length > 50000) return json({ message: "Ongeldige controle." }, 400);
    if (body.action === "undo") {
      if (typeof body.reviewedAt !== "string" || !Number.isFinite(Date.parse(body.reviewedAt))) return json({ message: "Ongeldige controle." }, 400);
      await revokeAcknowledgement(body.rowId, body.revision, body.reviewedAt, profile!.id);
      return json({ undone: true });
    }
    if (body.action !== "acknowledge" || typeof body.month !== "string" || !["payroll", "calendar"].includes(String(body.period))) return json({ message: "Ongeldige controle." }, 400);
    let config;
    try { monthBounds(body.month); config = validateConfig(body.config); } catch { return json({ message: "Controleer de periode en controleregels." }, 400); }
    const period = body.period as "payroll" | "calendar", bounds = reviewPeriodBounds(body.month, period);
    const [dataset, correctionAudit] = await Promise.all([getTamigoHoursReviewMonth(body.month, period), correctionAuditOverview(bounds.from, bounds.to)]);
    dataset.correctionAudit = correctionAudit;
    const row = buildHoursReview(dataset, config).find(item => item.id === body.rowId);
    if (!row || reviewAcknowledgementRevision(row) !== body.revision) return json({ message: "De dienst of melding is inmiddels veranderd. Vernieuw het overzicht en controleer opnieuw." }, 409);
    if (!canAcknowledgeRow(row, dataset)) return json({ message: "De bronnen of een lopende correctie zijn nog niet volledig gecontroleerd. Vernieuw het overzicht." }, 409);
    const record = { rowId: row.id, revision: body.revision, reviewedAt: new Date().toISOString(), actorName: profile!.full_name || "Beheerder" };
    await saveAcknowledgement(record, row.date, (row.actual || row.planned!).employeeId!, profile!.id);
    return json({ record });
  } catch {
    return json({ message: "De controle kon niet worden opgeslagen. Vernieuw het overzicht; de uren in Tamigo zijn niet gewijzigd." }, 503);
  }
}
