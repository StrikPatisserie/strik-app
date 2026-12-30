import 'server-only';

import { readOperational } from '../../productie/operationalStore.server';
import { readConfig, readStoreSnapshot } from '../server';
import { emptyTripBook, pickupLabelId, tripBookKey, tripDemand, type PickupLabels } from './shopTrips';
import { pickupDates, ShopError, validYear } from '../model';
import { bookKey, emptyBook, PRODUCTS } from './rounds';
import { packingOrders } from '../logistics.server';
import { createHash } from 'node:crypto';

export function pickupLabelsKey(year:number, date:string, userId:string) {
  if (!pickupDates(validYear(year)).includes(date)) throw new ShopError('Kies een geldige afhaaldag.');
  return 'oliebollen:besteld-labels:'+date+':'+userId;
}

export async function readPickupLabels(year:number, date:string, userId:string):Promise<PickupLabels> {
  const {revision,checked}=await readOperational<PickupLabels>(pickupLabelsKey(year,date,userId),{revision:0,checked:[]});
  // An old check covered the entire slot. Expand on read so each kind can be unticked individually.
  const ids=checked.flatMap(key=>{
    const [shop,slot,product]=key.split(':');
    return product ? [key] : PRODUCTS.map(p=>pickupLabelId(shop,slot,p.id));
  });
  return {revision,checked:[...new Set(ids)]};
}

export async function readTripDashboard(year:number, date:string) {
  const [book, stores, config, business] = await Promise.all([
    readOperational(tripBookKey(year,date),emptyTripBook()),readStoreSnapshot(year),readConfig(year),readOperational(bookKey(year),emptyBook()),
  ]);
  const demand = tripDemand(stores,config.products,date,book);
  try {
    // Only unmatched, definitive delivery slips. Never create an extra B2B round.
    const orders = await packingOrders(date,stores,business.rounds);
    const bons = orders.bonOrders.filter(b=>b.delivery).map(b=>({...b,
      signature:createHash('sha256').update(JSON.stringify([date,b])).digest('hex'),
    }));
    return {book,demand,business,bons,checks:orders.finalImportedAt ? orders.checks : []};
  } catch {
    return {book,demand,business,bons:[],checks:['De bezorgbonnen van Dagstart konden niet worden geladen.']};
  }
}

export async function readShopTrips(year: number, date: string) {
  const key = tripBookKey(year, date);
  const [book, stores, config] = await Promise.all([
    readOperational(key, emptyTripBook()), readStoreSnapshot(year), readConfig(year),
  ]);
  return { book, demand: tripDemand(stores, config.products, date, book) };
}
