import { localDate, pickupDateOf, pickupDates, type Order } from './model';

export const REMINDER_HOURS_BEFORE = 3;
export const EVENING_REMINDER_TIME = '20:00';
export type ReminderKind = 'day' | 'evening';
// UTC schedule. All pickup dates are in December, when Amsterdam is UTC+1.
export const REMINDER_CRON = '*/5 4-12,19-22 27-31 12 *';
const DAY = 86400000;
export const PICKUP_STARTS: Record<string, string> = { '08-10': '08:00', '10-12': '10:00', '12-14': '12:00', after12: '12:00', after14: '14:00' };
export function pickupStart(order: Pick<Order, 'slot' | 'pickupDate'>, year: number) {
  const time = PICKUP_STARTS[order.slot];
  return time ? new Date(`${pickupDateOf(order, year)}T${time}:00+01:00`) : null;
}
export function reminderDueAt(order: Pick<Order, 'slot' | 'pickupDate'>, year: number) {
  const start = pickupStart(order, year);
  return start ? new Date(start.getTime() - REMINDER_HOURS_BEFORE * 3600000) : null;
}
export function reminderYear(now = new Date()): number | null {
  const date = localDate(now);
  const year = Number(date.slice(0, 4));
  return pickupDates(year).includes(date) ? year : null;
}
export function reminderWindow(now: Date): { year: number; kind: ReminderKind } | null {
  const evening = now.getTime() >= Date.parse(localDate(now) + 'T' + EVENING_REMINDER_TIME + ':00+01:00');
  const year = reminderYear(evening ? new Date(now.getTime() + DAY) : now);
  return year === null ? null : { year, kind: evening ? 'evening' : 'day' };
}
function pickupMidnight(order: Order, year: number) {
  return Date.parse(pickupDateOf(order, year) + 'T00:00:00+01:00');
}
function orderedBeforeEve(order: Order, year: number) {
  // Compare calendar days in Amsterdam, not the age in hours or the last edit.
  return Date.parse(order.createdAt) < pickupMidnight(order, year) - DAY;
}
export function needsReminder(order: Order, kind: ReminderKind, year: number) {
  const status = kind === 'day' ? order.reminderStatus : order.eveningReminder?.status;
  return !order.movedTo && order.status === 'open' && !!order.email?.trim()
    && status !== 'sent' && status !== 'uncertain'
    && (kind === 'day' || orderedBeforeEve(order, year));
}
export function reminderIsDue(order: Order, year: number, now = new Date(), kind: ReminderKind = 'day') {
  if (!needsReminder(order, kind, year)) return false;
  const start = pickupStart(order, year);
  if (!start) return false;
  if (kind === 'evening') {
    const due = Date.parse(pickupDateOf(order, year) + 'T' + EVENING_REMINDER_TIME + ':00+01:00') - DAY;
    return now.getTime() >= due && now.getTime() < pickupMidnight(order, year);
  }
  const due = reminderDueAt(order, year);
  return due !== null && now >= due && now < start;
}
function statusLabel(status: Order['reminderStatus'], planned: string) {
  if (status === 'sent') return 'verstuurd';
  if (status === 'uncertain') return 'verzendstatus onzeker, controleer de verzending';
  if (status === 'failed') return 'verzending mislukt';
  return planned;
}
export function reminderLabel(order: Order, year = Number((order.pickupDate || order.createdAt).slice(0, 4))) {
  if (!order.email) return 'Geen herinneringsmail, e-mailadres ontbreekt.';
  if (order.soldInStoreAt) return 'Niet opgehaald en los verkocht.';
  if (order.status === 'cancelled') return 'Geen herinneringsmail, bestelling geannuleerd.';
  if (order.status === 'collected' && !order.reminderStatus && !order.eveningReminder) return 'Geen herinneringsmail meer nodig.';
  const hour = Number(PICKUP_STARTS[order.slot]?.slice(0, 2));
  if (!Number.isFinite(hour)) return 'Geen geldig afhaaltijdvak.';
  const time = String(hour - REMINDER_HOURS_BEFORE).padStart(2, '0') + ':00';
  const day = 'Afhaaldag ' + statusLabel(order.reminderStatus, order.status === 'open' ? time : 'overgeslagen');
  if (!orderedBeforeEve(order, year)) return day;
  return 'Avond ervoor ' + statusLabel(order.eveningReminder?.status, order.status === 'open' ? EVENING_REMINDER_TIME : 'overgeslagen') + ' · ' + day;
}
