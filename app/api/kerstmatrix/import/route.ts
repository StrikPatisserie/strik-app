import { timingSafeEqual } from "node:crypto";
import { readMatrixPdf } from "../../../management/kerstmatrix/readPdf";
import { matrixKey, type MatrixSnapshot } from "../../../management/kerstmatrix/matrix";
import { readOperational, saveOperational } from "../../../productie/operationalStore.server";
import { ProductionStoreError } from "../../../productie/documents.server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const key = process.env.BAKERY_LOGISTICS_IMPORT_KEY || process.env.LOGISTICS_IMPORT_KEY || process.env.WORDPRESS_STRIK_API_KEY;
  const supplied = Buffer.from(request.headers.get("x-strik-logistics-key") || "");
  if (!key || Buffer.byteLength(key) !== supplied.length || !timingSafeEqual(Buffer.from(key), supplied)) {
    return new Response(null, {status:403});
  }
  if (request.headers.get("content-type")?.split(";")[0] !== "application/pdf") return new Response(null, {status:415});
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (!bytes.length || bytes.length > 4_000_000) return new Response(null, {status:413});
  let incoming: MatrixSnapshot;
  try {
    incoming = await readMatrixPdf(bytes);
  } catch {
    return Response.json({error:"De volledige verdeelmatrix kon niet worden gecontroleerd."}, {status:422});
  }
  const keyName = matrixKey(incoming.delivery);
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await readOperational<MatrixSnapshot | null>(keyName, null);
    if (current && current.printed >= incoming.printed) {
      if (current.printed === incoming.printed && (current.namedOrders !== incoming.namedOrders ||
          current.distinctNames !== incoming.distinctNames || current.items.length !== incoming.items.length ||
          current.items.some((a, i) => {
            const b = incoming.items[i];
            return a.code !== b.code || a.name !== b.name || a.total !== b.total || a.shop !== b.shop || a.named !== b.named;
          }))) {
        return Response.json({error:"Twee verschillende rapporten met dezelfde afdruktijd."}, {status:409});
      }
      return Response.json({status:"current",printed:current.printed});
    }
    const previous = current?.revision || 0;
    try {
      await saveOperational(keyName, previous, {...incoming,revision:previous+1}, null);
      return Response.json({status:"updated",printed:incoming.printed,articles:incoming.items.length,named:incoming.namedOrders});
    } catch (error) {
      if (!(error instanceof ProductionStoreError) || error.status !== 409) throw error;
    }
  }
  return Response.json({error:"Probeer de import opnieuw."}, {status:503});
}
