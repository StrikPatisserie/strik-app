'use client';

import { useState, type FormEvent } from 'react';
import { pickupDateLabel, piecesPerCrate } from '../model';
import { EXTRA_RUN, handoffLabel, loadLabel, type Handoff, type TripBook, type TripChange, type TripDemand, type TripShop } from './shopTrips';
import styles from './business.module.css';

type Props = {
  book: TripBook; demand: TripDemand; busy: boolean;
  shop?: TripShop;
  save: (change: TripChange, message: string, revision: number) => Promise<boolean>;
};
type Selection = { kind: 'edit' | 'remove'; id: string; revision: number };
const timestamp = new Intl.DateTimeFormat('nl-NL', { timeZone:'Europe/Amsterdam', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });

function EditTrip({ entry, demand, busy, onSave, onCancel }: {
  entry: Handoff; demand: TripDemand; busy: boolean;
  onSave: (change: TripChange) => void; onCancel: () => void;
}) {
  const [product, setProduct] = useState(entry.product);
  const [crates, setCrates] = useState(String(entry.crates ?? ''));
  const [pieces, setPieces] = useState(String(entry.quantity));
  const capacity = piecesPerCrate(product);
  const extra = entry.start === EXTRA_RUN;
  const count = extra && capacity ? Math.ceil(Number(pieces)/capacity) : Number(crates);
  const valid = capacity !== null && Number.isSafeInteger(count) && count >= 1 && count * capacity <= 100000 && Number.isSafeInteger(Number(pieces)) && Number(pieces)>=count && Number(pieces)<=count*capacity;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!valid) return;
    const data = new FormData(e.currentTarget);
    onSave({ kind:'edit', id:entry.id, shop:String(data.get('shop')), product, start:extra ? EXTRA_RUN : String(data.get('start')), crates:count, pieces:Number(pieces) });
  }
  return <form className={styles.form} onSubmit={submit}>
    <h3>{extra ? 'Extra levering wijzigen' : 'Registratie wijzigen'}</h3>
    <div className={styles.fields}>
      <label>Winkel<select name="shop" defaultValue={entry.shop} disabled={busy}>{demand.shops.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Product<select value={product} onChange={e=>setProduct(e.target.value)} disabled={busy}>{demand.products.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      {!extra && <><label>In de winkel om<select name="start" defaultValue={entry.start} disabled={busy}>{demand.windows.map(w=><option key={w.start} value={w.start}>{w.arrival} · afhalen vanaf {w.start}</option>)}</select></label>
      <label>Aantal kratten<input type="number" inputMode="numeric" min="1" step="1" max={capacity ? Math.floor(100000/capacity) : undefined}
        required value={crates} onChange={e=>setCrates(e.target.value)} disabled={busy || !capacity}/></label></>}
      <label>{extra ? 'Extra stuks in deze rit' : 'Werkelijk aantal stuks'}<input type="number" inputMode="numeric" min={extra ? 1 : count || 1} step="1" max={extra ? 100000 : capacity && count ? count*capacity : undefined}
        required value={pieces} onChange={e=>setPieces(e.target.value)} disabled={busy || !capacity}/></label>
    </div>
    <output>{valid ? (extra ? loadLabel(product,Number(pieces)) : handoffLabel({crates:count,quantity:Number(pieces)})) : capacity ? capacity+' stuks per krat' : 'Voor dit product is geen kratinhoud ingesteld.'}</output>
    <div className={styles.buttons}><button className={styles.primary} disabled={busy || !valid}>Wijziging opslaan</button>
      <button type="button" disabled={busy} onClick={onCancel}>Annuleren</button></div>
  </form>;
}

export default function ShopTripHistory({ book, demand, busy, save, shop: filter }: Props) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const newestFirst = book.handoffs.filter(e=>!filter || e.shop===filter.id).reverse();
  const active = newestFirst.filter(e=>!e.undone);
  const removed = newestFirst.filter(e=>e.undone);
  async function apply(change: TripChange, message: string, revision: number) {
    await save(change, message, revision);
    setSelection(null);
  }
  function row(entry: Handoff) {
    const shop = demand.shops.find(s=>s.id===entry.shop)?.name ?? entry.shop;
    const product = demand.products.find(p=>p.id===entry.product)?.name ?? entry.product;
    const extra = entry.start === EXTRA_RUN;
    const quantity = extra ? loadLabel(entry.product,entry.quantity) + (entry.crates && entry.quantity >= (piecesPerCrate(entry.product) ?? Infinity) ? ' ('+entry.quantity+' stuks)' : '') : handoffLabel(entry);
    const label = shop+' · '+product+' · '+quantity;
    const selected = selection?.id===entry.id ? selection : null;
    return <li key={entry.id} className={styles.tripEntry}>
      <div className={styles.tripSummary}><div>{extra && <b className={styles.runBadge}>Extra</b>}<strong>{label}</strong>
        <small>{!extra && 'Afhalen vanaf '+entry.start+' · '}Ingevoerd {timestamp.format(new Date(entry.at))} door {entry.by}</small>
        {entry.edited && <small>Gewijzigd {timestamp.format(new Date(entry.edited.at))} door {entry.edited.by}</small>}
      </div>
      {entry.undone ? <button type="button" disabled={busy} onClick={()=>void apply({kind:'restore',id:entry.id,shop:entry.shop,product:entry.product},'Registratie hersteld voor '+shop+'.',book.revision)}>Herstellen</button>
        : !selected && <div className={styles.buttons}>
          <button type="button" disabled={busy} onClick={()=>setSelection({kind:'edit',id:entry.id,revision:book.revision})}>Wijzigen</button>
          <button className={styles.removeTrip} type="button" disabled={busy} onClick={()=>setSelection({kind:'remove',id:entry.id,revision:book.revision})}>Verwijderen</button>
        </div>}
      </div>
      {!entry.undone && selected?.kind==='edit' && <EditTrip entry={entry} demand={demand} busy={busy} onCancel={()=>setSelection(null)}
        onSave={change=>void apply(change,'Registratie gewijzigd.',selected.revision)}/>}
      {!entry.undone && selected?.kind==='remove' && <div className={styles.form}>
        <p>Deze registratie verwijderen? {quantity} vervalt uit het meegegeven totaal van {shop}.</p>
        <div className={styles.buttons}><button className={styles.removeTrip} type="button" disabled={busy}
          onClick={()=>void apply({kind:'undo',id:entry.id,shop:entry.shop,product:entry.product},'Registratie verwijderd voor '+shop+'.',selected.revision)}>Ja, verwijderen</button>
          <button type="button" disabled={busy} onClick={()=>setSelection(null)}>Annuleren</button></div>
      </div>}
    </li>;
  }
  return <section className={styles.card}>
    <h2>Ritregistraties{filter && ' · '+filter.name} · {pickupDateLabel(demand.date,false)}</h2>
    {active.length ? <ul>{active.map(row)}</ul> : <p>Geen actieve ritregistraties voor deze dag.</p>}
    {removed.length>0 && <details className={styles.tripHistory}><summary>Verwijderde registraties ({removed.length})</summary><ul>{removed.map(row)}</ul></details>}
  </section>;
}
