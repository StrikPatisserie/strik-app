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
    if (preview) { setReceipt({ number: 'VOORBEELD', totalCents: pricedLines(order, config).reduce((n, l) => n + l.paidQuantity * l.priceCents, 0), mailStatus: 'preview', slot: order.slot }); window.scrollTo({ top: 0 }); return; }
    attempt.current ??= { store, configRevision: config.revision }; setStoreLocked(true);
    const response = await fetch('/api/oliebollenshop/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...attempt.current, order, website: '' }) });
    const data = await response.json();
    if (!response.ok) {
      if (response.status === 400) { attempt.current = null; setStoreLocked(false); }
      throw Object.assign(new Error(data.message || 'Bestellen is niet gelukt.'), { definitive: response.status === 400 });
    }
    setReceipt({ ...data, slot: order.slot }); window.scrollTo({ top: 0 });
  }
  return <main className={styles.shop}><div className={styles.shopInner}>
    <header className={styles.brand}><a href="https://strik-patisserie.nl/" aria-label="Strik Patisserie"><Image src="/STRIK_LOGO_2021_BW.png" alt="Strik Patisserie" width={110} height={100} /></a><span>Oud & nieuw {config.year}<small>Met liefde gemaakt. Sinds 1937.</small></span><a className={styles.headerLink} href="#bestellen">{open || preview ? 'Bestel voor 31 december ↗' : '31 december · Strik'}</a></header>
    {preview && <p className={styles.demo}>Voorbeeld — je plaatst geen echte bestelling en er wordt geen mail verstuurd.</p>}
    {receipt ? <section className={`${styles.paper} ${styles.receipt}`}><span className={styles.eyebrow}>Een feestelijk vooruitzicht</span><h1>{preview ? 'Zo ziet de bevestiging eruit' : 'Dat wordt een heerlijke jaarwisseling!'}</h1><p>Noem in de winkel je naam of bestelnummer <b>{receipt.number}</b>. We pakken je bestelling dan voor je in.</p><div className={styles.receiptDetails}><p><b>{selected?.name}</b><br />{selected?.address}</p><p>31 december {config.year}<br /><b>{SLOTS.find(s => s.id === receipt.slot)?.label}</b></p><p>Te betalen bij afhalen<br /><b>{money(receipt.totalCents)}</b></p></div><p>{receipt.mailStatus === 'sent' ? 'De bevestiging is per e-mail verstuurd.' : preview ? 'Dit voorbeeld is niet opgeslagen.' : 'Je bestelling is opgeslagen. De e-mailbevestiging volgt nog; bewaar voor de zekerheid je bestelnummer.'}</p><a href="https://strik-patisserie.nl/">Terug naar Strik →</a></section> : <>
      <section className={styles.hero}><div className={styles.heroCopy}><span className={styles.eyebrow}>De lekkerste afsluiting van het jaar</span><h1>Het jaar uit.<br /><em>Met een <br />gouden randje.</em></h1><p>Een tafel vol gezelligheid, een schaal vol oliebollen. Bestel jouw favorieten van Strik en haal ze op 31 december op.</p><a className={styles.heroButton} href="#bestellen">{open || preview ? 'Kies jouw favorieten' : 'Bekijk de oliebollenshop'} <span aria-hidden="true">↓</span></a><small>Naturel, met rozijnen & appelbeignets</small></div><div className={styles.heroVisual}><div className={styles.heroPhoto}><Image src="/oud-en-nieuw/naturel.webp" alt="Goudbruine oliebollen op een feestelijke schaal" fill preload sizes="(max-width: 700px) 90vw, 540px" /></div><div className={styles.offerSeal}><span>Een extraatje van Strik</span><strong>10 + 1</strong><b>gratis</b><small>ook lekker gemengd</small></div><span className={styles.sparkle} aria-hidden="true">✦</span></div></section>
      <div className={styles.howItWorks}><p><b>01</b><span>Kies je favorieten<small>Mix naturel en rozijnen</small></span></p><p><b>02</b><span>Kies je winkel & tijdvak<small>Afhalen op 31 december</small></span></p><p><b>03</b><span>Haal op & geniet<small>Je betaalt in de winkel</small></span></p></div>
      <section id="bestellen" className={styles.orderArea}><div className={styles.sectionHeading}><span className={styles.eyebrow}>Voor een smakelijk nieuw begin</span><h2>Wat zet jij op tafel?</h2><p>Bestellen kan tot 30 december om 20:00.</p></div>
      {!open && !preview ? <div className={`${styles.paper} ${styles.closed}`}><h2>{config.enabled ? 'Online bestellen is gesloten' : 'De oliebollenshop opent binnenkort'}</h2><p>{config.enabled ? 'Al besteld? Je bestelling blijft gewoon genoteerd. Kom op 31 december naar de afgesproken winkel.' : 'Binnenkort bestel je hier je oliebollen en appelbeignets voor Oud & Nieuw.'}</p></div> : <div className={styles.orderSurface}>
        <label className={`${styles.field} ${styles.storeChoice}`}>Waar haal je je bestelling op?<select required disabled={storeLocked} value={store} onChange={e => setStore(e.target.value)}><option value="">Kies een winkel</option>{SHOPS.map(s => <option key={s.id} value={s.id}>{s.name} · {s.address}</option>)}</select></label>
        <OrderForm config={config} photos onSubmit={submit} disabled={!store} />
      </div>}
      </section>
      <section className={styles.feast}><div className={styles.feastPhoto}><Image src="/oud-en-nieuw/feesttafel.webp" alt="Een feestelijk gedekte tafel met appelbeignets en oliebollen van Strik" fill sizes="(max-width: 700px) 100vw, 650px" /></div><div><span className={styles.eyebrow}>Nog eentje dan?</span><h2>Voor de laatste<br />lekkere momenten<br /><em>van het jaar.</em></h2><p>Deel ze met de mensen om je heen. Op een mooie oudejaarsavond en een heerlijk nieuw jaar!</p></div></section>
    </>}
    <footer className={styles.footer}><strong>Strik Patisserie</strong><span>Met liefde gemaakt · Sinds 1937</span><a href="https://strik-patisserie.nl/">Terug naar onze website ↗</a></footer>
  </div></main>;
}
