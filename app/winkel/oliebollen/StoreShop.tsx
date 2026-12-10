'use client';
import Link from 'next/link';
import { useRef, useState } from 'react';
import OrderForm from '../../oliebollenshop/OrderForm';
import { money, pricedLines, SHOPS, SLOTS, type OrderInput, type ShopConfig } from '../../oliebollenshop/model';
import shopStyles from '../../oliebollenshop/shop.module.css';
import styles from './desk.module.css';
type Receipt = { number: string; totalCents: number; lines: ReturnType<typeof pricedLines>; slot: string; mailStatus: string; name: string };
export default function StoreShop({ config, stores, overviewStores = stores, initialStore = '', preview = false }: { config: ShopConfig; stores: string[]; overviewStores?: string[]; initialStore?: string; preview?: boolean }) {
  const defaultStore = overviewStores.length === 1 ? overviewStores[0] : stores.includes(initialStore) ? initialStore : stores.length === 1 ? stores[0] : '';
  const [store, setStore] = useState(stores.includes(initialStore) ? initialStore : defaultStore);
  const [receipt, setReceipt] = useState<Receipt | null>(null), [formKey, setFormKey] = useState(0), [locked, setLocked] = useState(false);
  const attempt = useRef<{ store: string; configRevision: number } | null>(null);
  const selected = SHOPS.find(s => s.id === store);
  const canViewPickup = overviewStores.includes(store);
  const pickupStore = canViewPickup ? store : overviewStores[0] || '';
  const pickupUrl = preview && process.env.NODE_ENV === 'development' ? `/preview/oliebollen${overviewStores.length === 1 ? `?ipad=${overviewStores[0]}` : ''}` : `/winkel/oliebollen?jaar=${config.year}&winkel=${pickupStore}`;
  async function submit(order: OrderInput, id: string) {
    if (preview) {
      const lines = pricedLines(order, config);
      setReceipt({ number: 'VOORBEELD', name: order.name, lines, slot: order.slot, totalCents: lines.reduce((n, l) => n + l.paidQuantity * l.priceCents, 0), mailStatus: 'preview' });
    } else {
      attempt.current ??= { store, configRevision: config.revision }; setLocked(true);
      const response = await fetch('/api/oliebollenshop/manage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'order', id, year: config.year, ...attempt.current, order }) });
      const result = await response.json();
      if (!response.ok) {
        if (response.status === 400) { attempt.current = null; setLocked(false); }
        throw Object.assign(new Error(result.message || 'Opslaan is niet bevestigd. Probeer dezelfde bestelling opnieuw.'), { definitive: response.status === 400 });
      }
      setReceipt({ ...result, name: order.name });
    }
    window.scrollTo({ top: 0 });
  }
  function nextOrder() { setReceipt(null); setStore(defaultStore); setLocked(false); attempt.current = null; setFormKey(n => n + 1); }
  return <div className={`${styles.page} ${styles.storeShop}`}>
    <header className={styles.header}><div><Link href="/winkel" className={styles.back}>← Winkel</Link><p className={styles.eyebrow}>Winkelshop · oud & nieuw {config.year}</p><h1>Oliebollen bestellen</h1><p>Voer de bestelling samen met de klant in. Betalen bij afhalen op 31 december.</p></div></header>
    <nav className={styles.workflowNav} aria-label="Oliebollen"><span aria-current="page">＋ Bestelling invoeren</span><Link href={pickupUrl}>✓ Afhalen</Link></nav>
    {preview && <p className={shopStyles.demo}>Voorbeeld — er wordt niets opgeslagen en geen mail verstuurd.</p>}
    {receipt ? <section className={styles.savedOrder} aria-live="polite"><span className={styles.savedIcon}>✓</span><h2>{preview ? 'Zo wordt de bestelling opgeslagen' : 'Bestelling opgeslagen'}</h2><h3>{receipt.name}</h3><p><b>{receipt.number}</b> · {selected?.name}<br />31 december · {SLOTS.find(s => s.id === receipt.slot)?.label}</p><div className={styles.receiptLines}>{receipt.lines.map(l => <p key={l.productId}><b>{l.quantity} ×</b> {l.name}{l.freeQuantity > 0 && <small>incl. {l.freeQuantity} gratis</small>}</p>)}</div><p className={styles.receiptTotal}>Te betalen bij afhalen <b>{money(receipt.totalCents)}</b></p><p className={styles.small}>{preview ? 'Deze voorbeeldbestelling staat niet in de echte afhaallijst.' : 'Deze bestelling staat direct in de afhaallijst van deze winkel.'} {receipt.mailStatus === 'sent' ? 'De klant heeft een bevestiging per mail ontvangen.' : ['failed', 'pending', 'uncertain'].includes(receipt.mailStatus) ? 'De mail is nog niet bevestigd; laat de afhaalwinkel dit controleren.' : ''}</p><div className={styles.savedActions}><button className={shopStyles.primary} onClick={nextOrder}>＋ Volgende bestelling</button><Link href={pickupUrl}>{canViewPickup ? 'Naar de afhaallijst →' : 'Naar eigen afhaallijst →'}</Link></div></section> : <>
      <label className={`${shopStyles.field} ${styles.shopChoice}`}>Afhaalwinkel<select aria-label="Afhaalwinkel" aria-describedby="afhaalwinkel-hint" disabled={locked || stores.length === 1} value={store} onChange={e => setStore(e.target.value)}><option value="">Kies de winkel</option>{SHOPS.filter(s => stores.includes(s.id)).map(s => <option key={s.id} value={s.id}>{s.name} · {s.address}</option>)}</select><small id="afhaalwinkel-hint" className={styles.entryHint}>{!selected ? 'Kies waar de klant de bestelling komt ophalen.' : canViewPickup ? 'Je kunt ook een bestelling voor een andere afhaalwinkel invoeren.' : `Deze bestelling komt in de afhaallijst van ${selected.name}.`}</small></label>
      <OrderForm key={formKey} config={config} internal photos disabled={!store} onSubmit={submit} />
    </>}
  </div>;
}
