import { hasCronAuthorization } from '../../../lib/auth/cron';
import { getCurrentProfile } from '../../../lib/auth/session';
import { hasFullAccess } from '../../../lib/auth/access';
import { json, mailConfigured, readStore } from '../../../oliebollenshop/server';
import { SHOPS, pickupDates, yearNow } from '../../../oliebollenshop/model';
import { EVENING_REMINDER_TIME, needsReminder, reminderWindow, REMINDER_CRON, REMINDER_HOURS_BEFORE } from '../../../oliebollenshop/reminders';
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
      const window = reminderWindow(new Date());
      return json({
        year, reminderDate: `${year}-12-31`, reminderDates: pickupDates(year), hoursBeforePickup: REMINDER_HOURS_BEFORE,
        eveningTime: EVENING_REMINDER_TIME, timeZone: 'Europe/Amsterdam', cron: REMINDER_CRON, inWindow: window?.year === year,
        mailConfigured: mailConfigured(), cronConfigured: Boolean(process.env.CRON_SECRET),
        stores: states.map(s => ({
          store: s.store,
          pending: s.orders.filter(o => needsReminder(o, 'day', year)).length,
          sent: s.orders.filter(o => o.reminderStatus === 'sent').length,
          uncertain: s.orders.filter(o => o.reminderStatus === 'uncertain').length,
          eveningPending: s.orders.filter(o => needsReminder(o, 'evening', year)).length,
          eveningSent: s.orders.filter(o => o.eveningReminder?.status === 'sent').length,
          eveningUncertain: s.orders.filter(o => o.eveningReminder?.status === 'uncertain').length,
          withoutEmail: s.orders.filter(o => o.status === 'open' && !o.email?.trim()).length,
        })),
      });
    }
    const result = await runOrderReminders();
    return json(result, 'results' in result && result.results?.some(r => r.failed || r.uncertain) ? 502 : 200);
  } catch { return json({ message: 'De afhaalherinneringen konden niet volledig worden verwerkt. De volgende ronde probeert openstaande mails opnieuw.' }, 502); }
}
