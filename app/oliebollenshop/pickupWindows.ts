import { SLOTS, type Order } from './model';
import { PICKUP_STARTS } from './reminders';
import { ZERO, PRODUCTS } from './business/rounds';

export function pickupWindows(orders:Order[],date:string,now:Date) {
  return SLOTS.flatMap(({id,label})=>{
    const open=orders.filter(o=>o.slot===id && o.status==='open' && !o.movedTo);
    if (!open.length) return [];
    const amounts={...ZERO};
    for(const order of open) for(const line of order.lines){
      const product=PRODUCTS.find(p=>p.id===line.productId);
      if(product) amounts[product.id]+=line.quantity;
    }
    const start=PICKUP_STARTS[id];
    const due=now.getTime()>=Date.parse(date+'T'+start+':00+01:00');
    return [{id,label:label.replace(/^(Tussen |Vanaf )/,'').replace(/ en | tot /,'–'),start,due,amounts,count:open.length}];
  }).sort((a,b)=>a.start.localeCompare(b.start));
}
