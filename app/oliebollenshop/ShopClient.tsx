'use client';
import Image from 'next/image';
import { useRef, useState } from 'react';
import { money, pricedLines, SHOPS, SLOTS, takingOrders, type ShopConfig, type OrderInput } from './model';
import OrderForm from './OrderForm';
import styles from './shop.module.css';
export default function ShopClient({ config, preview = false }: { config: ShopConfig; preview?: boolean }) {
  const [store, setStore] = useState(''), [receipt, setReceipt] = useState<{ number: string; totalCents: number; mailStatus: string; slot: string } | null>(null);
  const [storeLocked, setStoreLocked] = useState(false);
  const attempt = useRef<{ store: string; configRevision: number } | null>(null);
  const open = takingOrders(config);
  const selected = SHOPS.find(s => s.id === store);
  async function submit(order: OrderInput, id: string) {
    if (preview) { setReceipt({ number: 'VOORBEELD', totalCents: pricedLines(order, config).reduce((n, l) => n + l.paidQuantity * l.priceCents, 0), mailStatus: 'preview', slot: order.slot }); return; }
    attempt.current ??= { store, configRevision: config.revision }; setStoreLocked(true);
    const response = await fetch('/api/oliebollenshop/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...attempt.current, order, website: '' }) });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 400) { attempt.current = null; setStoreLocked(false); }
      throw Object.assign(new Error(data.message || 'Bestellen is niet gelukt.'), { definitive: response.status === 400 });
    }
    setReceipt({ ...data, slot: order.slot });
  }
  return <main className={styles.shop}><div className={styles.shopInner}>
    <header className={styles.brand}><Image src="/STRIK_LOGO_2021_BW.png" alt="Strik Patisserie" width={110} height={100} /><span>Sinds 1937 · samen het jaar uit</span></header>
    {preview && <p className={styles.demo}>Voorbeeld — je plaatst geen echte bestelling en er wordt geen mail verstuurd.</p>}
    {receipt ? <section className={styles.paper}><span className={styles.eyebrow}>Tot 31 december</span><h1>{preview ? 'Zo ziet de bevestiging eruit' : 'Je bestelling staat genoteerd!'}</h1><p>Noem in de winkel je naam of bestelnummer <b>{receipt.number}</b>. We pakken je bestelling dan voor je in.</p><p><b>{selected?.name}</b><br />{selected?.address}</p><p>31 december {config.year} · {SLOTS.find(s => s.id === receipt.slot)?.label}</p><p>Te betalen bij afhalen: <b>{money(receipt.totalCents)}</b></p><p>{receipt.mailStatus === 'sent' ? 'De bevestiging is per e-mail verstuurd.' : preview ? 'Dit voorbeeld is niet opgeslagen.' : 'Je bestelling is opgeslagen. De e-mailbevestiging volgt nog; bewaar voor de zekerheid je bestelnummer.'}</p><a href="https://strik-patisserie.nl/">Terug naar Strik →</a></section> : <>
      <div className={styles.intro}><span className={styles.eyebrow}>Oud & nieuw · 31 december {config.year}</span><h1>Een heerlijke<br />jaarwisseling.</h1><p>Bestel je oliebollen en appelbeignets vooraf.<br />Op 31 december haal je ze op in jouw Strik-winkel.</p></div>
      {!open && !preview ? <section className={styles.paper}><h2>{config.enabled ? 'Online bestellen is gesloten' : 'De oliebollenshop opent binnenkort'}</h2><p>{config.enabled ? 'Al besteld? Je bestelling blijft gewoon genoteerd. Kom op 31 december naar de afgesproken winkel.' : 'Binnenkort bestel je hier je oliebollen en appelbeignets voor Oud & Nieuw.'}</p></section> : <section className={styles.paper}>
        <label className={styles.field}>Waar haal je je bestelling op?<select required disabled={storeLocked} value={store} onChange={e => setStore(e.target.value)}><option value="">Kies een winkel</option>{SHOPS.map(s => <option key={s.id} value={s.id}>{s.name} · {s.address}</option>)}</select></label>
        <OrderForm config={config} onSubmit={submit} disabled={!store} />
        <p className={styles.hint}>Bestellen kan tot 30 december om 20:00.</p>
      </section>}
      <footer className={styles.footer}>Vers voor je klaargemaakt · Betalen bij afhalen<br /><a href="https://strik-patisserie.nl/">Strik Patisserie</a></footer>
    </>}
  </div></main>;
}
