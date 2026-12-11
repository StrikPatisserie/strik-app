import 'server-only';
import { randomUUID } from 'node:crypto';
import { ProductionStoreError } from '../productie/documents.server';
import { readOperational, saveOperational } from '../productie/operationalStore.server';
import { bookKey, emptyBook } from './business/rounds';
import { eveningMail, eveningPickupDate } from './eveningSummary';
import { readConfig, readStoreSnapshot, sendShopMail } from './server';

type SummaryJob = { id: string; revision: number; subject: string; html: string; status: 'pending' | 'sent' | 'failed' | 'uncertain' };

export async function sendEveningSummary(now = new Date()) {
  const date = eveningPickupDate(now);
  if (!date) return 'skipped';
  const key = 'oliebollen:avondoverzicht:' + date;
  let job = await readOperational<SummaryJob | null>(key, null);
  if (!job) {
    const year = Number(date.slice(0, 4));
    const [states, config, business] = await Promise.all([readStoreSnapshot(year), readConfig(year), readOperational(bookKey(year), emptyBook())]);
    const snapshot: SummaryJob = { id: randomUUID(), revision: 1, status: 'pending', ...eveningMail(states, config.products, date, now, business.rounds) };
    try { await saveOperational(key, 0, snapshot, null); job = snapshot; }
    catch (error) {
      if (!(error instanceof ProductionStoreError) || error.status !== 409) throw error;
      job = await readOperational<SummaryJob | null>(key, null);
      if (!job) throw error;
    }
  }
  if (job.status === 'sent' || job.status === 'uncertain') return job.status;
  // The relay deduplicates concurrent and retried requests with this saved UUID.
  const status = await sendShopMail(job.id, 'info@strik-patisserie.nl', { subject: job.subject, html: job.html }, 'INTERNAL_CONFIRMATION');
  for (let attempt = 0; attempt < 4; attempt++) {
    if (job.status === status || job.status === 'sent' || (job.status === 'uncertain' && status !== 'sent')) return job.status;
    try { await saveOperational(key, job.revision, { ...job, revision: job.revision + 1, status }, null); return status; }
    catch (error) {
      if (!(error instanceof ProductionStoreError) || error.status !== 409) throw error;
      job = await readOperational<SummaryJob | null>(key, null);
      if (!job) throw error;
    }
  }
  throw new Error('Verzendstatus kon niet worden vastgelegd.');
}
