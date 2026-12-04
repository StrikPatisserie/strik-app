import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createAdminClient } from '../../lib/supabase/admin';
import type { UserProfile } from '../../lib/supabase/types';
import { allowedStores } from './access';
import { normalizeOrder, OrderError, type Order } from './model';
export const ordersDb = () => createAdminClient() as unknown as SupabaseClient;
export async function readOrders(profile: UserProfile, year: number) {
  if (!Number.isInteger(year) || year < 2000 || year > 2099) throw new OrderError('Kies een geldig seizoenjaar.');
  const db = ordersDb(), orders: Order[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db.from('christmas_store_orders').select('*').eq('season', year).neq('state', 'deleted').in('store', allowedStores(profile)).order('fulfilment_date').order('id').range(offset, offset + 499);
    if (error) throw new OrderError('De kerstbestellijst kan tijdelijk niet worden geladen. Probeer opnieuw.', 503);
    orders.push(...data as Order[]);
    if (data.length < 500) break;
  }
  for (let offset = 0; offset < orders.length; offset += 100) {
    const chunk = orders.slice(offset, offset + 100);
    const { data, error } = await db.from('christmas_store_mail').select('order_id,revision,status,sent_at,last_error').in('order_id', chunk.map(o => o.id));
    if (error) throw new OrderError('De mailstatus kon niet worden geladen. Probeer opnieuw.', 503);
    for (const o of chunk) o.mail = data.find(m => m.order_id === o.id && m.revision === o.mail_revision) || null;
  }
  return orders;
}
export async function saveOrder(profile: UserProfile, body: Record<string, unknown>) {
  const id = body.id, revision = body.revision, action = body.action;
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || !Number.isSafeInteger(revision) || Number(revision) < 0 || !['save', 'collect', 'reopen', 'cancel', 'delete'].includes(String(action))) throw new OrderError('Open de bestelling opnieuw.');
  const db = ordersDb(), permitted = allowedStores(profile);
  const { data: before, error: readError } = await db.from('christmas_store_orders').select('store,order_number').eq('id', id).maybeSingle();
  if (readError) throw new OrderError('De bestelling kan niet worden gecontroleerd. Probeer opnieuw.', 503);
  if (before && !permitted.includes(before.store)) throw new OrderError('Geen toegang tot deze winkel.', 403);
  if (action === 'delete' && (!before || body.confirmOrderNumber !== before.order_number)) throw new OrderError('Bevestig eerst welke bestelling je wilt verwijderen.');
  const input = action === 'save' ? normalizeOrder(body.data) : null;
  if (input && !permitted.includes(input.store)) throw new OrderError('Geen toegang tot deze winkel.', 403);
  const actor = `${profile.full_name || profile.email}${input ? ` (${input.enteredBy})` : ''}`;
  const { data, error } = await db.rpc('save_christmas_store_order', { p_id: id, p_revision: revision, p_action: action, p_data: action === 'delete' ? { confirmOrderNumber: body.confirmOrderNumber } : input, p_actor: actor });
  if (error) {
    if (error.code === '23505') throw new OrderError('Dit bestelnummer bestaat al bij deze winkel in dit jaar. Zoek de bestaande bestelling op.', 409);
    if (error.message.includes('CONFLICT')) throw new OrderError('Deze bestelling is intussen gewijzigd. Vernieuw de lijst en controleer de gegevens.', 409);
    if (error.message.includes('MAILING')) throw new OrderError('De herinnering wordt nu verzonden. Probeer de wijziging over een minuut opnieuw.', 409);
    if (error.message.includes('CANCELLED')) throw new OrderError('Zet deze bestelling eerst weer open.', 409);
    if (error.message.includes('DELETED')) throw new OrderError('Deze bestelling is verwijderd. Vernieuw de lijst.', 409);
    if (error.message.includes('CONFIRM_DELETE')) throw new OrderError('Bevestig eerst welke bestelling je wilt verwijderen.');
    if (error.message.includes('NOT_FOUND')) throw new OrderError('Bestelling niet gevonden.', 404);
    throw new OrderError('Opslaan is niet bevestigd. Probeer opnieuw; de bestelling wordt niet dubbel aangemaakt.', 503);
  }
  return data as Order;
}
