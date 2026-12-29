import 'server-only';
import { readOperational } from '../productie/operationalStore.server';
import { bookKey, emptyBook, hasLoad, NO_SUPPLIES, PRODUCTS, SUPPLIES, supplyLabels, sumAmounts, type Round, ZERO, type Amounts } from './business/rounds';
import { tripDay } from './business/shopTrips';
import { customerGroups } from './business/deliveryTotals';
import { COLUMNS } from './crateOverview';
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

// Separate job and recipient from both the Gennep confirmation and tomorrow's plan.
export async function sendStrikDayReport(now=new Date()) {
  const date=localDate(now), year=Number(date.slice(0,4));
  if (year<2026 || !pickupDates(year).includes(date) || now<new Date(date+'T21:00:00+01:00')) return 'skipped';
  return deliverSnapshot('oliebollen:dagrapport:strik:'+date,'info@strik-patisserie.nl','INTERNAL_CONFIRMATION',async()=>{
    const {readTripDashboard}=await import('./business/shopTrips.server');
    const {book,demand,business,bons,checks}=await readTripDashboard(year,date);
    const groups=customerGroups(business.rounds.filter(r=>r.date===date));
    const shops=demand.shops.map(shop=>{
      const amounts={...ZERO};
      for (const {id} of PRODUCTS) amounts[id]=tripDay(shop,id,book).sent;
      const recorded=!!book.ready?.[shop.id] || book.handoffs.some(h=>!h.undone && h.shop===shop.id);
      return {name:shop.name,amounts,recorded};
    });
    if(!groups.length && !shops.some(s=>s.recorded) && !bons.length) return null;
    const heading=(name:string)=>'<tr style="background:#c3d3bc"><th align="left">'+safe(name)+'</th>'+
      COLUMNS.map(p=>'<th align="right">'+p.title+'</th>').join('')+'</tr>';
    const row=(name:string,amounts:Amounts,extras:string[]=[],total=false)=>
      '<tr'+(total?' style="background:#eef1ed;font-weight:bold"':'')+'><td>'+safe(name)+'</td>'+
      COLUMNS.map(p=>'<td align="right">'+amounts[p.id]+'</td>').join('')+'</tr>'+
      (extras.length?'<tr><td colspan="4" style="font-size:13px">'+(total?'Totaal extra meegegeven · ':'')+safe(extras.join(' · '))+'</td></tr>':'');
    const delivered=groups.filter(g=>g.delivered.length);
    const open=groups.flatMap(g=>g.rounds.filter(r=>!r.receipt && hasLoad(r)).map(r=>g.name+' · ronde '+r.round));
    const fixed=bons.map(b=>b.company+' · '+b.detail+' · '+(book.packedBons?.[b.id]?.signature===b.signature?'klaargezet':'open'));
    const label=pickupDateLabel(date);
    return {
      subject:'Oliebollen · dagoverzicht Strik · '+label,
      html:'<html lang="nl"><body style="font:15px/1.45 Arial,sans-serif;color:#24382c"><h2>Oliebollen · '+label+'</h2>'+
        '<p>Stand om '+time.format(now)+' uur · aantallen in stuks</p>'+
        '<table width="100%" style="max-width:640px" cellspacing="0" cellpadding="6">'+
        heading('Zakelijk · geleverd')+
        delivered.map(g=>'<tr><th colspan="4" align="left">'+safe(g.name)+'</th></tr>'+
          g.delivered.map(({round,receipt})=>row('Ronde '+round+' · '+time.format(new Date(receipt.at)),receipt.amounts,supplyLabels(receipt.supplies))).join('')+
          row('Totaal '+g.name,g.amounts,supplyLabels(g.supplies),true)).join('')+
        row('Totaal geleverd',sumAmounts(delivered.map(g=>g.amounts)),[],true)+
        heading('Winkels · klaargezet')+
        shops.map(s=>s.recorded?row(s.name,s.amounts):'<tr><td>'+safe(s.name)+'</td><td colspan="3">Geen registratie</td></tr>').join('')+
        row('Totaal klaargezet',sumAmounts(shops.map(s=>s.amounts)),[],true)+'</table>'+
        (open.length?'<p><b>Nog niet als geleverd geteld</b><br>'+open.map(safe).join('<br>')+'</p>':'')+
        (fixed.length?'<p><b>Losse Bake-it-bonnen buiten het levertotaal</b><br>'+fixed.map(safe).join('<br>')+'</p>':'')+
        (checks.length?'<p>'+checks.map(safe).join('<br>')+'</p>':'')+
        '<p><a href="https://app.strik-patisserie.nl/feestdagen/oud-en-nieuw/b2b?jaar='+year+'&amp;dag='+date+'">Bekijk de actuele stand voor facturatie</a></p></body></html>',
    };
  });
}
