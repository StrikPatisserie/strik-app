import 'server-only';
import { readOperational } from '../productie/operationalStore.server';
import { bookKey, emptyBook, hasLoad, NO_SUPPLIES, PRODUCTS, SUPPLIES, supplyLabels, sumAmounts, type Round } from './business/rounds';
import { isGennep } from './business/dispatch';
import { deliverSnapshot } from './eveningSummary.server';
import { localDate, pickupDateLabel, pickupDates } from './model';

const safe = (text:string) => text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const time = new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'});

type GennepMail = { enabled: boolean; email: string; confirmationsFrom?: string };
async function gennepMail() {
  const config = await readOperational<GennepMail | null>('oliebollen:dagmail:gennep:2026', null);
  if (config?.enabled !== true || typeof config.email !== 'string' || !/^[^\s<>,;@]+@[^\s<>,;@]+\.[a-z]{2,}$/i.test(config.email)) return null;
  return config;
}

function deliveryNotice(round: Round) {
  const receipt = round.receipt;
  if (!receipt || !isGennep(round.company)) return null;
  const correction = round.previousReceipts?.length > 0;
  const label = pickupDateLabel(round.date);
  const extras = supplyLabels(receipt.supplies);
  const rows = PRODUCTS.map(p => '<tr><td>' + p.name + '</td><td align="right"><b>' + receipt.amounts[p.id] + '</b></td></tr>').join('');
  return {
    subject: (correction ? 'Correctie · ' : '') + 'Afgevinkt voor levering · AH Gennep · ' + label + ' · ronde ' + round.round,
    html: '<html lang="nl"><body style="font:16px/1.5 Arial,sans-serif;color:#132337"><p>Beste Ruud,</p>' +
      (correction ? '<p><b>Deze aantallen vervangen de eerdere registratie van deze ronde.</b></p>' : '') +
      '<p>Op ' + label + ' om ' + time.format(new Date(receipt.at)) + ' uur hebben we ronde ' + round.round + ' voor AH Gennep afgevinkt voor levering.</p>' +
      '<table cellspacing="0" cellpadding="8"><thead style="background:#c3d3bc"><tr><th align="left">Product</th><th>Stuks</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      (extras.length ? '<p>Ook meegegeven · ' + extras.join(' · ') + '</p>' : '') +
      '<p>Ontvangen door ' + safe(receipt.recipient) + '</p>' +
      '<p>Klopt er iets niet? Laat het ons weten door op deze mail te reageren.</p><p>Hartelijke groet,<br>Team Strik Patisserie</p></body></html>',
  };
}

// Both the post-save action and the scheduled retry read the current receipt.
// Reopening a round drops it from retries. A corrected receipt has its own timestamp.
export async function sendDeliveryNotices(now = new Date(), onlyKey?: string) {
  const date = localDate(now);
  if (!pickupDates(2026).includes(date)) return [];
  const config = await gennepMail();
  if (!config?.confirmationsFrom) return [];
  const from = Date.parse(config.confirmationsFrom);
  if (!Number.isFinite(from) || from > now.getTime()) return [];
  const book = await readOperational(bookKey(2026), emptyBook());
  const jobs = book.rounds.flatMap(round => {
    if (round.date !== date || !isGennep(round.company) || (onlyKey !== undefined && round.key !== onlyKey) || !round.receipt) return [];
    const at = new Date(round.receipt.at);
    if (!Number.isFinite(at.getTime()) || at.getTime() < from || at > now || localDate(at) !== date) return [];
    const key = 'oliebollen:levering:gennep:' + date + ':' + round.round + ':' + at.getTime();
    return [deliverSnapshot(key, config.email, 'CUSTOMER_REMINDER', async () => deliveryNotice(round))];
  });
  return Promise.all(jobs);
}

export function dayReport(date: string, rounds: Round[]) {
  const relevant = rounds.filter(r => r.date===date && isGennep(r.company)).sort((a,b)=>a.round-b.round);
  // A planned or reopened delivery must never be reported as received.
  if (relevant.some(r=>!r.receipt && hasLoad(r))) return null;
  const receipts = relevant.flatMap(r=>r.receipt ? [{round:r.round, ...r.receipt}] : []);
  if (!receipts.length || receipts.some(r=>localDate(new Date(r.at)) !== date)) return null;
  const total = sumAmounts(receipts.map(r=>r.amounts));
  const supplies = { ...NO_SUPPLIES };
  for (const r of receipts) for (const { id } of SUPPLIES) supplies[id] += r.supplies?.[id] ?? 0;
  const extras = supplyLabels(supplies);
  const rows = receipts.map(r=>'<tr><td>'+r.round+'</td><td>'+time.format(new Date(r.at))+'</td><td>'+safe(r.recipient)+'</td>'+
    PRODUCTS.map(p=>'<td align="right">'+r.amounts[p.id]+'</td>').join('')+'</tr>'+
    (supplyLabels(r.supplies).length ? '<tr><td colspan="6">Ook ontvangen bij ronde '+r.round+' · '+supplyLabels(r.supplies).join(' · ')+'</td></tr>' : '')).join('');
  const label = pickupDateLabel(date);
  return {
    subject:'Leveringen AH Gennep · '+label,
    html:'<html lang="nl"><body style="font:16px/1.5 Arial,sans-serif;color:#132337"><p>Beste Ruud,</p>'+
      '<p>Hieronder staan de leveringen die we op '+label+' bij AH Gennep hebben geregistreerd. Alle aantallen zijn in stuks.</p>'+
      '<table cellspacing="0" cellpadding="8"><thead style="background:#c3d3bc"><tr><th>Ronde</th><th>Afgevinkt om</th><th>Ontvangen door</th>'+
      PRODUCTS.map(p=>'<th>'+p.name+'</th>').join('')+'</tr></thead><tbody>'+rows+
      '<tr style="background:#c3d3bc"><th colspan="3" align="left">Totaal geleverd</th>'+PRODUCTS.map(p=>'<th align="right">'+total[p.id]+'</th>').join('')+
      '</tr></tbody></table>' +
      (extras.length ? '<p><b>Totaal extra meegegeven</b> · ' + extras.join(' · ') + '</p>' : '') +
      '<p>Klopt er iets niet? Laat het ons weten door op deze mail te reageren.</p><p>Hartelijke groet,<br>Team Strik Patisserie</p></body></html>',
  };
}
export async function sendDayReport(now=new Date()) {
  const date=localDate(now);
  if (!pickupDates(2026).includes(date) || now < new Date(date+'T20:10:00+01:00')) return 'skipped';
  const config = await gennepMail();
  if (!config) return 'disabled';
  return deliverSnapshot('oliebollen:dagrapport:gennep:'+date,config.email,'CUSTOMER_REMINDER',async()=>{
    const book=await readOperational(bookKey(2026),emptyBook());
    return dayReport(date, book.rounds);
  });
}
