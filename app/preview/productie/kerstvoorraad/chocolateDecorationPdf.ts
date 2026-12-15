import { PDFDocument, PageSizes, StandardFonts, rgb } from "pdf-lib";
import { CAMPAIGN_START, CAMPAIGN_END } from "./campaignNeed";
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
  const dayLabel = (iso: string) => new Intl.DateTimeFormat("nl-NL", { timeZone: "UTC", day: "numeric", month: "long" }).format(new Date(iso));
  const start = date < CAMPAIGN_START ? CAMPAIGN_START : date;
  const period = date > CAMPAIGN_END ? "Kerstseizoen 2026 afgerond" : `Van ${dayLabel(start)} t/m ${dayLabel(CAMPAIGN_END)} 2026`;
  text(period, 111, 81, 13);
  band(106, 2, rgb(254/255,213/255,0));
  text("Afvinklijst chocolatier", left, 137, 17, true);
  text("Benodigd voor alle taarten die vanaf deze datum de kerstafwerking krijgen.", left, 156, 10.5);
  band(171, 26, mint);
  text("Decoratie", left+28, 188, 10.5, true);
  text("Taart", 245,188,10.5,true);
  text("Aantal × st.", 431,188,10,true,true);
  text("Benodigd", 495,188,10,true,true);
  text("Nog maken", right-4,188,10,true,true);
  let y=197;
  for (const [g,group] of report.entries()) {
    for (const [i,item] of group.decorations.entries()) {
      const field = `deco-${g+1}-${i+1}`;
      const box = form.createCheckBox(field);
      box.addToPage(page,{ x:left+7, y:height-y-18, width:11, height:11, borderWidth:.7, borderColor:muted, backgroundColor:rgb(1,1,1) });
      text(item.name, left+28,y+17,10.1);
      if (i===0) text(group.product,245,y+17,9.7);
      text(group.cakes===null ? "?" : count(group.cakes)+" × "+item.perCake,431,y+17,10.5,false,true);
      text(item.total===null ? "?" : (item.approximate?"ca. ":"")+count(item.total),495,y+17,12,true,true);
      const net = form.createTextField(field+"-nog-maken");
      net.addToPage(page, { x: right-46, y: height-y-20, width:42,height:15,borderWidth:.5,borderColor:mint,backgroundColor:rgb(1,1,1) });
      net.setFontSize(10);
      y+=25;
    }
    line(y);
  }
  y+=23;
  text("Taarten vanaf "+dayLabel(start),left,y,15,true);
  y+=10;
  band(y,21,light);
  text("Product",left+6,y+14,10,true); text("Verdeling over de maten",218,y+14,10,true);
  text("Op bon",446,y+14,10,true,true); text("Raming",498,y+14,10,true,true); text("Samen",right-5,y+14,10,true,true);
  y+=21;
  for (const group of report) {
    for (const part of group.parts) {
      const variants = part.variants.filter(v => v.size || (v.quantity !== null && v.quantity > 0));
      const sizes = variants.filter(v => v.size).map(v => {
        const size = v.size.replaceAll("-","–")+"p";
        return variants.length > 1 ? `${size}: ${v.quantity ?? "?"}` : size;
      });
      text(part.label, left+6,y+14,10.2,true);
      text(sizes.join("  /  ") || (group.product === "Kerstkroon" ? "6p" : "–"),218,y+14,10);
      text(count(part.confirmed),446,y+14,10,false,true);
      text(part.quantity===null ? "?" : count(part.quantity-part.confirmed),498,y+14,10,false,true);
      text(part.quantity===null ? "?" : count(part.quantity),right-5,y+14,10,true,true);
      y+=18; line(y);
    }
  }
  y+=19;
  text("Op bon = bekend op definitieve dagbonnen vanaf de startdatum. Voor de overige dagen geldt",left,y,10);
  text("een daggemiddelde, apart voor de kerstweek. De raming wordt per maat naar boven afgerond.",left,y+14,10);
  text("Vul bij ‘Nog maken’ het aantal stuks in na aftrek van losse decoratie en decoratie die al op de taarten zit.",left,y+34,10);
  const velvet = report.find(group => group.product === "Red Velvet")?.cakes;
  text("Macarons voor Red Velvet komen apart: 2 per taart"+(velvet!=null ? ", "+count(velvet*2)+" totaal." : "."),left,y+50,10);
  return doc.save();
}
