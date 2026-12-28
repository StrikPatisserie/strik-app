import { money, pickupDateLabel, pickupDateOf, SHOPS, type Order, type StoreState } from './model';
import { PICKUP_STARTS, type ReminderKind } from './reminders';
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const paymentLabel = (order: Order) => order.payByInvoice ? 'Op factuur' : 'Te betalen bij afhalen';

export function invoiceCheckMail(order: Order, state: Pick<StoreState, 'year' | 'store'>) {
  const store = SHOPS.find(s => s.id === state.store)!;
  const date = pickupDateLabel(pickupDateOf(order, state.year));
  const time = order.collectedAt && new Date(order.collectedAt).toLocaleTimeString('nl-NL',
    { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });
  return {
    subject: `Controleer Bake-it · Op factuur opgehaald · ${order.number} · ${store.name}`,
    html: `<html lang="nl"><body style="margin:0;padding:16px;background:#c3d3bc;color:#3e312c;font:16px/1.5 Arial,sans-serif">
      <table role="presentation" style="background:#fffdf8;max-width:560px;width:100%;margin:auto;border-collapse:collapse"><tr><td style="padding:24px">
      <img src="https://app.strik-patisserie.nl/strik-logo.png" alt="Strik Patisserie" width="72" style="width:72px;height:auto">
      <h1 style="font-size:23px;margin:12px 0">Op factuur meegegeven</h1>
      <p style="border-left:5px solid #fed500;padding:6px 12px"><strong>Controleer of deze bestelling in Bake-it staat voor facturatie.</strong> Voer de bestelling alleen in als die nog ontbreekt.</p>
      <p><strong>${esc(order.name)} · ${esc(order.number)}</strong><br>${esc(store.name)} · ${date}${time ? ' · afgevinkt om ' + time : ''}</p>
      <table style="width:100%;border-collapse:collapse">${order.lines.map(l => `<tr>
        <td style="padding:7px 0;border-bottom:1px solid #ddd">${l.quantity} × ${esc(l.name)}${l.freeQuantity ? `<br><small>${l.paidQuantity} in rekening · ${l.freeQuantity} gratis</small>` : ''}</td>
        <td style="text-align:right;white-space:nowrap;border-bottom:1px solid #ddd">${esc(money(l.paidQuantity * l.priceCents))}</td>
      </tr>`).join('')}</table>
      <p style="text-align:right"><b>Totaal incl. btw · ${esc(money(order.totalCents))}</b></p>
      </td></tr></table></body></html>`,
  };
}

export function orderMail(order: Order, state: Pick<StoreState, 'year' | 'store'>) {
  const store = SHOPS.find(s => s.id === state.store)!;
  return {
    subject: `Je oliebollenbestelling bij Strik · ${order.number}`,
    html: `<!doctype html>
<html lang="nl">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Je bestelling bij Strik</title></head>
<body style="margin:0;padding:12px 10px;background:#c3d3bc;color:#132337;font:15px/1.45 Arial,sans-serif;-webkit-text-size-adjust:100%">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">Je bestelling is bevestigd. Afhalen op ${pickupDateLabel(pickupDateOf(order, state.year))} bij ${esc(store.name)} · ${esc(order.pickupHours)}.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;max-width:560px;margin:0 auto;border-collapse:collapse;background:#fffaf0">
  <tr><td style="padding:14px 20px;background:#132337;border-bottom:3px solid #e4c57e">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse"><tr>
      <td width="72" valign="middle" style="width:72px"><img src="https://app.strik-patisserie.nl/strik-logo-goud.png" alt="Strik Patisserie" width="72" height="72" style="display:block;width:72px;height:auto;border:0;color:#e4c57e"></td>
      <td valign="middle" style="padding-left:16px;color:#fffaf0"><p style="margin:0 0 5px;color:#e4c57e;font-size:10px;font-weight:bold;letter-spacing:1.6px">OUD &amp; NIEUW <span aria-hidden="true">✦</span></p><h1 style="margin:0;font:normal 24px/1.12 Georgia,serif;color:#fffaf0">Een gouden jaarwisseling</h1></td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:14px 20px 16px">
    <p style="margin:0 0 12px;overflow-wrap:anywhere">Bedankt voor je bestelling, ${esc(order.name)}!</p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;background:#f1eee4;border-left:3px solid #b7964c"><tr><td style="padding:10px 12px">
      <p style="margin:0 0 5px;font-size:11px;color:#655b49;letter-spacing:.5px">AFHALEN · <b>${esc(order.number)}</b></p>
      <p style="margin:0 0 6px"><b>${pickupDateLabel(pickupDateOf(order, state.year))}</b><br>${esc(order.pickupHours)}</p>
      <p style="margin:0;font-size:14px"><b>${esc(store.name)}</b><br>${esc(store.address)}</p>
    </td></tr></table>
    <table aria-label="Je bestelling" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:10px 0 0;font-size:14px">
      ${order.lines.map(l => `<tr><td style="padding:9px 10px 9px 0;border-bottom:1px solid #e4dccb">${l.quantity} × ${esc(l.name)}${l.freeQuantity ? `<br><span style="font-size:12px;color:#655b49">${l.paidQuantity} ${order.payByInvoice ? 'op factuur' : 'betaald'} + ${l.freeQuantity} gratis</span>` : ''}</td><td valign="top" style="padding:9px 0;text-align:right;white-space:nowrap;border-bottom:1px solid #e4dccb">${esc(money(l.paidQuantity * l.priceCents))}</td></tr>`).join('')}
    </table>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin-top:12px;background:#132337;color:#fffaf0"><tr>
      <td style="padding:12px;font-size:13px"><b>${paymentLabel(order)}</b><br><span style="font-size:11px;color:#e4c57e">Inclusief btw</span></td>
      <td style="padding:12px 12px 12px 0;text-align:right;white-space:nowrap;font-size:22px;font-weight:bold;color:#e4c57e">${esc(money(order.totalCents))}</td>
    </tr></table>
    <p style="margin:14px 0 8px;font-size:13px">Noem je naam of bestelnummer. We pakken je bestelling <b>vers voor je in</b>.</p>
    <p style="margin:0;font-size:12px;color:#655b49">Wijzigen of annuleren? Antwoord op deze mail.</p>
  </td></tr>
</table>
</body></html>`,
  };
}

export function reminderMail(order: Order, state: Pick<StoreState, 'year' | 'store'>, kind: ReminderKind = 'day') {
  const store = SHOPS.find(s => s.id === state.store)!;
  const evening = kind === 'evening';
  const date = pickupDateLabel(pickupDateOf(order, state.year));
  const intro = evening
    ? `Morgen, <b>${date}</b>, bakken we speciaal voor jou. Je bestelling staat voor je klaar bij <b>${esc(store.name)}</b>. We rekenen erop dat je die op de afgesproken tijd komt ophalen.`
    : `Vergeet je oliebollen niet: vandaag, <b>${date}</b>, kun je jouw bestelling vanaf <b>${esc(PICKUP_STARTS[order.slot] || order.pickupHours)}</b> ophalen bij <b>${esc(store.name)}</b>. We pakken alles vers voor je in.`;
  return {
    subject: evening ? `Morgen je bestelling ophalen bij ${store.name} · ${order.number}` : `Vandaag je oliebollen ophalen bij Strik · ${order.number}`,
    html: `<html lang="nl"><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0;padding:16px;background:#c3d3bc;color:#3e312c;font:16px/1.5 Arial,sans-serif"><table role="presentation" style="background:#fffdf8;max-width:600px;width:100%;margin:auto;border-collapse:collapse"><tr><td style="padding:24px"><img src="https://app.strik-patisserie.nl/strik-logo.png" alt="Strik Patisserie" width="96" style="display:block;width:96px;height:auto;margin-bottom:20px"><h1 style="font-size:25px;line-height:1.2">${evening ? 'Tot morgen bij Strik!' : 'Vandaag is het oliebollendag!'}</h1><p>Beste ${esc(order.name)},</p><p>${intro}</p><p><b>${esc(store.address)}</b><br>Afhalen: <b>${esc(order.pickupHours)}</b><br>Bestelnummer: <b>${esc(order.number)}</b></p><table style="width:100%;border-collapse:collapse">${order.lines.map(l => `<tr><td style="padding:9px 0;border-bottom:1px solid #e2e2da">${l.quantity} × ${esc(l.name)}${l.freeQuantity ? evening ? ` (waarvan ${l.freeQuantity} gratis)` : ` (${l.paidQuantity} ${order.payByInvoice ? 'op factuur' : 'betaald'} + ${l.freeQuantity} gratis)` : ''}</td><td style="text-align:right;padding-left:10px;white-space:nowrap;border-bottom:1px solid #e2e2da">${esc(money(l.paidQuantity * l.priceCents))}</td></tr>`).join('')}</table><p style="padding:14px;background:#f0f3eb;border-radius:8px"><b>${paymentLabel(order)}: ${esc(money(order.totalCents))}</b><br><small>Inclusief btw. ${order.payByInvoice ? 'Je hoeft in de winkel niet af te rekenen.' : 'Je betaalt in de winkel.'}</small></p><p>Noem je naam of bestelnummer in de winkel. We pakken je bestelling dan voor je in.</p><p>Kun je toch niet komen? Laat het ons zo snel mogelijk weten door op deze mail te antwoorden en vermeld je bestelnummer.</p><p>${evening ? 'Alvast bedankt en tot morgen!' : 'Tot straks en een fijne jaarwisseling!'}<br>Team Strik</p></td></tr></table></body></html>`,
  };
}

export function largeOrderMail(order: Order, state: Pick<StoreState, 'year' | 'store'>) {
  const store = SHOPS.find(s => s.id === state.store)!;
  return {
    subject: `Grote oliebollenbestelling · ${money(order.totalCents)} · ${store.name} · ${order.number}`,
    html: `<html lang="nl"><body style="margin:0;padding:24px;background:#c3d3bc;color:#3e312c;font:16px/1.5 Arial,sans-serif"><table role="presentation" style="background:#fffdf8;max-width:600px;width:100%;margin:auto;border-collapse:collapse"><tr><td style="padding:24px"><img src="https://app.strik-patisserie.nl/strik-logo.png" alt="Strik Patisserie" width="96" style="width:96px;height:auto"><h1 style="font-size:25px;line-height:1.2">Grote oliebollenbestelling</h1><p>Er is een bestelling boven € 150 ontvangen. Deze staat al in de afhaallijst.</p><p><b>${esc(order.number)}</b> · ${order.source === 'online' ? 'Online besteld' : 'In de winkel ingevoerd'}<br><b>${esc(order.name)}</b><br>Telefoon: ${esc(order.phone)}${order.email ? `<br>E-mail: ${esc(order.email)}` : ''}</p><p><b>${pickupDateLabel(pickupDateOf(order, state.year))} · ${esc(store.name)}</b><br>${esc(order.pickupHours)}</p><table style="width:100%;border-collapse:collapse">${order.lines.map(l => `<tr><td style="padding:9px 0;border-bottom:1px solid #e2e2da">${l.quantity} × ${esc(l.name)}${l.freeQuantity ? ` (${l.paidQuantity} ${order.payByInvoice ? 'op factuur' : 'betaald'} + ${l.freeQuantity} gratis)` : ''}</td><td style="text-align:right;padding-left:10px;white-space:nowrap;border-bottom:1px solid #e2e2da">${esc(money(l.paidQuantity * l.priceCents))}</td></tr>`).join('')}</table><p><b>${paymentLabel(order)}: ${esc(money(order.totalCents))}</b><br><small>Inclusief btw. ${order.payByInvoice ? 'Niet afrekenen in de winkel.' : 'Nog niet betaald.'}</small></p><p><a href="https://app.strik-patisserie.nl/winkel/oliebollen?jaar=${state.year}&amp;datum=${pickupDateOf(order, state.year)}&amp;winkel=${encodeURIComponent(state.store)}">Open de afhaallijst</a></p></td></tr></table></body></html>`,
  };
}

export function changeMail(order: Order, state: Pick<StoreState, 'year' | 'store'>) {
  const mail = orderMail(order, state);
  return { subject: `Je oliebollenbestelling is gewijzigd · ${order.number}`, html: mail.html.replace('Je bestelling is bevestigd.', 'Je bestelling is gewijzigd.').replace(`Bedankt voor je bestelling, ${esc(order.name)}!`, `Je bestelling is gewijzigd, ${esc(order.name)}. Hieronder staat je nieuwe overzicht; dit vervangt je eerdere bevestiging.`) };
}
