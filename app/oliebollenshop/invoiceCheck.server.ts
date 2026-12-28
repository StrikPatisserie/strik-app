import 'server-only';
import { after } from 'next/server';
import { invoiceCheckMail } from './mail';
import type { Order, StoreState } from './model';

export function needsInvoiceCheck(order: Order) {
  return order.payByInvoice === true && !order.movedTo && order.status === 'collected' &&
    (order.invoiceCheckStatus === 'pending' || order.invoiceCheckStatus === 'failed');
}

// Called only after committing collection. The pending flag and the pickup are
// stored together so the regular mail worker can recover an interrupted request.
export function queueInvoiceCheck(state: StoreState, orderId: string) {
  const order = state.orders.find(o => o.id === orderId);
  if (!order || !needsInvoiceCheck(order)) return;
  after(async () => {
    try { await sendInvoiceCheck(state.year, state.store, orderId); }
    catch { console.error('Factuurcontrole na afhalen wordt opnieuw geprobeerd.'); }
  });
}

export async function sendInvoiceCheck(year: number, store: string, orderId: string) {
  const { readStore, mutateStore } = await import('./server');
  const { deliverSnapshot } = await import('./eveningSummary.server');
  const state = await readStore(year, store);
  const order = state.orders.find(o => o.id === orderId);
  if (!order || !needsInvoiceCheck(order)) return 'skipped';
  // Keep the receipt across retries and undo/collect, even if the shop changes.
  const key = `oliebollen:invoice-check:${year}:${order.number}:${order.id}`;
  const status = await deliverSnapshot(key, 'info@strik-patisserie.nl', 'INTERNAL_CONFIRMATION',
    async () => invoiceCheckMail(order, state));
  if (status === 'skipped') return status;
  await mutateStore(year, store, null, before => {
    const current = before.orders.find(o => o.id === orderId);
    if (!current || current.invoiceCheckStatus === status ||
        (!needsInvoiceCheck(current) && !(current.invoiceCheckStatus === 'uncertain' && status === 'sent'))) return before;
    return { ...before, revision: before.revision + 1,
      orders: before.orders.map(o => o.id === orderId ? { ...o, invoiceCheckStatus: status } : o) };
  });
  return status;
}
