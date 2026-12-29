import { SHOPS, pickupDates, type StoreState } from './model';
import { PRODUCTS } from './business/rounds';

// Only saved counts are evidence. Neither a planned delivery nor an empty
// day left after clearing a count means the shop reported zero.
export function dailyCounts(states: StoreState[], day: string) {
  const shops = SHOPS.map(({id,name}) => {
    const state = states.find(s => s.store === id);
    const counts = state?.feedback?.days[day];
    const filled = PRODUCTS.filter(p => counts?.[p.id] != null).length;
    const saved = state?.events.findLast(e => e.kind === 'telling' && e.description.startsWith(day+' · '));
    return {id, name:name.replace(/^Strik /,''), counts, filled, complete:filled === PRODUCTS.length, at:filled ? saved?.at : undefined};
  });
  return {shops, complete:shops.filter(s => s.complete).length};
}

export function initialCountDay(year:number, states:StoreState[], today:string) {
  const dates = pickupDates(year);
  const available = dates.filter(day => day <= today);
  const last = available.at(-1);
  if (!last) return dates[0];
  if (last === today && available.length > 1 && !dailyCounts(states,last).shops.some(shop => shop.filled)) {
    return available[available.length - 2];
  }
  return last;
}
