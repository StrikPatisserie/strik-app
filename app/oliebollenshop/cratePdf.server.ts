import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { localDate, pickupDateLabel, piecesPerCrate, shopCrateLabel, type Product, type StoreState } from './model';
import type { ShopSchedule } from './business/shopSchedule';
import { loadLabel } from './business/shopTrips';
import type { Round } from './business/rounds';
import type { LogisticsOrders } from './business/bon';
import { crateOverview, crateRowLabel, stockLabel, totalCrates, COLUMNS, type CrateRow } from './crateOverview';
import { destinationIcon, packingIcons } from './packingIcons.server';

const ink = rgb(.10, .12, .10), grey = rgb(.29, .30, .29), sage = rgb(195/255,211/255,188/255);
const left = 32, right = 563, width = right - left, height = 842;
const centers = [255, 377, 499];
const black = rgb(0,0,0), white = rgb(1,1,1);
const suppliesOffset = 140, supplyLeading = 14;
const clean = (s: string) => s.normalize('NFC').replace(/[^\x20-\x7e\xa0-\xff–—’]/g,' ').trim();

export async function createCratePdf(states: StoreState[], products: Product[], date: string, rounds: Round[],
  now: Date, test = false, logistics?: LogisticsOrders, schedule?: ShopSchedule) {
  const { rows, total } = crateOverview(states, products, date, rounds, logistics?.bonOrders);
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const logo = await doc.embedPng(await readFile(join(process.cwd(),'public','STRIK_LOGO_2021_BW.png')));
  const drawIcon = await packingIcons(doc);
  const clock = new Intl.DateTimeFormat('nl-NL',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Amsterdam'}).format(now);
  const stamp = 'Stand ' + pickupDateLabel(localDate(now),false) + ' om ' + clock;
  const day = pickupDateLabel(date);
  doc.setTitle((test?'TEST · ':'')+'Krattenlijst · '+day);
  let page = doc.addPage();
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
  function header(plan = false) {
    const scale = logo.scaleToFit(43,46);
    page.drawImage(logo,{x:left,y:height-22-scale.height,...scale});
    text(plan ? 'Winkelritten' : 'Oliebollen',86,42,23,true);
    text(day,86,61,13,true);
    if (test) text('TEST · VOORLOPIG',right,40,11,true,'right');
    text(stamp,right,60,10,false,'right',grey);
    text(plan ? 'In de winkel om' : 'Bestemming',left,87,14,true);
    text('Stuks en kratten',left,103,10,false,'left',grey);
    COLUMNS.forEach(({title,detail,id},i) => {
      text(title,centers[i],87,18,true,'center');
      text(detail+' · '+piecesPerCrate(id)+' per krat',centers[i],103,10,false,'center',grey);
    });
  }

  function crateBox(label: string, center: number, top: number, compact = false) {
    const w = compact ? 86 : 96, h = compact ? 17 : 20;
    const size = Math.min(compact ? 12 : 15, (w-12) / bold.widthOfTextAtSize(label, 1));
    page.drawRectangle({ x:center-w/2, y:height-top-h, width:w, height:h, color:black });
    text(label,center,top+h/2+size*.35,size,true,'center',white);
  }
  function drawSupplies(extras: string[], top: number, barHeight: number, supplySize: number) {
    const mid = top + barHeight/2;
    page.drawRectangle({ x:left, y:height-top-barHeight, width, height:barHeight, color:black });
    page.drawCircle({ x:left+14, y:height-mid, size:8, color:white });
    text('!',left+14,mid+4.5,13,true,'center',black);
    text('OOK MEEGEVEN',left+29,mid+4,11,true,'left',white);
    page.drawRectangle({ x:left+suppliesOffset-10, y:height-top-barHeight+4, width:1, height:barHeight-8, color:white });
    extras.forEach((s,i) => text(s,left+suppliesOffset,top+16+i*supplyLeading,supplySize,true,'left',white));
  }
  function layout(row: CrateRow) {
    const icon = destinationIcon(row);
    const nameWidth = icon ? 130 : 161;
    const nameSize = Math.max(12.5, Math.min(14.5, nameWidth / bold.widthOfTextAtSize(clean(row.name),1)));
    const name = wrap(row.name, nameWidth, nameSize, true);
    const info = wrap(row.detail, 161, 10, true);
    // Keep a package count and its name on the same line.
    const extras: string[] = [];
    const supplyWidth = width-suppliesOffset-10;
    const supplySize = Math.max(10, Math.min(12, supplyWidth / bold.widthOfTextAtSize(row.extras.join(' · '),1)));
    for (const label of row.extras) {
      const last = extras.at(-1);
      const combined = last ? last + ' · ' + label : label;
      if (last && bold.widthOfTextAtSize(combined, supplySize) <= supplyWidth + .01) {
        extras[extras.length-1] = combined;
      } else extras.push(label);
    }
    const barHeight = extras.length ? extras.length * supplyLeading + 10 : 0;
    const content = Math.max(37, name.length*16 + info.length*12 + (icon ? 6 : 0));
    const h = content + (row.reserved ? 14 : 0) + (row.stock ? 14 : 0) + (barHeight ? barHeight+4 : 0) + 9;
    return { row, name, nameSize, info, icon, extras, supplySize, barHeight, content, h };
  }
  const lines = [...rows,total].map(layout);
  const top = 113, bottom = 794;
  const space = bottom-top-lines.reduce((n,l) => n+l.h,0);
  const pad = Math.max(0, Math.min(7, Math.floor(space/lines.length)));
  header();
  let y = top;
  for (const [index,line] of lines.entries()) {
    const {row,name,nameSize,info,icon,extras,supplySize,barHeight,content,h} = line;
    // Keep an entire destination together and the day total beside the final destination.
    const needed = h + pad + (index === lines.length-2 ? lines[index+1].h + pad : 0);
    if (y + needed > bottom) { page = doc.addPage(); header(); y = top; }
    if (row === total) shadeDayTotal(y, h + pad);
    rule(y, y === top || row === total);
    const startY = y + 4 + pad/2;
    const base = startY + (content-37)/2 + 12;
    const labelX = row === total ? left+9 : icon ? left+32 : left;
    const labelY = row === total ? base : startY + (content - name.length*16 - info.length*12)/2 + 13;
    if (icon) drawIcon(page,icon,left+12,labelY-5,24);
    name.forEach((s,i) => text(s,labelX,labelY+i*16,nameSize,true));
    if (row === total) crateBox(totalCrates(row),labelX+43,base+5,true);
    info.forEach((s,i) => text(s,left,labelY+name.length*16+i*12,10,true));
    COLUMNS.forEach(({id},i) => {
      text(String(row.amounts[id]),centers[i],base,15,true,'center');
      crateBox(crateRowLabel(row,id) ?? '–',centers[i],base+4);
    });
    let extraY = startY + content + 11;
    const reserved = row.reserved;
    if (reserved) {
      text('Waarvan klantbesteld',left,extraY,10.5,true);
      COLUMNS.forEach(({id},i) => text(reserved[id] ? reserved[id]+' st.' : '–',centers[i],extraY,11,true,'center'));
      extraY += 14;
    }
    const stock = row.stock;
    if (stock) {
      text('Losse verkoop',left,extraY,10.5);
      COLUMNS.forEach(({id},i) => text(stockLabel(stock[id]),centers[i],extraY,10.5,false,'center'));
      extraY += 14;
    }
    if (barHeight) drawSupplies(extras, extraY-7, barHeight, supplySize);
    y += h + pad;
  }
  for (const message of logistics?.checks ?? []) {
    for (const line of wrap('Controleer · ' + message, width, 11, true)) {
      if (y + 18 > bottom) { page = doc.addPage(); header(); y = top; }
      text(line,left,y+14,11,true);
      y += 18;
    }
  }
  if (schedule?.runs.length) {
    page = doc.addPage();
    header(true);
    y = top;
    // At most four arrivals and four shops per arrival. Reserve the bottom
    // band for the combined shop totals, excluding the business deliveries.
    const rowCount = schedule.runs.reduce((n,r)=>n+r.rows.length,0);
    const rowHeight = Math.min(50, Math.floor((bottom-top-40-schedule.runs.length*60)/rowCount));
    const totals = (label: string, amounts: ShopSchedule['total'], height: number) => {
      shadeDayTotal(y,height);
      text(label,left+8,y+height/2+4,12,true);
      COLUMNS.forEach(({id},i)=>text(String(amounts[id] || '–'),centers[i],y+height/2+4,13,true,'center'));
      y += height;
    };
    for (const run of schedule.runs) {
      page.drawRectangle({ x:left, y:height-y-27, width, height:27, color:sage });
      text(run.arrival,left+8,y+19,17,true);
      text('in de winkel',left+64,y+18,12,true);
      text('Afhalen vanaf '+run.start,right-8,y+18,11,true,'right');
      y += 27;
      for (const row of run.rows) {
        const mid = y + rowHeight/2;
        drawIcon(page,'strik',left+17,mid,22);
        text(row.name,left+36,mid+4.5,13,true);
        COLUMNS.forEach(({id},i)=>{
          const n = row.amounts[id], x = centers[i];
          if (!n) { text('–',x,mid+4,13,false,'center',grey); return; }
          const label = n % (piecesPerCrate(id)!/2) === 0 ? shopCrateLabel(id,n)! : loadLabel(id,n);
          const fontSize = Math.min(11.5, 65 / bold.widthOfTextAtSize(label,1));
          text(String(n),x-20,mid+4.5,Math.min(13,36/bold.widthOfTextAtSize(String(n),1)),true,'right');
          page.drawRectangle({x:x-15,y:height-mid-9,width:72,height:18,color:black});
          text(label,x+21,mid+fontSize*.35,fontSize,true,'center',white);
        });
        y += rowHeight;
        rule(y);
      }
      totals('Totaal '+run.arrival,run.total,22);
      y += 11;
    }
    rule(y,true);
    totals('Alle winkels · stuks',schedule.total,30);
  }
  doc.getPages().forEach((p,i) => {
    page=p;
    rule(800);
    text('STRIK PATISSERIE',left,816,9,true,'left',grey);
    text((i+1)+' / '+doc.getPageCount(),right,816,9,true,'right',grey);
  });
  return Buffer.from(await doc.save());
}
