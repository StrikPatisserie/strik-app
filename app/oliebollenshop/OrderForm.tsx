'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { money, normalizeInput, pricedLines, PREFERRED_PICKUP_SLOT, beforePickupCutoff, isNewYearsEve, pickupDateLabel, pickupDates, slotsForDate, type OrderInput, type ShopConfig } from './model';
import QuantityPicker from './QuantityPicker';
import CheckoutReview, { type CheckoutSummary } from './CheckoutReview';
import styles from './shop.module.css';
export default function OrderForm({ config, initialDate, preview = false, store = '', disabled = false, internal = false, photos = false, compact = false, onSubmit }: { config: ShopConfig; initialDate?: string; preview?: boolean; store?: string; disabled?: boolean; internal?: boolean; photos?: boolean; compact?: boolean; onSubmit: (data: OrderInput, id: string, pickupConfirmed?: boolean) => Promise<void> }) {
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [bonusProductId, setBonusProductId] = useState('naturel');
  const [name, setName] = useState(''), [phone, setPhone] = useState(''), [email, setEmail] = useState('');
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (internal || preview) return;
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, [internal, preview]);
  const dates = pickupDates(config.year).filter(date => internal || preview || beforePickupCutoff(date, now));
  const [chosenDate, setChosenDate] = useState(initialDate ?? (dates.length === 1 ? dates[0] : ''));
  const pickupDate = dates.includes(chosenDate) ? chosenDate : '';
  const newYearsEve = isNewYearsEve(pickupDate);
  const [slot, setSlot] = useState<string>(() => newYearsEve ? PREFERRED_PICKUP_SLOT : '');
  const pickupHintId = useId(), dayGroup = useId();
  function changeDate(date: string) {
    setChosenDate(date);
    if (!slotsForDate(date).some(s => s.id === slot)) setSlot(isNewYearsEve(date) ? PREFERRED_PICKUP_SLOT : '');
  }
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [hasRetry, setHasRetry] = useState(false);
  const retry = useRef<{ id: string; body: OrderInput } | null>(null);
  const sending = useRef(false);
  const [review, setReview] = useState<CheckoutSummary | null>(null);
  const locked = busy || disabled || hasRetry;
  const quick = internal && compact;
  let lines: ReturnType<typeof pricedLines> = [];
  try { lines = pricedLines({ quantities, bonusProductId }, config); } catch { /* Missing draft prices cannot be ordered. */ }
  const total = lines.reduce((s, l) => s + l.paidQuantity * l.priceCents, 0), free = lines.reduce((s, l) => s + l.freeQuantity, 0);
  function submit(event: React.FormEvent) {
    event.preventDefault(); if (sending.current || disabled) return;
    setError('');
    try {
      const body = retry.current?.body ?? normalizeInput({ name, phone, email, pickupDate, slot, quantities, bonusProductId }, config, !internal);
      if (internal) { void send(body, false); return; }
      const reviewLines = pricedLines(body, config);
      setReview({ order: body, lines: reviewLines, total: reviewLines.reduce((sum, line) => sum + line.paidQuantity * line.priceCents, 0) });
    } catch (e) { setError(e instanceof Error ? e.message : 'Controleer je bestelling.'); }
  }
  async function send(body: OrderInput, pickupConfirmed: boolean) {
    if (sending.current || disabled || (!internal && !pickupConfirmed)) return;
    sending.current = true;
    const request = retry.current || { id: crypto.randomUUID(), body };
    retry.current = request; setHasRetry(true); setBusy(true); setError('');
    try { await onSubmit(request.body, request.id, pickupConfirmed); retry.current = null; setHasRetry(false); setReview(null); }
    catch (e) {
      if (e instanceof Error && (e as Error & { definitive?: boolean }).definitive) { retry.current = null; setHasRetry(false); setReview(null); }
      setError(e instanceof Error ? e.message : 'Versturen is niet bevestigd. Probeer opnieuw; je bestelling wordt niet dubbel aangemaakt.');
    } finally { sending.current = false; setBusy(false); }
  }
  return <><form onSubmit={submit} className={`${styles.orderForm} ${compact ? styles.compactForm : ''} ${quick ? styles.quickForm : ''}`}>
    {internal ? <label className={styles.field}>Afhaaldag
      <select required disabled={locked} value={pickupDate} onChange={event => changeDate(event.target.value)}>
        <option value="">Kies je afhaaldag</option>
        {dates.map(date => <option key={date} value={date}>{pickupDateLabel(date)}</option>)}
      </select>
    </label> : <fieldset className={styles.pickupDays} disabled={locked}>
      <legend>Afhaaldag</legend>
      <div>{dates.map(date => <label key={date} className={isNewYearsEve(date) ? styles.celebrationDay : undefined}>
        <input type="radio" name={dayGroup} required value={date} checked={date === pickupDate} onChange={() => changeDate(date)} />
        <span>{pickupDateLabel(date, false)}</span>
      </label>)}</div>
    </fieldset>}
    <div className={styles.promo}><strong>10 oliebollen + 1 gratis</strong>{!quick && <span>{compact ? 'Ook bij gemengd. De gratis oliebollen tellen we erbij.' : 'Naturel en rozijnen mag je combineren. De gratis oliebollen tellen we hieronder automatisch erbij op.'}</span>}</div>
    <QuantityPicker photos={photos} products={config.products} quantities={quantities} onChange={setQuantities} disabled={locked} />
    {free > 0 && <label className={styles.field}>Je {free === 1 ? 'gratis oliebol' : `${free} gratis oliebollen`}<select disabled={locked} value={bonusProductId} onChange={e => setBonusProductId(e.target.value)}>{config.products.filter(p => p.active && ['naturel', 'rozijnen'].includes(p.id)).map(p => <option value={p.id} key={p.id}>{p.name}</option>)}</select></label>}
    <div className={styles.checkoutGrid}><section className={styles.detailsPanel}><h2>{internal ? "Klant & afhalen" : "Waar mogen we je bestelling klaarzetten?"}</h2>
    <div className={styles.fields}><label className={styles.field}>Naam<input required maxLength={120} autoComplete="name" disabled={locked} value={name} onChange={e => setName(e.target.value)} /></label><label className={styles.field}>Telefoonnummer<input type="tel" required maxLength={40} autoComplete="tel" disabled={locked} value={phone} onChange={e => setPhone(e.target.value)} /></label><label className={styles.field}>E-mailadres{internal ? ' (optioneel)' : ''}<input type="email" required={!internal} maxLength={254} autoComplete="email" disabled={locked} value={email} onChange={e => setEmail(e.target.value)} /></label>
      <div><label className={styles.field}>Afhaaltijd
        <select value={pickupDate ? slot : ''} aria-describedby={newYearsEve ? pickupHintId : undefined} required disabled={locked || !pickupDate} onChange={e => setSlot(e.target.value)}>
          <option value="">{pickupDate ? 'Kies je tijdvak' : 'Kies eerst je afhaaldag'}</option>
          {slotsForDate(pickupDate).map(s => <option key={s.id} value={s.id}>{newYearsEve && s.id === PREFERRED_PICKUP_SLOT ? '14:00–16:30 · Aanbevolen' : s.label}</option>)}
        </select>
      </label>
      {newYearsEve && <small id={pickupHintId} className={styles.pickupHint}>{quick ? 'Op oudjaarsdag is het in de middag rustiger.' : <><strong>Tip voor oudjaarsdag</strong> · Tussen 14:00 en 16:30 is het meestal rustiger in de winkel.</>}</small>}</div>
    </div>
    </section><aside className={styles.summaryPanel}>
    {lines.length > 0 && <div className={styles.summary}><strong>Dit krijg je mee</strong>{!quick && lines.map(l => <div key={l.productId}><span>{l.quantity} × {l.name}{l.freeQuantity > 0 && <small>waarvan {l.freeQuantity} gratis</small>}</span><b>{money(l.paidQuantity * l.priceCents)}</b></div>)}<div className={styles.total}><span>{quick ? 'Totaal incl. btw' : 'Te betalen bij afhalen'}</span><strong>{money(total)}</strong></div><small>{quick ? `${lines.reduce((n, l) => n + l.quantity, 0)} stuks${free ? `, inclusief ${free} gratis` : ''} · betalen bij afhalen` : 'Alle prijzen zijn inclusief btw.'}</small></div>}
    {!lines.length && !quick && <div className={styles.summary}><strong>Jouw bestelling</strong><p>Kies hierboven hoeveel je wilt bestellen.</p></div>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    <button className={styles.primary} type="submit" disabled={busy || disabled || !lines.length || !total}>{busy ? 'Bestelling wordt opgeslagen…' : hasRetry ? 'Dezelfde bestelling opnieuw proberen' : internal ? 'Bestelling opslaan' : `Bestellen · ${money(total)}`}</button>
    <p className={styles.hint}>{quick ? 'E-mail ingevuld? De klant krijgt een bevestiging en herinnering.' : internal ? 'Met een e-mailadres ontvangt de klant een bevestiging en drie uur vóór je afhaaltijdvak een herinnering.' : 'Je betaalt in de winkel. Je krijgt een bevestiging per e-mail en drie uur vóór je afhaaltijdvak een herinnering.'}</p>
    </aside></div>
  </form>{review && !internal && <CheckoutReview summary={review} store={store} year={config.year} busy={busy} retry={hasRetry} error={error} onBack={() => setReview(null)} onConfirm={() => { void send(review.order, true); }} />}</>;
}
