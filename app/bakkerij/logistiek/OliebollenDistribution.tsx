'use client';

import { useEffect, useState } from 'react';
import { shopCrateLabel, pickupDateLabel, pickupDates } from '../../oliebollenshop/model';
import type { ShopDistribution } from '../../oliebollenshop/shopDistribution';
import { PRODUCTS, supplyLabels } from '../../oliebollenshop/business/rounds';
import { packing, crateText, type Dispatch } from '../../oliebollenshop/business/dispatch';
import { SupplyNotice } from './SupplyNotice';
import styles from './OliebollenDistribution.module.css';

type Day = ShopDistribution & { deliveries: Dispatch[] };
export type DispatchState = { date: string; deliveries: Dispatch[]; failed: boolean };
type Publish = React.Dispatch<React.SetStateAction<DispatchState | null>>;
function ShopTable({ data }: { data: Day }) {
  const [detail, setDetail] = useState(false);
  const totals = data.products.map((_, i) => data.stores.reduce((n, store) => n + store.lines[i].ordered + store.lines[i].extra, 0));
  return <>
    <div className={styles.legend}>
      <p>Geef het totaal per winkel en soort mee. De klantbestellingen zitten er al in.</p>
      <a href={'/api/bakkerij-logistiek/oliebollen?pdf=1&date='+data.date} className="font-bold underline">Krattenlijst (PDF)</a>
      <a href={'/api/bakkerij-logistiek/oliebollen?pdf=verdeelvellen&date='+data.date} className="font-bold underline">Verdeelvellen (PDF)</a>
      <label><input type="checkbox" checked={detail} onChange={event => setDetail(event.target.checked)} /> Toon uitsplitsing</label>
    </div>
    {data.deliveries.length > 0 && <div className={styles.scroll}>
      <table>
        <caption>Zakelijke bezorgingen · <a className="underline" href={'/feestdagen/oud-en-nieuw/b2b?jaar='+data.date.slice(0,4)+'&van=dagstart&dag='+data.date}>Levering afvinken</a></caption>
        <thead><tr><th scope="col">Bezorgadres</th>{PRODUCTS.map(p=><th key={p.id} scope="col">{p.name}</th>)}<th scope="col">Kratten</th></tr></thead>
        <tbody>{data.deliveries.map(d=><tr key={d.id}>
          <th scope="row">{d.company} · Ronde {d.round}{d.before && ' · vóór '+d.before} · {d.confirmed?'Bevestigd':'Prognose'}
            <SupplyNotice labels={supplyLabels(d.supplies)} />
            <div>{d.address || <span role="alert">Vul het adres in bij B2B. Deze stop staat nog niet in de route.</span>}</div></th>
          {PRODUCTS.map(({id})=><td key={id}><strong>{d.amounts[id]}</strong><small className={d.amounts[id] ? styles.crates : undefined}>{crateText(id,d.amounts[id])}</small></td>)}
          <td><strong className={styles.crates}>{PRODUCTS.reduce((n,p)=>n+packing(p.id,d.amounts[p.id]).crates,0)}</strong></td>
        </tr>)}</tbody>
      </table>
    </div>}
    <div className={styles.scroll}>
      <table>
        <caption>Te bezorgen in stuks op {pickupDateLabel(data.date, false)}</caption>
        <thead><tr><th scope="col">Winkel</th>{data.products.map(p => <th scope="col" key={p.id}>{p.name}</th>)}<th scope="col">Totaal</th></tr></thead>
        <tbody>{data.stores.map(store => <tr key={store.id}>
          <th scope="row">{store.name.replace(/^Strik /, '')}</th>
          {store.lines.map(line => {
            const pieces = line.ordered + line.extra;
            const crates = shopCrateLabel(line.id, pieces);
            return <td key={line.id}>
              <strong>{pieces}</strong>
              {crates && pieces > 0 && <small className={styles.crates}>{crates}</small>}
              {detail && <small>{line.ordered} besteld · {line.extra} losse verkoop</small>}
            </td>;
          })}
          <td><strong>{store.lines.reduce((n, line) => n + line.ordered + line.extra, 0)}</strong></td>
        </tr>)}</tbody>
        <tfoot><tr><th scope="row">Totaal</th>{totals.map((n, i) => <td key={data.products[i].id}>{n}</td>)}<td>{totals.reduce((a,b) => a+b, 0)}</td></tr></tfoot>
      </table>
    </div>
  </>;
}

function DayDistribution({ date, publish }: { date: string; publish: Publish }) {
  const [data, setData] = useState<Day | null>(null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let loading = false;
    async function refresh() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const response = await fetch('/api/bakkerij-logistiek/oliebollen?date=' + encodeURIComponent(date), { cache: 'no-store', signal: controller.signal });
        if (!response.ok) throw new Error();
        const result: Day = await response.json();
        if (result.date !== date || !Array.isArray(result.deliveries)) throw new Error();
        if (!controller.signal.aborted) {
          setData(result); setFailed(false);
          publish(prev => prev?.date === date && !prev.failed && JSON.stringify(prev.deliveries) === JSON.stringify(result.deliveries)
            ? prev : { date, deliveries: result.deliveries, failed:false });
        }
      } catch {
        if (!controller.signal.aborted) {
          setFailed(true);
          publish(prev => prev?.date === date && prev.failed ? prev : {date, failed:true, deliveries:prev?.date===date ? prev.deliveries:[]});
        }
      } finally { loading = false; }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [date, retry, publish]);
  if (failed) return <p className={styles.message} role="alert">Controleer de route. De oliebollenleveringen konden niet worden opgehaald. <button onClick={() => setRetry(n => n+1)}>Opnieuw ophalen</button></p>;
  if (!data) return <p className={styles.message} role="status">Winkelverdeling ophalen…</p>;
  return <ShopTable data={data} />;
}

export default function OliebollenDistribution({ date, onSelectDate, reloadKey, publish }: {
  publish: Publish;
  date: string; onSelectDate: (date: string) => void; reloadKey: number;
}) {
  const year = Number(date.slice(0,4));
  if (year < 2026 || year > 2099 || date.slice(5,7) !== '12') return null;
  const dates = pickupDates(year);
  const active = dates.includes(date);
  return <section className={styles.panel} aria-labelledby="oliebollen-verdeling">
    <div className={styles.header}>
      <h2 id="oliebollen-verdeling">Oliebollenverdeling</h2>
      <nav aria-label="Afhaaldagen oliebollen">{dates.map(d =>
        <button type="button" key={d} aria-pressed={d === date} onClick={() => { if (d !== date) onSelectDate(d); }}>{Number(d.slice(-2))} dec</button>
      )}</nav>
    </div>
    {active ? <DayDistribution key={date + ':' + reloadKey} date={date} publish={publish} /> :
      <p className={styles.message}>Geen winkelverdeling op {pickupDateLabel(date, false)}. Kies een afhaaldag hierboven om vooruit te kijken.</p>}
  </section>;
}
