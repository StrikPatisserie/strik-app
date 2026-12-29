import { customerGroups } from './deliveryTotals';
import type { WorkBook } from 'xlsx';
import { normalizePlan, PRODUCTS, SUPPLIES, NO_SUPPLIES, type Plan, type Round } from './rounds';

const HEADERS = ['Bedrijf', 'Datum', 'Ronde', 'Naturel', 'Rozijnen', 'Appelbeignets'];
const SUPPLY_HEADERS = SUPPLIES.map(p => p.name + ' (' + p.plural + ' van ' + p.size + ')');
const header = (cell: unknown) => String(cell ?? '').trim().toLowerCase();
function integer(cell: unknown) {
  const value = String(cell ?? '').trim();
  return /^\d+$/.test(value) ? Number(value) : NaN;
}
export async function planFromSheet(workbook: WorkBook, sheet: string, year: number) {
  const xlsx = await import('xlsx');
  const ws = workbook.Sheets[sheet];
  const range = xlsx.utils.decode_range(ws?.['!ref'] || 'A1');
  if (range.e.r - range.s.r > 5000 || range.e.c - range.s.c > 100) throw Error('Gebruik het sjabloon met maximaal 1.000 leverrondes.');
  const rows = xlsx.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, blankrows: true });
  const headers = (rows[0] || []).map(header);
  const indexes = HEADERS.map(name => {
    const index = headers.indexOf(header(name));
    if (name === 'Ronde' && index < 0) return -1;
    if (index < 0 || index !== headers.lastIndexOf(header(name))) throw Error('Gebruik één kolom met de naam ‘' + name + '’.');
    return index;
  });
  const packaging = SUPPLY_HEADERS.map(name => {
    const index = headers.indexOf(header(name));
    if (index !== headers.lastIndexOf(header(name))) throw Error('Gebruik één kolom met de naam ‘' + name + '’.');
    return index;
  });
  const withSupplies = packaging.some(index => index >= 0);
  if (withSupplies && packaging.includes(-1)) throw Error('Gebruik alle drie de kolommen voor oliebolzakken en poedersuiker uit het sjabloon.');
  const result: Plan[] = [];
  for (const [i,row] of rows.slice(1).entries()) {
    if (!row.some(value => String(value ?? '').trim())) continue;
    const [company, day, round, naturel, rozijnen, appelbeignet] = indexes.map(n => row[n]);
    let date = String(day ?? '').trim();
    if (typeof day === 'number') {
      const dt = xlsx.SSF.parse_date_code(day, { date1904: workbook.Workbook?.WBProps?.date1904 });
      if (dt) date = [dt.y, String(dt.m).padStart(2,'0'), String(dt.d).padStart(2,'0')].join('-');
    } else {
      const match = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(date);
      if (match) date = [match[3], match[2].padStart(2,'0'), match[1].padStart(2,'0')].join('-');
    }
    try {
      const supplies = { ...NO_SUPPLIES };
      // A completely blank optional section also works when updating older forecasts.
      const entered = withSupplies && packaging.some(index => String(row[index] ?? '').trim() !== '');
      if (entered) SUPPLIES.forEach(({id}, j) => {
        const value = row[packaging[j]];
        supplies[id] = String(value ?? '').trim() ? integer(value) : 0;
      });
      result.push(normalizePlan({ ...(entered && { supplies }), company: typeof company === 'string' ? company : '', date, round: String(round ?? '').trim() ? integer(round) : 1,
        amounts: { naturel: integer(naturel), rozijnen: integer(rozijnen), appelbeignet: integer(appelbeignet) } }, year));
    } catch (e) { throw Error('Regel ' + (range.s.r + i + 2) + ' · ' + (e instanceof Error ? e.message : 'Controleer de invoer.')); }
  }
  if (!result.length || result.length > 1000) throw Error('Gebruik 1 tot 1.000 ingevulde regels.');
  return result;
}
type Sheet = {name:string; rows:(string|number)[][]};
async function download(name:string, sheets:Sheet[]) {
  const xlsx = await import('xlsx');
  const book = xlsx.utils.book_new();
  for (const {name, rows} of sheets) {
    const sheet = xlsx.utils.aoa_to_sheet(rows);
    sheet['!cols'] = rows[0].map((h,i) => ({wch: Math.max(h.toString().length + 4, i === 0 ? 32 : 20)}));
    sheet['!autofilter'] = {ref:sheet['!ref']!};
    xlsx.utils.book_append_sheet(book, sheet, name);
  }
  xlsx.writeFile(book, name + '.xlsx');
}
export const downloadTemplate = () => download('Oliebollen-prognosesjabloon', [{name:'Prognoses',rows:[[...HEADERS, ...SUPPLY_HEADERS]]}]);

export function receiptSheets(rounds:Round[]):Sheet[] {
  const groups=customerGroups(rounds).filter(g=>g.delivered.length);
  const fields=[...PRODUCTS.map(p=>p.name),...SUPPLY_HEADERS];
  const totals=groups.map(g=>[g.name,g.delivered.length,...PRODUCTS.map(p=>g.amounts[p.id]),...SUPPLIES.map(p=>g.supplies[p.id])]);
  const rows=groups.flatMap(g=>g.delivered.map(({date,round,receipt})=>[g.name,date,round,
    ...PRODUCTS.map(p=>receipt.amounts[p.id]),...SUPPLIES.map(p=>receipt.supplies?.[p.id] ?? 0),
    receipt.recipient,new Date(receipt.at).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam'}),receipt.by]));
  return [
    {name:'Klanttotalen',rows:[['Bedrijf','Geleverde rondes',...fields],...totals]},
    {name:'Geleverd',rows:[['Bedrijf','Leverdatum','Ronde',...fields,'Ontvangen door','Afgevinkt op','Afgevinkt door'],...rows]},
  ];
}
export function downloadReceipts(rounds:Round[], year:number) {
  return download('Oliebollen-geleverde-rondes-' + year, receiptSheets(rounds));
}
