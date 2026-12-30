import 'server-only';

import { readOperational } from '../../productie/operationalStore.server';
import { readConfig, readStoreSnapshot } from '../server';
import { emptyTripBook, tripBookKey, tripDemand, type PickupLabels } from './shopTrips';
import { pickupDates, ShopError, validYear } from '../model';
import { bookKey, emptyBook } from './rounds';
import { packingOrders } from '../logistics.server';
import { createHash } from 'node:crypto';

export function pickupLabelsKey(year:number, date:string, userId:string) {
  if (!pickupDates(validYear(year)).includes(date)) throw new ShopError('Kies een geldige afhaaldag.');
  return 'oliebollen:besteld-labels:'+date+':'+userId;
}

export function readPickupLabels(year:number, date:string, userId:string) {
  return readOperational<PickupLabels>(pickupLabelsKey(year,date,userId),{revision:0,checked:[]});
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
