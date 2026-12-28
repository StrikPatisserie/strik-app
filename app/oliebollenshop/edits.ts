import { pickupDateOf, normalizeInput, pricedLines, SLOTS, ShopError, type Order, type OrderInput, type ShopConfig, type StoreState } from './model';

export function orderInput(order: Order): OrderInput {
  return { pickupDate: order.pickupDate, name: order.name, phone: order.phone, email: order.email, slot: order.slot, quantities: Object.fromEntries(order.lines.filter(l => l.paidQuantity > 0).map(l => [l.productId, l.paidQuantity])), bonusProductId: order.lines.find(l => l.freeQuantity > 0)?.productId || 'naturel' };
}
// Existing products retain the price agreed when the customer ordered.
export function editConfig(order: Order, config: ShopConfig): ShopConfig {
  const products = config.products.map(p => {
    const line = order.lines.find(l => l.productId === p.id);
    return line ? { ...p, active: true, priceCents: line.priceCents } : p;
  });
  for (const l of order.lines) if (!products.some(p => p.id === l.productId)) products.push({ id: l.productId, name: l.name, priceCents: l.priceCents, active: true });
  return { ...config, products };
}
export function editedStates(source: StoreState, target: StoreState, orderId: string, revision: number, raw: unknown, notify: boolean, config: ShopConfig, actionId: string, at: string, actor: string) {
  const before = source.orders.find(o => o.id === orderId && !o.movedTo);
  if (!before) throw new ShopError('Bestelling niet gevonden. Vernieuw de lijst.', 404);
  if (before.status !== 'open') throw new ShopError('Alleen open bestellingen kunnen worden gewijzigd. Zet een verkeerd afgevinkte bestelling eerst terug.');
  if (before.revision !== revision) throw new ShopError('Deze bestelling is intussen gewijzigd. Vernieuw en controleer de gegevens.', 409);
  if (!raw || typeof raw !== 'object') throw new ShopError('Controleer de bestelling.');
  const draft = { pickupDate: before.pickupDate, ...raw };
  const sameDay = pickupDateOf(draft, config.year) === pickupDateOf(before, config.year);
  const input = normalizeInput(draft, editConfig(before, config), before.source === 'online', sameDay ? [before.slot] : []);
  if (notify && !input.email) throw new ShopError('Vul een e-mailadres in om een wijzigingsmail te sturen.');
  const moved = target.store !== source.store;
  const comparable = (value: OrderInput) => JSON.stringify([value.name, value.phone, value.email, pickupDateOf(value, config.year), value.slot, value.bonusProductId, Object.entries(value.quantities).sort()]);
  if (!moved && comparable(orderInput(before)) === comparable(input)) throw new ShopError('Er zijn geen wijzigingen om op te slaan.');
  const lines = pricedLines(input, editConfig(before, config));
  const order: Order = { ...before, pickupDate: input.pickupDate, name: input.name, phone: input.phone, email: input.email, slot: input.slot, pickupHours: SLOTS.find(s => s.id === input.slot)!.label, lines, totalCents: lines.reduce((n, l) => n + l.paidQuantity * l.priceCents, 0), revision: before.revision + 1, updatedAt: at, detailsVersion: (before.detailsVersion || 0) + 1, lastEditId: actionId, changeMailStatus: notify ? 'pending' : 'none', mailStatus: before.mailStatus === 'sent' ? 'sent' : 'none' };
  delete order.movedTo;
  delete order.reminderStatus; delete order.reminderSentAt; delete order.reminderAttempts;
  if (!sameDay || before.email !== order.email) delete order.eveningReminder;
  const event = { id: actionId, at, actor, kind: 'edit', description: `${order.number} · gewijzigd${moved ? ` · ${source.store} → ${target.store}` : ''}${notify ? ' · klantmail gevraagd' : ' · zonder klantmail'}` };
  const updated = (state: StoreState, orders: Order[]): StoreState => ({ ...state, revision: state.revision + 1, orders, actions: [...state.actions, actionId], events: [...state.events, event] });
  if (!moved) return { order, source: updated(source, source.orders.map(o => o.id === order.id ? order : o)), target: null };
  if (target.orders.some(o => o.id === order.id && !o.movedTo)) throw new ShopError('Deze bestelling staat al bij de andere winkel.', 409);
  // Keep the original request receipt, so retrying checkout cannot create a duplicate.
  const tombstone: Order = { ...before, status: 'cancelled', movedTo: target.store, revision: order.revision, updatedAt: at };
  return { order, source: updated(source, source.orders.map(o => o.id === order.id ? tombstone : o)), target: updated(target, [...target.orders.filter(o => o.id !== order.id), order]) };
}
