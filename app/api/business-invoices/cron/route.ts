import { callBusinessInvoice } from "@/app/sinterklaas/sinterklaasServerApi";
import { createBusinessInvoicePdf } from "@/app/sinterklaas/b2b/invoicePdf";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return Response.json({ message: "Geen toegang." }, { status: 403 });
  const hour = Number(new Intl.DateTimeFormat("nl-NL", { timeZone: "Europe/Amsterdam", hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  if (hour < 9 || hour > 22) return Response.json({ skipped: "Buiten verzendtijd (09:00–22:00)." });
  try {
    const due = await callBusinessInvoice({ action: "due" });
    if (new URL(request.url).searchParams.get("dryRun") === "1") return Response.json(due);
    const results: { id: string; state: string; error?: string }[] = [];
    const started = Date.now();
    for (const id of due.ids) {
      if (Date.now() - started > 200000) break;
      try {
        const issued = await callBusinessInvoice({ action: "issue", id });
        if (issued.state === "sent") { results.push({ id, state: "already_sent" }); continue; }
        const pdf = await createBusinessInvoicePdf(issued.snapshot);
        const sent = await callBusinessInvoice({ action: "send", id, number: issued.snapshot.number, pdf: Buffer.from(pdf).toString("base64") });
        results.push({ id, state: sent.state, error: sent.error || undefined });
      } catch (e) { results.push({ id, state: "blocked", error: e instanceof Error ? e.message : "Verwerking mislukt." }); }
    }
    const failed = results.some(r => !["sent", "already_sent"].includes(r.state));
    return Response.json({ results, attention: due.attention, remaining: due.remaining + due.ids.length - results.length }, { status: failed || due.attention.length ? 502 : 200 });
  } catch { return Response.json({ message: "Factuurcontrole niet beschikbaar." }, { status: 502 }); }
}
