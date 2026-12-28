import type { Product, StoreState } from '../model';
import { PRODUCTS, ZERO, sumAmounts } from './rounds';
import { looseStock, tripDemand, type TripBook } from './shopTrips';

// Split the original day target over the pickup windows. Actual handoffs,
// including extras, never become a second order on tomorrow's packing list.
export function shopSchedule(states: StoreState[], products: Product[], date: string, book: TripBook) {
  const demand = tripDemand(states, products, date, { ...book, handoffs: [] });
  const shops = demand.shops.map(shop => ({
    shop, stock: PRODUCTS.map(({id}) => ({ id, loose: looseStock(shop, id, demand, book) })),
  }));
  const runs = demand.windows.map(({start,arrival}) => {
    const rows = shops.map(({shop,stock}) => {
      const amounts = { ...ZERO };
      for (const {id,loose} of stock) amounts[id] = (shop.ordered[start]?.[id] ?? 0) + (loose[start] ?? 0);
      return { name:shop.name, amounts };
    }).filter(row => PRODUCTS.some(({id})=>row.amounts[id] > 0));
    return { start, arrival, rows, total:sumAmounts(rows.map(r=>r.amounts)) };
  }).filter(run => run.rows.length > 0);
  return { runs, total:sumAmounts(runs.map(r=>r.total)) };
}
export type ShopSchedule = ReturnType<typeof shopSchedule>;
