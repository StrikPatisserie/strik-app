import 'server-only';
import { getLogisticsBatchForDate, readLogisticsReceiptOverridesState } from '../lib/bakeryLogisticsStorage';
import { internalShopName } from '../bakkerij/logistiek/receiptDelivery';
import { readOperational } from '../productie/operationalStore.server';
import { bonLoad } from './business/bon';
import { PRODUCTS } from './business/rounds';
import { emptyTripBook, tripBookKey } from './business/shopTrips';
import { SHOPS, ShopError } from './model';

export type ShopDelivery = Record<string, { pieces: number; source: 'Dagbon' | 'Winkelritten' | 'Klaargezet' }>;

// Use one source per product. A shop receipt and its handoffs describe the same delivery.
export async function readShopDelivery(year: number, date: string, store: string) {
  const key = tripBookKey(year,date);
  const shop = SHOPS.find(s => s.id === store);
  if (!shop) throw new ShopError('Kies een winkel.');
  const [book, batch] = await Promise.all([
    readOperational(key, emptyTripBook()), getLogisticsBatchForDate(date),
  ]);
  const delivery: ShopDelivery = {};
  if (batch?.date === date && batch.status === 'definitief') {
    const shopName = internalShopName(shop.name);
    const { overrides } = await readLogisticsReceiptOverridesState(true);
    const removed = new Set(overrides.filter(o => o.date === date && o.removed).map(o => o.id));
    const receipts = new Map(batch.receipts.map(b => [b.receiptNumber || b.id, b]));
    for (const [number, bon] of receipts) {
      if (!shopName || internalShopName(bon.customer) !== shopName || removed.has(date+':'+number)) continue;
      const {amounts, unclear} = bonLoad(bon);
      if (unclear.length) throw new ShopError('Controleer eerst de aantallen op winkelbon ' + number + '.');
      for (const {id} of PRODUCTS) {
        if (amounts[id]) (delivery[id] ??= { pieces: 0, source: 'Dagbon' }).pieces += amounts[id];
      }
    }
  }
  for (const entry of book.handoffs) {
    if (entry.undone || entry.shop !== store || delivery[entry.product]?.source === 'Dagbon') continue;
    (delivery[entry.product] ??= { pieces: 0, source: 'Winkelritten' }).pieces += entry.quantity;
  }
  for (const [id,entry] of Object.entries(book.ready?.[store] ?? {})) {
    if (delivery[id]?.source !== 'Dagbon') delivery[id] = {pieces:entry.pieces, source:'Klaargezet'};
  }
  return delivery;
}
