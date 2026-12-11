import { localDate, pickupDateOf, pickupDates, type Order } from './model';

export const REMINDER_HOURS_BEFORE = 3;
// UTC: 05:00–13:55 in the Netherlands, on the pickup day.
export const REMINDER_CRON = '*/5 4-12 28-31 12 *';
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
export function needsReminder(order: Order) {
  return !order.movedTo && order.status === 'open' && Boolean(order.email) && !['sent', 'uncertain'].includes(order.reminderStatus || '');
}
export function reminderIsDue(order: Order, year: number, now = new Date()) {
  const due = reminderDueAt(order, year), start = pickupStart(order, year);
  return needsReminder(order) && due !== null && start !== null && now >= due && now < start;
}
export function reminderLabel(order: Order) {
  if (!order.email) return 'Geen herinneringsmail: e-mailadres ontbreekt.';
  if (order.reminderStatus === 'sent') return 'Afhaalherinnering verstuurd';
  if (order.reminderStatus === 'uncertain') return 'Herinneringsmail: verzendstatus onzeker, beheer moet dit controleren.';
  if (order.status === 'cancelled') return 'Geen herinneringsmail: bestelling geannuleerd.';
  if (order.status === 'collected') return 'Geen herinneringsmail meer nodig.';
  if (order.reminderStatus === 'failed') return 'Herinneringsmail nog niet gelukt; wordt vóór het tijdvak opnieuw geprobeerd.';
  const hour = Number(PICKUP_STARTS[order.slot]?.slice(0, 2));
  return Number.isFinite(hour) ? `Afhaalherinnering op ${order.pickupDate?.slice(-2) || '31'} december om ${String(hour - REMINDER_HOURS_BEFORE).padStart(2, '0')}:00` : 'Geen geldig afhaaltijdvak.';
}
