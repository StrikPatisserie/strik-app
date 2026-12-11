'use client';

import { useEffect, useState } from 'react';
import { estimatedReservedCrates, pickupDateLabel, pickupDates } from '../../oliebollenshop/model';
import type { ShopDistribution } from '../../oliebollenshop/shopDistribution';
import styles from './OliebollenDistribution.module.css';

function ShopTable({ data }: { data: ShopDistribution }) {
  const [detail, setDetail] = useState(false);
  const totals = data.products.map((_, i) => data.stores.reduce((n, store) => n + store.lines[i].ordered + store.lines[i].extra, 0));
  return <>
    <div className={styles.legend}>
      <p>Klantbestellingen inclusief gratis stuks, plus extra winkelvoorraad.</p>
      <label><input type="checkbox" checked={detail} onChange={event => setDetail(event.target.checked)} /> Toon uitsplitsing</label>
    </div>
    <div className={styles.scroll}>
      <table>
        <caption>Te bezorgen in stuks op {pickupDateLabel(data.date, false)}</caption>
        <thead><tr><th scope="col">Winkel</th>{data.products.map(p => <th scope="col" key={p.id}>{p.name}</th>)}<th scope="col">Totaal</th></tr></thead>
        <tbody>{data.stores.map(store => <tr key={store.id}>
          <th scope="row">{store.name.replace(/^Strik /, '')}</th>
          {store.lines.map(line => {
            const pieces = line.ordered + line.extra;
            const crates = estimatedReservedCrates(line.id, pieces);
            return <td key={line.id}>
              <strong>{pieces}</strong>
              {crates !== null && crates > 0 && <small>± {crates.toLocaleString('nl-NL')} {crates === 1 || !Number.isInteger(crates) ? 'krat' : 'kratten'}</small>}
              {detail && <small>{line.ordered} besteld + {line.extra} extra</small>}
            </td>;
          })}
          <td><strong>{store.lines.reduce((n, line) => n + line.ordered + line.extra, 0)}</strong></td>
        </tr>)}</tbody>
        <tfoot><tr><th scope="row">Totaal</th>{totals.map((n, i) => <td key={data.products[i].id}>{n}</td>)}<td>{totals.reduce((a,b) => a+b, 0)}</td></tr></tfoot>
      </table>
    </div>
  </>;
}

function DayDistribution({ date }: { date: string }) {
  const [data, setData] = useState<ShopDistribution | null>(null);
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
        const result: ShopDistribution = await response.json();
        if (result.date !== date) throw new Error();
        if (!controller.signal.aborted) { setData(result); setFailed(false); }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally { loading = false; }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [date, retry]);
  if (failed) return <p className={styles.message} role="alert">De winkelverdeling kon niet worden opgehaald. <button onClick={() => setRetry(n => n+1)}>Opnieuw ophalen</button></p>;
  if (!data) return <p className={styles.message} role="status">Winkelverdeling ophalen…</p>;
  return <ShopTable data={data} />;
}

export default function OliebollenDistribution({ date, onSelectDate, reloadKey }: {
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
    {active ? <DayDistribution key={date + ':' + reloadKey} date={date} /> :
      <p className={styles.message}>Geen winkelverdeling op {pickupDateLabel(date, false)}. Kies een afhaaldag hierboven om vooruit te kijken.</p>}
  </section>;
}
