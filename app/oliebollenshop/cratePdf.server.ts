import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PDFDocument, StandardFonts, rgb, type PDFPage } from 'pdf-lib';
import { localDate, pickupDateLabel, pickupDates, piecesPerCrate, type Product, type StoreState } from './model';
import { shopDistribution } from './shopDistribution';
import { PRODUCTS, type Amounts, type Round, ZERO } from './business/rounds';
import { crateText, dispatchRows, packing } from './business/dispatch';

type Line = { label: string; amounts: Amounts };
function shops(states: StoreState[], products: Product[], date: string) {
  return shopDistribution(states, products, date).stores.map(store => {
    const ordered = { ...ZERO }, extra = { ...ZERO };
    for (const l of store.lines) {
      const product = PRODUCTS.find(p => p.id === l.id);
      if (product) { ordered[product.id] = l.ordered; extra[product.id] = l.extra; }
      else if (l.ordered || l.extra) throw new Error('Controleer de kratinhoud van ' + l.id);
    }
    return { name: store.name.replace(/^Strik /, ''), ordered, extra };
  });
}
const crates = (a: Amounts) => PRODUCTS.reduce((n, p) => n + packing(p.id,a[p.id]).crates,0);
const amountLabel = (n:number) => n === 1 ? '1 krat' : n + ' kratten';
const ink = rgb(.08,.08,.08), grey = rgb(.32,.32,.32), sage = rgb(195/255,211/255,188/255);
const yellow = rgb(254/255,213/255,0), light = rgb(.945,.945,.945), white = rgb(1,1,1);

export async function createCratePdf(states: StoreState[], products: Product[], date: string, rounds: Round[],
  now: Date, test = false, outlook = false) {
  const doc = await PDFDocument.create();
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const logo = await doc.embedPng(await readFile(join(process.cwd(),'public','STRIK_LOGO_2021_BW.png')));
  const clock = new Intl.DateTimeFormat('nl-NL',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Amsterdam'}).format(now);
  const stamp = 'Stand ' + pickupDateLabel(localDate(now),false) + ' om ' + clock;
  const day = pickupDateLabel(date);
  doc.setTitle((test?'TEST · ':'')+'Krattenlijst · '+day);
  let page: PDFPage, top = 0;
  function text(s: string, x: number, y:number, size:number, strong=false, align:'left'|'center'|'right'='left', color=ink, max=530) {
    const font = strong ? bold : normal;
    s = s.replace(/[^\x20-\x7e\xa0-\xff–—’]/g,' ');
    while (font.widthOfTextAtSize(s,size)>max && size>8) size-=.5;
    const w=font.widthOfTextAtSize(s,size);
    page.drawText(s,{font,size,color,x:x-(align==='left'?0:align==='center'?w/2:w),y:842-y});
  }
  function bar(y:number,h:number,color=light) {
    page.drawRectangle({x:28,y:842-y-h,width:539,height:h,color});
  }
  function start(future=false) {
    page = doc.addPage();
    const scale=logo.scaleToFit(48,52);
    page.drawImage(logo,{x:29,y:842-28-scale.height,...scale});
    text(future?'Vooruitblik winkelvoorraad':'Krattenlijst oliebollen',88,49,22,true);
    text(future?'Alleen losse verkoop voor de volgende dagen':day,88,71,13,true);
    if(test) { page.drawRectangle({x:447,y:842-54,width:120,height:25,color:yellow}); text('TEST · VOORLOPIG',507,41+4,10,true,'center'); }
    bar(88,26,future?light:sage);
    text(future?'Nog niet meegeven. Gebruik per dag de nieuwe krattenlijst.':'Label klantbestellingen per winkel met KLANTBESTELD en houd ze apart van de voorraad.',37,105,10.5,true);
    text(future?'WINKEL':'BESTEMMING',37,137,9,true);
    PRODUCTS.forEach((p,i)=>{
      text(p.name,205+i*108,134,11,true,'center');
      text(piecesPerCrate(p.id)+' per krat',205+i*108,146,9,false,'center',grey);
    });
    text('KRATTEN',514,137,9,true,'center');
    top=156;
  }
  function group(title:string,lines:Line[],future=false) {
    const height=26+lines.length*(future?37:43)+10;
    if(top+height>770) start(future);
    const total = lines.reduce((n,l)=>n+crates(l.amounts),0);
    bar(top,26,future?light:sage);
    text(title,37,top+18,13,true,'left',ink,428);
    text(amountLabel(total),556,top+18,12,true,'right');
    top+=26;
    for (const {label,amounts} of lines) {
      const n = crates(amounts);
      const h = future ? 37 : 43;
      text(label,37,top+h/2+4,10.5,true,'left',ink,109);
      PRODUCTS.forEach(({id},i)=>{
        const count=amounts[id], x=205+i*108;
        text(count ? packing(id,count).crates+' kr. · '+count+' st.' : '–',x,top+h/2-2,11,true,'center',ink,103);
        if(count) text(crateText(id,count),x,top+h/2+11,10,false,'center',grey);
      });
      text(String(n),514,top+h/2+5,14,true,'center');
      if(!future && n) page.drawRectangle({x:542,y:842-top-h/2-7,width:14,height:14,borderColor:ink,borderWidth:1});
      top+=h;
      bar(top-.6,.6,rgb(.74,.74,.74));
    }
    top+=10;
  }
  start();
  const business = dispatchRows(rounds,date);
  const stores = shops(states,products,date);
  const totals = { ...ZERO }, byProduct={ ...ZERO };
  for (const amounts of [...stores.flatMap(s=>[s.ordered,s.extra]),...business.map(d=>d.amounts)]) {
    for(const {id} of PRODUCTS) { totals[id]+=amounts[id]; byProduct[id]+=packing(id,amounts[id]).crates; }
  }
  for(const d of business) {
    group([d.company,'Ronde '+d.round,d.before?'VÓÓR '+d.before:'',d.address?'':'ADRES ONTBREEKT'].filter(Boolean).join('  ·  '),
      [{label:d.confirmed?'Bevestigd':'PROGNOSE',amounts:d.amounts}]);
  }
  for(const s of stores) group(s.name,[{label:'Klantbesteld',amounts:s.ordered},{label:'Winkelvoorraad',amounts:s.extra}]);
  if(top+42>786) start();
  bar(top,42,ink);
  text('DAGTOTAAL',37,top+25,11,true,'left',white);
  PRODUCTS.forEach(({id},i)=>{
    text(amountLabel(byProduct[id]),205+i*108,top+18,11,true,'center',white);
    text(totals[id]+' st.',205+i*108,top+32,10,false,'center',white);
  });
  text(String(byProduct.naturel+byProduct.rozijnen+byProduct.appelbeignet),514,top+27,16,true,'center',white);
  const dates = pickupDates(Number(date.slice(0,4))).filter(d=>d>date);
  if(outlook && dates.length) {
    start(true);
    for(const d of dates) group(pickupDateLabel(d),shops(states,products,d).map(s=>({label:s.name,amounts:s.extra})),true);
  }
  doc.getPages().forEach((p,i)=>{
    page=p;
    text('Kr. = kratten.    1 met 40 = één krat met 40 stuks.    Houd elke regel en elke soort apart.',28,795,9,false,'left',grey);
    text(stamp,28,812,9,true,'left',grey);
    text('STRIK PATISSERIE    /    '+(i+1)+' van '+doc.getPageCount(),567,812,9,true,'right',grey);
  });
  return Buffer.from(await doc.save());
}
