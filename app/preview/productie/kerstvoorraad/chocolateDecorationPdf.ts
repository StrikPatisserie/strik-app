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
  text("Afvinklijst chocolatier", left, 141, 17, true);
  band(165, 30, mint);
  const calculationX = 317;
  text("Decoratie", left + 35, 185, 11, true);
  text("Per taart × aantal taarten", calculationX, 185, 11, true);
  text("Te maken", right - 10, 185, 11, true, true);

  let y = 195;
  let grandTotal: number | null = 0;
  for (const [i, item] of report.entries()) {
    const checkbox = form.createCheckBox(`deco-${i + 1}`);
    checkbox.addToPage(page, {
      x: left + 7, y: height - y - 28, width: 15, height: 15, borderWidth: .8,
      borderColor: muted, backgroundColor: rgb(1,1,1),
    });
    text(item.name, left + 35, y + 20, 12);
    const shared = item.parts.length > 1;
    for (const [j, { product, perCake, cakes }] of item.parts.entries()) {
      const top = y + 33 + 14 * j;
      text(product, left + 35, top, 9.5);
      const calculation = cakes === null ? `${perCake} × ?` : `${perCake} × ${count(cakes)} = ${count(perCake * cakes)}`;
      text(calculation, calculationX, shared ? top : y + 26, shared ? 10 : 12);
    }
    if (shared) text(`Samen ${item.total === null ? "onbekend" : count(item.total)}`, calculationX, y + 20, 11, true);
    text(item.toMake === null ? "Onbekend" : count(item.toMake), right - 10, y + 25, 14, true, true);
    grandTotal = grandTotal === null || item.toMake === null ? null : grandTotal + item.toMake;
    y += 43 + 14 * (item.parts.length - 1);
    line(y);
  }
  band(y, 38, light);
  text("Totaal te maken", left + 35, y + 25, 13, true);
  text(grandTotal === null ? "Onbekend" : count(grandTotal), right - 10, y + 26, 15, true, true);
  text("Red Velvet krijgt 1 bal op een kerstbalstokje en 1 macaron. Op Framboyant gaat de bal los.", left, y + 57, 10);
  return doc.save();
}
