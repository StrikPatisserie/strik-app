import type { LogisticsReceipt } from '../../bakkerij/logistiek/logisticsTypes';
import { piecesPerCrate } from '../model';
import { PRODUCTS, SUPPLIES, NO_SUPPLIES, hasLoad, planned, plannedSupplies, supplyLabels, type Amounts, type Round } from './rounds';

export function packing(id: string, count: number) {
  const size = piecesPerCrate(id);
  if (!size) throw new Error('Onbekende kratinhoud voor ' + id);
  const full = Math.floor(count / size), rest = count % size;
  return { full, rest, crates: full + Number(rest > 0) };
}
export function crateText(id: string, count: number) {
  const { full, rest } = packing(id, count);
  if (!count) return '–';
  return [full ? full + ' vol' : '', rest ? '1 met ' + rest : ''].filter(Boolean).join(' + ');
}

export function isGennep(company: string) {
  return /^(?:ah|albert\s*heijn)\s*gennep$/i.test(company.trim());
}

export function dispatchRows(rounds: Round[], date: string) {
  return rounds.filter(r => r.date === date && !r.receipt && hasLoad(r))
    .sort((a,b) => a.round - b.round || a.company.localeCompare(b.company,'nl'))
    .map(r => ({
      id: 'olie-' + date + '-' + encodeURIComponent(r.company.toLowerCase()) + '-' + r.round,
      company: isGennep(r.company) ? 'AH Gennep' : r.company,
      address: r.deliveryAddress || (isGennep(r.company) ? 'Wilhelminaplein 4, 6591 GX Gennep' : ''),
      before: r.before || '', round: r.round, confirmed: !!r.confirmed, amounts: planned(r), supplies: plannedSupplies(r),
    }));
}
export type Dispatch = ReturnType<typeof dispatchRows>[number];

export function loadLabel(amounts: Amounts) {
  const total = PRODUCTS.reduce((n, p) => n + packing(p.id, amounts[p.id]).crates, 0);
  return [total + (total === 1 ? ' krat' : ' kratten'), ...PRODUCTS.filter(p => amounts[p.id]).map(p => amounts[p.id] + ' ' + p.name.toLowerCase())].join(' · ');
}

function matchesOrder(bon: LogisticsReceipt, row: Dispatch) {
  if (bon.fulfillment === 'afhalen' || bon.tags.includes('intern') || bon.tags.includes('winkel')) return false;
  const same = row.company.toLowerCase() === bon.customer.trim().toLowerCase() || (isGennep(row.company) && isGennep(bon.customer));
  if (!same) return false;
  const quantities = { naturel: 0, rozijnen: 0, appelbeignet: 0 };
  const supplies = { ...NO_SUPPLIES };
  for (const line of bon.lines) {
    const n = Number(line.quantity.replace(',', '.'));
    if (/oliebol(?:len)?\s*zak|\b90407\b/i.test(line.description)) supplies.bags += n;
    else if (/poedersuiker\s*(?:sticks|zakjes)|\b90408\b/i.test(line.description)) supplies.sticks += n;
    else if (/poedersuiker|\b90409\b/i.test(line.description)) supplies.sugar += n;
    else if (/appel\s*beignet/i.test(line.description)) quantities.appelbeignet += n;
    else if (/oliebol/i.test(line.description)) {
      if (/naturel|zonder/i.test(line.description)) quantities.naturel += n;
      else if (/rozijn|krent|\bmet\b/i.test(line.description)) quantities.rozijnen += n;
    }
  }
  if (!PRODUCTS.some(p => row.amounts[p.id])) {
    return PRODUCTS.every(p => !quantities[p.id]) && SUPPLIES.every(p => supplies[p.id] === row.supplies[p.id]);
  }
  return PRODUCTS.every(p => quantities[p.id] === row.amounts[p.id]);
}

// One receipt per delivery. Match an existing Bake-it bon only once and only
// with corresponding article amounts, never just on company or postcode.
export function mergeDispatch(bons: LogisticsReceipt[], rows: Dispatch[]) {
  const receipts = [...bons];
  const matched = new Set<number>();
  for (const row of rows) {
    if (!row.address) continue;
    const index = bons.findIndex((bon,i) => !matched.has(i) && matchesOrder(bon,row));
    const existing = index === -1 ? null : bons[index];
    const note = 'Oliebollen · ronde ' + row.round + (row.confirmed ? '' : ' · PROGNOSE') + ' · ' + [loadLabel(row.amounts), ...supplyLabels(row.supplies)].join(' · ');
    const time = row.before ? 'vóór ' + row.before : existing?.time || '';
    const receipt: LogisticsReceipt = {
      ...(existing ?? {
        id:row.id,receiptNumber:'OB ' + row.company + ' R' + row.round, customer:row.company, route:'',
        address:row.address,deliveryAddress:row.address, fulfillment:'bezorgen',
        lines: [
          ...PRODUCTS.filter(p => row.amounts[p.id]).map(p=>({quantity:String(row.amounts[p.id]),
            description:p.id === 'appelbeignet' ? p.name : 'Oliebollen ' + p.name.toLowerCase(), note:crateText(p.id,row.amounts[p.id])})),
          ...SUPPLIES.filter(p => row.supplies[p.id]).map(p => ({quantity:String(row.supplies[p.id]),
            description:p.name, note:p.unit + ' · ' + p.size})),
        ],
        note,customerNote:'',internalNote:note
      }),
      time, tags: [...new Set([...(existing?.tags || []),'bezorgen','oliebollen'])],
      oliebollenLoad:note,
    };
    if (existing) { matched.add(index); receipts[index] = receipt; }
    else receipts.push(receipt);
  }
  return receipts;
}
