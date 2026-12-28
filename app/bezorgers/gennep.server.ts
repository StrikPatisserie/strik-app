import 'server-only';
import type { LogisticsRouteDraft } from '../bakkerij/logistiek/logisticsTypes';
import { oliebollenRouteC, isGennepRouteDay, withOliebollenRouteC } from '../bakkerij/logistiek/shopRoutes';
import { getLogisticsBatchForDate, getLogisticsReceiptOverridesForDate } from '../lib/bakeryLogisticsStorage';
import { dispatchRows, mergeDispatch } from '../oliebollenshop/business/dispatch';
import { bookKey, emptyBook } from '../oliebollenshop/business/rounds';
import { readOperational } from '../productie/operationalStore.server';

// Bus C may be assigned before the evening import. Resolve the reservation
// again for the driver, without rewriting the saved order of any stops.
export async function driverRoutes(day: string, draft: LogisticsRouteDraft | null) {
  const routes = draft?.routes ?? [];
  if (!isGennepRouteDay(day)) return routes;
  const [batch,book] = await Promise.all([
    getLogisticsBatchForDate(day),
    readOperational(bookKey(Number(day.slice(0,4))), emptyBook()),
  ]);
  const deliveries = dispatchRows(book.rounds.filter(r => r.round === 1), day);
  const definitive = batch?.date === day && batch.status === 'definitief';
  const overrides = definitive ? await getLogisticsReceiptOverridesForDate(day) : [];
  const bons = definitive ? batch.receipts.flatMap(bon => {
    const change = overrides.find(o => o.receiptNumber === bon.receiptNumber);
    if (!change) return [bon];
    if (change.removed || change.fulfillment === 'afhalen') return [];
    return [{ ...bon, time: change.time || bon.time, alternativeAddress: change.alternativeAddress || change.deliveryAddress || bon.alternativeAddress }];
  }) : [];
  const bus = oliebollenRouteC(day, mergeDispatch(bons, deliveries, definitive), definitive);
  return bus ? withOliebollenRouteC(routes, bus, draft?.excludedSourceIds) : routes;
}
