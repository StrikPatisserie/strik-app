import 'server-only';
import { randomUUID } from 'node:crypto';
import { readOperational, saveOperational } from '../productie/operationalStore.server';
import { ProductionStoreError } from '../productie/documents.server';
import { mailConfigured, mutateStore, readStore, sendShopMail } from './server';
import { reminderMail } from './mail';
import { SHOPS, ShopError, validStore, validYear, type Order } from './model';
import { reminderIsDue, reminderWindow, type ReminderKind } from './reminders';

type Job = { detailsVersion: number; revision: number; id: string; email: string; subject: string; html: string; status: 'pending' | 'sent' | 'failed' | 'uncertain'; attempts: number; sentAt: string | null; lastAttemptAt: string | null };
type Result = Job['status'] | 'skipped';
const finished = (status: Job['status']) => status === 'sent' || status === 'uncertain';
function jobKey(year: number, store: string, id: string, version: number, kind: ReminderKind) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new ShopError('Ongeldige bestelling.');
  return `oliebollen:reminder:${validYear(year)}:${validStore(store)}:${id}:v${version}${kind === 'evening' ? ':evening' : ''}`;
}
async function mutateJob(key: string, change: (before: Job | null) => Job): Promise<Job> {
  for (let attempt = 0; attempt < 6; attempt++) {
    const before = await readOperational<Job | null>(key, null), next = change(before);
    if (before === next) return next;
    try { await saveOperational(key, before?.revision || 0, next, null); return next; }
    catch (e) { if (!(e instanceof ProductionStoreError) || e.status !== 409) throw e; }
  }
  throw new ShopError('Herinneringsmail wordt al verwerkt. Probeer later opnieuw.', 409);
}
async function recordResult(year: number, store: string, id: string, job: Job, kind: ReminderKind) {
  const { status, sentAt, attempts } = job;
  if (status === 'pending') return;
  await mutateStore(year, store, null, before => {
    const order = before.orders.find(o => o.id === id);
    if (!order || (order.detailsVersion || 0) !== job.detailsVersion || order.movedTo) return before;
    const previous = kind === 'day' ? order.reminderStatus : order.eveningReminder?.status;
    if (previous === 'sent' || (previous === 'uncertain' && status !== 'sent')) return before;
    const patch: Partial<Order> = kind === 'evening' ? { eveningReminder: { status, sentAt, attempts } }
      : { reminderStatus: status, reminderSentAt: sentAt, reminderAttempts: attempts };
    return { ...before, revision: before.revision + 1, orders: before.orders.map(o => o.id === id ? { ...o, ...patch } : o) };
  });
}
export async function sendOrderReminder(year: number, store: string, id: string, now = new Date()): Promise<Result> {
  const run = reminderWindow(now);
  if (!run || run.year !== year) return 'skipped';
  const { kind } = run;
  const state = await readStore(year, store), order = state.orders.find(o => o.id === id);
  if (!order || !reminderIsDue(order, year, now, kind)) return 'skipped';
  const key = jobKey(year, store, id, order.detailsVersion || 0, kind), at = now.toISOString();
  // Persist the UUID, recipient and exact message before contacting the relay.
  // A retry after a timeout, deployment or lost receipt reuses this snapshot.
  const job = await mutateJob(key, before => {
    if (before && finished(before.status)) return before;
    return before ? { ...before, revision: before.revision + 1, attempts: before.attempts + 1, lastAttemptAt: at } : { detailsVersion: order.detailsVersion || 0, revision: 1, id: randomUUID(), email: order.email, ...reminderMail(order, state, kind), status: 'pending', attempts: 1, sentAt: null, lastAttemptAt: at };
  });
  if (finished(job.status)) { await recordResult(year, store, id, job, kind); return job.status; }
  // A cancellation may have arrived while preparing the durable mail job.
  const current = (await readStore(year, store)).orders.find(o => o.id === id);
  if (!current || !reminderIsDue(current, year, now, kind) || (current.detailsVersion || 0) !== job.detailsVersion) return 'skipped';
  const status = await sendShopMail(job.id, job.email, { subject: job.subject, html: job.html });
  const saved = await mutateJob(key, before => {
    if (!before) throw new ShopError('Herinneringsmail niet gevonden.', 503);
    if (before.status === 'sent' || (before.status === 'uncertain' && status !== 'sent')) return before;
    return { ...before, revision: before.revision + 1, status, sentAt: status === 'sent' ? at : null };
  });
  await recordResult(year, store, id, saved, kind);
  return saved.status;
}
export async function runOrderReminders(now = new Date()) {
  const run = reminderWindow(now);
  if (!run) return { skipped: 'Buiten de verzendtijd van de afhaalherinneringen.' };
  const { year, kind } = run;
  const attempts = (order: Order) => (kind === 'day' ? order.reminderAttempts : order.eveningReminder?.attempts) ?? 0;
  if (!mailConfigured()) throw new ShopError('Herinneringsmail is niet ingesteld.', 503);
  const started = Date.now();
  const results = await Promise.all(SHOPS.map(async shop => {
    let state;
    try { state = await readStore(year, shop.id); }
    catch { return { store: shop.id, sent: 0, failed: 1, uncertain: 0, skipped: 0, remaining: 0, unavailable: true }; }
    const due = state.orders.filter(o => reminderIsDue(o, year, now, kind)).sort((a, b) => attempts(a) - attempts(b) || a.createdAt.localeCompare(b.createdAt));
    const counts = { store: shop.id, sent: 0, failed: 0, uncertain: 0, skipped: 0, remaining: due.length };
    // One worker per store avoids competing updates to the same order list.
    for (const order of due.slice(0, 200)) {
      if (Date.now() - started > 230000) break;
      try { const result = await sendOrderReminder(year, shop.id, order.id, now); if (result !== 'pending') counts[result]++; }
      catch { counts.failed++; }
      counts.remaining--;
    }
    return counts;
  }));
  return { year, kind, results };
}
