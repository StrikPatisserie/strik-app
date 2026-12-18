import { getCurrentProfile } from "@/app/lib/auth/session";
import { hasFullAccess } from "@/app/lib/auth/access";
import { callBusinessInvoice } from "@/app/sinterklaas/sinterklaasServerApi";
import { createBusinessInvoicePdf } from "@/app/sinterklaas/b2b/invoicePdf";
import { readOperational, saveOperational } from "@/app/productie/operationalStore.server";
import type { InvoiceContext, InvoiceDraft, InvoiceSnapshot } from "@/app/sinterklaas/b2b/invoices";

type SavedDraft = { revision: number; draft: InvoiceDraft };
const draftKey = (id: string, hash: string) => `business-invoice-draft:${id}:${hash}`;

async function withSavedDraft(context: InvoiceContext) {
  if (context.part || context.mode === "split" || context.state !== "draft" || context.snapshot || context.mode === "print" || context.reason) return context;
  const saved = await readOperational<SavedDraft | null>(draftKey(context.orderId, context.sourceHash), null);
  if (saved) return { ...context, draft: saved.draft, draftRevision: saved.revision };
  // Only an address on its own belongs in this field. Invoice notes can also contain PO numbers and instructions.
  const address = context.invoiceInfo?.trim();
  if (!context.draft?.address && address && /^[^\r\n]+[ \t]\d+[\w -]*\r?\n[1-9]\d{3} ?[A-Z]{2}[ \t]+[\p{L}' .-]+$/iu.test(address)) {
    return { ...context, draft: { ...context.draft, address } };
  }
  return context;
}

function draftFromReview({ billing }: InvoiceSnapshot): InvoiceDraft {
  const { name, address, email, cc, reference, referenceRequired } = billing;
  const rows = billing.rows.map(({ description, quantity, unit, vat }) => ({
    description, quantity, unit: (unit / 10000).toFixed(4), vat,
  }));
  return { name, address, email, cc, reference, referenceRequired, rows };
}

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;
function pdfResponse(bytes: Uint8Array, name: string) {
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name.replace(/[^a-zA-Z0-9_-]/g, "")}.pdf"`, "Cache-Control": "private, no-store" } });
}
export async function GET(request: Request) {
  if (!hasFullAccess(await getCurrentProfile())) return Response.json({ message: "Facturatie is beschikbaar voor management." }, { status: 403 });
  const query = new URL(request.url).searchParams;
  const part = query.has("part") ? Number(query.get("part")) : undefined;
  try {
    const data = await callBusinessInvoice({ part, action: query.get("print") === "1" ? "get-print" : query.get("download") === "1" ? "download" : "get", id: query.get("id"), original: query.get("original") === "1" });
    if (query.get("print") === "1" && query.get("download") === "1") {
      if (data.reason || data.mode !== "print" || !data.snapshot) throw new Error(data.reason || "Er is nog geen definitieve bon.");
      return pdfResponse(await createBusinessInvoicePdf(data.snapshot), data.snapshot.number);
    }
    if (query.get("download") === "1") return pdfResponse(Buffer.from(data.base64, "base64"), data.number);
    return Response.json(query.get("print") === "1" ? data : await withSavedDraft(data));
  } catch (e) { return Response.json({ message: e instanceof Error ? e.message : "Laden is mislukt." }, { status: 409 }); }
}
export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!hasFullAccess(profile)) return Response.json({ message: "Facturatie is beschikbaar voor management." }, { status: 403 });
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return Response.json({ message: "Ongeldige herkomst." }, { status: 403 });
  try {
    const input = await request.json();
    if (!["create-split", "undo-split", "preview", "review-now", "send-now", "schedule", "pause", "logistics", "review-print", "print"].includes(input.action)) return Response.json({ message: "Ongeldige actie." }, { status: 400 });
    if (input.action === "create-split" || input.action === "undo-split") {
      const result = await callBusinessInvoice({action: input.action, id: input.id, part: input.part, sourceHash: input.sourceHash,
        draft: input.draft, references: input.references, allocation: input.allocation, _actor: profile!.id});
      return Response.json(result);
    }
    if (input.action === "print") {
      const current = await callBusinessInvoice({ action: "get-print", id: input.id, part: input.part });
      if (!current.snapshot && (input.confirmed !== true || input.notPreviouslyInvoiced !== true)) throw new Error("Controleer de factuurgegevens en bevestig dat er nog geen andere factuur bestaat.");
      const review = await callBusinessInvoice({ action: "review-print", id: input.id, part: input.part, sourceHash: input.sourceHash, draft: input.draft });
      if (!current.snapshot && review.reviewToken !== input.reviewToken) throw new Error("Controleer het voorbeeld opnieuw; de bon is gewijzigd.");
      await createBusinessInvoicePdf(review.snapshot);
      const issued = await callBusinessInvoice({ action: "issue-print", id: input.id, part: input.part, sourceHash: input.sourceHash, draft: input.draft, reviewToken: review.reviewToken, confirmed: input.confirmed === true, notPreviouslyInvoiced: input.notPreviouslyInvoiced === true, _actor: profile!.id });
      const bytes = await createBusinessInvoicePdf(issued.snapshot);
      const archived = await callBusinessInvoice({ action: "archive-print", id: input.id, part: input.part, sourceHash: input.sourceHash, reviewToken: issued.reviewToken, number: issued.snapshot.number, pdf: Buffer.from(bytes).toString("base64") });
      return pdfResponse(Buffer.from(archived.base64, "base64"), archived.number);
    }
    if (input.action === "send-now") {
      if (input.confirmed !== true || input.notPreviouslyInvoiced !== true || typeof input.reviewToken !== "string") {
        return Response.json({ message: "Controleer en bevestig de factuur eerst." }, { status: 400 });
      }
      const current = await callBusinessInvoice({ action: "get", id: input.id, part: input.part });
      if (current.state === "sent") return Response.json(current);
      // Preflight printability before reserving a number. The backend rechecks the
      // reviewed snapshot under its lock, so intervening edits cannot slip through.
      const review = await callBusinessInvoice({ action: "review-now", id: input.id, part: input.part, sourceHash: input.sourceHash, draft: input.draft });
      if (review.reviewToken !== input.reviewToken) throw new Error("De factuur is gewijzigd. Controleer het verzendoverzicht opnieuw.");
      await createBusinessInvoicePdf(review.snapshot);
      const issued = await callBusinessInvoice({ action: "issue-now", id: input.id, part: input.part, sourceHash: input.sourceHash, draft: input.draft, reviewToken: input.reviewToken, confirmed: true, notPreviouslyInvoiced: true, _actor: profile!.id });
      if (issued.state !== "sent") {
        const bytes = await createBusinessInvoicePdf(issued.snapshot);
        const sent = await callBusinessInvoice({ action: "send-now", id: input.id, part: input.part, number: issued.snapshot.number, reviewToken: issued.reviewToken, pdf: Buffer.from(bytes).toString("base64") });
        if (sent.state !== "sent") throw new Error(sent.error || "De factuur is nog niet verstuurd.");
      }
      return Response.json(await callBusinessInvoice({ action: "get", id: input.id, part: input.part }));
    }
    // Validate printability before scheduling, without allocating an invoice number.
    if (input.action === "schedule") {
      const preview = await callBusinessInvoice({ action: "preview", id: input.id, part: input.part, sourceHash: input.sourceHash, draft: input.draft });
      await createBusinessInvoicePdf(preview.snapshot);
    }
    const data = await callBusinessInvoice({ action: input.action, id: input.id, part: input.part, sourceHash: input.sourceHash, draft: input.draft, enabled: input.enabled, _actor: profile!.id });
    if (input.action === "logistics") return Response.json(await withSavedDraft(data));
    if (!input.part && input.action === "review-now" && input.saveDraft === true && data.snapshot.number === "CONCEPT") {
      const previous = input.draftRevision;
      if (!Number.isSafeInteger(previous) || previous < 0) throw new Error("Open de factuur opnieuw om dit concept te bewaren.");
      const revision = previous + 1;
      await saveOperational(draftKey(data.snapshot.orderId, input.sourceHash), previous,
        { revision, draft: draftFromReview(data.snapshot) }, profile!.id);
      return Response.json({ ...data, draftRevision: revision });
    }
    if (["preview", "review-now", "review-print"].includes(input.action) && input.pdf === true) return pdfResponse(await createBusinessInvoicePdf(data.snapshot), "concept-factuur");
    return Response.json(data);
  } catch (e) { return Response.json({ message: e instanceof Error ? e.message : "Opslaan is mislukt." }, { status: 409 }); }
}
