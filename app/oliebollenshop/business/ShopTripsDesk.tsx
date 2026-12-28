'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { pickupDateLabel, piecesPerCrate, shopCrateLabel } from '../model';
import { saveShopTrip } from './shopTripActions';
import { crateLabel, tripLoad, tripRows, type TripBook, type TripChange, type TripDemand } from './shopTrips';
import TripQuantity from './TripQuantity';
import ShopTripHistory from './ShopTripHistory';
import ShopExtraRun from './ShopExtraRun';
import styles from './business.module.css';

function registeredCrates(crates: number, legacyPieces: number) {
  if (!crates) return null;
  return <small>{crateLabel(crates)}{legacyPieces > 0 && ' + ' + legacyPieces + ' stuks'}</small>;
}

export default function ShopTripsDesk({ year, dates, demand, initial, navigation }: {
  year: number; dates: string[]; demand: TripDemand; initial: TripBook; navigation: string;
}) {
  const router = useRouter();
  const [saved, setSaved] = useState(initial);
  const book = initial.revision >= saved.revision ? initial : saved;
  const [productId, setProduct] = useState(demand.products[0]?.id ?? '');
  const [selectedStart, setStart] = useState(demand.windows[0].start);
  const [shopId, setShop] = useState<string>(demand.shops[0].id);
  const [extraRun, setExtraRun] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [revision, setRevision] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const product = demand.products.find(p => p.id === productId) ?? demand.products[0];
  const window = demand.windows.find(w => w.start === selectedStart) ?? demand.windows[0];
  const rows = tripRows(demand, book, product?.id ?? '', window.start);
  const selected = rows.find(row => row.shop.id === shopId)!;
  const capacity = piecesPerCrate(product?.id ?? '');
  const pieces = draft ?? String(selected.remaining || '');
  const count = Number(pieces);
  const load = tripLoad(product?.id ?? '',count);
  const totalCrates = rows.reduce((sum,row) => sum + (row.cratesNeeded ?? 0), 0);
  const totals = rows.reduce((a,r) => ({
    ordered:a.ordered+r.ordered, loose:a.loose+r.loose, sent:a.sent+r.sent, remaining:a.remaining+r.remaining,
    sentCrates:a.sentCrates+r.sentCrates, legacyPieces:a.legacyPieces+r.legacyPieces,
    day:a.day+r.day.sent, extra:a.extra+r.day.extra,
  }), { ordered:0, loose:0, sent:0, remaining:0, sentCrates:0, legacyPieces:0, day:0, extra:0 });
  useEffect(() => {
    if (busy || draft !== null) return;
    const refresh = () => { if (!document.hidden) router.refresh(); };
    const timer = globalThis.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { globalThis.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [router, busy, draft]);
  function reset() {
    setDraft(null); setRevision(null); setError(''); setNotice('');
  }
  function switchRun(extra: boolean, shop = shopId) {
    if (busy || (extra === extraRun && shop === shopId)) return;
    reset(); setShop(shop); setExtraRun(extra);
  }
  async function save(change: TripChange, message: string, expectedRevision = revision ?? book.revision) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await saveShopTrip(year, demand.date, expectedRevision, change);
      reset();
      if (result.book) setSaved(result.book);
      if (result.error) setError(result.error);
      else setNotice(message);
      return !result.error;
    } catch {
      reset();
      setError('Opslaan kon niet worden bevestigd. Controleer de laatste invoer.');
      return false;
    } finally {
      router.refresh(); setBusy(false); inFlight.current = false;
    }
  }
  function dispatch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!load || busy) return;
    void save({kind:'dispatch', id:crypto.randomUUID(), shop:shopId, product:product.id, start:window.start, pieces:count},
      selected.shop.name + ' · ' + count + ' ' + product.name.toLowerCase() + ' meegegeven.');
  }
  return <main className={styles.page} aria-busy={busy}>
    <h1>Winkelritten</h1>
    <nav className={styles.tabs+' '+styles.runDates} aria-label="Leverdag">{dates.map(date =>
      <Link key={date} href={'?'+navigation+'&dag='+date} aria-current={date===demand.date?'date':undefined}
        onClick={e=>{if(inFlight.current)e.preventDefault();}}>
        <span>{pickupDateLabel(date,false)}</span><span>{Number(date.slice(-2))} dec</span></Link>
    )}</nav>
    {product ? <>
      <div className={styles.runModes} role="group" aria-label="Soort levering">
        <button type="button" disabled={busy} aria-pressed={!extraRun} onClick={()=>switchRun(false)}>Geplande rit</button>
        <button type="button" disabled={busy} aria-pressed={extraRun} onClick={()=>switchRun(true)}>+ Extra levering</button>
      </div>
      {extraRun ? <section className={styles.extraCard}>
        <div className={styles.runShops} role="group" aria-label="Winkel voor extra levering">
          {demand.shops.map(s=><button type="button" key={s.id} aria-pressed={shopId===s.id}
            disabled={busy} onClick={()=>switchRun(true,s.id)}>{s.name}</button>)}
        </div>
        <ShopExtraRun key={shopId} book={book} shop={selected.shop} demand={demand} busy={busy} save={save}
          onChange={()=>{setNotice('');setError('');}}/>
      </section> : <>
      <div className={styles.filters}>
        <label>In de winkel om<select disabled={busy} value={window.start} onChange={e=>{reset();setStart(e.target.value);}}>
          {demand.windows.map(w=><option key={w.start} value={w.start}>{w.arrival} · afhalen vanaf {w.start}</option>)}
        </select></label>
        <label>Product<select disabled={busy} value={product.id} onChange={e=>{reset();setProduct(e.target.value);}}>
          {demand.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      </div>
      <div className={styles.tripTable}><table>
        <caption className={styles.tableLabel}>{product.name} · in de winkel om {window.arrival}</caption>
        <thead><tr><th scope="col">Winkel</th><th scope="col">Besteld</th><th scope="col">Winkel gepland</th>
          <th scope="col">Mee dit tijdvak</th><th scope="col">Nog mee</th><th scope="col">Dagtotaal mee</th></tr></thead>
        <tbody>{rows.map(row=><tr key={row.shop.id}><th scope="row">{row.shop.name}
          <button type="button" className={styles.addRun} disabled={busy} aria-label={'Extra levering voor '+row.shop.name}
            onClick={()=>switchRun(true,row.shop.id)}>+ Extra</button></th>
          <td>{row.ordered}</td><td>{row.loose}</td><td>{row.sent}{registeredCrates(row.sentCrates,row.legacyPieces)}</td><td><strong>{row.remaining} stuks</strong>
            {row.remaining > 0 && row.cratesNeeded !== null && <small>{shopCrateLabel(product.id, row.remaining)}</small>}</td>
          <td><strong>{row.day.sent}</strong>{row.day.extra>0 && <small className={styles.overPlan}>waarvan {row.day.extra} extra</small>}</td>
        </tr>)}</tbody>
        <tfoot><tr><th scope="row">Alle winkels</th><td>{totals.ordered}</td><td>{totals.loose}</td>
          <td>{totals.sent}{registeredCrates(totals.sentCrates,totals.legacyPieces)}</td><td><strong>{totals.remaining} stuks</strong>{capacity && totalCrates > 0 && <small>{crateLabel(totalCrates)}</small>}</td>
          <td><strong>{totals.day}</strong>{totals.extra>0 && <small>waarvan {totals.extra} extra</small>}</td></tr></tfoot>
      </table></div>
      <form className={styles.sendRun} onSubmit={dispatch}>
        <label>Winkel<select disabled={busy} value={shopId} onChange={e=>{reset();setShop(e.target.value);}}>
          {demand.shops.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
        </select></label>
        <div><strong>Aantal stuks</strong>
          <TripQuantity product={product.id} label="Aantal stuks" value={pieces} required disabled={busy}
            onChange={value=>{setDraft(value);setRevision(revision ?? book.revision);setNotice('');setError('');}}/>
        </div>
        <button disabled={busy || !load} className={styles.primary}>Meegegeven ✓</button>
      </form>
      </>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {notice && <p role="status" className={styles.notice}>{notice}</p>}
      <ShopTripHistory key={extraRun?shopId:'all'} book={book} demand={demand} busy={busy} save={save} shop={extraRun ? selected.shop : undefined}/>
    </> : <p className={styles.empty}>Er zijn nog geen producten voor deze dag.</p>}
  </main>;
}
