import 'server-only';
import { ordersDb } from './server';
import { reminderMail } from './mail';
import type { OrderInput } from './model';
// Reuse the privileged, durable Strik mail relay. Despite its original route
// name, this transport accepts supplied customer-reminder subject/html and
// records each UUID exactly once; it creates no wedding appointment.
export async function dispatchReminder(id: string, snapshot: OrderInput) {
  const username = process.env.WORDPRESS_MEDIA_USERNAME || process.env.WORDPRESS_USERNAME;
  const password = process.env.WORDPRESS_MEDIA_APPLICATION_PASSWORD || process.env.WORDPRESS_APPLICATION_PASSWORD;
  if (!username || !password) throw new Error('Mailkoppeling ontbreekt.');
  const response = await fetch('https://strik-patisserie.nl/wp-json/strik/v1/wedding-appointments/mail', {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15000),
    headers: { Authorization: `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, template: 'CUSTOMER_REMINDER', email: snapshot.email, ...reminderMail(snapshot) }),
  });
  const result = await response.json();
  if (response.status === 409 && ['wedding_mail_uncertain', 'wedding_mail_changed'].includes(result.code)) return 'UNCERTAIN' as const;
  if (!response.ok || result.sent !== true) throw new Error('Mail niet bevestigd.');
  return 'SENT' as const;
}
export async function sendReminders() {
  const db = ordersDb();
  const result = { sent: 0, failed: 0, uncertain: 0 };
  const started = Date.now();
  // Drain several batches during the first run at 16:00. Stop claiming early
  // enough to finish the last batch within the 120-second function limit.
  for (let batch = 0; batch < 50 && Date.now() - started < 25000; batch++) {
    const { data, error } = await db.rpc('claim_christmas_store_reminders');
    if (error) throw new Error('Herinneringen konden niet worden klaargezet.');
    const jobs = (data || []) as { id: string; snapshot: OrderInput }[];
    if (!jobs.length) break;
    for (let i = 0; i < jobs.length; i += 4) {
      await Promise.all(jobs.slice(i, i + 4).map(async job => {
        let status: 'SENT' | 'FAILED' | 'UNCERTAIN';
        try { status = await dispatchReminder(job.id, job.snapshot); } catch { status = 'FAILED'; }
        const { error: saveError } = await db.from('christmas_store_mail').update({ status, sent_at: status === 'SENT' ? new Date().toISOString() : null, last_error: status === 'UNCERTAIN' ? 'Verzendstatus onzeker; laat management de mailkoppeling controleren vóór opnieuw versturen.' : status === 'FAILED' ? 'Mail nog niet bevestigd. Wordt automatisch opnieuw geprobeerd, maximaal 8 keer.' : null }).eq('id', job.id).eq('status', 'SENDING');
        if (saveError) result.uncertain++;
        else if (status === 'SENT') result.sent++;
        else if (status === 'FAILED') result.failed++;
        else result.uncertain++;
      }));
    }
  }
  return result;
}
