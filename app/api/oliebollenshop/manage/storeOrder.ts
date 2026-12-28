import type { UserProfile } from '../../../lib/supabase/types';
import { configurationProblems, normalizeInput, pickupDateOf, PREVIOUS_EARLY_AFTERNOON_SLOTS, ShopError, type ShopConfig } from '../../../oliebollenshop/model';
import { createOrder, inputFingerprint, json, readStore, sendOrderConfirmation } from '../../../oliebollenshop/server';

// Both desks check their own access before accepting an order for the selected pickup shop.
export async function registerStoreOrder(config: ShopConfig, store: string, body: Record<string, unknown>, profile: UserProfile) {
  const { year } = config;
  const actor = profile.full_name || profile.email;
  const id = String(body.id ?? '');
  const existing = (await readStore(year, store)).orders.find(o => o.requestKey === id);
  const snapshot = existing ? { ...config, products: config.products.map(p => {
    const line = existing.lines.find(l => l.productId === p.id);
    return line ? { ...p, active: true, priceCents: line.priceCents } : p;
  }) } : config;
  if (!existing) {
    if (configurationProblems(config).length) throw new ShopError('Vul eerst de producten, prijzen en afhaalgegevens in.');
    if (body.configRevision !== undefined && body.configRevision !== config.revision) throw new ShopError('De prijzen zijn intussen veranderd. Vernieuw de pagina en controleer de bestelling.', 409);
  }
  const input = normalizeInput(body.order, snapshot, false, existing ? PREVIOUS_EARLY_AFTERNOON_SLOTS : []);
  if (body.payByInvoice !== undefined && typeof body.payByInvoice !== 'boolean') throw new ShopError('Kies een geldige betaalwijze.');
  if (body.payByInvoice === true) input.payByInvoice = true;
  if (existing && existing.fingerprint !== inputFingerprint(input, store, year)) throw new ShopError('Deze verzendpoging hoort bij andere gegevens.', 409);
  const order = existing || await createOrder(config, store, input, id, 'winkel', profile.id, actor);
  let mailStatus: string = order.mailStatus;
  if (order.email) try { mailStatus = await sendOrderConfirmation(year, store, order.id); } catch { /* Visible for staff to retry. */ }
  return json({ number: order.number, totalCents: order.totalCents, payByInvoice: !!order.payByInvoice, lines: order.lines, slot: order.slot, pickupDate: pickupDateOf(order, year), mailStatus });
}
