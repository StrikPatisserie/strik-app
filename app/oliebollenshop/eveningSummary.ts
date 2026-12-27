import { planned, PRODUCTS, type Round } from './business/rounds';
import { localDate, pickupDateLabel, pickupDates, type Product, type StoreState } from './model';
import { shopDistribution } from './shopDistribution';

export function eveningPickupDate(now: Date) {
  const day = localDate(now);
  // Use the same pickup calendar as checkout. Amsterdam is UTC+1 in December.
  if (!day.startsWith('2026-12-') || now < new Date(day + 'T20:05:00+01:00')) return null;
  const tomorrow = localDate(new Date(now.getTime() + 86400000));
  return pickupDates(2026).includes(tomorrow) ? tomorrow : null;
}

export function eveningMail(states: StoreState[], products: Product[], date: string, capturedAt: Date, rounds: Round[] = [], test = false) {
  const distribution = shopDistribution(states, products, date);
  const names = new Map(distribution.products.map(p => [p.id, p.name]));
  const stores = distribution.stores.map(store => ({
    name: store.name,
    amounts: new Map(store.lines.map(line => [line.id, line.ordered])),
    extra: new Map(store.lines.map(line => [line.id, line.extra])),
  }));
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const open = rounds.filter(r=>r.date===date && !r.receipt && PRODUCTS.some(p=>planned(r)[p.id]>0)).sort((a,b)=>a.round-b.round || a.company.localeCompare(b.company,'nl'));
  for (const {id,name} of PRODUCTS) if (open.some(r=>planned(r)[id]) && !names.has(id)) names.set(id,name);
  const columns = [...names.keys()];
  const numbers = (amounts: Map<string, number>) => columns.map(id => '<td align="right">' + (amounts.get(id) || 0) + '</td>').join('');
  type Row = { name: string; amounts: Map<string,number> };
  const sum = (rows: Row[]) => new Map(columns.map(id=>[id,rows.reduce((n,r)=>n+(r.amounts.get(id)||0),0)]));
  const table = (heading: string, rows: Row[]) => {
    const tr = (r: Row) => '<tr><th align="left">'+escape(r.name)+'</th>'+numbers(r.amounts)+'</tr>';
    const headings = [...names.values()].map(n=>'<th>'+escape(n)+'</th>').join('');
    return '<table cellpadding="8" cellspacing="0"><thead style="background:#c3d3bc"><tr><th align="left">'+heading+'</th>'+headings+'</tr></thead><tbody>'+rows.map(tr).join('')+'</tbody></table>';
  };
  const extras = stores.map(s=>({ name:s.name, amounts:s.extra }));
  const business = open.map(r=>({name:r.company+' · ronde '+r.round+(r.confirmed?' · bevestigd':' · prognose')+(r.before?' · vóór '+r.before:''), confirmed: Boolean(r.confirmed), amounts:new Map(Object.entries(planned(r)))}));
  const breakdown: Row[] = [
    {name:'Klantbestellingen',amounts:sum(stores)}, {name:'Extra winkelvoorraad',amounts:sum(extras)},
    {name:'B2B bevestigd',amounts:sum(business.filter(r=>r.confirmed))}, {name:'B2B alleen prognose',amounts:sum(business.filter(r=>!r.confirmed))},
  ];
  const dateLabel = pickupDateLabel(date);
  const clock = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(capturedAt);
  return {
    subject: (test ? '[TEST] ' : '') + 'Oliebollen klaarzetten per winkel · ' + dateLabel,
    html: `<html lang="nl"><body style="font:16px/1.5 Arial,sans-serif;color:#132337">
      ${test ? '<p style="background:#fed500;padding:12px"><strong>TEST · Voorlopige aantallen. Gebruik voor het inpakken de definitieve avondmail.</strong></p>' : ''}
      <h2>Oliebollen voor ${dateLabel}</h2>
      <p><strong>Let op! Zet de klantbestellingen per winkel apart, label ze met de winkelnaam en “KLANTBESTELD” en geef ze mee met de juiste winkelrit.</strong></p>
      <p>Print de krattenlijst uit de bijlage. De lijst toont volle en aangebroken kratten per soort.${date.endsWith('-31')?' Verdeel de dagtotalen over de winkelritten.':' De vooruitblik toont alleen de losse winkelvoorraad voor de volgende dagen.'}</p>
      <h3>Klantbestellingen per winkel</h3>
      <p>Online en in de winkel besteld, inclusief gratis stuks. Houd deze apart van de losse verkoop.</p>
      ${table('Winkel',[...stores, {name:'Totaal klantbestellingen', amounts:sum(stores)}])}
      <h3>Productieoverzicht</h3>
      ${table('Productie', [...breakdown,{name:'Totaal inclusief prognoses',amounts:sum(breakdown)}])}
      <h3>Extra voorraad voor losse verkoop</h3>${table('Winkel',extras)}
      <h3>Zakelijke bezorgrondes</h3>${business.length?table('Bedrijf en ronde',business):'<p>Geen openstaande zakelijke rondes.</p>'}
      <p>Stand op ${pickupDateLabel(localDate(capturedAt))} om ${clock}. Alle aantallen zijn in stuks.</p></body></html>`,
  };
}
