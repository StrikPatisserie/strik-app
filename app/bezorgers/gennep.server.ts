import 'server-only';
import type { LogisticsRouteDraft } from '../bakkerij/logistiek/logisticsTypes';
import { gennepRoute, isGennepRouteDay, routeLoadLineForStops } from '../bakkerij/logistiek/shopRoutes';
import { getLogisticsBatchForDate, getLogisticsReceiptOverridesForDate } from '../lib/bakeryLogisticsStorage';
import { dispatchRows, mergeDispatch } from '../oliebollenshop/business/dispatch';
import { bookKey, emptyBook, isGennep } from '../oliebollenshop/business/rounds';
import { readOperational } from '../productie/operationalStore.server';

// Bus C may be assigned before the evening import. Resolve the reservation
// again for the driver, without rewriting the saved order of any stops.
export async function driverRoutes(day: string, draft: LogisticsRouteDraft | null) {
  const routes = draft?.routes ?? [];
  if (!isGennepRouteDay(day)) return routes;
  const id = 'C-gennep-' + day;
  const scheduled = routes.some(route => route.stops.some(stop => stop.id === id));
  if (!scheduled && routes.some(route => route.id === 'bus-C-1')) return routes;
  const [batch,book] = await Promise.all([
    getLogisticsBatchForDate(day),
    readOperational(bookKey(Number(day.slice(0,4))), emptyBook()),
  ]);
  const deliveries = dispatchRows(book.rounds.filter(r => isGennep(r.company) && r.round === 1), day);
  const definitive = batch?.date === day && batch.status === 'definitief';
  const overrides = definitive ? await getLogisticsReceiptOverridesForDate(day) : [];
  const bons = definitive ? batch.receipts.flatMap(bon => {
    const change = overrides.find(o => o.receiptNumber === bon.receiptNumber);
    if (!change) return [bon];
    if (change.removed || change.fulfillment === 'afhalen') return [];
    return [{ ...bon, time: change.time || bon.time, alternativeAddress: change.alternativeAddress || change.deliveryAddress || bon.alternativeAddress }];
  }) : [];
  const bus = gennepRoute(day, mergeDispatch(bons, deliveries, definitive), definitive);
  if (!bus) return routes;
  const current = bus.stops[0];
  if (draft?.excludedSourceIds?.includes(current.sourceId) || draft?.excludedSourceIds?.includes('gennep:' + day)) return routes;
  const refreshed = routes.map(route => {
    const stops = route.stops.flatMap(stop => {
      if (stop.id === id) return [{ ...current, serviceMinutes: stop.serviceMinutes,
        location: stop.learningTarget === current.learningTarget ? stop.location : undefined }];
      return stop.sourceId === current.sourceId ? [] : [stop];
    });
    if (stops.every((stop,i) => stop === route.stops[i]) && stops.length === route.stops.length) return route;
    return { ...route, stops, load: routeLoadLineForStops(stops) };
  });
  return scheduled ? refreshed : [...refreshed, bus];
}
