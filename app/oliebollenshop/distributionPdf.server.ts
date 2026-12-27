import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument, PageSizes, StandardFonts, rgb, type PDFPage } from 'pdf-lib';
import { crateText } from './business/dispatch';
import type { Round } from './business/rounds';
import type { LogisticsOrders } from './business/bon';
import { COLUMNS, crateOverview, crateRowLabel, type CrateRow } from './crateOverview';
import { localDate, pickupDateLabel, piecesPerCrate, type Product, type StoreState } from './model';
import { destinationIcon, packingIcons } from './packingIcons.server';

const black = rgb(0,0,0), white = rgb(1,1,1), grey = rgb(.28,.28,.28), light = rgb(.92,.92,.92);
const [width, height] = PageSizes.A4;
const left = 34, right = width - left, span = right - left;
const printable = (s: string) => s.normalize('NFC').replace(/[^\x20-\x7e\xa0-\xff–—’]/g,' ').trim();

// A shop and a business with the same name are separate destinations.
// Multiple open deliveries to a business keep their own times, packing and supplies.
function byDestination(rows: CrateRow[]) {
  const groups = new Map<string, CrateRow[]>();
  for (const row of rows) {
    const key = row.kind + ':' + row.name.normalize('NFC').toLocaleLowerCase('nl-NL');
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups.values();
}

export async function createDistributionPdf(states: StoreState[], products: Product[], date: string,
  rounds: Round[], now: Date, test = false, logistics?: LogisticsOrders) {
  const { rows } = crateOverview(states, products, date, rounds, logistics?.bonOrders);
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const logo = await doc.embedPng(await readFile(join(process.cwd(),'public','STRIK_LOGO_2021_BW.png')));
  const drawIcon = await packingIcons(doc);
  const day = pickupDateLabel(date);
  const clock = new Intl.DateTimeFormat('nl-NL',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Amsterdam'}).format(now);
  doc.setTitle((test ? 'TEST · ' : '') + 'Verdeelvellen · ' + day);
  let page: PDFPage;
  function text(value: string, x: number, baseline: number, size: number, max = span,
    align: 'left'|'right'|'center' = 'left', color = black, font = bold) {
    const s = printable(value);
    const scale = Math.min(size, max / font.widthOfTextAtSize(s, 1));
    const w = font.widthOfTextAtSize(s, scale);
    page.drawText(s, { x: x - (align === 'left' ? 0 : align === 'center' ? w/2 : w),
      y: height - baseline, size: scale, font, color });
  }
  function bar(top: number, h: number, color = black, x = left, w = span) {
    page.drawRectangle({ x, y:height-top-h, width:w, height:h, color });
  }
  function header(row: CrateRow) {
    page = doc.addPage(PageSizes.A4);
    page.drawImage(logo,{x:left,y:height-78,...logo.scaleToFit(48,52)});
    text('OLIEBOLLEN  /  VERDEELVEL',left+61,56,13,215);
    text(day,right,56,16,244,'right');
    bar(92,1.5);
    const name = printable(row.name);
    const icon = destinationIcon(row);
    const nameX = left + (icon ? 70 : 0), available = right-nameX;
    const size = Math.min(51, available / bold.widthOfTextAtSize(name,1));
    if (icon) drawIcon(page,icon,left+28,136,56);
    if (size >= 23) text(name,nameX,136+size*.36,size,available);
    else {
      let mid = Math.floor(name.length / 2);
      const space = name.lastIndexOf(' ',mid);
      if (space > mid-12) mid = space;
      text(name.slice(0,mid),nameX,127,24,available);
      text(name.slice(mid),nameX,155,24,available);
    }
    bar(789,1,grey);
    text(test ? 'TEST · VOORLOPIG' : 'STRIK PATISSERIE',left,809,11,150);
    text('Stand ' + pickupDateLabel(localDate(now),false) + ' om ' + clock, width/2,809,10,240,'center',grey,normal);
  }
  function supplies(extras: string[], top: number, compact: boolean) {
    if (!extras.length) return;
    const h = compact ? 25 : 24 + 22 * extras.length;
    const mid = top+h/2;
    bar(top,h);
    page.drawCircle({ x:left+18, y:height-mid, size:compact ? 8 : 10, color:white });
    text('!',left+18,mid+5,15,12,'center');
    text('OOK MEEGEVEN',left+36,mid+4,compact ? 10 : 13,112,'left',white);
    if (compact) text(extras.join('  ·  '),left+128,mid+4,12,span-138,'left',white);
    else extras.forEach((s,i) => text(s,left+160,top+29+i*22,17,span-172,'left',white));
  }
  function single(row: CrateRow) {
    text(row.detail || 'Klantbestellingen en losse verkoop',left,188,18,span,'left',grey);
    bar(213,34,light);
    text('SOORT',left+10,236,14);
    text('STUKS',left+249,236,14,100,'center');
    text('KRATTEN',right-91,236,14,160,'center');
    COLUMNS.forEach(({id,title,detail}, i) => {
      const y = 247 + i*136;
      const n = row.amounts[id];
      text(title,left+10,y+52,30,169);
      text(detail + ' · ' + piecesPerCrate(id) + ' per krat',left+10,y+77,14,169,'left',grey,normal);
      text(String(n),left+249,y+61,40,130,'center');
      bar(y+16,60,black,right-182,182);
      text(crateRowLabel(row,id) ?? '–',right-91,y+56,28,164,'center',white);
      if (row.kind === 'customer') {
        if (n) text(crateText(id,n),right-91,y+105,17,180,'center');
      } else {
        text('Klantbesteld',left+10,y+112,15,110,'left',grey,normal);
        text((row.reserved?.[id] ?? 0) + ' st.',left+125,y+112,17,105);
        text('Losse verkoop',left+265,y+112,15,121,'left',grey,normal);
        text((row.stock?.[id] ?? 0) + ' st.',right-10,y+112,17,110,'right');
      }
      bar(y+135,1,grey);
    });
    supplies(row.extras,676,false);
  }
  function multiple(group: CrateRow[]) {
    const step = Math.min(235,610/group.length);
    group.forEach((row,i) => {
      const y = 173 + i*step;
      if (group.length > 4) {
        // A shorter table for busy customers keeps the round number next to each load.
        bar(y,19,light);
        text(row.detail,left+7,y+14,12);
        COLUMNS.forEach(({id,title},j) => {
          const x = left + j*span/3;
          text(title + '  ' + row.amounts[id] + ' st.',x+4,y+37,12,89);
          bar(y+22,21,black,x+96,76);
          text(crateRowLabel(row,id) ?? '–',x+134,y+37,12,70,'center',white);
        });
        supplies(row.extras,y+46,true);
        return;
      }
      bar(y,24,light);
      text(row.detail,left+7,y+17,14);
      COLUMNS.forEach(({id,title},j) => {
        const x = left + j*span/3 + span/6;
        text(title + '   ' + row.amounts[id] + ' st.',x,y+44,16,164,'center');
        bar(y+51,28,black,x-76,152);
        text(crateRowLabel(row,id) ?? '–',x,y+71,18,140,'center',white);
        text(crateText(id,row.amounts[id]),x,y+95,13,152,'center',grey);
      });
      supplies(row.extras,y+103,true);
    });
  }
  for (const group of byDestination(rows)) {
    // Break only between complete rounds if even the compact rows would overlap.
    for (let i=0; i<group.length; i+=8) {
      header(group[i]);
      if (group.length === 1) single(group[i]);
      else multiple(group.slice(i,i+8));
    }
  }
  doc.getPages().forEach((p,i) => {
    page = p;
    text((i+1) + ' / ' + doc.getPageCount(),right,809,11,60,'right');
  });
  return Buffer.from(await doc.save());
}
