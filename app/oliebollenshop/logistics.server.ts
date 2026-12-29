import 'server-only';
import { internalShopName, isInternalShopCustomer, normalizeReceiptDelivery } from '../bakkerij/logistiek/receiptDelivery';
import { SHOPS, storeForDate, type StoreState } from './model';
import { bonLoad, customerKey, sameAmounts, sameLoad, type BonOrder } from './business/bon';
import {
  PRODUCTS, SUPPLIES, ZERO, deliveryAmounts, pendingLoad, planned, plannedSupplies, requested, type Round,
} from './business/rounds';

function pickupCandidates(states: StoreState[], date: string) {
  return states.flatMap(state => storeForDate(state, date).orders
    .filter(order => !order.movedTo && order.status !== 'cancelled')
    .map(order => {
      const amounts = { ...ZERO }, paid = { ...ZERO };
      for (const line of order.lines) {
        const product = PRODUCTS.find(p => p.id === line.productId);
        if (!product) continue;
        amounts[product.id] += line.quantity;
        paid[product.id] += line.paidQuantity ?? line.quantity;
      }
      return { store: state.store, customer: customerKey(order.name), amounts, paid };
    }));
}

// The receipt already exists in Dagstart. Add only its packing quantities,
// never a second delivery stop or a new order in the customer's account.
export async function packingOrders(date: string, states: StoreState[], rounds: Round[]) {
  const { getLogisticsBatchForDate, readLogisticsReceiptOverridesState } = await import('../lib/bakeryLogisticsStorage');
  const batch = await getLogisticsBatchForDate(date);
  const bonOrders: BonOrder[] = [], checks: string[] = [];
  if (batch?.date !== date || batch.status !== 'definitief') {
    checks.push('De definitieve dagbonnen ontbreken. Alleen de bestellingen uit de oliebollenapp zijn meegeteld.');
    return { rounds, bonOrders, checks };
  }

  const { overrides } = await readLogisticsReceiptOverridesState(true);
  const changes = new Map(overrides.filter(o => o.date === date).map(o => [o.id,o]));
  const unique = new Map(batch.receipts.map(b => [b.receiptNumber || b.id, b]));
  const pickups = pickupCandidates(states,date);
  const available = rounds.filter(r => r.date === date);
  const merged = new Map<Round, Round>();
  for (const [number, raw] of unique) {
    const change = changes.get(date+':'+number);
    if (change?.removed) continue;
    const bon = normalizeReceiptDelivery(raw);
    if (bon.tags.includes('intern') || bon.tags.includes('winkel') || isInternalShopCustomer(bon.customer)) continue;
    const load = bonLoad(bon);
    const company = bon.customer.trim() || 'Onbekende klant';
    const customer = customerKey(company);
    const label = 'Bon ' + number;
    for (const message of load.unclear) checks.push(label + ' · ' + company + ' · ' + message + ' niet meegeteld');
    const pieces = PRODUCTS.some(p => load.amounts[p.id]);
    const packaging = SUPPLIES.some(p => load.supplies[p.id]);
    if (!pieces && !packaging) continue;

    const fulfillment = change?.fulfillment || bon.fulfillment;
    const pickup = fulfillment === 'afhalen' || (fulfillment !== 'bezorgen' && bon.tags.includes('afhalen'));
    const location = change?.pickupLocation || bon.pickupLocation || '';
    const shopName = internalShopName(location);
    const shop = shopName && SHOPS.find(s => internalShopName(s.name) === shopName);
    if (pickup && pieces && customer) {
      // A Bake-it copy may list only the paid pieces. The shop already
      // includes its free pieces and rounds the combined load just once.
      const index = pickups.findIndex(p => p.customer === customer &&
        (!location || (shop && p.store === shop.id)) &&
        (sameAmounts(p.amounts,load.amounts) || sameAmounts(p.paid,load.amounts)));
      if (index >= 0) {
        pickups.splice(index,1);
        if (!packaging) continue;
        load.amounts = { ...ZERO };
      }
    }

    if (!pickup && customer) {
      // Consume each round at most once, including completed rounds so
      // that a matching receipt cannot put them back on the packing list.
      const index = available.findIndex(r => customerKey(r.company) === customer &&
        (sameLoad({amounts:planned(r),requested:requested(r),supplies:plannedSupplies(r)},load)
          || (!!r.prepared && sameLoad(r.receipt ? {amounts:r.receipt.amounts,supplies:r.receipt.supplies ?? plannedSupplies(r)} : pendingLoad(r),load))));
      if (index >= 0) {
        const [round] = available.splice(index,1);
        if (!round.receipt && packaging) {
          const supplies = { ...plannedSupplies(round) };
          for (const { id } of SUPPLIES) supplies[id] = Math.max(supplies[id],load.supplies[id]);
          merged.set(round,{...round, [round.confirmed ? 'confirmedSupplies' : 'forecastSupplies']: supplies});
        }
        continue;
      }
      if (pieces && available.some(r => customerKey(r.company) === customer && PRODUCTS.some(p => planned(r)[p.id]))) {
        checks.push(label + ' · ' + company + ' heeft andere aantallen in de app. Beide bestellingen zijn meegeteld.');
      }
    }

    const detail = pickup ? [label,'Afhalen '+(shopName || location || '· locatie controleren')].join(' · ') : label;
    bonOrders.push({id:'bon:'+number, company, detail, delivery:fulfillment==='bezorgen', amounts:pickup ? load.amounts : deliveryAmounts(customer,load.amounts), supplies:load.supplies});
  }
  return { rounds: rounds.map(r => merged.get(r) ?? r), bonOrders, checks, finalImportedAt: batch.importedAt };
}
