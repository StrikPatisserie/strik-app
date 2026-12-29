import type { LogisticsReceipt, LogisticsReceiptLine } from '../../bakkerij/logistiek/logisticsTypes';
import { NO_SUPPLIES, PRODUCTS, SUPPLIES, ZERO, type Amounts, type Supplies } from './rounds';

export type BonOrder = { id: string; company: string; detail: string; amounts: Amounts; supplies: Supplies; delivery?: boolean };
export type LogisticsOrders = { bonOrders: BonOrder[]; checks: string[] };

// Bake-it can print either the current or the previous article number.
type Item = keyof Amounts | keyof Supplies | 'mixed' | 'check';
const codes = new Map<string, Item>([
  ['90400','rozijnen'], ['909002','rozijnen'],
  ['90401','naturel'], ['909003','naturel'],
  ['90402','mixed'], ['909004','mixed'],
  ['90405','appelbeignet'], ['909201','appelbeignet'],
  ['90407','bags'], ['4049','bags'],
  ['90408','sticks'], ['4050','sticks'],
  ['90409','sugar'], ['4051','sugar'],
]);

function itemFor(line: LogisticsReceiptLine): Item | undefined {
  const name = line.description.toLowerCase().replace(/[-‐–]/g,' ').replace(/\s+/g,' ').trim();
  const number = String(line.catalogArticleNumber || line.articleNumber || '').trim();
  if (['90403','90404','909005','909006'].includes(number) || /\bvoucher\b|gratis oliebol proeven/.test(name)) return;
  const code = codes.get(number) || codes.get(name.match(/^\d+\b/)?.[0] ?? '');
  if (code) return code;
  if (/olie\s*bol(?:len)?\s*zak(?:ken)?\b/.test(name)) return 'bags';
  if (/\bappel\s*beignets?\b/.test(name)) return 'appelbeignet';
  if (/poeder\s*suiker\s*(?:sticks?|zakjes?)/.test(name)) return 'sticks';
  if (/poeder\s*suiker/.test(name) && !/olie\s*bol/.test(name)) return 'sugar';
  if (!/\bolie\s*bol(?:len)?\b/.test(name)) return;
  if (/gemixt|gemengd|\bmix\b/.test(name)) return /\b10\s*(?:st|stuk|stuks)\b/.test(name) ? 'mixed' : 'check';
  if (/naturel|zonder|\bongevuld\b/.test(name)) return 'naturel';
  if (/pistache|tompouce|dubai/.test(name)) return 'check';
  if (/rozijn|krent|\bgevuld\w*|\bmet$/.test(name)) return 'rozijnen';
  return 'check';
}

export function bonLoad(bon: LogisticsReceipt) {
  const amounts = { ...ZERO }, supplies = { ...NO_SUPPLIES }, unclear: string[] = [];
  for (const line of bon.lines) {
    const item = itemFor(line);
    if (!item) continue;
    const value = String(line.quantity).trim().replace(/\s+/g,'').replace(/^(\d{1,3}(?:\.\d{3})+)(?=,|$)/, n=>n.replace(/\./g,''));
    const n = Number(value.replace(',','.'));
    if (!/^\d+([.,]0+)?$/.test(value) || item === 'check' || !Number.isSafeInteger(n) || n > 100000) {
      unclear.push((line.quantity+' × '+line.description).slice(0,100));
    } else if (item === 'mixed') {
      amounts.rozijnen += n * 5;
      amounts.naturel += n * 5;
    } else if (item === 'bags' || item === 'sticks' || item === 'sugar') supplies[item] += n;
    else amounts[item] += n;
  }
  return { amounts, supplies, unclear };
}

export function customerKey(name = '') {
  return name.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()
    .replace(/^albert\s*heijn\b/,'ah').replace(/\s+b ?v$/,'');
}

export function sameAmounts(a: Amounts, b: Amounts) {
  return PRODUCTS.every(({id}) => a[id] === b[id]);
}

export function sameLoad(a: {amounts: Amounts; requested?: Amounts; supplies: Supplies}, b: {amounts: Amounts; supplies: Supplies}) {
  return (sameAmounts(a.amounts,b.amounts) || (!!a.requested && sameAmounts(a.requested,b.amounts))) &&
    (PRODUCTS.some(p => a.amounts[p.id]) || SUPPLIES.every(p => a.supplies[p.id] === b.supplies[p.id]));
}
