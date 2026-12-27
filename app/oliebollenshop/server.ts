import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID, createHash } from 'node:crypto';
import { createAdminClient } from '../lib/supabase/admin';
import { readOperational, saveOperational } from '../productie/operationalStore.server';
import { ProductionStoreError } from '../productie/documents.server';
import { addOrder, emptyConfig, emptyStore, SHOPS, ShopError, validStore, validYear, type Order, type OrderInput, type ShopConfig, type StoreState } from './model';
import { bookKey, emptyBook } from './business/rounds';
import { businessTotalsByDate } from './dayProduction';
import { orderMail } from './mail';
export function configKey(year: number) { return `oliebollen:config:${validYear(year)}`; }
export function storeKey(year: number, store: string) { return `oliebollen:orders:${validYear(year)}:${validStore(store)}`; }
export async function readConfig(year: number) { return readOperational<ShopConfig>(configKey(year), emptyConfig(year)); }
export async function readStore(year: number, store: string) { return readOperational<StoreState>(storeKey(year, store), emptyStore(year, store)); }
export async function readBusinessTotals(year: number) {
  const book = await readOperational(bookKey(year), emptyBook());
  return businessTotalsByDate(book.rounds);
}
// A single database snapshot also sees moves between stores atomically.
export async function readStoreSnapshot(year: number): Promise<StoreState[]> {
  const keys = SHOPS.map(shop => storeKey(year, shop.id));
  const { data, error } = await createAdminClient().from('app_settings').select('key,value').in('key', keys);
  if (error || !data) throw new ShopError('De winkelbestellingen konden niet worden opgehaald.', 503);
  return SHOPS.map((shop, i) => {
    const row = data.find(item => item.key === keys[i]);
    if (!row) return emptyStore(year, shop.id);
    const state = row.value as unknown as StoreState;
    if (state?.store !== shop.id || state.year !== year || !Array.isArray(state.orders)) throw new ShopError('Het winkeloverzicht is onvolledig.', 503);
    return state;
  });
}
export async function mutateStore(year: number, store: string, actor: string | null, change: (state: StoreState) => StoreState) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const before = await readStore(year, store), after = change(before);
    if (after === before) return before;
    try { await saveOperational(storeKey(year, store), before.revision, after, actor); return after; }
    catch (e) { if (!(e instanceof ProductionStoreError) || e.status !== 409) throw e; }
  }
  throw new ShopError('Het is druk in deze lijst. Probeer opnieuw; de bestelling wordt niet dubbel verwerkt.', 409);
}
export async function saveConfig(config: ShopConfig, previous: number, actor: string) {
  await saveOperational(configKey(config.year), previous, { ...config, revision: previous + 1 }, actor);
}
export async function createOrder(config: ShopConfig, store: string, input: OrderInput, id: string, source: Order['source'], actorId: string | null, actor: string, pickupCommitmentVersion?: string) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new ShopError('Open de bestelling opnieuw.');
  const fingerprint = inputFingerprint(input, store, config.year);
  const at = new Date().toISOString();
  const meta = { id, fingerprint, mailId: randomUUID(), source, actor, at, ...(pickupCommitmentVersion ? { pickupCommitment: { version: pickupCommitmentVersion, acceptedAt: at } } : {}) };
  const state = await mutateStore(config.year, store, actorId, s => addOrder(s, input, config, meta));
  return state.orders.find(o => o.id === id)!;
}
export function inputFingerprint(input: OrderInput, store: string, year: number) {
  const { pickupDate, ...legacyInput } = input;
  const datedInput = pickupDate && pickupDate !== `${year}-12-31` ? { ...legacyInput, pickupDate } : legacyInput;
  return createHash('sha256').update(JSON.stringify({ ...datedInput, quantities: Object.entries(input.quantities).sort(), store, year })).digest('hex');
}
export const mailConfigured = () => Boolean((process.env.WORDPRESS_MEDIA_USERNAME || process.env.WORDPRESS_USERNAME) && (process.env.WORDPRESS_MEDIA_APPLICATION_PASSWORD || process.env.WORDPRESS_APPLICATION_PASSWORD));
export async function sendOrderConfirmation(year: number, store: string, id: string) {
  const state = await readStore(year, store), order = state.orders.find(o => o.id === id);
  if (!order || order.movedTo || order.lastEditId || order.status !== 'open' || !order.email || ['sent', 'none', 'uncertain'].includes(order.mailStatus)) return order?.mailStatus ?? 'none';
  const status = await sendShopMail(order.mailId, order.email, orderMail(order, state));
  await mutateStore(year, store, null, before => {
    const current = before.orders.find(o => o.id === id);
    if (!current || current.mailStatus === 'sent' || current.mailStatus === 'uncertain') return before;
    return { ...before, revision: before.revision + 1, orders: before.orders.map(o => o.id === id ? { ...o, mailStatus: status } : o) };
  });
  return status;
}
export type ShopMail = { subject: string; html: string; oliebollenPdf?: string; verdeelvellenPdf?: string };
export async function sendShopMail(id: string, email: string, content: ShopMail, template: 'CUSTOMER_REMINDER' | 'INTERNAL_CONFIRMATION' = 'CUSTOMER_REMINDER') {
  let status: 'sent' | 'failed' | 'uncertain' = 'failed';
  try {
    if (!mailConfigured()) throw new Error('Mail niet ingesteld.');
    const username = process.env.WORDPRESS_MEDIA_USERNAME || process.env.WORDPRESS_USERNAME;
    const password = process.env.WORDPRESS_MEDIA_APPLICATION_PASSWORD || process.env.WORDPRESS_APPLICATION_PASSWORD;
    // The existing relay has a durable deduplication receipt per UUID, including
    // concurrent retries. Keep both UUID and message snapshot stable.
    const response = await fetch('https://strik-patisserie.nl/wp-json/strik/v1/wedding-appointments/mail', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15000),
      headers: { 'Content-Type': 'application/json', Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}` },
      body: JSON.stringify({ id, template, email, subject: content.subject, html: content.html,
        oliebollenPdf: content.oliebollenPdf, verdeelvellenPdf: content.verdeelvellenPdf }),
    });
    const data = await response.json();
    if (response.ok && data.sent === true) {
      const missing = (content.oliebollenPdf && !data.cratePdf) || (content.verdeelvellenPdf && !data.verdeelvellenPdf);
      status = missing ? 'uncertain' : 'sent';
    } else if (response.status === 409 && ['wedding_mail_uncertain', 'wedding_mail_changed'].includes(data.code)) {
      status = 'uncertain';
    }
  } catch { status = 'failed'; }
  return status;
}
export async function rateLimit(request: Request) {
  const salt = process.env.LETTERSHOP_RATE_SALT;
  if (!salt) throw new ShopError('Bestellen is tijdelijk niet beschikbaar.', 503);
  const ip = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
  const clientHash = createHash('sha256').update(`${salt}:oliebollen:${ip}`).digest('hex');
  const { data, error } = await (createAdminClient() as unknown as SupabaseClient).rpc('lettershop_consume_rate_limit', { p_client_hash: clientHash });
  if (error) throw new ShopError('Bestellen is tijdelijk niet beschikbaar.', 503);
  if (!data) throw new ShopError('Er zijn te veel verzendpogingen gedaan. Probeer later opnieuw.', 429);
}
export const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
export function errorResponse(e: unknown) {
  return json({ message: e instanceof ShopError || e instanceof ProductionStoreError ? e.message : 'Het opslaan is niet bevestigd. Probeer opnieuw.' }, e instanceof ShopError || e instanceof ProductionStoreError ? e.status : 503);
}
export async function requestBody(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin || !request.headers.get('content-type')?.startsWith('application/json')) throw new ShopError('Open de pagina opnieuw.', 403);
  const raw = await request.text();
  if (raw.length > 20000) throw new ShopError('De invoer is te groot.', 413);
  try { const body = JSON.parse(raw); if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error(); return body as Record<string, unknown>; }
  catch { throw new ShopError('Controleer de invoer.'); }
}
