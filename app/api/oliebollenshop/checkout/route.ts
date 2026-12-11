import { beforePickupCutoff, pickupDateOf, PREVIOUS_EARLY_AFTERNOON_SLOTS, normalizeInput, PICKUP_COMMITMENT_VERSION, ShopError, takingOrders, validStore, yearNow } from '../../../oliebollenshop/model';
import { createOrder, errorResponse, inputFingerprint, json, mailConfigured, rateLimit, readConfig, readStore, requestBody, sendOrderConfirmation } from '../../../oliebollenshop/server';
export const runtime = 'nodejs';
export async function POST(request: Request) {
  try {
    const body = await requestBody(request);
    if (body.website) throw new ShopError('Bestelling kon niet worden verwerkt.');
    const config = await readConfig(yearNow());
    const store = validStore(String(body.store ?? ''));
    const id = String(body.id ?? '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new ShopError('Open de bestelling opnieuw.');
    // A lost response must be recoverable even after the deadline or a price
    // change. The secret request UUID plus identical payload retrieves only its
    // receipt, never another customer's details.
    const existing = (await readStore(config.year, store)).orders.find(o => o.requestKey === id);
    if (existing) {
      const historical = { ...config, products: config.products.map(p => {
        const line = existing.lines.find(l => l.productId === p.id);
        return line ? { ...p, active: true, priceCents: line.priceCents } : p;
      }) };
      const input = normalizeInput(body.order, historical, true, PREVIOUS_EARLY_AFTERNOON_SLOTS);
      if (existing.fingerprint !== inputFingerprint(input, store, config.year)) throw new ShopError('Deze verzendpoging hoort bij andere gegevens.', 409);
      let mailStatus: string = existing.mailStatus;
      try { mailStatus = await sendOrderConfirmation(config.year, store, existing.id); } catch { /* Receipt is still recoverable. */ }
      return json({ number: existing.number, totalCents: existing.totalCents, slot: existing.slot, pickupDate: pickupDateOf(existing, config.year), mailStatus });
    }
    if (body.pickupCommitmentVersion !== PICKUP_COMMITMENT_VERSION) throw new ShopError('Controleer je bestelling en bevestig dat je deze ophaalt en betaalt. Zie je geen controlevenster? Vernieuw dan de pagina.');
    if (!takingOrders(config)) throw new ShopError('De oliebollenshop neemt nu geen bestellingen aan.', 409);
    if (body.configRevision !== config.revision) throw new ShopError('De bestelgegevens zijn veranderd. Vernieuw de pagina en controleer je bestelling.', 409);
    if (!mailConfigured()) throw new ShopError('Bestellen is tijdelijk niet beschikbaar.', 503);
    const input = normalizeInput(body.order, config, true);
    if (!beforePickupCutoff(pickupDateOf(input, config.year))) throw new ShopError('Voor deze afhaaldag is bestellen gesloten. Kies een latere dag.', 409);
    await rateLimit(request);
    const order = await createOrder(config, store, input, String(body.id ?? ''), 'online', null, 'Online bestelling', PICKUP_COMMITMENT_VERSION);
    let mailStatus: string = order.mailStatus;
    try { mailStatus = await sendOrderConfirmation(config.year, store, order.id); } catch { /* Saved order remains valid; staff can retry the stable mail job. */ }
    return json({ number: order.number, totalCents: order.totalCents, slot: order.slot, pickupDate: pickupDateOf(order, config.year), mailStatus });
  } catch (e) { return errorResponse(e); }
}
