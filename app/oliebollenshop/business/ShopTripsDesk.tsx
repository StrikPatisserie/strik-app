'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { pickupDateLabel, piecesPerCrate, shopCrateLabel } from '../model';
import { saveShopTrip } from './shopTripActions';
import { crateLabel, handoffLabel, looseStock, tripRows, type TripBook, type TripChange, type TripDemand } from './shopTrips';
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
  const [editPlan, setEditPlan] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [pieces, setPieces] = useState<string | null>(null);
  const [manualCrates, setManualCrates] = useState<number | null>(null);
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
  const maxCrates = capacity ? Math.floor(100000 / capacity) : 0;
  const crateInput = draft ?? (selected.cratesNeeded || '');
  const crateCount = Number(crateInput);
  const validCrates = Number.isSafeInteger(crateCount) && crateCount >= 1 && crateCount <= maxCrates;
  const defaultPieces = validCrates && capacity ? (crateCount === selected.cratesNeeded ? selected.remaining : crateCount * capacity) : '';
  const count = Number(pieces ?? defaultPieces);
  const validCount = validCrates && !!capacity && Number.isSafeInteger(count) && count >= crateCount && count <= crateCount * capacity;
  const totalCrates = rows.reduce((sum,row) => sum + (row.cratesNeeded ?? 0), 0);
  const totals = rows.reduce((a,r) => ({
    ordered:a.ordered+r.ordered, loose:a.loose+r.loose, sent:a.sent+r.sent, remaining:a.remaining+r.remaining,
    sentCrates:a.sentCrates+r.sentCrates, legacyPieces:a.legacyPieces+r.legacyPieces,
    day:a.day+r.day.sent, extra:a.extra+r.day.extra,
  }), { ordered:0, loose:0, sent:0, remaining:0, sentCrates:0, legacyPieces:0, day:0, extra:0 });
  const loose = looseStock(selected.shop, product?.id ?? '', demand, book);
  const latest = selected.last;
  useEffect(() => {
    if (busy || editPlan || draft !== null) return;
    const refresh = () => { if (!document.hidden) router.refresh(); };
    const timer = globalThis.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { globalThis.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, [router, busy, editPlan, draft]);
  function reset() {
    setDraft(null); setPieces(null); setManualCrates(null); setRevision(null); setEditPlan(false); setError(''); setNotice('');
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
    if (!capacity || !validCount) return;
    void save({kind:'dispatch', id:crypto.randomUUID(), shop:shopId, product:product.id, start:window.start, crates:crateCount, pieces:count},
      selected.shop.name + ' · ' + handoffLabel({crates:crateCount, quantity:count}) + ' meegegeven voor afhalen vanaf ' + window.start + '.');
  }
  function setCrateInput(value: string) {
    setManualCrates(Number(value) || null);
    setDraft(value); setPieces(null); setRevision(revision ?? book.revision); setNotice('');
  }
  function plan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const quantities = Object.fromEntries(demand.windows.map(w => [w.start, Number(form.get(w.start))]));
    void save({kind:'plan', shop:shopId, product:product.id, quantities}, 'Winkelvoorraad verdeeld voor ' + selected.shop.name + '.');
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
        <caption>{product.name} · in de winkel om {window.arrival}</caption>
        <thead><tr><th scope="col">Winkel</th><th scope="col">Besteld</th><th scope="col">Los gepland</th>
          <th scope="col">Mee dit tijdvak</th><th scope="col">Nog mee</th><th scope="col">Dagtotaal mee</th></tr></thead>
        <tbody>{rows.map(row=><tr key={row.shop.id}><th scope="row">{row.shop.name}
          <button type="button" className={styles.addRun} disabled={busy || editPlan} aria-label={'Extra levering voor '+row.shop.name}
            onClick={()=>switchRun(true,row.shop.id)}>+ Extra</button></th>
          <td>{row.ordered}</td><td>{row.loose}</td><td>{row.sent}{registeredCrates(row.sentCrates,row.legacyPieces)}</td><td><strong>{row.remaining} stuks</strong>
            {row.cratesNeeded !== null && <small>{shopCrateLabel(product.id, row.remaining)}</small>}</td>
          <td><strong>{row.day.sent}</strong>{row.day.extra>0 && <small className={styles.overPlan}>waarvan {row.day.extra} extra</small>}</td>
        </tr>)}</tbody>
        <tfoot><tr><th scope="row">Alle winkels</th><td>{totals.ordered}</td><td>{totals.loose}</td>
          <td>{totals.sent}{registeredCrates(totals.sentCrates,totals.legacyPieces)}</td><td><strong>{totals.remaining} stuks</strong>{capacity && <small>{crateLabel(totalCrates)}</small>}</td>
          <td><strong>{totals.day}</strong>{totals.extra>0 && <small>waarvan {totals.extra} extra</small>}</td></tr></tfoot>
      </table></div>
      <section className={styles.card}>
        <h2>Meegeven aan de winkel</h2>
        <form className={styles.filters} onSubmit={dispatch}>
          <label>Winkel<select disabled={busy} value={shopId} onChange={e=>{reset();setShop(e.target.value);}}>
            {demand.shops.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
          {capacity ? <>
            <div className={styles.crateField}><label htmlFor="trip-crates">Kratten deze rit (ook halfvolle)</label>
              <div className={styles.crateStepper}>
                <button type="button" aria-label="Eén krat minder" disabled={busy || editPlan || !(crateCount > 0)}
                  onClick={()=>setCrateInput(String(Math.max(0, Math.ceil(crateCount) - 1)))}>−</button>
                <input id="trip-crates" aria-describedby="trip-pieces" name="crates" type="number" inputMode="numeric" min="1" max={maxCrates} step="1" required
                  disabled={busy || editPlan} value={crateInput} onChange={e=>setCrateInput(e.target.value)}/>
                <button type="button" aria-label="Eén krat meer" disabled={busy || editPlan || crateCount >= maxCrates}
                  onClick={()=>setCrateInput(String(Math.max(1, Math.floor(crateCount) + 1)))}>+</button>
              </div></div>
            <label>Werkelijk aantal stuks
              <input id="trip-pieces" type="number" inputMode="numeric" min={1}
                max={maxCrates * capacity} step="1" required disabled={busy || editPlan}
                value={pieces ?? defaultPieces} onChange={e=>{
                  const value = e.target.value;
                  const minCrates = Math.ceil(Number(value)/capacity);
                  setDraft(value ? String(manualCrates && Number(value)>=manualCrates ? Math.max(manualCrates,minCrates) : minCrates) : '');
                  setRevision(revision ?? book.revision); setPieces(value); setNotice('');
                }}/>
              <small>Maximaal {capacity} per krat. Bestellingen zitten al in het totaal.</small>
            </label>
            <button disabled={busy || editPlan || !validCount} className={styles.primary}>Meegegeven ✓</button>
          </> : <p>Voor dit product is geen kratinhoud ingesteld.</p>}
        </form>
        {latest && <button disabled={busy || editPlan} type="button" onClick={()=>void save({kind:'undo', shop:shopId, product:product.id, id:latest.id}, 'Laatste invoer teruggedraaid voor '+selected.shop.name+'.')}>
          Laatste invoer terugdraaien · {handoffLabel(latest)}</button>}
      </section>
      </>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {notice && <p role="status" className={styles.notice}>{notice}</p>}
      <ShopTripHistory key={extraRun?shopId:'all'} book={book} demand={demand} busy={busy} save={save} shop={extraRun ? selected.shop : undefined}/>
      {!extraRun && (editPlan ? <form className={styles.form} onSubmit={plan}>
        <h2>Losse winkelvoorraad verdelen · {selected.shop.name}</h2><p>{selected.shop.extra[product.id] ?? 0} stuks {product.name.toLowerCase()} voor deze dag.</p>
        <div className={styles.fields}>{demand.windows.map(w=><label key={w.start}>Rit {w.arrival}
          <input type="number" min="0" step="1" inputMode="numeric" required name={w.start} defaultValue={loose[w.start]} /></label>)}</div>
        <div className={styles.buttons}><button className={styles.primary} disabled={busy}>Verdeling opslaan</button>
          <button type="button" disabled={busy} onClick={reset}>Annuleren</button></div>
      </form> : <section className={styles.card}>
        <h2>Losse winkelvoorraad · {selected.shop.name}</h2>
        <p>{selected.shop.extra[product.id] ?? 0} stuks {product.name.toLowerCase()} voor deze dag. We vullen de latere ritten waar mogelijk aan tot een halve krat. De rest gaat met de eerste rit mee.</p>
        {(selected.shop.extra[product.id] ?? 0)>0 && <div className={styles.buttons}><button disabled={busy} onClick={()=>{reset();setRevision(book.revision);setEditPlan(true);}}>Verdelen over ritten</button></div>}
      </section>)}
    </> : <p className={styles.empty}>Er zijn nog geen producten voor deze dag.</p>}
  </main>;
}
