import { customerKey, type BonOrder } from './bon';
import { isAH } from './runStatus';
import { NO_SUPPLIES, sumAmounts, SUPPLIES, type Round } from './rounds';

export function billingKey(name:string) {
  // Match AH aliases, but keep distinct legal names of other customers intact.
  return isAH(name) ? customerKey(name) : name.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
}

export function customerGroups<B extends BonOrder = BonOrder>(rounds:Round[], bons:B[] = []) {
  const groups = new Map<string,{id:string; name:string; ah:boolean; rounds:Round[]; bons:B[]}>();
  function group(company:string) {
    const id = billingKey(company);
    if (!groups.has(id)) groups.set(id, {
      id, name:company.replace(/^(?:ah|albert\s*heijn)\b/i,'AH'), ah:isAH(company), rounds:[], bons:[],
    });
    return groups.get(id)!;
  }
  for (const r of rounds) group(r.company).rounds.push(r);
  for (const b of bons) group(b.company).bons.push(b);
  return [...groups.values()].sort((a,b)=>Number(b.ah)-Number(a.ah) || a.name.localeCompare(b.name,'nl')).map(g=>{
    g.rounds.sort((a,b)=>a.date.localeCompare(b.date) || a.round-b.round);
    // Only the current receipt is billable. A reopened round has none.
    const delivered = g.rounds.flatMap(r=>r.receipt ? [{...r,receipt:r.receipt}] : []);
    const supplies = {...NO_SUPPLIES};
    for (const {receipt} of delivered) for (const {id} of SUPPLIES) supplies[id]+=receipt.supplies?.[id] ?? 0;
    return {...g, delivered, supplies, amounts:sumAmounts(delivered.map(r=>r.receipt.amounts))};
  });
}
