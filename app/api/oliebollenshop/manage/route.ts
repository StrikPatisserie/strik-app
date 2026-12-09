import { getCurrentProfile } from '../../../lib/auth/session';
import { canManageShop, shopStores } from '../../../oliebollenshop/access';
import { applyCommand, configurationProblems, normalizeConfig, normalizeInput, ShopError, validStore, validYear, yearNow, type Command } from '../../../oliebollenshop/model';
import { createOrder, errorResponse, json, mutateStore, readConfig, readStore, requestBody, saveConfig, sendOrderConfirmation } from '../../../oliebollenshop/server';
export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export async function GET(request: Request) {
  try {
    const profile = await getCurrentProfile(), stores = shopStores(profile);
    if (!stores.length) throw new ShopError('Geen toegang tot de oliebollenbestellingen.', 403);
    const year = validYear(Number(new URL(request.url).searchParams.get('year') || yearNow()));
    const [config, states] = await Promise.all([readConfig(year), Promise.all(stores.map(s => readStore(year, s)))]);
    return json({ config, states, stores, manager: canManageShop(profile) });
  } catch (e) { return errorResponse(e); }
}
export async function POST(request: Request) {
  try {
    const profile = await getCurrentProfile(), stores = shopStores(profile);
    if (!profile || !stores.length) throw new ShopError('Geen toegang tot de oliebollenbestellingen.', 403);
    const body = await requestBody(request), year = validYear(Number(body.year));
    const config = await readConfig(year), actor = profile.full_name || profile.email;
    if (body.action === 'config') {
      if (!canManageShop(profile)) throw new ShopError('Alleen beheer kan de shopinstellingen wijzigen.', 403);
      if (body.revision !== config.revision) throw new ShopError('De instellingen zijn intussen veranderd. Vernieuw eerst.', 409);
      const next = normalizeConfig(body.config, year);
      if (config.products.some(p => !next.products.some(n => n.id === p.id))) throw new ShopError('Zet een bestaand product uit in plaats van het te verwijderen.');
      await saveConfig(next, config.revision, profile.id); return json({ saved: true });
    }
    const store = validStore(String(body.store ?? ''));
    if (!stores.includes(store)) throw new ShopError('Geen toegang tot deze winkel.', 403);
    if (body.action === 'order') {
      if (configurationProblems(config).length) throw new ShopError('Vul eerst de producten, prijzen en afhaalgegevens in.');
      const input = normalizeInput(body.order, config, false);
      const order = await createOrder(config, store, input, String(body.id ?? ''), 'winkel', profile.id, actor);
      if (order.email) try { await sendOrderConfirmation(year, store, order.id); } catch { /* Visible for staff to retry. */ }
      return json({ number: order.number });
    }
    if (body.action === 'mail') { await sendOrderConfirmation(year, store, String(body.orderId ?? '')); return json({ saved: true }); }
    if (body.action !== 'command' || !body.command || typeof body.command !== 'object') throw new ShopError('Ongeldige actie.');
    const command = body.command as Command;
    const state = await mutateStore(year, store, profile.id, s => applyCommand(s, command, config, String(body.id ?? ''), new Date().toISOString(), actor));
    return json({ state });
  } catch (e) { return errorResponse(e); }
}
