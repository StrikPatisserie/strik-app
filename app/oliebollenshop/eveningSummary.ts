import { localDate, pickupDateLabel, pickupDateOf, SHOPS, type Product, type StoreState } from './model';

export function eveningPickupDate(now: Date) {
  const day = localDate(now);
  if (!['2026-12-28', '2026-12-29', '2026-12-30'].includes(day) || now < new Date(day + 'T20:05:00+01:00')) return null;
  return localDate(new Date(now.getTime() + 86400000));
}

export function eveningMail(states: StoreState[], products: Product[], date: string, capturedAt: Date) {
  const names = new Map(products.filter(p => p.active).map(p => [p.id, p.name]));
  const totals = new Map<string, number>();
  const stores = SHOPS.map(shop => {
    const state = states.find(s => s.store === shop.id);
    if (!state) throw new Error('Afhaallijst ontbreekt.');
    const amounts = new Map<string, number>();
    for (const order of state.orders) {
      if (order.status === 'cancelled' || order.movedTo || pickupDateOf(order, state.year) !== date) continue;
      for (const line of order.lines) {
        if (!names.has(line.productId)) names.set(line.productId, line.name);
        amounts.set(line.productId, (amounts.get(line.productId) || 0) + line.quantity);
        totals.set(line.productId, (totals.get(line.productId) || 0) + line.quantity);
      }
    }
    return { name: shop.name, amounts };
  });
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const columns = [...names.keys()];
  const numbers = (amounts: Map<string, number>) => columns.map(id => '<td align="right">' + (amounts.get(id) || 0) + '</td>').join('');
  const dateLabel = pickupDateLabel(date);
  const clock = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(capturedAt);
  return {
    subject: 'Oliebollen klaarzetten per winkel · ' + dateLabel,
    html: `<html lang="nl"><body style="font:16px/1.5 Arial,sans-serif;color:#132337"><h2>Afhalen op ${dateLabel}</h2><table cellpadding="8" cellspacing="0" style="border-collapse:collapse"><thead style="background:#c3d3bc"><tr><th align="left">Winkel</th>${[...names.values()].map(name => '<th>' + escape(name) + '</th>').join('')}</tr></thead><tbody>${stores.map(store => '<tr><th align="left">' + escape(store.name) + '</th>' + numbers(store.amounts) + '</tr>').join('')}</tbody><tfoot style="background:#c3d3bc;font-weight:bold"><tr><th align="left">Totaal</th>${numbers(totals)}</tr></tfoot></table><p>Stand op ${pickupDateLabel(localDate(capturedAt))} om ${clock}.</p><p>Aantallen in stuks voor online en in de winkel geplaatste klantbestellingen, inclusief gratis oliebollen. Extra voorraad voor losse verkoop komt hier nog bij.</p></body></html>`,
  };
}
