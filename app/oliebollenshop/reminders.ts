import { localDate, type Order } from './model';

export const REMINDER_TIME = '20:15';
export const REMINDER_CRON = '*/15 19-22 30 12 *';

/** December is CET. Guard the Amsterdam date as well as the cron schedule. */
export function reminderYear(now = new Date()): number | null {
  const date = localDate(now);
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  return date.endsWith('-12-30') && time >= REMINDER_TIME ? Number(date.slice(0, 4)) : null;
}
export function needsReminder(order: Order) {
  return order.status === 'open' && Boolean(order.email) && !['sent', 'uncertain'].includes(order.reminderStatus || '');
}
export function reminderLabel(order: Order) {
  if (!order.email) return 'Geen herinneringsmail: e-mailadres ontbreekt.';
  if (order.reminderStatus === 'sent') return 'Afhaalherinnering verstuurd';
  if (order.reminderStatus === 'uncertain') return 'Herinneringsmail: verzendstatus onzeker, beheer moet dit controleren.';
  if (order.status === 'cancelled') return 'Geen herinneringsmail: bestelling geannuleerd.';
  if (order.status === 'collected') return 'Geen herinneringsmail meer nodig.';
  if (order.reminderStatus === 'failed') return 'Herinneringsmail nog niet gelukt; wordt op 30 december opnieuw geprobeerd.';
  return 'Afhaalherinnering op 30 december vanaf 20:15';
}
