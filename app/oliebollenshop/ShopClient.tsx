'use client';
import StrikWebsiteHeader from '../StrikWebsiteHeader';
import { useRef, useState } from 'react';
import { money, pickupDateLabel, pickupDateOf, pickupDates, beforePickupCutoff, PICKUP_COMMITMENT_VERSION, pricedLines, SHOPS, SLOTS, takingOrders, type ShopConfig, type OrderInput } from './model';
import OrderForm from './OrderForm';
import BakeryVideo from './BakeryVideo';
import WebshopExitDialog, { REGULAR_WEBSHOP_URL } from './WebshopExitDialog';
import styles from './shop.module.css';
export default function ShopClient({ config, preview = false }: { config: ShopConfig; preview?: boolean }) {
  const [store, setStore] = useState(''), [receipt, setReceipt] = useState<{ number: string; totalCents: number; mailStatus: string; slot: string; pickupDate: string } | null>(null);
  const [storeLocked, setStoreLocked] = useState(false);
  const [showWebshopExit, setShowWebshopExit] = useState(false);
  const attempt = useRef<{ store: string; configRevision: number } | null>(null);
  const open = takingOrders(config) && pickupDates(config.year).some(date => beforePickupCutoff(date));
  const selected = SHOPS.find(s => s.id === store);
  async function submit(order: OrderInput, id: string, pickupConfirmed?: boolean) {
    if (!pickupConfirmed) throw Object.assign(new Error('Bevestig eerst dat je de bestelling ophaalt en betaalt.'), { definitive: true });
    if (preview) { setReceipt({ number: 'VOORBEELD', totalCents: pricedLines(order, config).reduce((n, l) => n + l.paidQuantity * l.priceCents, 0), mailStatus: 'preview', slot: order.slot, pickupDate: pickupDateOf(order, config.year) }); window.scrollTo({ top: 0 }); return; }
    attempt.current ??= { store, configRevision: config.revision }; setStoreLocked(true);
    const response = await fetch('/api/oliebollenshop/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...attempt.current, order, pickupCommitmentVersion: PICKUP_COMMITMENT_VERSION, website: '' }) });
    const data = await response.json();
    if (!response.ok) {
      if ([400, 409].includes(response.status)) { attempt.current = null; setStoreLocked(false); }
      throw Object.assign(new Error(data.message || 'Bestellen is niet gelukt.'), { definitive: [400, 409].includes(response.status) });
    }
    setReceipt(data); window.scrollTo({ top: 0 });
  }
  return <>
    <StrikWebsiteHeader active="oliebollen" seasonalLink={{ label: 'Kerst', href: 'https://strik-patisserie.nl/nieuws/kerst-bestellijst/' }} onShopClick={() => setShowWebshopExit(true)} />
    <main className={`${styles.shop} ${styles.compactShop}`}><div className={styles.shopInner}>
    {preview && <p className={styles.demo}>Voorbeeld · je plaatst geen echte bestelling.</p>}
    {receipt ? <section className={`${styles.paper} ${styles.receipt}`}><span className={styles.eyebrow}>Een feestelijk vooruitzicht</span><h1>{preview ? 'Zo ziet de bevestiging eruit' : 'Dat wordt een heerlijke jaarwisseling!'}</h1><p>Noem in de winkel je naam of bestelnummer <b>{receipt.number}</b>. We pakken je bestelling bij het afhalen <b>vers voor je in</b>, zodat je met heerlijk verse oliebollen naar huis gaat.</p><div className={styles.receiptDetails}><p><b>{selected?.name}</b><br />{selected?.address}</p><p>{pickupDateLabel(receipt.pickupDate)}<br /><b>{SLOTS.find(s => s.id === receipt.slot)?.label}</b></p><p>Te betalen bij afhalen<br /><b>{money(receipt.totalCents)}</b></p></div><p>{receipt.mailStatus === 'sent' ? 'De bevestiging is per e-mail verstuurd.' : preview ? 'Dit voorbeeld is niet opgeslagen.' : 'Je bestelling is opgeslagen. De e-mailbevestiging volgt nog; bewaar voor de zekerheid je bestelnummer.'}</p><a href="https://strik-patisserie.nl/">Terug naar Strik →</a></section> : <>
      <section className={styles.compactIntro}><div><h1>Oliebollen bestellen</h1><p>Afhalen {config.year === 2026 ? 'van 28 t/m 31 december' : 'op 31 december'} {config.year} · betalen in de winkel.</p><p className={styles.deadline}>Bestel vóór 20:00 op de avond vóór je afhaaldag.</p></div><BakeryVideo /></section>
      <aside className={styles.regularShop} aria-label="Gewone webshop">
        <p>Ook taart, gebak of ander lekkers bestellen?</p>
        <a href={REGULAR_WEBSHOP_URL} target="_blank" rel="noopener noreferrer" aria-haspopup="dialog" onClick={event => { event.preventDefault(); setShowWebshopExit(true); }}>Naar de gewone webshop <span aria-hidden="true">↗</span><small>Opent in een nieuw tabblad</small></a>
      </aside>
      <section id="bestellen" className={styles.orderArea} aria-label="Kies je producten en afhaalwinkel">
      {!open && !preview ? <div className={`${styles.paper} ${styles.closed}`}><h2>{config.enabled ? 'Online bestellen is gesloten' : 'De oliebollenshop opent binnenkort'}</h2><p>{config.enabled ? 'Al besteld? Je bestelling blijft gewoon genoteerd. Je afhaaldag en winkel staan in je bevestiging.' : 'Binnenkort bestel je hier je oliebollen en appelbeignets voor Oud & Nieuw.'}</p></div> : <div className={styles.orderSurface}>
        <label className={`${styles.field} ${styles.storeChoice}`}>Waar haal je je bestelling op?<select required disabled={storeLocked} aria-describedby={!store ? 'pickup-store-hint' : undefined} value={store} onChange={e => setStore(e.target.value)}><option value="">Kies een winkel</option>{SHOPS.map(s => <option key={s.id} value={s.id}>{s.name} · {s.address}</option>)}</select></label>
        {!store && <p id="pickup-store-hint" className={styles.storeHint}><strong>Kies eerst je afhaalwinkel hierboven.</strong> Daarna kun je de aantallen invullen.</p>}
        <OrderForm config={config} preview={preview} store={store} photos compact onSubmit={submit} disabled={!store} />
      </div>}
      </section>
    </>}
    <footer className={styles.footer}><strong>Strik Patisserie</strong><span>Met liefde gemaakt · Sinds 1937</span><a href="https://strik-patisserie.nl/">Terug naar onze website ↗</a></footer>
  </div></main>
    {showWebshopExit && <WebshopExitDialog warnAboutOrder={!receipt && (open || preview)} onClose={() => setShowWebshopExit(false)} />}
  </>;
}
