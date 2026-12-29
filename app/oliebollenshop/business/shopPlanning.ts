import { pickupDates, storeForDate, type StoreState } from '../model';
import { shopDistribution } from '../shopDistribution';
import { PRODUCTS, ZERO, type Amounts } from './rounds';

// Only aggregated product counts go to the logistics desk.
export function shopPlanning(stores: StoreState[], year: number) {
  return pickupDates(year).map(date => {
    const plan = shopDistribution(stores, [], date);
    const shops = plan.stores.map(s => {
      const state=stores.find(store=>store.store===s.id)!;
      const base=storeForDate(state,date).extra;
      const forecast: Amounts={...ZERO}, ordered={...ZERO}, total={...ZERO};
      for (const {id} of PRODUCTS) {
        const line=s.lines.find(p=>p.id===id);
        forecast[id]=base[id] ?? 0;
        ordered[id]=line?.ordered ?? 0;
        total[id]=ordered[id]+(line?.extra ?? 0);
      }
      return {id:s.id, name:s.name.replace(/^Strik /,''), forecast, ordered, total};
    });
    return {date,shops};
  });
}
export type ShopPlanning = ReturnType<typeof shopPlanning>;
