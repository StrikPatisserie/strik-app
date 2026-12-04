import { dateLabel, locationLabel, slotLabel, type OrderInput } from './model';
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function reminderMail(d: OrderInput) {
  const delivery = d.mode === 'delivery';
  const subject = `Herinnering: morgen ${delivery ? 'bezorgen wij' : 'afhalen van'} uw kerstbestelling · ${d.orderNumber}`;
  const text = delivery ? `Morgen bezorgen wij uw bestelling tussen 08:00 en 16:00. We doen één bezorgpoging.` : `Morgen kunt u uw bestelling ${d.slot === 'after12' ? 'na 12:00' : 'tussen ' + slotLabel(d).replace(' – ', ' en ')} ophalen.`;
  const row = (label: string, content: string) => `<tr><td style="padding:10px 12px;color:#625b57">${esc(label)}</td><td style="padding:10px 12px;font-weight:bold">${esc(content)}</td></tr>`;
  const html = `<html lang="nl"><body style="background:#f5f3ed;font:16px Arial,sans-serif;color:#2d3e32;margin:0;padding:24px"><table role="presentation" style="background:white;max-width:600px;width:100%;margin:auto;border-top:8px solid #c3d3bc;border-collapse:collapse"><tr><td style="padding:28px"><p style="letter-spacing:2px">STRIK PATISSERIE</p><h1 style="font:30px Georgia,serif">Morgen is het zover</h1><p>Beste ${esc(d.name)},</p><p style="line-height:1.6">${esc(text)}</p><table role="presentation" style="width:100%;background:#eef3eb">${row('Bestelnummer', d.orderNumber)}${row('Op naam van', d.name)}${row('Datum', dateLabel(d.date))}${row('Tijdvak', slotLabel(d))}${row(delivery ? 'Bezorgadres' : 'Afhalen bij', locationLabel(d))}</table><p style="line-height:1.6">${delivery ? 'Zorg dat er iemand aanwezig is om de bestelling in ontvangst te nemen.' : 'Houd uw bestelnummer bij de hand. Daarmee vinden we uw bestelling snel terug.'}</p><p>Heeft u een vraag? Antwoord gerust op deze e-mail.</p><p>Fijne feestdagen!<br>Strik Patisserie</p></td></tr></table></body></html>`;
  return { subject, html };
}
