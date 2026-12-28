import { pickupContext } from './context';
import { registerStoreOrder } from '../manage/storeOrder';
import { queueInvoiceCheck } from '../../../oliebollenshop/invoiceCheck.server';
import { applyCommand, emptyConfig, emptyStore, localDate, pickupDateOf, ShopError, SHOPS, validStore, type Order } from '../../../oliebollenshop/model';
import { errorResponse, json, mutateStore, readConfig, readStore, requestBody } from '../../../oliebollenshop/server';

export const dynamic = 'force-dynamic';

// Keep the desk's order format without transferring contact details, mail data or the event log.
function pickupOrder(order: Order): Order {
  const { id, revision, number, name, lines, totalCents, status, source, slot, pickupDate, pickupHours, collectedAt } = order;
  return { id, revision, number, name, lines, totalCents, status, source, slot, pickupDate, pickupHours, collectedAt, payByInvoice: !!order.payByInvoice,
    email: '', phone: '', mailId: '', mailStatus: 'none', requestKey: '', fingerprint: '', createdAt: '', updatedAt: '' };
}

export async function GET() {
  try {
    const { store, year, date } = await pickupContext();
    const [{ orders }, config] = await Promise.all([readStore(year, store), readConfig(year)]);
    const state = emptyStore(year, store);
    state.orders = orders.filter(o => !o.movedTo && o.status !== 'cancelled' && pickupDateOf(o, year) === date).map(pickupOrder);
    return json({ date, states: [state], stores: [store], config, manager: false, entryStores: SHOPS.map(s => s.id) });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const { profile, store, year, date } = await pickupContext();
    const body = await requestBody(request);
    if (body.action === 'order') {
      if (body.ipadStore !== store || body.year !== year) throw new ShopError('De winkel of het jaar is gewijzigd. Open de afhaallijst opnieuw.', 403);
      const target = validStore(String(body.store ?? ''));
      return await registerStoreOrder(await readConfig(year), target, body, profile);
    }
    if (body.store !== store) throw new ShopError('Deze bestelling hoort bij een andere winkel.', 403);
    const { kind, orderId, orderRevision } = (body.command || {}) as Record<string, unknown>;
    if (body.action !== 'command' || (kind !== 'collect' && kind !== 'reopen')) throw new ShopError('Je kunt hier alleen bestellingen invoeren, afvinken en terugzetten.', 403);
    if (typeof orderId !== 'string' || typeof orderRevision !== 'number' || typeof body.id !== 'string') throw new ShopError('Controleer de bestelling.');
    const actionId = body.id;
    const saved = await mutateStore(year, store, profile.id, state => {
      const order = state.orders.find(o => o.id === orderId);
      if (!order || order.movedTo || pickupDateOf(order, year) !== date || date !== localDate()) {
        throw new ShopError('Deze bestelling staat niet op de afhaallijst van vandaag.', 409);
      }
      const next = applyCommand(state, { kind, orderId, orderRevision }, emptyConfig(year), actionId, new Date().toISOString(), profile.full_name || profile.email);
      if (next === state && order.status !== (kind === 'collect' ? 'collected' : 'open')) {
        throw new ShopError('De bestelling is intussen gewijzigd. Controleer de status.', 409);
      }
      return next;
    });
    if (kind === 'collect') queueInvoiceCheck(saved, orderId);
    return json({ saved: true });
  } catch (error) { return errorResponse(error); }
}
