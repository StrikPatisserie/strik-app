import type { LogisticsReceipt } from '../bakkerij/logistiek/logisticsTypes';
import { businessDeliveryWindow } from './businessOrderDeliveries';

export type BusinessValueExclusion = { id: string; company: string };

/** Includes completed orders and pickups, so historical bon values stay consistent. */
export function businessValueExclusions(raw: unknown[], date: string): BusinessValueExclusion[] {
  return raw.flatMap(value => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    const order = value as Record<string, unknown>;
    if (typeof order.id !== 'string' || typeof order.customerName !== 'string'
      || order.id.startsWith('historie-') || [true, 1, '1'].includes(order.cancelled as boolean | number | string)
      || ['afgewezen', 'geannuleerd'].includes(String(order.status))) return [];
    const window = businessDeliveryWindow(order);
    if (!window || date < window.start || date > window.end) return [];
    return [{ id: order.id, company: order.customerName }];
  });
}

function normalizedCompany(value: string) {
  return value.toLocaleLowerCase('nl-NL').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/\b(?:b\.?v\.?|n\.?v\.?)\b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** A same-day company match affects this metric only, never route deduplication. */
export function isBusinessReceiptForValue(receipt: LogisticsReceipt, orders: BusinessValueExclusion[]) {
  if (receipt.businessOrderId || receipt.tags.some(tag => tag.toLowerCase() === 'b2b')
    || /^B2B\b/i.test(receipt.receiptNumber)) return true;
  const customer = normalizedCompany(receipt.customer);
  if (!customer) return false;
  return orders.some(order => order.company.split(/\s+[–—-]\s+/)[0].split('/').some(name => {
    const company = normalizedCompany(name);
    if (!company) return false;
    if (customer === company) return true;
    // Allow a legal/trading-name extension, e.g. CCC Projects & Engineering.
    // Single short words or substrings must not match unrelated customers.
    return company.length >= 8 && company.includes(' ') && customer.startsWith(`${company} `);
  }));
}
