import type { LogisticsReceipt } from '../../bakkerij/logistiek/logisticsTypes';
import { piecesPerCrate } from '../model';
import { bonLoad, customerKey, sameLoad } from './bon';
import { PRODUCTS, SUPPLIES, deliveryAmounts, hasLoad, isGennep, planned, plannedSupplies, requested, supplyLabels, type Amounts, type Round } from './rounds';
export { isGennep };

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

export function dispatchRows(rounds: Round[], date: string) {
  return rounds.filter(r => r.date === date && !r.receipt && hasLoad(r))
    .sort((a,b) => a.round - b.round || a.company.localeCompare(b.company,'nl'))
    .map(r => ({
      id: 'olie-' + date + '-' + encodeURIComponent(r.company.toLowerCase()) + '-' + r.round,
      company: isGennep(r.company) ? 'AH Gennep' : r.company,
      ...(isGennep(r.company) && { requested: requested(r) }),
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
  return customerKey(row.company) === customerKey(bon.customer) && sameLoad(row, bonLoad(bon));
}

// One receipt per delivery. Match an existing Bake-it bon only once and only
// with corresponding article amounts, never just on company or postcode.
export function mergeDispatch(bons: LogisticsReceipt[], rows: Dispatch[], definitive = false) {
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
      oliebollenLoad:note, oliebollenRound:row.round,
    };
    if (existing) { matched.add(index); receipts[index] = receipt; }
    else receipts.push(receipt);
  }
  // A delivery can be in Bake-it alone. Put the load on its existing stop
  // without fabricating a round, a second receipt or a collection stop.
  if (!definitive) return receipts;
  return receipts.map((bon, index) => {
    if (index >= bons.length || matched.has(index) || bon.fulfillment !== 'bezorgen'
      || bon.tags.includes('intern') || bon.tags.includes('winkel') || !/^ah (gennep|malden)$/.test(customerKey(bon.customer))) return bon;
    const load = bonLoad(bon);
    if (!PRODUCTS.some(p => load.amounts[p.id]) && !SUPPLIES.some(p => load.supplies[p.id])) return bon;
    const note = ['Oliebollen', 'bon ' + bon.receiptNumber, loadLabel(deliveryAmounts(customerKey(bon.customer), load.amounts)), ...supplyLabels(load.supplies)].join(' · ');
    return { ...bon, tags: [...new Set([...bon.tags,'oliebollen'])], oliebollenLoad: note };
  });
}
