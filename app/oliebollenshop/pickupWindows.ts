import { SLOTS, type Order } from './model';
import { PICKUP_STARTS } from './reminders';
import { ZERO, PRODUCTS } from './business/rounds';

// Both desks use the same open orders. Keep the actual slot ID, because
// 12:00–14:00 and 12:00–16:30 can coexist on the same day.
export function openPickupWindows(orders:Order[]) {
  return SLOTS.flatMap(({id,label})=>{
    const open=orders.filter(o=>o.slot===id && o.status==='open' && !o.movedTo);
    if (!open.length) return [];
    const amounts={...ZERO};
    for(const order of open) for(const line of order.lines){
      const product=PRODUCTS.find(p=>p.id===line.productId);
      if(product) amounts[product.id]+=line.quantity;
    }
    const start=PICKUP_STARTS[id];
    return [{id,label:label.replace(/^(Tussen |Vanaf )/,'').replace(/ en | tot /,'–'),start,amounts,count:open.length}];
  }).sort((a,b)=>a.start.localeCompare(b.start));
}

export function pickupWindows(orders:Order[],date:string,now:Date) {
  return openPickupWindows(orders).map(window=>({
    ...window, due:now.getTime()>=Date.parse(date+'T'+window.start+':00+01:00'),
  }));
}
