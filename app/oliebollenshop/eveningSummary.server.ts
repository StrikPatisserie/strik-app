import 'server-only';
import { createCratePdf } from './cratePdf.server';
import { createDistributionPdf } from './distributionPdf.server';
import { randomUUID } from 'node:crypto';
import { ProductionStoreError } from '../productie/documents.server';
import { readOperational, saveOperational } from '../productie/operationalStore.server';
import { bookKey, emptyBook } from './business/rounds';
import { emptyTripBook, tripBookKey } from './business/shopTrips';
import { shopSchedule } from './business/shopSchedule';
import { pickupDates, ShopError } from './model';
import { eveningMail, eveningPickupDate } from './eveningSummary';
import { packingOrders } from './logistics.server';
import { readConfig, readStoreSnapshot, sendShopMail, type ShopMail } from './server';

type SummaryJob = ShopMail & { recipient?:string; id: string; revision: number; status: 'pending' | 'sent' | 'failed' | 'uncertain' };

export async function sendEveningSummary(now = new Date()) {
  const date = eveningPickupDate(now);
  if (!date) return 'skipped';
  return sendSummary(date, now, 'oliebollen:avondoverzicht:' + date, false);
}

// Test requests never consume the scheduled job. Replaying a request reuses
// its saved snapshot and relay id, even if the shop received more orders.
export function sendEveningTest(date: string, requestId: string, now = new Date()) {
  if (!pickupDates(2026).includes(date) || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(requestId)) {
    throw new ShopError('Kies een geldige afhaaldag en probeer opnieuw.');
  }
  return sendSummary(date, now, 'oliebollen:avondtest:' + date + ':' + requestId, true);
}

async function sendSummary(date: string, now: Date, key: string, test: boolean) {
  return deliverSnapshot(key, 'info@strik-patisserie.nl', 'INTERNAL_CONFIRMATION', async () => {
    const year = Number(date.slice(0, 4));
    const [states, config, business, trips] = await Promise.all([
      readStoreSnapshot(year), readConfig(year), readOperational(bookKey(year), emptyBook()),
      readOperational(tripBookKey(year,date), emptyTripBook()),
    ]);
    const schedule = shopSchedule(states, config.products, date, trips);
    const orders = await packingOrders(date, states, business.rounds);
    const args = [states, config.products, date, orders.rounds, now, test, orders] as const;
    const [overview, sheets] = await Promise.all([createCratePdf(...args, schedule), createDistributionPdf(...args)]);
    return {
      ...eveningMail(states, config.products, date, now, orders.rounds, test, orders, schedule),
      oliebollenPdf: overview.toString('base64'), verdeelvellenPdf: sheets.toString('base64'),
    };
  });
}

// Persist one immutable message per run before contacting the idempotent mail relay.
export async function deliverSnapshot(key: string, recipient: string, template: 'CUSTOMER_REMINDER' | 'INTERNAL_CONFIRMATION',
  prepare: () => Promise<ShopMail | null>) {
  let job = await readOperational<SummaryJob | null>(key, null);
  if (!job) {
    const content = await prepare();
    if (!content) return 'skipped';
    const snapshot: SummaryJob = { ...content, id: randomUUID(), revision: 1, status: 'pending', recipient };
    try { await saveOperational(key, 0, snapshot, null); job = snapshot; }
    catch (error) {
      if (!(error instanceof ProductionStoreError) || error.status !== 409) throw error;
      job = await readOperational<SummaryJob | null>(key, null);
      if (!job) throw error;
    }
  }
  if (job.status === 'sent' || job.status === 'uncertain') return job.status;
  // The relay deduplicates concurrent and retried requests with this saved UUID.
  if (job.recipient && job.recipient !== recipient) return 'uncertain';
  const status = await sendShopMail(job.id, recipient, job, template);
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
