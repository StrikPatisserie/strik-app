import { canAccessPath, getPickupIpadStoreId } from '../../../lib/auth/access';
import { getCurrentProfile } from '../../../lib/auth/session';
import { queueInvoiceCheck } from '../../../oliebollenshop/invoiceCheck.server';
import { applyCommand, emptyConfig, emptyStore, localDate, pickupDateOf, pickupDates, ShopError, type Order } from '../../../oliebollenshop/model';
import { errorResponse, json, mutateStore, readStore, requestBody } from '../../../oliebollenshop/server';

export const dynamic = 'force-dynamic';

async function pickupContext() {
  const profile = await getCurrentProfile();
  const store = getPickupIpadStoreId(profile);
  if (!profile?.active || !store || !canAccessPath(profile, '/winkel/oliebollen/afhalen')) {
    throw new ShopError('Log in met het vaste account van de winkel of ijssalon.', 403);
  }
  const date = localDate();
  const year = Number(date.slice(0, 4));
  if (!pickupDates(year).includes(date)) throw new ShopError('Vandaag is geen afhaaldag.', 403);
  return { profile, store, date, year };
}

// Keep the desk's order format without transferring contact details, mail data or the event log.
function pickupOrder(order: Order): Order {
  const { id, revision, number, name, lines, totalCents, status, source, slot, pickupDate, pickupHours, collectedAt } = order;
  return { id, revision, number, name, lines, totalCents, status, source, slot, pickupDate, pickupHours, collectedAt, payByInvoice: !!order.payByInvoice,
    email: '', phone: '', mailId: '', mailStatus: 'none', requestKey: '', fingerprint: '', createdAt: '', updatedAt: '' };
}

export async function GET() {
  try {
    const { store, year, date } = await pickupContext();
    const { orders } = await readStore(year, store);
    const state = emptyStore(year, store);
    state.orders = orders.filter(o => !o.movedTo && o.status !== 'cancelled' && pickupDateOf(o, year) === date).map(pickupOrder);
    return json({ date, states: [state], stores: [store], config: emptyConfig(year), manager: false, entryStores: [] });
  } catch (error) { return errorResponse(error); }
}

export async function POST(request: Request) {
  try {
    const { profile, store, year, date } = await pickupContext();
    const body = await requestBody(request);
    if (body.store !== store) throw new ShopError('Deze bestelling hoort bij een andere winkel.', 403);
    const { kind, orderId, orderRevision } = (body.command || {}) as Record<string, unknown>;
    if (body.action !== 'command' || (kind !== 'collect' && kind !== 'reopen')) throw new ShopError('Alleen afhalen en terugzetten zijn hier mogelijk.', 403);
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
