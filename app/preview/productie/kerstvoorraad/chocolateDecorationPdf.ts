import { PDFDocument, PageSizes, StandardFonts, rgb } from "pdf-lib";
import type { chocolateDecorations } from "./chocolateDecorations";

type Report = ReturnType<typeof chocolateDecorations>;
const count = (n: number) => n.toLocaleString("nl-NL");

export async function chocolateDecorationPdf(report: Report, logoBytes: Uint8Array, date: string) {
  const doc = await PDFDocument.create();
  doc.setTitle("Chocoladedecoratie | Kerst 2026");
  doc.setAuthor("Strik Patisserie");
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const logo = await doc.embedPng(logoBytes);
  const form = doc.getForm();
  const page = doc.addPage(PageSizes.A4);
  const { width, height } = page.getSize();
  const left = 34, right = width - left;
  const ink = rgb(.12, .17, .14), muted = rgb(.28, .34, .29);
  const mint = rgb(195/255, 211/255, 188/255), light = rgb(.93,.95,.92);
  const text = (value: string, x: number, top: number, size = 10.5, heavy = false, alignRight = false) => {
    const font = heavy ? bold : regular;
    page.drawText(value, { x: alignRight ? x-font.widthOfTextAtSize(value,size) : x, y: height-top, font, size, color: ink });
  };
  const band = (top: number, h: number, color = light) =>
    page.drawRectangle({ x: left, y: height-top-h, width: right-left, height: h, color });
  const line = (top: number) => page.drawLine({ start: { x: left, y: height-top }, end: { x: right, y: height-top }, color: mint, thickness: .6 });
  const scaled = logo.scaleToFit(59,59);
  page.drawImage(logo, { x: left, y: height-91, ...scaled });
  text("Chocoladedecoratie", 110, 56, 25, true);
  text("Kerst 2026  ·  16 november t/m 31 december", 111, 81, 13);
  band(106, 2, rgb(254/255,213/255,0));
  text("Afvinklijst chocolatier", left, 143, 17, true);
  text("Prognose van " + date, right, 143, 10.5, false, true);
  band(160,27,mint);
  text("Decoratie", left+28, 178, 11, true);
  text("Voor welke taart", 258,178,11,true);
  text("Taarten × per taart", 453,178,10,true,true);
  text("Totaal", right-8,178,11,true,true);
  let y=187;
  for (const [g,group] of report.entries()) {
    for (const [i,item] of group.decorations.entries()) {
      const box = form.createCheckBox(`deco-${g+1}-${i+1}`);
      box.addToPage(page,{ x:left+7, y:height-y-21, width:12, height:12, borderWidth:.7, borderColor:muted, backgroundColor:rgb(1,1,1) });
      text(item.name, left+28,y+20,10.6);
      if (i===0) text(group.product,258,y+20,10.2);
      text(group.cakes===null ? "Controleer prognose" : count(group.cakes)+" × "+(item.approximate?"ca. ":"")+item.perCake,453,y+20,10.5,false,true);
      text(item.total===null ? "–" : (item.approximate?"ca. ":"")+count(item.total),right-8,y+20,13,true,true);
      y+=29;
    }
    line(y);
  }
  y+=35;
  text("Verdeling over de taartmaten",left,y,15,true);
  y+=13;
  for (const group of report.filter(group => !group.smallOnly && group.product !== "Kerstkroon")) {
    for (const part of group.parts) {
      const quantities = part.variants.filter(row => row.quantity!==0 || row.size).map(row =>
        (row.size ? row.size.replaceAll("-","–")+"p" : "Overige maat")+"  "+(row.quantity===null ? "?" : count(row.quantity)));
      text(part.label,left+6,y+19,11,true);
      text(quantities.join("     /     ") || "Controleer prognose",250,y+19,10.7);
      text(part.quantity===null?"–":count(part.quantity),right-8,y+19,11,true,true);
      y+=26; line(y);
    }
  }
  y+=21;
  text("Red Velvet, Brownie, Framboyant en cheesecake: alleen de maat 6–8p.",left,y+10,10.5);
  const velvet = report.find(group => group.product === "Red Velvet")?.cakes;
  text("Macarons voor Red Velvet komen apart: 2 per taart"+(velvet!=null ? ", "+count(velvet*2)+" totaal." : "."),left,y+28,10.5);
  line(781);
  text("Seizoensbehoefte volgens Strak Gepland. Reeds gemaakte decoratie is inbegrepen.",left,802,10);
  return doc.save();
}
