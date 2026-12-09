import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { InvoiceSnapshot, invoiceDate, invoiceEuro } from "./invoices";

export async function createBusinessInvoicePdf(invoice: InvoiceSnapshot): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const regular = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(await readFile(path.join(process.cwd(), "public/STRIK_LOGO_2021_BW.png")));
  const green = rgb(195 / 255, 211 / 255, 188 / 255), ink = rgb(.15,.21,.17), grey = rgb(.4,.43,.4);
  let page = pdf.addPage([595.28, 841.89]), y = 790;
  const text = (value: string, x: number, top: number, size = 10, heavy = false) => {
    const clean = value.replace(/[\r\n\t]/g, " ");
    try { page.drawText(clean, { x, y: top, size, font: heavy ? bold : regular, color: ink }); }
    catch { throw new Error("De factuur bevat een teken dat niet kan worden afgedrukt. Controleer de tekst in de factuurregels."); }
  };
  const lines = (value: string, width: number, size = 10, heavy = false) => {
    const font = heavy ? bold : regular, output: string[] = [];
    for (const paragraph of value.replace(/\n{3,}/g, "\n\n").split(/\r?\n/)) {
      let line = "";
      for (const word of paragraph.split(/\s+/)) {
        if (font.widthOfTextAtSize([line,word].filter(Boolean).join(" "), size) > width && line) { output.push(line); line = ""; }
        if (font.widthOfTextAtSize(word,size) > width) {
          for (const ch of word) { if (font.widthOfTextAtSize(line+ch,size) > width) { output.push(line); line=""; } line+=ch; }
        } else line = [line,word].filter(Boolean).join(" ");
      }
      output.push(line);
    }
    return output;
  };
  const rule = (top: number) => page.drawLine({ start: { x: 40,y: top }, end: { x: 555,y: top }, thickness: .5, color: green });
  const newPage = () => { page=pdf.addPage([595.28,841.89]); y=790; text(`FACTUUR ${invoice.number} · vervolg`,40,y,12,true); y-=35; };
  const space = (height: number) => { if (y-height < 100) newPage(); };
  const block = (value: string, x: number, width: number, top: number, size=10, heavy=false) => { const wrapped=lines(value,width,size,heavy); wrapped.forEach((v,i)=>text(v,x,top-i*(size+4),size,heavy)); return wrapped.length*(size+4); };
  const right = (value: string, x: number, top: number, size=10, heavy=false) => text(value,x-(heavy?bold:regular).widthOfTextAtSize(value,size),top,size,heavy);
  // Same familiar invoice structure, with Strik's original logo and house mint.
  page.drawRectangle({ x:40,y:700,width:515,height:113,color:green });
  const scale=88/Math.max(logo.width,logo.height);
  page.drawImage(logo,{x:60,y:713,width:logo.width*scale,height:logo.height*scale});
  page.drawLine({start:{x:288,y:715},end:{x:288,y:798},color:ink,thickness:1});
  let sellerY=789;
  sellerY-=block(invoice.seller.name,306,235,sellerY,11,true);
  sellerY-=block(invoice.seller.address.replace(/\n/g," · "),306,235,sellerY,9);
  sellerY-=block(`IBAN ${invoice.seller.iban}`,306,235,sellerY,9);
  sellerY-=block(`KvK ${invoice.seller.kvk} · Btw ${invoice.seller.vatId}`,306,235,sellerY,8);
  block(invoice.seller.email,306,235,sellerY,9);
  text(invoice.corrected ? "GECORRIGEERDE FACTUUR" : invoice.number === "CONCEPT" ? "CONCEPTFACTUUR" : "FACTUUR",40,663,invoice.corrected ? 19 : 24,true);
  if(invoice.number !== "CONCEPT") right(invoice.number,555,665,12,true);
  y=630;
  text("FACTUUR AAN",40,y,9,true); text("LEVERING",310,y,9,true); y-=20;
  const leftHeight=block(`${invoice.billing.name}${invoice.contactName ? `\nT.a.v. ${invoice.contactName}` : ""}\n${invoice.billing.address}`,40,245,y,11);
  const rightHeight=block(`${invoiceDate(invoice.deliveryDate)}${invoice.deliveryDateEnd && invoice.deliveryDateEnd !== invoice.deliveryDate ? ` t/m ${invoiceDate(invoice.deliveryDateEnd)}` : ""} · ${invoice.deliveryMethod}\n${invoice.deliveryAddress}`,310,245,y,11);
  y-=Math.max(leftHeight,rightHeight)+16;
  y-=block(`Factuurdatum: ${invoiceDate(invoice.issueDate)}${invoice.printOnly ? " · Btw-bon / factuur om mee te geven" : ` · Uiterste betaaldatum: ${invoiceDate(invoice.dueDate)}`}`,40,515,y);
  if (invoice.billing.reference) y-=block(`PO / referentie: ${invoice.billing.reference}`,40,515,y,10,true);
  if (invoice.corrected) y-=block(`Correctie ${invoiceDate(invoice.correctionDate || invoice.issueDate)}: vervangt de eerdere versie van ${invoice.correctionOf} van ${invoiceDate(invoice.issueDate)}. Alleen de btw-verwerking is aangepast; het te betalen bedrag blijft gelijk.`,40,515,y,9);
  y-=20;
  const header = () => { page.drawRectangle({x:40,y:y-8,width:515,height:25,color:green}); text("Aantal",48,y,9,true); text("Omschrijving",95,y,9,true); right(invoice.pricesIncludeVat ? "P.st. incl." : "P.st. excl.",425,y,9,true); right("Btw",470,y,9,true); right(invoice.pricesIncludeVat ? "Totaal incl." : "Totaal excl.",547,y,9,true); y-=30; };
  header();
  for (const row of invoice.billing.rows) {
    const wrapped=lines(row.description,245,10); const height=Math.max(30,wrapped.length*14+14);
    if (y-height < 100) { newPage(); header(); }
    text(String(row.quantity),48,y,10);
    const unit=new Intl.NumberFormat("nl-NL",{style:"currency",currency:"EUR",minimumFractionDigits:2,maximumFractionDigits:4}).format((invoice.pricesIncludeVat ? row.unitGross ?? row.unit : row.unit)/10000);
    right(unit,425,y,10); right(row.vat === 0 ? "n.v.t." : `${row.vat}%`,470,y,10); right(invoiceEuro(invoice.pricesIncludeVat ? row.gross ?? row.net : row.net),547,y,10);
    for (const value of wrapped) {
      if (y < 114) { newPage(); header(); text("(vervolg)",48,y,8); }
      text(value,95,y,10); y-=14;
    }
    y-=Math.max(16, height-wrapped.length*14); rule(y+15);
  }
  const payment=invoice.printOnly ? (invoice.paid ? "Voldaan. Het volledige bedrag is betaald; er staat niets meer open." : "Betalen in de winkel. Deze factuur is nog geen betaalbewijs.") : `Graag betalen binnen 14 werkdagen, uiterlijk ${invoiceDate(invoice.dueDate)}, op ${invoice.seller.iban} ten name van ${invoice.seller.name}, onder vermelding van ${invoice.number}. Weekenden en officiële Nederlandse feestdagen tellen niet mee.`;
  const voucherNote = invoice.corrected ? invoice.correctionReason || "" : invoice.billing.rows.some(row => row.vat === 0)
    ? "Cadeaubonnen: geen btw verschuldigd bij uitgifte. Btw wordt verwerkt bij inwisseling."
    : "";
  const paymentText = [voucherNote, payment].filter(Boolean).join("\n\n");
  const paymentLines=lines(paymentText,515,10);
  y-=16; space(22+invoice.billing.taxes.length*18+48+paymentLines.length*14+10+(invoice.printOnly ? 40 : 0));
  text("Totaal exclusief btw",310,y,10); right(invoiceEuro(invoice.billing.net),547,y,10); y-=22;
  for(const tax of invoice.billing.taxes) { text(tax.rate === 0 ? "Geen btw bij uitgifte" : (invoice.pricesIncludeVat ? `Btw ${tax.rate}% (inbegrepen)` : `Btw ${tax.rate}% over ${invoiceEuro(tax.base)}`),310,y,10); right(invoiceEuro(tax.amount),547,y,10); y-=18; }
  page.drawRectangle({x:300,y:y-19,width:255,height:35,color:green}); text(invoice.printOnly ? "Totaal inclusief btw" : "Totaal te betalen",310,y-5,11,true); right(invoiceEuro(invoice.billing.gross),547,y-5,14,true); y-=48;
  if (invoice.printOnly) {
    text(invoice.paid ? "Reeds betaald" : "Nog te betalen in de winkel",310,y,10,true); right(invoiceEuro(invoice.billing.gross),547,y,10,true); y-=20;
    if (invoice.paid) { text("Nog te betalen",310,y,10,true); right(invoiceEuro(0),547,y,12,true); y-=20; }
  }
  block(paymentText,40,515,y);
  const pages=pdf.getPages();
  pages.forEach((p,i)=>{ page=p; rule(82); text(invoice.seller.name,40,65,10,true); text(invoice.seller.address.replace(/\n/g," · "),40,50,9); text(`KvK ${invoice.seller.kvk} · Btw ${invoice.seller.vatId}`,40,36,9); text(invoice.seller.email,340,50,9); right(`${i+1} / ${pages.length}`,555,36,9); p.drawLine({start:{x:40,y:82},end:{x:555,y:82},color:grey,thickness:.3}); });
  pdf.setTitle(`Factuur ${invoice.number} - ${invoice.billing.name}`); pdf.setAuthor(invoice.seller.name);
  return pdf.save();
}
