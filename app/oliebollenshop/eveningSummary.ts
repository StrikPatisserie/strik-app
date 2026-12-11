import { planned, PRODUCTS, type Round } from './business/rounds';
import { localDate, pickupDateLabel, type Product, type StoreState } from './model';
import { shopDistribution } from './shopDistribution';

export function eveningPickupDate(now: Date) {
  const day = localDate(now);
  if (!['2026-12-28', '2026-12-29', '2026-12-30'].includes(day) || now < new Date(day + 'T20:05:00+01:00')) return null;
  return localDate(new Date(now.getTime() + 86400000));
}

export function eveningMail(states: StoreState[], products: Product[], date: string, capturedAt: Date, rounds: Round[] = []) {
  const distribution = shopDistribution(states, products, date);
  const names = new Map(distribution.products.map(p => [p.id, p.name]));
  const stores = distribution.stores.map(store => ({
    name: store.name,
    amounts: new Map(store.lines.map(line => [line.id, line.ordered])),
    extra: new Map(store.lines.map(line => [line.id, line.extra])),
  }));
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const open = rounds.filter(r=>r.date===date && !r.receipt).sort((a,b)=>a.round-b.round || a.company.localeCompare(b.company,'nl'));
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
  const business = open.map(r=>({name:r.company+' · ronde '+r.round+(r.confirmed?' · bevestigd':' · prognose'), confirmed: Boolean(r.confirmed), amounts:new Map(Object.entries(planned(r)))}));
  const breakdown: Row[] = [
    {name:'Klantbestellingen',amounts:sum(stores)}, {name:'Extra winkelvoorraad',amounts:sum(extras)},
    {name:'B2B bevestigd',amounts:sum(business.filter(r=>r.confirmed))}, {name:'B2B alleen prognose',amounts:sum(business.filter(r=>!r.confirmed))},
  ];
  const dateLabel = pickupDateLabel(date);
  const clock = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(capturedAt);
  return {
    subject: 'Oliebollen klaarzetten per winkel · ' + dateLabel,
    html: `<html lang="nl"><body style="font:16px/1.5 Arial,sans-serif;color:#132337"><h2>Oliebollen voor ${dateLabel}</h2>
      ${table('Productie', [...breakdown,{name:'Totaal inclusief prognoses',amounts:sum(breakdown)}])}
      <h3>Klantbestellingen per winkel</h3>${table('Winkel',stores)}
      <h3>Extra voorraad voor losse verkoop</h3>${table('Winkel',extras)}
      <h3>Zakelijke bezorgrondes</h3>${business.length?table('Bedrijf en ronde',business):'<p>Geen openstaande zakelijke rondes.</p>'}
      <p>Stand op ${pickupDateLabel(localDate(capturedAt))} om ${clock}. Aantallen in stuks, inclusief gratis oliebollen bij klantbestellingen.</p></body></html>`,
  };
}
