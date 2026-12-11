import { timingSafeEqual } from "node:crypto";
import { parseCashWeek, cashWeekKey, type CashWeek } from "../../../management/weekrapport/cashIt";
import { readOperational, saveOperational } from "../../../productie/operationalStore.server";
export const runtime="nodejs";
export async function POST(request:Request){
  const key=process.env.BAKERY_LOGISTICS_IMPORT_KEY||process.env.LOGISTICS_IMPORT_KEY||process.env.WORDPRESS_STRIK_API_KEY;
  const supplied=Buffer.from(request.headers.get("x-strik-logistics-key")||"");
  if(!key||Buffer.byteLength(key)!==supplied.length||!timingSafeEqual(Buffer.from(key),supplied))return new Response(null,{status:403});
  const bytes=new Uint8Array(await request.arrayBuffer());
  if(!bytes.length||bytes.length>3000000)return new Response(null,{status:413});
  const canvas = await import("@napi-rs/canvas");
  const globals = globalThis as unknown as Record<string, unknown>;
  globals.DOMMatrix ||= canvas.DOMMatrix;
  globals.ImageData ||= canvas.ImageData;
  globals.Path2D ||= canvas.Path2D;
  const { PDFParse } = await import("pdf-parse");
  const pdf=new PDFParse({data:bytes});
  let week:CashWeek;
  try {week=parseCashWeek((await pdf.getText()).text);}catch{return Response.json({error:"Rapportindeling niet herkend."},{status:422});}finally{await pdf.destroy();}
  const id=cashWeekKey(week.start,week.shop);
  const old=await readOperational<CashWeek|null>(id,null);
  if(!old||old.printed<week.printed||(old.printed===week.printed && old.totalCents===undefined)){
    week.revision=(old?.revision||0)+1;
    await saveOperational(id,old?.revision||0,week,null);
  }
  return Response.json({shop:week.shop,week:week.start,rows:week.items.length});
}
