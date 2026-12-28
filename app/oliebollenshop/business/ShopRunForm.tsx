'use client';

import { useState, type FormEvent } from 'react';
import { extraQuantity, tripDay, type TripBook, type TripChange, type TripDemand, type TripShop } from './shopTrips';
import TripQuantity from './TripQuantity';
import styles from './business.module.css';

const names: Record<string, string> = { rozijnen: 'MET rozijnen', naturel: 'ZONDER rozijnen', appelbeignet: 'Appelbeignets' };

export default function ShopRunForm({ demand, shop, book, busy, extra, onChange, save }: {
  demand: TripDemand; shop: TripShop; book: TripBook; busy: boolean; extra: boolean;
  onChange: () => void;
  save: (change: TripChange, message: string, revision: number) => Promise<boolean>;
}) {
  const [draft, setDraft] = useState<Record<string,string>>({});
  const [revision, setRevision] = useState<number | null>(null);
  const rows = Object.entries(names).filter(([id])=>demand.products.some(p=>p.id===id)).map(([id,name])=>({
    id, name, quantity:extraQuantity(id,0,Number(draft[id] || 0)), day:tripDay(shop,id,book),
  }));
  const selected = rows.filter(r => r.quantity);
  const invalid = rows.some(r => r.quantity === null);
  const stale = revision !== null && revision !== book.revision;
  const total = selected.reduce((sum,r) => sum + (r.quantity ?? 0), 0);
  const fieldLabel = extra ? 'Extra stuks' : 'Stuks deze rit';
  const resultLabel = extra ? 'Dagtotaal mee' : 'Nog mee';
  function change(id: string, value: string) {
    onChange();
    setRevision(revision ?? book.revision);
    setDraft(current => ({ ...current, [id]:value }));
  }
  function clear() { setDraft({}); setRevision(null); }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || stale || invalid || !total) return;
    const lines = selected.map(({id,quantity}) => ({id:crypto.randomUUID(), product:id, full:0, loose:quantity!}));
    const summary = selected.map(r => '+' + r.quantity + ' ' + r.name).join(' · ');
    await save({ kind:extra ? 'extra' : 'day', shop:shop.id, lines },
      shop.name + (extra ? ' · Winkelverkoop · ' : ' · Meegegeven · ') + summary, revision ?? book.revision);
  }
  return <form className={styles.extraForm} onSubmit={submit}>
    <h2>{shop.name} · {extra ? 'Extra voor winkelverkoop' : 'Meegeven'}</h2>
    <div className={styles.extraHeader} aria-hidden="true">
      <span>Product</span><span>{fieldLabel}</span><span>{resultLabel}</span>
    </div>
    {rows.map(({id,name,quantity,day}) =>
      <div key={id} role="group" aria-label={name} className={styles.extraRow}>
        <div className={styles.extraProduct}>
          <strong>{name}</strong>
          <small>{day.sent} al mee{day.extra>0 && ' · waarvan '+day.extra+' extra'}</small>
        </div>
        <div className={styles.extraInput}>
          <span className={styles.mobileLabel}>{fieldLabel}</span>
          <TripQuantity product={id} label={name+' '+fieldLabel.toLowerCase()} disabled={busy}
            value={draft[id] ?? ''} onChange={value=>change(id,value)}/>
        </div>
        <div className={styles.extraNumber}><span className={styles.mobileLabel}>{resultLabel} </span>
          <strong>{quantity === null ? '–' : extra ? day.sent + quantity : Math.max(0, day.remaining - quantity)}</strong>
          {quantity !== null && extra && day.retail < day.sent && <small>waarvan {day.retail + quantity} voor winkelverkoop</small>}
          {quantity !== null && !extra && quantity > day.remaining && <small>{quantity - day.remaining} extra voor winkelverkoop</small>}
        </div>
      </div>)}
    {stale && <div role="alert" className={styles.error}>Er is intussen iets gewijzigd. Controleer wat al mee is.
      <button type="button" disabled={busy} onClick={()=>setRevision(book.revision)}>Aantallen gecontroleerd</button></div>}
    <div className={styles.extraFooter}>
      <output>{total && !invalid ? '+'+total+' stuks' : ''}</output>
      {!extra && !total && !invalid && rows.some(r=>r.day.remaining) && <button type="button" disabled={busy || stale}
        onClick={()=>rows.forEach(r=>change(r.id, String(r.day.remaining || '')))}>Vul restant in</button>}
      {revision!==null && <button type="button" onClick={()=>{ clear(); onChange(); }} disabled={busy}>Invoer wissen</button>}
      <button className={styles.primary} disabled={busy || stale || invalid || !total}>{busy ? 'Opslaan…' : (extra ? 'Extra meegegeven aan ' : 'Meegegeven aan ')+shop.name}</button>
    </div>
  </form>;
}
