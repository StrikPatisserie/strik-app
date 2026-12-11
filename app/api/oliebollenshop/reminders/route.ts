import { hasCronAuthorization } from '../../../lib/auth/cron';
import { getCurrentProfile } from '../../../lib/auth/session';
import { hasFullAccess } from '../../../lib/auth/access';
import { json, mailConfigured, readStore } from '../../../oliebollenshop/server';
import { SHOPS, pickupDates, yearNow } from '../../../oliebollenshop/model';
import { needsReminder, reminderYear, REMINDER_CRON, REMINDER_HOURS_BEFORE } from '../../../oliebollenshop/reminders';
import { runOrderReminders } from '../../../oliebollenshop/reminders.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(request: Request) {
  const dryRun = new URL(request.url).searchParams.get('dryRun') === '1';
  if (!hasCronAuthorization(request) && !(dryRun && hasFullAccess(await getCurrentProfile()))) return json({ message: 'Geen toegang.' }, 403);
  try {
    if (dryRun) {
      const year = yearNow();
      const states = await Promise.all(SHOPS.map(s => readStore(year, s.id)));
      return json({ year, reminderDate: `${year}-12-31`, reminderDates: pickupDates(year), hoursBeforePickup: REMINDER_HOURS_BEFORE, timeZone: 'Europe/Amsterdam', cron: REMINDER_CRON, inWindow: reminderYear() === year, mailConfigured: mailConfigured(), cronConfigured: Boolean(process.env.CRON_SECRET), stores: states.map(s => ({ store: s.store, pending: s.orders.filter(needsReminder).length, sent: s.orders.filter(o => o.reminderStatus === 'sent').length, uncertain: s.orders.filter(o => o.reminderStatus === 'uncertain').length, withoutEmail: s.orders.filter(o => o.status === 'open' && !o.email).length })) });
    }
    const result = await runOrderReminders();
    return json(result, 'results' in result && result.results?.some(r => r.failed || r.uncertain) ? 502 : 200);
  } catch { return json({ message: 'De afhaalherinneringen konden niet volledig worden verwerkt. De volgende ronde probeert openstaande mails opnieuw.' }, 502); }
}
