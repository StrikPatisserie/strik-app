import { retryOrderChanges } from '../../../oliebollenshop/edits.server';
import { hasCronAuthorization } from '../../../lib/auth/cron';
import { getCurrentProfile } from '../../../lib/auth/session';
import { hasFullAccess } from '../../../lib/auth/access';
import { json, mailConfigured, readStore } from '../../../oliebollenshop/server';
import { SHOPS, yearNow } from '../../../oliebollenshop/model';
import { needsLargeOrderAlert, LARGE_ORDER_THRESHOLD_CENTS, LARGE_ORDER_RECIPIENT, LARGE_ORDER_CRON } from '../../../oliebollenshop/largeOrders';
import { runLargeOrderAlerts } from '../../../oliebollenshop/largeOrders.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;
export async function GET(request: Request) {
  const dryRun = new URL(request.url).searchParams.get('dryRun') === '1';
  if (!hasCronAuthorization(request) && !(dryRun && hasFullAccess(await getCurrentProfile()))) return json({ message: 'Geen toegang.' }, 403);
  try {
    if (dryRun) {
      const year = yearNow(), states = await Promise.all(SHOPS.map(s => readStore(year, s.id)));
      return json({ year, thresholdCents: LARGE_ORDER_THRESHOLD_CENTS, comparison: 'greater_than', recipient: LARGE_ORDER_RECIPIENT, cron: LARGE_ORDER_CRON, mailConfigured: mailConfigured(), cronConfigured: Boolean(process.env.CRON_SECRET), stores: states.map(s => ({ store: s.store, pending: s.orders.filter(needsLargeOrderAlert).length, sent: s.orders.filter(o => o.largeOrderMailStatus === 'sent').length, uncertain: s.orders.filter(o => o.largeOrderMailStatus === 'uncertain').length })) });
    }
    const result = await runLargeOrderAlerts();
    const changes = await retryOrderChanges(result.year);
    return json({ ...result, changes }, result.results.some(r => r.failed || r.uncertain) ? 502 : 200);
  } catch { return json({ message: 'Interne meldingen konden niet volledig worden verwerkt. Openstaande mails worden in de volgende ronde opnieuw geprobeerd.' }, 502); }
}
