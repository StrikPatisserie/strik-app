'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { blankOrder, dateLabel, locationLabel, matchesSearch, reminderLabel, slotLabel, SLOTS, STORES, type Order, type OrderInput } from './model';
import styles from './page.module.css';
const endpoint = '/api/christmas-store-orders';
const euros = (c: number) => (c / 100).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' });
async function post(body: unknown) {
  const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Opslaan is niet bevestigd. Probeer opnieuw.');
  return result.order as Order;
}
function Editor({ original, store, year, stores, onClose, onSaved }: { original: Order | null; store: string; year: number; stores: string[]; onClose: () => void; onSaved: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [form, setForm] = useState<OrderInput>(() => original?.data || blankOrder(store, year));
  const [id] = useState(() => original?.id || crypto.randomUUID());
  const [amount, setAmount] = useState(original?.data.amountCents == null ? '' : (original.data.amountCents / 100).toFixed(2).replace('.', ','));
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const update = <K extends keyof OrderInput>(key: K, value: OrderInput[K]) => setForm(f => ({ ...f, [key]: value }));
  useEffect(() => { dialog.current?.showModal(); }, []);
  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const cents = amount.trim() === '' ? null : Math.round(Number(amount.replace(',', '.')) * 100);
      if (cents !== null && !Number.isFinite(cents)) throw new Error('Controleer het totaalbedrag.');
      await post({ action: 'save', id, revision: original?.revision || 0, data: { ...form, amountCents: cents } });
      onSaved();
    } catch (e) { setError(e instanceof Error ? e.message : 'Opslaan is niet gelukt.'); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className={styles.dialog} onCancel={e => { if (busy) e.preventDefault(); else onClose(); }}>
    <form onSubmit={submit}>
      <header className={styles.dialogHeader}><div><p className={styles.eyebrow}>Kerst met een Strik</p><h2>{original ? 'Bestelling wijzigen' : 'Nieuwe kerstbestelling'}</h2></div><button type="button" className={styles.close} disabled={busy} onClick={onClose} aria-label="Sluiten">×</button></header>
      <div className={styles.formBody}>
        <p className={styles.help}>Neem het bestelnummer en de klantgegevens over van de papieren bestelbon.</p>
        <div className={styles.fields}>
          <label>Winkel<select value={form.store} onChange={e => update('store', e.target.value)}>{STORES.filter(s => stores.includes(s.id)).map(s => <option value={s.id} key={s.id}>{s.name} · {s.address}</option>)}</select></label>
          <label>Bestelnummer<input required maxLength={30} autoFocus value={form.orderNumber} onChange={e => update('orderNumber', e.target.value)} placeholder="Bijvoorbeeld 334" /></label>
          <label>Naam klant<input required maxLength={150} value={form.name} onChange={e => update('name', e.target.value)} autoComplete="off" /></label>
          <label>Telefoonnummer<input required type="tel" maxLength={40} value={form.phone} onChange={e => update('phone', e.target.value)} autoComplete="off" /></label>
        </div>
        <section className={styles.formSection}>
          <h3>Wanneer en waar?</h3>
          <div className={styles.fields}><label>Datum<input required type="date" value={form.date} onChange={e => update('date', e.target.value)} /></label><label>Afhalen of bezorgen<select value={form.mode} onChange={e => update('mode', e.target.value as OrderInput['mode'])}><option value="pickup">Afhalen bij deze winkel</option><option value="delivery">Bezorgen</option></select></label></div>
          {form.mode === 'pickup' ? <fieldset className={styles.slots}><legend>Afhaaltijdvak</legend>{SLOTS.map(s => <label key={s.id} className={form.slot === s.id ? styles.slotSelected : ''}><input required type="radio" name="slot" checked={form.slot === s.id} onChange={() => update('slot', s.id)} /><span className={styles.dot} style={{ background: s.color }} />{s.label}</label>)}</fieldset> : <><p className={styles.deliveryNote}>Bezorgen tussen 08:00 en 16:00 · één bezorgpoging. Bezorgkosten volgens de bestelbon: € 9,95.</p><div className={styles.fields}><label className={styles.wide}>Straat en huisnummer<input required maxLength={200} value={form.street} onChange={e => update('street', e.target.value)} /></label><label>Postcode<input required maxLength={10} value={form.postcode} onChange={e => update('postcode', e.target.value)} /></label><label>Woonplaats<input required maxLength={100} value={form.city} onChange={e => update('city', e.target.value)} /></label></div></>}
        </section>
        <section className={styles.formSection}>
          <h3>Herinnering per e-mail</h3>
          <label className={styles.check}><input type="checkbox" checked={form.emailConsent} onChange={e => update('emailConsent', e.target.checked)} />Klant heeft op de bon aangevinkt: ik wil mijn nummer en tijdvak per mail ontvangen</label>
          <label>E-mailadres<input type="email" required={form.emailConsent} maxLength={254} value={form.email} onChange={e => update('email', e.target.value)} autoComplete="off" /></label>
          <p className={styles.help}>Bij toestemming versturen we de herinnering op de dag ervoor vanaf 16:00. Bij opslaan wordt geen mail verstuurd.</p>
        </section>
        <section className={styles.formSection}>
          <h3>Voor de winkel</h3>
          <div className={styles.fields}><label>Totaalbedrag incl. btw (optioneel)<input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00" /></label><label>Ingevoerd door<input required maxLength={100} value={form.enteredBy} onChange={e => update('enteredBy', e.target.value)} placeholder="Je naam" /></label></div>
          <label className={styles.check}><input type="checkbox" checked={form.paid} onChange={e => update('paid', e.target.checked)} />Al betaald</label>
          <label>Afwijkende bestelling / bijzonderheden (optioneel)<textarea rows={3} maxLength={3000} value={form.notes} onChange={e => update('notes', e.target.value)} placeholder="Alleen wat de winkel moet weten" /></label>
        </section>
        {error && <p className={styles.error} role="alert">{error}</p>}
      </div>
      <footer className={styles.dialogFooter}><button type="button" disabled={busy} onClick={onClose}>Annuleren</button><button className={styles.primary} disabled={busy} type="submit">{busy ? 'Opslaan…' : 'Bestelling opslaan'}</button></footer>
    </form>
  </dialog>;
}
export default function OrderLog({ stores, initialYear }: { stores: string[]; initialYear: number }) {
  const [year, setYear] = useState(initialYear), [store, setStore] = useState(stores.length === 1 ? stores[0] : 'all');
  const [date, setDate] = useState(''), [search, setSearch] = useState(''), [status, setStatus] = useState('active');
  const [orders, setOrders] = useState<Order[]>([]), [loading, setLoading] = useState(true), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [edit, setEdit] = useState<Order | null | undefined>(undefined), [busy, setBusy] = useState('');
  const requestId = useRef(0);
  const reload = useCallback(async () => {
    const request = ++requestId.current; setLoading(true); setError('');
    try {
      const response = await fetch(`${endpoint}?year=${year}`, { cache: 'no-store' });
      const data = await response.json(); if (!response.ok) throw new Error(data.message || 'Laden is niet gelukt.');
      if (request === requestId.current) setOrders(data.orders);
    } catch (e) { if (request === requestId.current) setError(e instanceof Error ? e.message : 'Laden is niet gelukt.'); }
    finally { if (request === requestId.current) setLoading(false); }
  }, [year]);
  useEffect(() => { const counter = requestId; void reload(); return () => { counter.current++; }; }, [reload]);
  async function change(order: Order, action: string, data?: OrderInput) {
    if (action === 'cancel' && !confirm(`Bestelling ${order.data.orderNumber} van ${order.data.name} annuleren? Er wordt dan geen herinnering meer verstuurd.`)) return;
    if (action === 'collect' && !order.data.paid && !confirm('Deze bestelling staat nog als onbetaald. Toch als opgehaald / geleverd markeren?')) return;
    setBusy(order.id); setError(''); setNotice('');
    try { await post({ id: order.id, revision: order.revision, action, data }); setNotice('Wijziging opgeslagen.'); await reload(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Opslaan is niet gelukt.'); }
    finally { setBusy(''); }
  }
  const scoped = orders.filter(o => (store === 'all' || o.data.store === store) && (!date || o.data.date === date));
  const visible = scoped.filter(o => matchesSearch(o, search) && (status === 'all' || (status === 'active' ? o.state !== 'cancelled' : status === 'unpaid' ? !o.data.paid && o.state !== 'cancelled' : o.state === status))).sort((a, b) => a.data.date.localeCompare(b.data.date) || slotLabel(a.data).localeCompare(slotLabel(b.data)) || a.data.orderNumber.localeCompare(b.data.orderNumber, 'nl', { numeric: true }));
  return <main className={styles.page}>
    <Link href="/winkel" className={styles.back}>← Winkel</Link>
    <header className={styles.hero}><div><p className={styles.eyebrow}>Kerst met een Strik · {year}</p><h1>Kerst bestellijst</h1><p>Klantgegevens, afhaaltijden en betaalstatus bij elkaar.</p></div><button className={styles.primary} onClick={() => { setNotice(''); setEdit(null); }}>+ Nieuwe bestelling</button></header>
    <div className={styles.toolbar}>
      <label className={styles.search}>Zoeken<input type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Naam, bestelnummer, telefoon of e-mail" /></label>
      <label>Winkel<select value={store} onChange={e => setStore(e.target.value)}>{stores.length > 1 && <option value="all">Alle winkels</option>}{STORES.filter(s => stores.includes(s.id)).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <label>Datum<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
      <label>Status<select value={status} onChange={e => setStatus(e.target.value)}><option value="active">Niet geannuleerd</option><option value="open">Nog ophalen / bezorgen</option><option value="unpaid">Nog niet betaald</option><option value="collected">Opgehaald / geleverd</option><option value="all">Alles, ook geannuleerd</option></select></label>
      <label>Jaar<select value={year} onChange={e => { setYear(Number(e.target.value)); setDate(''); setOrders([]); }}>{Array.from({ length: 5 }, (_, i) => initialYear - 2 + i).map(y => <option key={y}>{y}</option>)}</select></label>
      <button onClick={() => void reload()} disabled={loading}>{loading ? 'Laden…' : 'Vernieuwen'}</button>
    </div>
    {(date || search || status !== 'active') && <button className={styles.clear} onClick={() => { setDate(''); setSearch(''); setStatus('active'); }}>Zoekfilters wissen</button>}
    <div className={styles.summary}><span><strong>{scoped.filter(o => o.state === 'open').length}</strong> nog af te handelen</span><span><strong>{scoped.filter(o => o.state === 'collected').length}</strong> opgehaald / geleverd</span><span><strong>{scoped.filter(o => !o.data.paid && o.state !== 'cancelled').length}</strong> nog niet betaald</span></div>
    {error && <p role="alert" className={styles.error}>{error} <button onClick={() => void reload()}>Opnieuw laden</button></p>}
    {notice && <p role="status" className={styles.success}>{notice}</p>}
    <p className={styles.help}>Nummer kwijt? Zoek op naam of telefoon. Herinneringen gaan bij toestemming de dag ervoor vanaf 16:00. ‘Na 12:00’ blijft ook in de mail ‘na 12:00’.</p>
    {loading ? <p className={styles.empty}>Bestellingen laden…</p> : visible.length === 0 ? <div className={styles.empty}><h2>{orders.length ? 'Geen bestelling gevonden' : 'De kerstlijst staat klaar'}</h2><p>{orders.length ? 'Controleer de zoekterm, winkel, datum of status.' : 'Voeg de eerste papieren bestelbon toe met de knop hierboven.'}</p></div> : <div className={styles.list}>{visible.map(o => {
      const d = o.data, disabled = !!busy || loading, color = d.mode === 'delivery' ? '#fed500' : SLOTS.find(s => s.id === d.slot)?.color || '#fff';
      return <article className={`${styles.order} ${o.state !== 'open' ? styles.done : ''}`} key={o.id}>
        <div className={styles.orderMain}><div className={styles.number}><small>Bestelnummer</small><strong>{d.orderNumber}</strong></div><div className={styles.customer}><h2>{d.name}</h2><a href={`tel:${d.phone.replace(/[^+\d]/g, '')}`}>{d.phone}</a>{d.email && <span>{d.email}</span>}</div><div className={styles.fulfilment}><strong>{dateLabel(d.date)}</strong><span className={styles.time}><i className={styles.dot} style={{ background: color }} />{d.mode === 'delivery' ? 'Bezorgen · ' : ''}{slotLabel(d)}</span><span>{locationLabel(d)}</span></div><div className={styles.payment}><label className={styles.check}><input type="checkbox" checked={d.paid} disabled={disabled || o.state === 'cancelled'} onChange={e => void change(o, 'save', { ...d, paid: e.target.checked })} />{d.paid ? 'Betaald' : 'Niet betaald'}</label>{d.amountCents !== null && <strong>{euros(d.amountCents)}</strong>}</div></div>
        {d.notes && <p className={styles.notes}><strong>Let op:</strong> {d.notes}</p>}
        <div className={styles.orderFooter}><span className={o.mail && ['FAILED', 'UNCERTAIN'].includes(o.mail.status) ? styles.attention : ''}>{reminderLabel(o)}{o.mail?.sent_at ? ` · ${new Date(o.mail.sent_at).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : ''}</span><div className={styles.actions}>{o.state === 'open' ? <><button disabled={disabled} onClick={() => setEdit(o)}>Wijzigen</button><button disabled={disabled} className={styles.collect} onClick={() => void change(o, 'collect')}>✓ {d.mode === 'delivery' ? 'Geleverd' : 'Opgehaald'}</button></> : <><strong>{o.state === 'collected' ? '✓ Afgehandeld' : 'Geannuleerd'}</strong><button disabled={disabled} onClick={() => void change(o, 'reopen')}>Weer openzetten</button></>}</div></div>
        <details className={styles.history}><summary>Logboek · ingevoerd door {d.enteredBy}</summary>{o.mail?.last_error && <p className={styles.attention}>{o.mail.last_error}</p>}<ul>{o.events.slice().reverse().map((ev, i) => <li key={i}>{new Date(ev.at).toLocaleString('nl-NL', { timeZone: 'Europe/Amsterdam' })} · {ev.action} · {ev.actor}</li>)}</ul>{o.state === 'open' && <button disabled={disabled} onClick={() => void change(o, 'cancel')}>Bestelling annuleren</button>}</details>
      </article>;
    })}</div>}
    {edit !== undefined && <Editor original={edit} stores={stores} store={store === 'all' ? stores[0] : store} year={year} onClose={() => setEdit(undefined)} onSaved={() => { setEdit(undefined); setNotice('Bestelling opgeslagen.'); void reload(); }} />}
  </main>;
}
