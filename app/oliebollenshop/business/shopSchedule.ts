import { piecesPerCrate, wholeShopCrates, type Product, type StoreState } from '../model';
import { PRODUCTS, ZERO, sumAmounts } from './rounds';
import { looseStock, tripDemand, type TripBook } from './shopTrips';

// Split the original day target over the pickup windows. Actual handoffs,
// including extras, never become a second order on tomorrow's packing list.
export function shopSchedule(states: StoreState[], products: Product[], date: string, book: TripBook) {
  const demand = tripDemand(states, products, date, { ...book, handoffs: [] });
  const shops = demand.shops.map(shop => ({
    shop, stock: PRODUCTS.map(({id}) => ({ id, loose: looseStock(shop, id, demand, book) })),
  }));
  // Round cumulative deadlines, not separate windows. A crate already on site
  // can cover the next pickup too. The final cumulative total is the day plan.
  const runs = demand.windows.map(({start,arrival},index) => {
    const rows = shops.map(({shop,stock}) => {
      const amounts = { ...ZERO };
      for (const {id,loose} of stock) {
        const size = piecesPerCrate(id)!;
        const target = (slot:string) => (shop.ordered[slot]?.[id] ?? 0) + (loose[slot] ?? 0);
        const prior = demand.windows.slice(0,index).reduce((n,w)=>n+target(w.start),0);
        amounts[id] = wholeShopCrates(date) ?
          (Math.ceil((prior+target(start))/size) - Math.ceil(prior/size))*size : target(start);
      }
      return { name:shop.name, amounts };
    }).filter(row => PRODUCTS.some(({id})=>row.amounts[id] > 0));
    return { start, arrival, rows, total:sumAmounts(rows.map(r=>r.amounts)) };
  }).filter(run => run.rows.length > 0);
  return { runs, total:sumAmounts(runs.map(r=>r.total)) };
}
export type ShopSchedule = ReturnType<typeof shopSchedule>;
