import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument, StandardFonts, rgb, type PDFPage } from 'pdf-lib';
import { localDate, pickupDateLabel, piecesPerCrate, type Product, type StoreState } from './model';
import type { Round } from './business/rounds';
import { crateOverview, crateRowLabel, stockLabel, totalCrates, COLUMNS, type CrateRow } from './crateOverview';

const ink = rgb(.10, .12, .10), grey = rgb(.29, .30, .29), sage = rgb(195/255,211/255,188/255);
const left = 32, right = 563, width = right - left, height = 842;
const centers = [255, 377, 499];
const black = rgb(0,0,0), white = rgb(1,1,1);
const suppliesOffset = 151, supplySize = 13, supplyLeading = 16;
const clean = (s: string) => s.normalize('NFC').replace(/[^\x20-\x7e\xa0-\xff–—’]/g,' ').trim();

export async function createCratePdf(states: StoreState[], products: Product[], date: string, rounds: Round[],
  now: Date, test = false) {
  const { rows, total } = crateOverview(states, products, date, rounds);
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const logo = await doc.embedPng(await readFile(join(process.cwd(),'public','STRIK_LOGO_2021_BW.png')));
  const clock = new Intl.DateTimeFormat('nl-NL',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Amsterdam'}).format(now);
  const stamp = 'Stand ' + pickupDateLabel(localDate(now),false) + ' om ' + clock;
  const day = pickupDateLabel(date);
  doc.setTitle((test?'TEST · ':'')+'Krattenlijst · '+day);
  let page: PDFPage;
  function text(value: string, x: number, y: number, size: number, strong = false,
    align: 'left'|'center'|'right' = 'left', color = ink) {
    const font = strong ? bold : normal;
    const s = clean(value);
    const w = font.widthOfTextAtSize(s, size);
    page.drawText(s, { font, size, color, x: x - (align === 'left' ? 0 : align === 'center' ? w/2 : w), y: height-y });
  }
  function wrap(value: string, max: number, size: number, strong = false) {
    const font = strong ? bold : normal;
    const result: string[] = [];
    let s = clean(value);
    while (s) {
      let end = s.length;
      while (end > 1 && font.widthOfTextAtSize(s.slice(0, end), size) > max) end--;
      if (end < s.length && s.lastIndexOf(' ', end) > 0) end = s.lastIndexOf(' ', end);
      result.push(s.slice(0, end));
      s = s.slice(end).trimStart();
    }
    return result;
  }
  function rule(y: number, heavy = false) {
    page.drawRectangle({ x:left, y:height-y, width, height:heavy?1.4:.9, color:heavy?ink:sage });
  }
  function shadeDayTotal(y: number, rowHeight: number) {
    page.drawRectangle({ x:left, y:height-y-rowHeight, width, height:rowHeight, color:rgb(.925,.925,.925) });
  }
  function start() {
    page = doc.addPage();
    const scale = logo.scaleToFit(48,52);
    page.drawImage(logo,{x:left,y:height-27-scale.height,...scale});
    text('Oliebollen',95,48,25,true);
    text(day,95,69,13,true);
    if (test) text('TEST · VOORLOPIG',right,46,11,true,'right');
    text(stamp,right,68,10,false,'right',grey);
    text('Bestemming',left,106,14,true);
    text('Stuks en kratten',left,123,10,false,'left',grey);
    COLUMNS.forEach(({title,detail,id},i) => {
      text(title,centers[i],107,19,true,'center');
      text(detail+' · '+piecesPerCrate(id)+' per krat',centers[i],123,10,false,'center',grey);
    });
  }

  function crateBox(label: string, center: number, top: number, compact = false) {
    const w = compact ? 86 : 96, h = compact ? 18 : 23;
    const size = Math.min(compact ? 12 : 15, (w-12) / bold.widthOfTextAtSize(label, 1));
    page.drawRectangle({ x:center-w/2, y:height-top-h, width:w, height:h, color:black });
    text(label,center,top+h/2+size*.35,size,true,'center',white);
  }
  function drawSupplies(extras: string[], top: number, barHeight: number) {
    const mid = top + barHeight/2;
    page.drawRectangle({ x:left, y:height-top-barHeight, width, height:barHeight, color:black });
    page.drawCircle({ x:left+16, y:height-mid, size:9, color:white });
    text('!',left+16,mid+5,15,true,'center',black);
    text('OOK MEEGEVEN',left+33,mid+4,11.5,true,'left',white);
    page.drawRectangle({ x:left+suppliesOffset-11, y:height-top-barHeight+7, width:1, height:barHeight-14, color:white });
    extras.forEach((s,i) => text(s,left+suppliesOffset,top+19+i*supplyLeading,supplySize,true,'left',white));
  }
  function layout(row: CrateRow) {
    const name = wrap(row.name, 157, 15, true);
    const info = wrap(row.detail, 157, 10.5);
    // Keep a package count and its name on the same line.
    const extras: string[] = [];
    for (const label of row.extras) {
      const last = extras.at(-1);
      const combined = last ? last + '  ·  ' + label : label;
      if (last && bold.widthOfTextAtSize(combined, supplySize) <= width-suppliesOffset-10) {
        extras[extras.length-1] = combined;
      } else extras.push(label);
    }
    const barHeight = extras.length ? extras.length * supplyLeading + 14 : 0;
    const content = Math.max(43, name.length*17 + info.length*13);
    return { row, name, info, extras, barHeight, content, h: content + (row.reserved ? 18 : 0) + (row.stock ? 18 : 0) + (barHeight ? barHeight+5 : 0) + 23 };
  }
  const lines = [...rows,total].map(layout);
  const top = 136, bottom = 785;
  const space = bottom-top-lines.reduce((n,l) => n+l.h,0);
  const pad = Math.max(0, Math.min(34, Math.floor(space/lines.length)));
  start();
  let y = top;
  for (const [index,line] of lines.entries()) {
    const {row,name,info,extras,barHeight,content,h} = line;
    // Keep an entire destination together and the day total beside the final destination.
    const needed = h + pad + (index === lines.length-2 ? lines[index+1].h + pad : 0);
    if (y + needed > bottom) { start(); y = top; }
    if (row === total) shadeDayTotal(y, h + pad);
    rule(y, y === top || row === total);
    const base = y + 24 + Math.floor(pad/2);
    const labelX = row === total ? left+10 : left;
    const labelY = base + (row !== total && name.length === 1 && !info.length ? 11 : 0);
    name.forEach((s,i) => text(s,labelX,labelY+i*17,15,true));
    if (row === total) crateBox(totalCrates(row),labelX+43,base+6,true);
    info.forEach((s,i) => text(s,left,base+name.length*17+i*13,10.5,true));
    COLUMNS.forEach(({id},i) => {
      text(String(row.amounts[id]),centers[i],base,16,true,'center');
      crateBox(crateRowLabel(row,id) ?? '–',centers[i],base+5);
    });
    let extraY = base + content + 1;
    const reserved = row.reserved;
    if (reserved) {
      text('Waarvan klantbesteld',left,extraY,10.5,true);
      COLUMNS.forEach(({id},i) => text(reserved[id] ? reserved[id]+' st.' : '–',centers[i],extraY,11,true,'center'));
      extraY += 18;
    }
    const stock = row.stock;
    if (stock) {
      text('Losse verkoop',left,extraY,10.5);
      COLUMNS.forEach(({id},i) => text(stockLabel(stock[id]),centers[i],extraY,10.5,false,'center'));
      extraY += 18;
    }
    if (barHeight) drawSupplies(extras, extraY-6, barHeight);
    y += h + pad;
  }
  doc.getPages().forEach((p,i) => {
    page=p;
    rule(800);
    text('STRIK PATISSERIE',left,816,9,true,'left',grey);
    text((i+1)+' / '+doc.getPageCount(),right,816,9,true,'right',grey);
  });
  return Buffer.from(await doc.save());
}
