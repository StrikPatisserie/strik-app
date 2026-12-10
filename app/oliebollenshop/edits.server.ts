import 'server-only';
import { createHash } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '../lib/supabase/admin';
import { readOperational, saveOperational } from '../productie/operationalStore.server';
import { ProductionStoreError } from '../productie/documents.server';
import { mutateStore, readStore, sendShopMail, storeKey } from './server';
import { editedStates } from './edits';
import { changeMail } from './mail';
import { SHOPS, ShopError, validYear, type Order, type ShopConfig } from './model';

type EditJob = { revision: number; id: string; fingerprint: string; store: string; orderId: string; detailsVersion: number; email: string; subject: string; html: string; status: 'none' | 'pending' | 'sent' | 'failed' | 'uncertain'; };
function editKey(year: number, id: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new ShopError('Open de wijziging opnieuw.');
  return `oliebollen:edit:${validYear(year)}:${id}`;
}
export async function editOrder(config: ShopConfig, sourceStore: string, targetStore: string, orderId: string, orderRevision: number, raw: unknown, notify: boolean, id: string, actorId: string, actor: string, configRevision?: number) {
  const key = editKey(config.year, id);
  const fingerprint = createHash('sha256').update(JSON.stringify({ sourceStore, targetStore, orderId, orderRevision, raw, notify })).digest('hex');
  for (let attempt = 0; attempt < 6; attempt++) {
    const saved = await readOperational<EditJob | null>(key, null);
    if (saved) {
      if (saved.fingerprint !== fingerprint) throw new ShopError('Deze verzendpoging hoort bij een andere wijziging.', 409);
      return saved;
    }
    if (configRevision !== undefined && configRevision !== config.revision) throw new ShopError('De prijzen zijn intussen veranderd. Open de wijziging opnieuw.', 409);
    const source = await readStore(config.year, sourceStore);
    const target = targetStore === sourceStore ? source : await readStore(config.year, targetStore);
    const next = editedStates(source, target, orderId, orderRevision, raw, notify, config, id, new Date().toISOString(), actor);
    const job: EditJob = { revision: 1, id, fingerprint, store: targetStore, orderId, detailsVersion: next.order.detailsVersion!, email: notify ? next.order.email : '', ...changeMail(next.order, { year: config.year, store: targetStore }), status: notify ? 'pending' : 'none' };
    const documents = [
      { key: storeKey(config.year, sourceStore), expected: source.revision, value: next.source },
      ...(next.target ? [{ key: storeKey(config.year, targetStore), expected: target.revision, value: next.target }] : []),
      { key, expected: 0, value: job },
    ];
    const { error } = await (createAdminClient() as unknown as SupabaseClient).rpc('oliebollen_save_edit', { p_documents: documents, p_actor: actorId });
    if (!error) return job;
    if (!['40001', '23505'].includes(error.code)) throw new ShopError('Opslaan is niet bevestigd. Probeer dezelfde wijziging opnieuw.', 503);
  }
  throw new ShopError('De lijst is intussen veranderd. Probeer opnieuw.', 409);
}
export async function sendOrderChange(year: number, store: string, orderId: string, id: string) {
  const key = editKey(year, id);
  let job = await readOperational<EditJob | null>(key, null);
  if (!job || job.store !== store || job.orderId !== orderId) throw new ShopError('Wijzigingsmail niet gevonden.', 404);
  const current = (await readStore(year, store)).orders.find(o => o.id === orderId && !o.movedTo);
  if (!current || current.status !== 'open' || current.lastEditId !== id) return 'none';
  if (job.status === 'none') return 'none';
  if (!['sent', 'uncertain'].includes(job.status)) {
    const status = await sendShopMail(job.id, job.email, { subject: job.subject, html: job.html });
    for (let attempt = 0; attempt < 6; attempt++) {
      const before = await readOperational<EditJob | null>(key, null);
      if (!before) throw new ShopError('Wijzigingsmail niet gevonden.', 503);
      if (before.status === 'sent' || (before.status === 'uncertain' && status !== 'sent')) { job = before; break; }
      const next = { ...before, revision: before.revision + 1, status };
      try { await saveOperational(key, before.revision, next, null); job = next; break; }
      catch (e) { if (!(e instanceof ProductionStoreError) || e.status !== 409 || attempt === 5) throw e; }
    }
  }
  const status = job.status;
  await mutateStore(year, store, null, before => {
    const order = before.orders.find(o => o.id === orderId && !o.movedTo);
    if (!order || order.lastEditId !== id || order.changeMailStatus === status) return before;
    return { ...before, revision: before.revision + 1, orders: before.orders.map(o => o.id === orderId ? { ...o, changeMailStatus: status as Order['changeMailStatus'] } : o) };
  });
  return status;
}
export async function retryOrderChanges(year: number) {
  const started = Date.now();
  return Promise.all(SHOPS.map(async shop => {
    const state = await readStore(year, shop.id);
    let sent = 0;
    for (const order of state.orders.filter(o => !o.movedTo && o.status === 'open' && o.lastEditId && ['pending', 'failed'].includes(o.changeMailStatus || '')).slice(0, 20)) {
      if (Date.now() - started > 200000) break;
      if (await sendOrderChange(year, shop.id, order.id, order.lastEditId!) === 'sent') sent++;
    }
    return { store: shop.id, sent };
  }));
}
