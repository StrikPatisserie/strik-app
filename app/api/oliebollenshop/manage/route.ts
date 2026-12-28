import { sendEveningTest } from '../../../oliebollenshop/eveningSummary.server';
import { queueInvoiceCheck } from '../../../oliebollenshop/invoiceCheck.server';
import { saveCounts, type CountInput } from '../../../oliebollenshop/shopForecast';
import { editOrder, sendOrderChange } from '../../../oliebollenshop/edits.server';
import { getCurrentProfile } from '../../../lib/auth/session';
import { canManageShop, orderEntryStores, shopStores } from '../../../oliebollenshop/access';
import { applyCommand, pickupDateOf, PREVIOUS_EARLY_AFTERNOON_SLOTS, configurationProblems, normalizeConfig, normalizeInput, ShopError, SHOPS, validStore, validYear, yearNow, type Command } from '../../../oliebollenshop/model';
import { createOrder, errorResponse, inputFingerprint, json, mutateStore, readConfig, readStore, readStoreSnapshot, readBusinessTotals, requestBody, saveConfig, sendOrderConfirmation } from '../../../oliebollenshop/server';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export async function GET(request: Request) {
  try {
    const profile = await getCurrentProfile(), stores = shopStores(profile);
    if (!stores.length) throw new ShopError('Geen toegang tot de oliebollenbestellingen.', 403);
    const params = new URL(request.url).searchParams;
    const year = validYear(Number(params.get('year') || yearNow()));
    const allShops = params.get('winkel') === 'alle' && SHOPS.every(shop => stores.includes(shop.id));
    const manager = canManageShop(profile);
    if (params.has('telling')) {
      if (!manager) throw new ShopError('Alleen beheer kan de winkeltelling openen.',403);
      const store = validStore(params.get('winkel') ?? '');
      if (!stores.includes(store)) throw new ShopError('Geen toegang tot deze winkel.',403);
      const { readShopDelivery } = await import('../../../oliebollenshop/shopDelivery.server');
      return json({delivery: await readShopDelivery(year, params.get('telling') ?? '',store)});
    }
    const [config, states, businessByDate] = await Promise.all([
      readConfig(year),
      allShops ? readStoreSnapshot(year) : Promise.all(stores.map(s => readStore(year, s))),
      allShops && manager ? readBusinessTotals(year).catch(() => null) : undefined,
    ]);
    return json({ config, states, stores, entryStores: orderEntryStores(profile), manager, businessByDate });
  } catch (e) { return errorResponse(e); }
}
export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile(), stores = shopStores(profile);
    if (!profile || !stores.length) throw new ShopError('Geen toegang tot de oliebollenbestellingen.', 403);
    const body = await requestBody(request), year = validYear(Number(body.year));
    if (body.action === 'evening-test') {
      if (!canManageShop(profile)) throw new ShopError('Alleen beheer kan een proefmail sturen.', 403);
      if (year !== 2026) throw new ShopError('Ongeldig afhaaljaar.');
      const status = await sendEveningTest(String(body.pickupDate ?? ''), String(body.id ?? ''));
      if (status === 'failed') return json({ message: 'Proefmail niet bevestigd. Controleer dezelfde verzending opnieuw.' }, 502);
      if (status !== 'sent') return json({ message: 'Verzending onzeker. Controleer eerst de info-inbox.' }, 409);
      return json({ testSent: true, cronConfigured: Boolean(process.env.CRON_SECRET) });
    }
    const config = await readConfig(year), actor = profile.full_name || profile.email;
    if (body.action === 'config') {
      if (!canManageShop(profile)) throw new ShopError('Alleen beheer kan de shopinstellingen wijzigen.', 403);
      if (body.revision !== config.revision) throw new ShopError('De instellingen zijn intussen veranderd. Vernieuw eerst.', 409);
      const next = normalizeConfig(body.config, year);
      if (config.products.some(p => !next.products.some(n => n.id === p.id))) throw new ShopError('Zet een bestaand product uit in plaats van het te verwijderen.');
      await saveConfig(next, config.revision, profile.id); return json({ saved: true });
    }
    const store = validStore(String(body.store ?? ''));
    const allowedStores = body.action === 'order' ? orderEntryStores(profile) : stores;
    if (!allowedStores.includes(store)) throw new ShopError('Geen toegang tot deze winkel.', 403);
    if (body.action === 'telling') {
      if (!canManageShop(profile)) throw new ShopError('Alleen beheer kan een winkeltelling opslaan.',403);
      const date = String(body.date ?? '');
      const id = String(body.id ?? '');
      const { readShopDelivery } = await import('../../../oliebollenshop/shopDelivery.server');
      const delivery = await readShopDelivery(year, date, store);
      await mutateStore(year, store, profile.id, s => saveCounts(s, date, body.counts as CountInput,
        delivery, Number(body.revision), id, new Date().toISOString(), actor));
      return json({ saved:true });
    }
    if (body.action === 'edit') {
      const target = validStore(String(body.targetStore ?? store));
      if (target !== store && !canManageShop(profile)) throw new ShopError('Alleen management kan de afhaalwinkel wijzigen.', 403);
      if (!stores.includes(target)) throw new ShopError('Geen toegang tot deze afhaalwinkel.', 403);
      if (typeof body.notify !== 'boolean') throw new ShopError('Kies eerst of de klant een wijzigingsmail krijgt.');
      const job = await editOrder(config, store, target, String(body.orderId ?? ''), Number(body.orderRevision), body.order, body.notify, String(body.id ?? ''), profile.id, actor, Number(body.configRevision));
      let changeMailStatus = job.status;
      if (changeMailStatus !== 'none') try { changeMailStatus = await sendOrderChange(year, job.store, job.orderId, job.id); } catch { /* Saved consent is retried by the mail worker. */ }
      return json({ saved: true, changeMailStatus });
    }
    if (body.action === 'change-mail') return json({ saved: true, changeMailStatus: await sendOrderChange(year, store, String(body.orderId ?? ''), String(body.editId ?? '')) });
    if (body.action === 'order') {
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
    if (body.action === 'mail') { await sendOrderConfirmation(year, store, String(body.orderId ?? '')); return json({ saved: true }); }
    if (body.action !== 'command' || !body.command || typeof body.command !== 'object') throw new ShopError('Ongeldige actie.');
    const command = body.command as Command;
    if (command.kind === 'extra' && !canManageShop(profile)) throw new ShopError('Alleen beheer kan de extra winkelvoorraad wijzigen.', 403);
    const state = await mutateStore(year, store, profile.id, s => applyCommand(s, command, config, String(body.id ?? ''), new Date().toISOString(), actor));
    if (command.kind === 'collect') queueInvoiceCheck(state, command.orderId);
    return json({ state });
  } catch (e) { return errorResponse(e); }
}
