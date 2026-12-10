import type { Order } from './model';

export const LARGE_ORDER_THRESHOLD_CENTS = 15000;
export const LARGE_ORDER_RECIPIENT = 'info@strik-patisserie.nl';
export const LARGE_ORDER_CRON = '*/5 * * * *';
export function needsLargeOrderAlert(order: Order) {
  return !order.movedTo && order.status === 'open' && order.totalCents > LARGE_ORDER_THRESHOLD_CENTS && !['sent', 'uncertain'].includes(order.largeOrderMailStatus || '');
}
