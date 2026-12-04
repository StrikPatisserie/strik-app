import { getCurrentProfile } from "@/app/lib/auth/session";
import { hasFullAccess } from "@/app/lib/auth/access";
import { callBusinessInvoice } from "@/app/sinterklaas/sinterklaasServerApi";
import { createBusinessInvoicePdf } from "@/app/sinterklaas/b2b/invoicePdf";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function pdfResponse(bytes: Uint8Array, name: string) {
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="${name.replace(/[^a-zA-Z0-9_-]/g, "")}.pdf"`, "Cache-Control": "private, no-store" } });
}
export async function GET(request: Request) {
  if (!hasFullAccess(await getCurrentProfile())) return Response.json({ message: "Facturatie is beschikbaar voor management." }, { status: 403 });
  const query = new URL(request.url).searchParams;
  try {
    const data = await callBusinessInvoice({ action: query.get("download") === "1" ? "download" : "get", id: query.get("id") });
    return query.get("download") === "1" ? pdfResponse(Buffer.from(data.base64, "base64"), data.number) : Response.json(data);
  } catch (e) { return Response.json({ message: e instanceof Error ? e.message : "Laden is mislukt." }, { status: 409 }); }
}
export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!hasFullAccess(profile)) return Response.json({ message: "Facturatie is beschikbaar voor management." }, { status: 403 });
  try {
    const input = await request.json();
    if (!["preview", "schedule", "pause"].includes(input.action)) return Response.json({ message: "Ongeldige actie." }, { status: 400 });
    // Validate printability before scheduling, without allocating an invoice number.
    if (input.action === "schedule") {
      const preview = await callBusinessInvoice({ action: "preview", id: input.id, sourceHash: input.sourceHash, draft: input.draft });
      await createBusinessInvoicePdf(preview.snapshot);
    }
    const data = await callBusinessInvoice({ action: input.action, id: input.id, sourceHash: input.sourceHash, draft: input.draft, _actor: profile!.id });
    if (input.action === "preview" && input.pdf === true) return pdfResponse(await createBusinessInvoicePdf(data.snapshot), "concept-factuur");
    return Response.json(data);
  } catch (e) { return Response.json({ message: e instanceof Error ? e.message : "Opslaan is mislukt." }, { status: 409 }); }
}
