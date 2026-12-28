'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { pickupDateLabel } from '../model';
import { COLUMNS } from '../crateOverview';
import { saveShopTrip } from './shopTripActions';
import { tripDay, type TripBook, type TripChange, type TripDemand } from './shopTrips';
import ShopTripHistory from './ShopTripHistory';
import ShopRunForm from './ShopRunForm';
import styles from './business.module.css';

type Run = { shop: string; extra: boolean };
function DayAmount({ total, remaining, extra }: { total: number; remaining: number; extra: number }) {
  const started = total > remaining;
  return <td>
    <strong>{total || '–'}</strong>
    {extra > 0 && <small className={styles.overPlan}>incl. {extra} extra</small>}
    {started && <small>{remaining ? 'nog ' + remaining : '✓ mee'}</small>}
  </td>;
}

export default function ShopTripsDesk({ year, dates, demand, initial, navigation }: {
  year: number; dates: string[]; demand: TripDemand; initial: TripBook; navigation: string;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const book = initial.revision >= saved.revision ? initial : saved;
  const [run, setRun] = useState<Run | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const shop = demand.shops.find(s => s.id === run?.shop);
  const rows = demand.shops.map(s=>({ shop:s, cells:COLUMNS.map(({id})=>tripDay(s,id,book)) }));
  const totals = COLUMNS.map((_,i) => rows.reduce((a,{cells})=>({
    total:a.total + cells[i].total, remaining:a.remaining + cells[i].remaining, extra:a.extra + cells[i].extra,
  }), {total:0,remaining:0,extra:0}));
  useEffect(() => {
    if (busy) return;
    const refresh = () => { if (!document.hidden) router.refresh(); };
    const timer = globalThis.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { globalThis.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [router, busy]);
  function open(next: Run | null) {
    if (inFlight.current) return;
    setError(''); setNotice(''); setRun(next);
  }
  async function save(change: TripChange, message: string, revision: number) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await saveShopTrip(year, demand.date, revision, change);
      if (result.book) setSaved(result.book);
      if (result.error) setError(result.error);
      else {
        setNotice(message);
        if (change.kind === 'day' || change.kind === 'extra') setRun(null);
      }
      return !result.error;
    } catch {
      setError('Opslaan kon niet worden bevestigd. Controleer de laatste invoer.');
      return false;
    } finally {
      router.refresh(); setBusy(false); inFlight.current = false;
    }
  }
  return <main className={styles.page} aria-busy={busy}>
    <h1>Winkelritten</h1>
    <nav className={styles.tabs+' '+styles.runDates} aria-label="Leverdag">{dates.map(date =>
      <Link key={date} href={'?'+navigation+'&dag='+date} aria-current={date===demand.date?'date':undefined}
        onClick={e=>{if(inFlight.current)e.preventDefault();}}>
        <span>{pickupDateLabel(date,false)}</span><span>{Number(date.slice(-2))} dec</span></Link>
    )}</nav>
    {run && shop ? <section className={styles.extraCard}>
      <button type="button" className={styles.backToDay} disabled={busy} onClick={()=>open(null)}>‹ Dagoverzicht</button>
      <div className={styles.runShops} role="group" aria-label="Winkel">
        {demand.shops.map(s=><button type="button" key={s.id} aria-pressed={shop.id===s.id}
          disabled={busy} onClick={()=>open({...run,shop:s.id})}>{s.name}</button>)}
      </div>
      <ShopRunForm key={shop.id} book={book} shop={shop} demand={demand} extra={run.extra} busy={busy} save={save}
        onChange={()=>{setNotice('');setError('');}}/>
    </section> : <div className={styles.tripTable}><table>
      <caption className={styles.tableLabel}>Dagtotaal per winkel in stuks, inclusief extra leveringen</caption>
      <thead><tr><th scope="col">Winkel</th>{COLUMNS.map(p=><th key={p.id} scope="col">{p.title}</th>)}
        <th scope="col" className={styles.runActions}>Levering</th></tr></thead>
      <tbody>{rows.map(({shop:s,cells})=><tr key={s.id}>
        <th scope="row">{s.name}</th>
        {cells.map((cell,i)=><DayAmount key={COLUMNS[i].id} {...cell}/>)}
        <td className={styles.runActions}>
          <button type="button" className={styles.primary} aria-label={'Meegeven aan '+s.name} disabled={busy}
            onClick={()=>open({shop:s.id,extra:false})}>Meegeven</button>
          <button type="button" disabled={busy} aria-label={'Extra levering voor '+s.name}
            onClick={()=>open({shop:s.id,extra:true})}>+ Extra</button>
        </td>
      </tr>)}</tbody>
      <tfoot><tr><th scope="row">Dagtotaal</th>{totals.map((cell,i)=><DayAmount key={COLUMNS[i].id} {...cell}/>)}
        <td className={styles.runActions}/></tr></tfoot>
    </table></div>}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    <ShopTripHistory key={shop?.id ?? 'all'} book={book} demand={demand} busy={busy} save={save} shop={shop}/>
  </main>;
}
