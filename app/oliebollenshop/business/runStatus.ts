import { customerKey, sameAmounts } from './bon';
import { isGennep, NO_SUPPLIES, planned, plannedSupplies, PRODUCTS, requested, SUPPLIES, ZERO, type Change, type Round, type Supplies } from './rounds';

export function isAH(company:string) {
  return isGennep(company) || /^ah(?: |$)/.test(customerKey(company));
}

export function samePackages(a:Supplies=NO_SUPPLIES,b:Supplies=NO_SUPPLIES) {
  return SUPPLIES.every(({id})=>a[id]===b[id]);
}

// Non-AH delivery quantities can only be changed by editing the order in Planning.
export function validFixedAction(round:Round, change:Change) {
  if(isAH(round.company) || 'rows' in change || change.kind==='reopen' || change.kind==='split') return true;
  if(change.kind==='additional') return false;
  const supplies=change.supplies ?? NO_SUPPLIES;
  if(change.kind==='prepare' && sameAmounts(change.amounts,ZERO) && samePackages(supplies)) return true;
  return sameAmounts(change.amounts,planned(round)) && samePackages(supplies,plannedSupplies(round));
}

export function orderNote(row:Round, all:Round[]) {
  const group=all.filter(r=>r.date===row.date && customerKey(r.company)===customerKey(row.company));
  const carried=new Set(group.flatMap(r=>r.receipt?.remainderKey ? [r.receipt.remainderKey] : []));
  const original=group.filter(r=>!r.additional && !carried.has(r.key));
  if(!original.length) return '';
  const fulfilled=(roots:Round[])=>{
    // A partial receipt and its remainder share one original target.
    const chain=new Set(roots.map(r=>r.key));
    for(const key of chain){
      const next=group.find(r=>r.key===key)?.receipt?.remainderKey;
      if(next && !chain.has(next)) chain.add(next);
    }
    const delivered=group.filter(r=>chain.has(r.key));
    return delivered.every(r=>r.receipt) && PRODUCTS.every(({id})=>
      delivered.reduce((n,r)=>n+r.receipt!.amounts[id],0)>=roots.reduce((n,r)=>n+requested(r)[id],0))
      && SUPPLIES.every(({id})=>delivered.reduce((n,r)=>n+(r.receipt!.supplies?.[id] ?? 0),0)>=roots.reduce((n,r)=>n+plannedSupplies(r)[id],0));
  };
  if(carried.has(row.key) && !row.receipt) return 'Restant van eerdere ronde';
  // Older bookings have no explicit additional flag. Compare with the
  // forecast only when all forecast rounds have actually been fulfilled.
  const forecast=original.filter(r=>r.forecast);
  const complete=fulfilled(original);
  if(isAH(row.company) && forecast.length && fulfilled(forecast) && PRODUCTS.every(({id})=>
    group.reduce((n,r)=>n+(r.round<row.round ? r.receipt?.amounts[id] ?? 0 : 0),0)>=forecast.reduce((n,r)=>n+r.forecast![id],0))){
    if(!row.forecast && !carried.has(row.key) && row.round>Math.max(...forecast.map(r=>r.round))) return 'Extra boven prognose';
  }
  if(complete) return row.additional ? 'Extra boven bestelling' : 'Vooraf bestelde producten geleverd';
  if(row.forecast && row.receipt && fulfilled(forecast)) return 'Geplande ronde geleverd';
  return '';
}
