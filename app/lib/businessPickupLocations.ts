import {LETTERSHOP_SHOPS} from "../lettershop/shops";
export const BUSINESS_PICKUP_LOCATIONS=[
 ...LETTERSHOP_SHOPS.map(shop=>({id:shop.id,address:shop.address,label:`${shop.name} · ${shop.address}`})),
 {id:"malden",address:"Ambachtsweg 4",label:"Bakkerij Malden · Ambachtsweg 4"},
];
export function businessPickupLabel(id:string) {
 const location=BUSINESS_PICKUP_LOCATIONS.find(item=>item.id===id);
 return location?`Afhalen bij ${location.label}`:"Afhalen bij Strik";
}

export function businessPickupAddress(method: string) {
  return BUSINESS_PICKUP_LOCATIONS.find(location => method === `Afhalen bij ${location.label}`)?.address || "";
}
