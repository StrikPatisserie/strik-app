'use client';

import { useEffect, useState } from 'react';
import { pickupDates } from '../../oliebollenshop/model';
import type { Dispatch } from '../../oliebollenshop/business/dispatch';
import { oliebollenDayTable, type DistributionDay } from './oliebollenDayTable';
import { isGennepRouteDay } from './shopRoutes';
import styles from './OliebollenDistribution.module.css';

type Day = DistributionDay & { finalImportedAt?: string };
export type DispatchState = { date: string; deliveries: Dispatch[]; failed: boolean; finalImportedAt?: string };
type Publish = React.Dispatch<React.SetStateAction<DispatchState | null>>;
const numbers = new Intl.NumberFormat('nl-NL');
const businessUrl = (date: string) => '/feestdagen/oud-en-nieuw/b2b?jaar='+date.slice(0,4)+'&van=dagstart&dag='+date;

function Actions({ date }: { date: string }) {
  return <details className={styles.actions}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
    }}
    onKeyDown={event => {
      if (event.key === 'Escape') {
        event.currentTarget.open = false;
        event.currentTarget.querySelector('summary')?.focus();
      }
    }}>
    <summary aria-label="Meer opties voor oliebollen" title="Printen en afvinken">
      <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <circle cx="4" cy="10" r="1.7"/><circle cx="10" cy="10" r="1.7"/><circle cx="16" cy="10" r="1.7"/>
      </svg>
    </summary>
    <div>
      <a href={'/api/bakkerij-logistiek/oliebollen?pdf=1&date='+date}>Krattenlijst (PDF)</a>
      <a href={'/api/bakkerij-logistiek/oliebollen?pdf=verdeelvellen&date='+date}>Verdeelvellen (PDF)</a>
      <a href={'/feestdagen/oud-en-nieuw/b2b/winkelritten?jaar='+date.slice(0,4)+'&van=dagstart'}>Ritten</a>
    </div>
  </details>;
}

function ShopTable({ data }: { data: Day }) {
  const { columns, rows, totals, total } = oliebollenDayTable(data);
  const reserved = isGennepRouteDay(data.date) && !rows.some(row => /^(?:ah|albert\s*heijn)\s*gennep\b/i.test(row.name));
  return <div className={styles.scroll}>
    {data.checks?.map((message,i) => <p role="status" key={i} className={styles.message}>Controleer · {message}</p>)}
    <table aria-label="Oliebollen per klant in stuks">
      <thead><tr>
        <th scope="col">Klant</th>
        {columns.map((label,i) => <th scope="col" key={i}>{label}</th>)}
      </tr></thead>
      <tbody>
      {reserved && <tr>
        <th scope="row">AH Gennep · rit C</th>
        <td colSpan={columns.length}>{data.finalImportedAt ? 'Controleer bon · geen aantallen' : 'Aantallen volgen'}</td>
      </tr>}
      {rows.map(row => <tr key={row.id}>
        <th scope="row">
          <div className={styles.customer}>
            <span>{row.name}{row.round !== null && ' · ronde '+row.round}</span>
            {'note' in row && typeof row.note==='string' && <small>{row.note}</small>}
            {row.extras.length > 0 && <span className={styles.extra}>
              <b aria-hidden="true">!</b>{row.extras.join(' · ')}
            </span>}
            {row.missingAddress && <a className={styles.warning} href={businessUrl(data.date)+'&tab=plan'}
              title="Deze levering staat zonder adres niet in de route">Adres ontbreekt</a>}
          </div>
        </th>
        {row.quantities.map((n,i) => <td key={i}>{numbers.format(n)}</td>)}
      </tr>)}</tbody>
      <tfoot><tr>
        <th scope="row">Dagtotaal <span>{numbers.format(total)} st.</span></th>
        {totals.map((n,i) => <td key={i}>{numbers.format(n)}</td>)}
      </tr></tfoot>
    </table>
  </div>;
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
          publish(prev => prev?.date === date && !prev.failed && prev.finalImportedAt === result.finalImportedAt && JSON.stringify(prev.deliveries) === JSON.stringify(result.deliveries)
            ? prev : { date, deliveries: result.deliveries, failed:false, finalImportedAt: result.finalImportedAt });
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
  if (!data) return <p className={styles.message} role="status">Bestellingen ophalen…</p>;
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
      <h2 id="oliebollen-verdeling">Oliebollen</h2>
      <nav aria-label="Afhaaldagen oliebollen">{dates.map(d =>
        <button type="button" key={d} aria-pressed={d === date} onClick={() => { if (d !== date) onSelectDate(d); }}>{Number(d.slice(-2))} dec</button>
      )}</nav>
      {active && <Actions key={date} date={date} />}
    </div>
    {active && <DayDistribution key={date + ':' + reloadKey} date={date} publish={publish} />}
  </section>;
}
