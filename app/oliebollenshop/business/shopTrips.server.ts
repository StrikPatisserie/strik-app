import 'server-only';

import { readOperational } from '../../productie/operationalStore.server';
import { readConfig, readStoreSnapshot } from '../server';
import { emptyTripBook, tripBookKey, tripDemand } from './shopTrips';

export async function readShopTrips(year: number, date: string) {
  const key = tripBookKey(year, date);
  const [book, stores, config] = await Promise.all([
    readOperational(key, emptyTripBook()), readStoreSnapshot(year), readConfig(year),
  ]);
  return { book, demand: tripDemand(stores, config.products, date, book) };
}
