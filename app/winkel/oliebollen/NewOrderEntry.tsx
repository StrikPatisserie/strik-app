'use client';
import { useRef, useState } from 'react';
import OrderForm from '../../oliebollenshop/OrderForm';
import { money, pickupDateLabel, pickupDateOf, pricedLines, SHOPS, SLOTS, type OrderInput, type ShopConfig } from '../../oliebollenshop/model';
import shopStyles from '../../oliebollenshop/shop.module.css';
import styles from './desk.module.css';

type Receipt = { number: string; totalCents: number; slot: string; pickupDate: string; mailStatus: string; name: string; store: string; payByInvoice: boolean };
export default function NewOrderEntry({ config, stores, initialStore, initialDate, ipadStore, preview, onSaved, onLockChange, onClose }: {
  config: ShopConfig; stores: string[]; initialStore: string; initialDate: string; preview: boolean;
  ipadStore?: string;
  onSaved: (store: string, order: OrderInput, id: string) => void;
  onLockChange: (locked: boolean) => void; onClose: () => void;
}) {
  const defaultStore = stores.includes(initialStore) ? initialStore : stores.length === 1 ? stores[0] : '';
  const [store, setStore] = useState(defaultStore), [locked, setLocked] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null), [formKey, setFormKey] = useState(0);
  const [payByInvoice, setPayByInvoice] = useState(false);
  const attempt = useRef<{ store: string; configRevision: number; payByInvoice: boolean } | null>(null);
  function lock(value: boolean) { setLocked(value); onLockChange(value); }
  async function submit(order: OrderInput, id: string) {
    attempt.current ??= { store, configRevision: config.revision, payByInvoice };
    const savedStore = attempt.current.store;
    lock(true);
    let result: Omit<Receipt, 'name' | 'store'>;
    if (preview) {
      const lines = pricedLines(order, config);
      result = { number: 'VOORBEELD', payByInvoice, totalCents: lines.reduce((n, l) => n + l.paidQuantity * l.priceCents, 0), slot: order.slot, pickupDate: pickupDateOf(order, config.year), mailStatus: 'preview' };
    } else {
      const endpoint = ipadStore ? '/api/oliebollenshop/afhalen' : '/api/oliebollenshop/manage';
      const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'order', id, year: config.year, ipadStore, ...attempt.current, order }) });
      const data = await response.json();
      if (!response.ok) {
        const definitive = response.status >= 400 && response.status < 500;
        if (definitive) { attempt.current = null; lock(false); }
        throw Object.assign(new Error(data.message || 'Opslaan is niet bevestigd. Probeer dezelfde bestelling opnieuw.'), { definitive });
      }
      result = data;
    }
    setReceipt({ ...result, name: order.name, store: savedStore });
    attempt.current = null; lock(false);
    onSaved(savedStore, { ...order, payByInvoice: result.payByInvoice }, id);
  }
  function nextOrder() { setReceipt(null); setPayByInvoice(false); setStore(defaultStore); setFormKey(n => n + 1); }
  if (receipt) return <section className={styles.quickReceipt} aria-live="polite">
    <h3>✓ {preview ? 'Voorbeeld opgeslagen' : 'Bestelling opgeslagen'}</h3>
    <p><strong>{receipt.name}</strong> · {receipt.number}</p>
    <p>{SHOPS.find(s => s.id === receipt.store)?.name}<br />{pickupDateLabel(receipt.pickupDate)} · {SLOTS.find(s => s.id === receipt.slot)?.label}</p>
    <p>{receipt.payByInvoice ? 'Op factuur' : 'Te betalen bij afhalen'} · <strong>{money(receipt.totalCents)}</strong></p>
    {receipt.mailStatus === 'sent' && <p className={styles.small}>De bevestigingsmail is verstuurd.</p>}
    {['failed', 'pending', 'uncertain'].includes(receipt.mailStatus) && <p className={shopStyles.error}>De bestelling is opgeslagen. De bevestigingsmail is nog niet bevestigd; laat de afhaalwinkel dit controleren.</p>}
    <div className={styles.confirmActions}><button type="button" className={shopStyles.primary} onClick={nextOrder}>＋ Volgende bestelling</button><button type="button" onClick={onClose}>Terug naar afhalen</button></div>
  </section>;
  return <div className={styles.quickEntry}>
    <label className={shopStyles.field}>Afhaalwinkel<select disabled={locked || stores.length === 1} value={store} onChange={event => setStore(event.target.value)}>{!defaultStore && <option value="" disabled>Kies een winkel</option>}{SHOPS.filter(s => stores.includes(s.id)).map(s => <option key={s.id} value={s.id}>{s.name.replace('Strik ', '')} · {s.address}</option>)}</select></label>
    <label className={styles.invoiceToggle}><input type="checkbox" disabled={locked} checked={payByInvoice} onChange={event => setPayByInvoice(event.target.checked)} />Betaalt op factuur</label>
    <OrderForm key={formKey} config={config} initialDate={initialDate} store={store} internal compact disabled={!store} onSubmit={submit} />
  </div>;
}
