'use client';

import { useState, type FormEvent } from 'react';
import { piecesPerCrate } from '../model';
import { extraQuantity, tripDay, type TripBook, type TripChange, type TripDemand, type TripShop } from './shopTrips';
import styles from './business.module.css';

type Draft = Record<string, { full?: string; loose?: string }>;
const names: Record<string, string> = { rozijnen: 'MET rozijnen', naturel: 'ZONDER rozijnen', appelbeignet: 'Appelbeignets' };

export default function ShopExtraRun({ demand, shop, book, busy, onChange, save }: {
  demand: TripDemand; shop: TripShop; book: TripBook; busy: boolean;
  onChange: () => void;
  save: (change: TripChange, message: string, revision: number) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Draft>({});
  const [revision, setRevision] = useState<number | null>(null);
  const rows = ['rozijnen','naturel','appelbeignet'].flatMap(id => {
    const capacity = piecesPerCrate(id);
    if (!capacity || !demand.products.some(p => p.id === id)) return [];
    const full = Number(draft[id]?.full || 0), loose = Number(draft[id]?.loose || 0);
    return [{ id, name:names[id], capacity, full, loose, quantity:extraQuantity(id,full,loose), day:tripDay(shop,id,book) }];
  });
  const selected = rows.filter(r => r.quantity);
  const invalid = rows.some(r => r.quantity === null);
  const stale = revision !== null && revision !== book.revision;
  const total = selected.reduce((sum,r) => sum + (r.quantity ?? 0), 0);
  function change(id: string, field: 'full' | 'loose', value: string) {
    onChange();
    setRevision(revision ?? book.revision);
    setDraft(current => ({ ...current, [id]:{ ...current[id], [field]:value } }));
  }
  function clear() { setDraft({}); setRevision(null); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale || invalid || !total) return;
    const lines = selected.map(({id,full,loose}) => ({id:crypto.randomUUID(), product:id, full, loose}));
    const summary = selected.map(r => '+' + r.quantity + ' ' + r.name).join(' · ');
    if (await save({ kind:'extra', shop:shop.id, lines }, shop.name + ' · Extra meegegeven · ' + summary, revision ?? book.revision)) clear();
  }
  return <form className={styles.extraForm} onSubmit={submit}>
    <h2>Extra levering · {shop.name}</h2>
    <p>Vul alleen in wat er nu extra meegaat.</p>
    <div className={styles.extraHeader} aria-hidden="true">
      <span>Product</span><span>Volle kratten</span><span>Losse stuks</span><span>Nu extra</span><span>Totaal na rit</span>
    </div>
    {rows.map(({id,name,capacity,full,loose,quantity,day}) =>
      <div key={id} role="group" aria-label={name} className={styles.extraRow}>
        <div className={styles.extraProduct}>
          <strong>{name}</strong>
          <small>{day.planned} gepland · {day.sent} al mee</small>
          {day.extra > 0 && <small className={styles.overPlan}>waarvan {day.extra} extra</small>}
        </div>
        <div>
          <span className={styles.mobileLabel}>Volle kratten</span>
          <div className={styles.crateStepper}>
            <button type="button" aria-label={name+' één krat minder'} disabled={busy || full < 1}
              onClick={()=>change(id,'full',String(full-1))}>−</button>
            <input aria-label={name+' volle kratten'} type="number" inputMode="numeric" min="0" step="1" max={Math.floor(100000/capacity)}
              placeholder="0" disabled={busy} value={draft[id]?.full ?? ''} onChange={e=>change(id,'full',e.target.value)}/>
            <button type="button" aria-label={name+' één krat meer'} disabled={busy || full >= Math.floor(100000/capacity)}
              onClick={()=>change(id,'full',String(full+1))}>+</button>
          </div>
          <small>{capacity} per krat</small>
        </div>
        <div>
          <span className={styles.mobileLabel}>Losse stuks</span>
          <div className={styles.crateStepper}>
            <input aria-label={name+' losse stuks'} type="number" inputMode="numeric" min="0" step="1" max={100000}
              placeholder="0" disabled={busy} value={draft[id]?.loose ?? ''} onChange={e=>change(id,'loose',e.target.value)}/>
            <button type="button" aria-label={name+' een halve krat erbij'} disabled={busy || extraQuantity(id,full,loose+capacity/2) === null}
              onClick={()=>change(id,'loose',String(loose+capacity/2))}>+½</button>
          </div>
          <small>½ krat = {capacity/2}</small>
        </div>
        <div className={styles.extraNumber}><span className={styles.mobileLabel}>Nu extra </span>
          <b>{quantity ? '+'+quantity : '–'}</b></div>
        <div className={styles.extraNumber}><span className={styles.mobileLabel}>Totaal na rit </span>
          <strong>{quantity === null ? '–' : day.sent + quantity}</strong></div>
      </div>)}
    {invalid && <p role="alert" className={styles.error}>Controleer de aantallen. Gebruik hele kratten en losse stuks.</p>}
    {stale && <div role="alert" className={styles.error}>Er is intussen iets gewijzigd. Controleer wat al mee is.
      <button type="button" disabled={busy} onClick={()=>setRevision(book.revision)}>Aantallen gecontroleerd</button></div>}
    <div className={styles.extraFooter}>
      <output>{total && !invalid ? '+'+total+' stuks' : ''}</output>
      <button type="button" onClick={()=>{ clear(); onChange(); }} disabled={busy || revision===null}>Invoer wissen</button>
      <button className={styles.primary} disabled={busy || stale || invalid || !total}>{busy ? 'Opslaan…' : 'Extra meegegeven aan '+shop.name}</button>
    </div>
  </form>;
}
