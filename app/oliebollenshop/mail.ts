import { money, SHOPS, type Order, type StoreState } from './model';
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
export function orderMail(order: Order, state: Pick<StoreState, 'year' | 'store'>) {
  const store = SHOPS.find(s => s.id === state.store)!;
  return {
    subject: `Je oliebollenbestelling bij Strik · ${order.number}`,
    html: `<html lang="nl"><body style="margin:0;padding:24px;background:#c3d3bc;color:#3e312c;font:16px Arial,sans-serif"><table role="presentation" style="background:#fffdf8;max-width:600px;width:100%;margin:auto;border-collapse:collapse"><tr><td style="padding:28px"><p style="letter-spacing:2px">STRIK PATISSERIE</p><h1>Een heerlijke jaarwisseling</h1><p>Beste ${esc(order.name)},</p><p>Bedankt voor je bestelling! Je haalt deze op <b>31 december ${state.year}</b> bij <b>${esc(store.name)}</b>, ${esc(store.address)}.</p><p>Afhalen: ${esc(order.pickupHours)}<br>Bestelnummer: <b>${esc(order.number)}</b></p><table style="width:100%;border-collapse:collapse">${order.lines.map(l => `<tr><td style="padding:10px 0;border-bottom:1px solid #e2e2da">${l.quantity} × ${esc(l.name)}${l.freeQuantity ? ` (${l.freeQuantity} gratis)` : ''}</td><td style="text-align:right;border-bottom:1px solid #e2e2da">${esc(money(l.paidQuantity * l.priceCents))}</td></tr>`).join('')}</table><p><b>Te betalen bij afhalen: ${esc(money(order.totalCents))}</b><br><small>Inclusief btw.</small></p><p>Noem je naam of bestelnummer in de winkel. We pakken je bestelling daar voor je in.</p><p>Wil je iets wijzigen of annuleren? Antwoord op deze mail en vermeld je bestelnummer.</p><p>Alvast een fijne jaarwisseling!<br>Team Strik</p></td></tr></table></body></html>`,
  };
}
