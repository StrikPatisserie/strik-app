'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { addOrder, applyCommand, configurationProblems, emptyConfig, emptyStore, estimatedReservedCrates, inventory, pickupDates, pickupDateLabel, localDate, slotsForDate, storeForDate, shopPlanForDate, shopCrateLabel, matchesOrder, money, SHOPS, SLOTS, type Command, type OrderInput, type Order, type ShopConfig, type StoreState } from '../../oliebollenshop/model';
import EditOrderForm from './EditOrderForm';
import ShopCount from './ShopCount';
import CountOverview from './CountOverview';
import { initialCountDay } from '../../oliebollenshop/countOverview';
import NewOrderEntry from './NewOrderEntry';
import { dayProduction, type BusinessByDate } from '../../oliebollenshop/dayProduction';
import { editedStates } from '../../oliebollenshop/edits';
import QuantityPicker from '../../oliebollenshop/QuantityPicker';
import { LARGE_ORDER_THRESHOLD_CENTS } from '../../oliebollenshop/largeOrders';
import { reminderLabel } from '../../oliebollenshop/reminders';
import shopStyles from '../../oliebollenshop/shop.module.css';
import styles from './desk.module.css';
import PickupWindows from './PickupWindows';
import { wholeShopCrates, beignetStock, stockNote } from '../../oliebollenshop/model';

type Data = { date?: string; config: ShopConfig; states: StoreState[]; stores: string[]; entryStores: string[]; manager: boolean; businessByDate?: BusinessByDate | null };
type Action = { action: string; store?: string; command?: Command; [key: string]: unknown };
function demoData(year: number, onlyStore?: string): Data {
  const config = { ...emptyConfig(year), enabled: true };
  config.products = config.products.map(p => ({ ...p, priceCents: p.id === 'appelbeignet' ? 285 : 150 }));
  let state = emptyStore(year, onlyStore || 'ziekerstraat');
  const names = ['Sam de Vries', 'Robin Jansen', 'Alex Bakker', 'Kim Peters'];
  names.forEach((name, i) => { state = addOrder(state, { name, phone: '0612345678', email: `klant${i + 1}@voorbeeld.invalid`, quantities: { naturel: i === 0 ? 5 : 10, rozijnen: 5, appelbeignet: 4 }, slot: slotsForDate(`${year}-12-31`)[i].id, bonusProductId: 'naturel' }, config, { id: crypto.randomUUID(), fingerprint: `demo${i}`, mailId: crypto.randomUUID(), source: i % 2 ? 'winkel' : 'online', actor: 'Voorbeeld', at: `${year}-12-29T12:00:00Z` }); });
  state.extra = { naturel: 100, rozijnen: 100, appelbeignet: 40 };
  return { config, states: onlyStore ? [state] : [state, ...SHOPS.filter(s => s.id !== state.store).map(s => emptyStore(year, s.id))], stores: onlyStore ? [onlyStore] : SHOPS.map(s => s.id), entryStores: SHOPS.map(s => s.id), manager: !onlyStore, businessByDate: onlyStore ? undefined : {} };
}
function Modal({ title, children, onClose, closeDisabled = false }: { title: string; children: React.ReactNode; onClose: () => void; closeDisabled?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = ref.current, opener = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    element?.showModal(); document.body.style.overflow = 'hidden';
    return () => { element?.close(); document.body.style.overflow = overflow; opener?.focus(); };
  }, []);
  return <dialog ref={ref} className={styles.dialog} onCancel={e => { e.preventDefault(); if (!closeDisabled) onClose(); }} aria-label={title}><header><h2>{title}</h2><button type="button" disabled={closeDisabled} onClick={onClose} aria-label="Sluiten">×</button></header>{children}</dialog>;
}
export default function OrderDesk({ year, countsOnly = false, pickupOnly, countStore, fromHoliday = false, initialDate = '', previewOnly = false, previewStore, initialStore = '', startNewOrder = false, initialEntryStore = '' }: { year: number; countsOnly?: boolean; pickupOnly?: 'start' | 'winkel' | 'ijs'; countStore?: string; fromHoliday?: boolean; initialDate?: string; previewOnly?: boolean; previewStore?: string; initialStore?: string; startNewOrder?: boolean; initialEntryStore?: string }) {
  const [data, setData] = useState<Data | null>(() => previewOnly ? demoData(year, previewStore) : null);
  const demo = previewOnly;
  const dates = pickupDates(year);
  const [selectedDate, setDate] = useState(() => dates.includes(initialDate) ? initialDate : countsOnly ? '' : dates.includes(localDate()) ? localDate() : `${year}-12-31`);
  const [store, setStore] = useState(previewOnly ? previewStore || 'ziekerstraat' : initialStore), [query, setQuery] = useState(''), [slot, setSlot] = useState(''), [status, setStatus] = useState('open');
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [fresh, setFresh] = useState(previewOnly), [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'extra' | 'telling' | 'settings' | 'edit' | 'delete' | 'new' | 'evening-test' | null>(startNewOrder ? 'new' : null), [shown, setShown] = useState(60);
  const [entryStore, setEntryStore] = useState(initialEntryStore || initialStore || previewStore || 'ziekerstraat'), [entryLocked, setEntryLocked] = useState(false);
  const [deleting, setDeleting] = useState<(Order & { store: string }) | null>(null);
  const [editing, setEditing] = useState<(Order & { store: string }) | null>(null);
  const [lastCollected, setLastCollected] = useState<{ id: string; store: string } | null>(null);
  const [extra, setExtra] = useState<Record<string, number>>({}), [extraRevision, setExtraRevision] = useState(0);
  const [draft, setDraft] = useState<ShopConfig | null>(null);
  const pending = useRef<Record<string, unknown> | null>(null);
  const [hasPending, setHasPending] = useState(false);
  function rememberPending(value: Record<string, unknown> | null) { pending.current = value; setHasPending(Boolean(value)); }
  const busyRef = useRef(false), lastRead = useRef(0);
  const invalidateReads = useCallback(() => { ++lastRead.current; }, []);
  const requestAllShops = !pickupOnly && (countsOnly || store === 'alle');
  const pickupDay = useRef(initialDate);
  const date = pickupOnly && data?.date ? data.date : selectedDate;
  const endpoint = pickupOnly ? '/api/oliebollenshop/afhalen' : '/api/oliebollenshop/manage';
  const load = useCallback(async () => {
    if (demo) return;
    const request = ++lastRead.current;
    try {
      const response = await fetch(pickupOnly ? endpoint : `${endpoint}?year=${year}${countsOnly ? '&retouren=1' : requestAllShops ? '&winkel=alle' : ''}`, { cache: 'no-store' });
      const body = await response.json();
      if (request !== lastRead.current) return;
      if (!response.ok) {
        if ((pickupOnly || countsOnly) && [401, 403].includes(response.status)) setData(null);
        throw new Error(body.message || 'Laden is niet gelukt.');
      }
      if (pickupOnly && body.stores?.[0] !== initialStore) {
        setData(null);
        throw new Error('Het winkelaccount is gewijzigd. Open de afhaallijst opnieuw.');
      }
      if (pickupOnly && body.date !== pickupDay.current) {
        pickupDay.current = body.date;
        setQuery(''); setStatus('open'); setSlot(''); setShown(60);
        setLastCollected(null); setNotice('');
      }
      if (countsOnly) {
        if (!body.manager) { setData(null); throw new Error('Geen toegang tot de winkeltellingen.'); }
        setDate(current => current || initialCountDay(year, body.states, localDate()));
      }
      setData(body); setFresh(true);
      setStore(current => {
        if (current === 'alle' && SHOPS.every(shop => body.stores.includes(shop.id))) return current;
        return body.stores.includes(current) ? current : body.stores[0] || '';
      });
    } catch (e) { if (request === lastRead.current) { setFresh(false); setError(e instanceof Error ? e.message : 'De verbinding is onderbroken.'); } }
  }, [demo, year, requestAllShops, pickupOnly, endpoint, initialStore, countsOnly]);
  useEffect(() => {
    if (demo) return;
    void load(); const interval = setInterval(() => { if (!document.hidden && !busyRef.current) void load(); }, 10000);
    const focus = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', focus);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', focus); invalidateReads(); };
  }, [demo, year, load, invalidateReads]);
  const canSeeAll = !!data && SHOPS.every(shop => data.stores.includes(shop.id));
  const allShops = requestAllShops && canSeeAll;
  const selectedStates = !data || countsOnly ? [] : data.states.filter(s => allShops || s.store === store).map(s => shopPlanForDate(s, date));
  const storeOrders = selectedStates.flatMap(s => s.orders.filter(o => !o.movedTo).map(o => ({ ...o, store: s.store })));
  const cancelledOrders = storeOrders.filter(o => o.status === 'cancelled' && !o.soldInStoreAt);
  async function mutate(action: Action, retry = false) {
    if (!data || busyRef.current || !fresh) return false;
    if (pending.current && !retry && action.id !== pending.current.id) throw new Error('Controleer eerst de vorige actie met Opnieuw controleren.');
    const body = pending.current && (retry || action.id === pending.current.id) ? pending.current : { ...action, id: action.id || crypto.randomUUID(), year };
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    ++lastRead.current;
    const command = body.command as Command | undefined;
    let successNotice = command?.kind === 'collect' ? 'Bestelling meegegeven.'
      : command?.kind === 'invoice' ? (command.payByInvoice ? 'Op factuur. Info krijgt na het afhalen een melding om Bake-it te controleren.' : 'De klant betaalt bij het afhalen.')
      : command?.kind === 'reopen' ? 'De bestelling staat weer bij Nog afhalen.'
      : command?.kind === 'delete' ? 'De geannuleerde bestelling is definitief verwijderd.' : 'Opgeslagen.';
    try {
      if (demo) {
        if (body.action === 'edit') {
          const source = data.states.find(s => s.store === body.store)!;
          const target = data.states.find(s => s.store === body.targetStore)!;
          const changed = editedStates(source, target, String(body.orderId), Number(body.orderRevision), body.order, body.notify === true, data.config, String(body.id), `${year}-12-30T12:00:00Z`, 'Voorbeeld');
          setData({ ...data, states: data.states.map(s => s.store === source.store ? changed.source : changed.target && s.store === target.store ? changed.target : s) });
        } else if (body.action === 'config') setData({ ...data, config: { ...(body.config as ShopConfig), revision: data.config.revision + 1 } });
        else if (body.action === 'command') setData({ ...data, states: data.states.map(s => s.store === body.store ? applyCommand(s, body.command as Command, data.config, String(body.id), `${date}T09:00:00Z`, 'Voorbeeld') : s) });
      } else {
        rememberPending(body);
        const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const result = await response.json();
        if (!response.ok) {
          if (response.status < 500) rememberPending(null);
          throw Object.assign(new Error(result.message || 'Opslaan is niet bevestigd.'), { definitive: response.status < 500 });
        }
        rememberPending(null);
        if (body.action === 'telling') successNotice = 'Telling opgeslagen voor ' + SHOPS.find(s=>s.id===body.store)?.name + ' · ' + pickupDateLabel(String(body.date),false) + '.';
        if (result.testSent) successNotice = 'Proefmail voor ' + pickupDateLabel(String(body.pickupDate)) + ' verstuurd naar info@strik-patisserie.nl.' +
          (result.cronConfigured ? '' : ' Let op! De automatische verzending is niet geconfigureerd.');
        if (result.changeMailStatus) successNotice = result.changeMailStatus === 'sent' ? 'Gewijzigd. De wijzigingsmail is verstuurd.' : result.changeMailStatus === 'none' ? 'Gewijzigd zonder klantmail.' : result.changeMailStatus === 'uncertain' ? 'Gewijzigd. De verzendstatus van de mail is onzeker; laat beheer dit controleren.' : 'Gewijzigd. De wijzigingsmail wordt nogmaals geprobeerd.';
        await load();
      }
      const savedCommand = body.command as Command | undefined;
      if (savedCommand?.kind === 'delete' && status === 'cancelled' && cancelledOrders.length === 1) setStatus('open');
      setLastCollected(savedCommand?.kind === 'collect' ? { id: savedCommand.orderId, store: String(body.store) } : null);
      setNotice(demo ? 'Voorbeeld bijgewerkt; niets echt opgeslagen.' : successNotice); setDialog(null);
      return true;
    } catch (e) { setError(e instanceof Error ? e.message : 'Opslaan is niet bevestigd.'); if (body.action !== 'telling' && (e as Error & { definitive?: boolean }).definitive) setDialog(null); if (!demo) await load(); throw e; }
    finally { busyRef.current = false; setBusy(false); }
  }
  function run(action: Action) { void mutate(action).catch(() => undefined); }
  function openExtra() {
    if (!data?.manager) return;
    const selected = data?.states.find(s => s.store === store); if (!selected) return;
    setExtra(Object.fromEntries(data!.config.products.map(p => [p.id, storeForDate(selected, date).extra[p.id] || 0]))); setExtraRevision(selected.revision); setDialog('extra');
  }
  const back = pickupOnly === 'start'
    ? <Link href="/" className={styles.back}>← Start</Link>
    : fromHoliday
    ? <Link href={`/feestdagen/oud-en-nieuw?jaar=${year}`} className={styles.back}>← Oud &amp; Nieuw</Link>
    : pickupOnly === 'ijs'
    ? <Link href="/ijs" className={styles.back}>← IJssalons</Link>
    : <Link href="/winkel" className={styles.back}>← Winkel</Link>;
  const countOrigin = (pickupOnly ? 'afhalen' : 'overzicht') + (fromHoliday ? '-oud-en-nieuw' : pickupOnly === 'start' ? '-start' : '');
  const countHref = '/winkel/oliebollen/afhalen?telling=1&van=' + countOrigin;
  if (!data) return <div data-app-background="sand" className={`${styles.page} ${styles.compactDesk}`}>{back}<h1>{countsOnly ? 'Retouren & tekorten' : 'Oliebollen · '+pickupDateLabel(date, false)}</h1><p>{error || (countsOnly ? 'Tellingen ophalen…' : 'Bestellingen ophalen…')}</p><button onClick={() => void load()}>Opnieuw laden</button></div>;
  const ready = fresh && !busy && !hasPending;
  const countDialog = data.manager && !demo && dialog === 'telling' && <Modal title="Retouren & tekorten" closeDisabled={busy || hasPending} onClose={() => setDialog(null)}>
      <ShopCount states={data.states} date={date} initialStore={store} ready={ready} busy={busy || hasPending}
        onSave={(shop,counts,revision) => run({action:'telling',store:shop,date,counts,revision})} />
      {error && <p className={shopStyles.error} role="alert">{error}</p>}
      {hasPending && <button disabled={busy || !fresh} onClick={() => { void mutate({ action: '' }, true).catch(() => undefined); }}>Opnieuw controleren</button>}
    </Modal>;
  if (countsOnly) return <div data-app-background="sand" className={styles.page}>
    {back}
    <CountOverview states={data.states} year={year} date={date} ready={ready}
      selectDay={day => { setDate(day); setNotice(''); }}
      edit={shop => { setStore(shop); setError(''); setNotice(''); setDialog('telling'); }} />
    {!fresh && <p className={shopStyles.error} role="alert">Tellingen mogelijk verouderd. <button onClick={()=>void load()}>Opnieuw laden</button></p>}
    {notice && <p role="status" className={styles.notice}>{notice}</p>}
    {countDialog}
  </div>;
  const showProduction = allShops && data.manager;
  const overviewDates = showProduction ? [...new Set([...dates, date, ...Object.keys(data.businessByDate || {})])].sort() : dates;
  const rows = selectedStates.flatMap(s => inventory(s, data.config.products));
  const totals = data.config.products.map(p => ({ product: p, ordered: rows.filter(r => r.id === p.id).reduce((n, r) => n + r.ordered, 0), reserved: rows.filter(r => r.id === p.id).reduce((n, r) => n + r.reserved, 0), collected: rows.filter(r => r.id === p.id).reduce((n, r) => n + r.collected, 0), extra: rows.filter(r => r.id === p.id).reduce((n, r) => n + r.extra, 0) }));
  const production = showProduction && data.businessByDate ? dayProduction(totals, data.businessByDate[date]) : null;
  const orders = storeOrders.filter(o => (!status || (o.soldInStoreAt ? 'uncollected' : o.status) === status) && (!slot || o.slot === slot) && matchesOrder(o, query)).sort((a, b) => SLOTS.findIndex(s => s.id === a.slot) - SLOTS.findIndex(s => s.id === b.slot) || a.name.localeCompare(b.name, 'nl'));
  const allowedShops = SHOPS.filter(s => data.stores.includes(s.id));
  const activeOrders = storeOrders.filter(o => o.status === 'open');
  const collectedOrders = storeOrders.filter(o => o.status === 'collected');
  const uncollected = storeOrders.filter(o => o.soldInStoreAt);
  const undoOrder = storeOrders.find(o => o.id === lastCollected?.id && o.store === lastCollected.store && o.status === 'collected');
  const selectedShop = SHOPS.find(s => s.id === store);
  function orderAction(order: Order & { store: string }, kind: 'collect' | 'reopen' | 'cancel') {
    if (kind === 'cancel' && !window.confirm(`Bestelling ${order.number} van ${order.name} annuleren? De aantallen vervallen voor productie en afhalen.`)) return;
    if (kind === 'reopen' && !window.confirm(`Verkeerd afgevinkt? Zet ${order.number} alleen terug als de klant de producten nog niet heeft meegekregen.`)) return;
    void mutate({ action: 'command', store: order.store, command: { kind, orderId: order.id, orderRevision: order.revision } }).catch(() => undefined);
  }
  return <div data-app-background="sand" className={`${styles.page} ${styles.compactDesk}`}>
    <header className={styles.header}>
      <div className={styles.deskTitle}>{back}<div><h1>{pickupOnly ? 'Oliebollen afhalen' : 'Oliebollen'}</h1><span>{pickupDateLabel(date, false)}</span>{!pickupOnly && !data.config.enabled && !demo && <small className={styles.shopStatus}>Online shop dicht</small>}</div></div>
    </header>
    <section className={styles.storeBar} aria-label="Winkel en afhalen">
      <div className={styles.storeScope}>
        {allowedShops.length > 1 ? <label>Afhaaloverzicht van<select aria-label="Winkel" value={store} onChange={e => { setStore(e.target.value); if (e.target.value !== 'alle' && !dates.includes(date)) setDate(dates[dates.length - 1]); setQuery(''); setSlot(''); setStatus('open'); setShown(60); setNotice(''); setLastCollected(null); }}>{allowedShops.map(s => <option key={s.id} value={s.id}>{s.name.replace('Strik ', '')}</option>)}{canSeeAll && <option value="alle">Alle winkels</option>}</select></label> : <div><span>Afhaaloverzicht van</span><strong>{selectedShop?.name.replace('Strik ', '')}</strong></div>}
        {!pickupOnly && <label>Afhaaldag<select value={date} onChange={event => { setDate(event.target.value); setSlot(''); setQuery(''); setStatus('open'); setShown(60); setNotice(''); setLastCollected(null); }}>{overviewDates.map(day => <option key={day} value={day}>{pickupDateLabel(day, false)}</option>)}</select></label>}
      </div>
      <div className={styles.tools}>
        <button type="button" className={styles.newOrderLink} disabled={!ready || !dates.includes(date) || !data.entryStores.length} onClick={() => { setEntryStore(allShops ? '' : store); setDialog('new'); }}>＋ Bestelling invoeren</button>
        {(pickupOnly || (!demo && !data.manager && countStore === store && date === localDate() && dates.includes(date))) &&
          <Link href={countHref}>Retouren &amp; tekorten</Link>}
        {data.manager && !demo && dates.includes(date) && <button type="button" disabled={!ready} onClick={() => {
          setError(''); setDialog('telling');
        }}>Retouren &amp; tekorten</button>}
        {data.manager && <details className={styles.manageMenu}><summary>Meer</summary><div className={styles.tools}>
          {data.manager && store && !allShops && <button disabled={!ready} onClick={openExtra}>Extra winkelvoorraad</button>}
          <button onClick={() => { document.querySelectorAll('details[data-production]').forEach(d => d.setAttribute('open', '')); window.print(); }}>Print totalen</button>
          {!demo && year === 2026 && dates.includes(date) && <button type="button" disabled={!ready} onClick={e => {
            e.currentTarget.closest('details')?.removeAttribute('open');
            setError(''); setDialog('evening-test');
          }}>Avondmail testen</button>}
          <button disabled={!ready} onClick={() => { setDraft(data.config); setDialog('settings'); }}>Instellingen</button>
          <Link href="/oliebollenshop?voorbeeld=1" target="_blank">Shop bekijken ↗</Link>
        </div></details>}
      </div>
    </section>
    {demo && <p className={styles.demoNote}>Voorbeeld · verzonnen klanten, niets wordt opgeslagen of gemaild.</p>}
    {error && <div className={shopStyles.error} role="alert">{error}{hasPending && <button disabled={busy} onClick={() => { void mutate({ action: '' }, true).catch(() => undefined); }}>Opnieuw controleren</button>}</div>}
    {!fresh && <p className={shopStyles.error}>Geen actuele verbinding. De getoonde gegevens kunnen verouderd zijn. Afvinken kan weer zodra de verbinding hersteld is.</p>}
    {(notice || undoOrder) && <div className={styles.notice} role="status"><span>{undoOrder ? `${undoOrder.name} · ${undoOrder.payByInvoice ? 'meegegeven op factuur' : 'betaald en meegegeven'}.` : notice}</span>{undoOrder && <button disabled={!ready} onClick={() => orderAction(undoOrder, 'reopen')}>Ongedaan maken</button>}</div>}
    {showProduction && (production
      ? <ProductionSummary rows={production} date={date} />
      : <section className={styles.dayProduction} aria-live="polite"><h2>Totale dagproductie</h2><p>{data.businessByDate === null ? 'De B2B-aantallen zijn niet beschikbaar. Het dagtotaal volgt zodra ze weer geladen zijn.' : 'Dagtotaal ophalen…'}</p></section>)}
    {!allShops && <PickupWindows orders={storeOrders} date={date} />}
    {!pickupOnly && !allShops && wholeShopCrates(date) && selectedStates[0] && data.manager &&
      <p className={styles.pickupSummaryNote}>{stockNote(beignetStock(selectedStates[0],date))}</p>}
    {!pickupOnly && <section className={styles.pickupSummary} aria-label="Producttotalen voor de hele afhaaldag">
      <div className={styles.pickupSummaryHeading}><h2>Nog mee te geven</h2><p>{activeOrders.length} {activeOrders.length === 1 ? 'bestelling' : 'bestellingen'} nog afhalen</p></div>
      <div className={styles.pickupProducts}>{totals.filter(t => t.product.active || t.ordered > 0).map(t => <article key={t.product.id} className={styles.pickupProduct} aria-label={t.product.name}>
        <h3>{shortProductName(t.product.id, t.product.name)}</h3>
        <div className={styles.pickupReservation}>
          <p className={styles.pickupRemaining}><strong>{t.reserved.toLocaleString('nl-NL')}</strong><span>{t.reserved === 1 ? 'stuk' : 'stuks'}</span></p>
          <CrateReservation productId={t.product.id} pieces={t.reserved} />
        </div>
        <p className={styles.pickupOrdered}><span>Totaal besteld</span><b>{t.ordered.toLocaleString('nl-NL')}</b></p>
      </article>)}</div>
      <p className={styles.pickupSummaryNote}>Hele afhaaldag · inclusief gratis stuks</p>
    </section>}
    <section className={styles.orderSection} aria-label="Bestellingen">
      <div className={styles.listHeading}><h2>Bestellingen</h2><span>Online &amp; in de winkel besteld</span></div>
      <div className={styles.filters}>
        <label className={styles.search}>Klant zoeken<input type="search" value={query} placeholder={pickupOnly ? 'Naam of bestelnummer' : 'Naam, e-mail, telefoon of bestelnummer'} onChange={e => { setQuery(e.target.value); setShown(60); }} /></label>
        <label>Tijdvak<select value={slot} onChange={e => { setSlot(e.target.value); setShown(60); }}><option value="">Alle tijdvakken</option>{slotsForDate(date, storeOrders.map(order => order.slot)).map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      </div>
      <div className={styles.statusTabs} role="group" aria-label="Status">
        {[{ id: 'open', label: 'Nog afhalen', count: activeOrders.length }, { id: 'collected', label: 'Meegegeven', count: collectedOrders.length }, { id: '', label: 'Alles', count: storeOrders.length }, ...(uncollected.length ? [{ id: 'uncollected', label: 'Niet opgehaald', count: uncollected.length }] : []), ...(cancelledOrders.length ? [{ id: 'cancelled', label: 'Geannuleerd', count: cancelledOrders.length }] : [])].map(s => <button key={s.id} type="button" aria-pressed={status === s.id} onClick={() => { setStatus(s.id); setShown(60); }}>{s.label}<span>{s.count}</span></button>)}
      </div>
      <div className={styles.orderCount}>{orders.length} {orders.length === 1 ? 'bestelling' : 'bestellingen'}{fresh && <span>● Automatisch bijgewerkt</span>}</div>
      <div className={styles.orders}>{orders.slice(0, shown).map(o => <article key={o.id} className={`${styles.order} ${o.status === 'collected' ? styles.done : ''}`}>
        <div className={styles.customer}><span className={styles.timeBadge}>{SLOTS.find(s => s.id === o.slot)?.label.replace('Tussen ', '').replace(' en ', '–')}</span><h3>{o.name}</h3>{allShops && <strong>{SHOPS.find(shop => shop.id === o.store)?.name.replace('Strik ', '')}</strong>}<span>{o.number} <span className={styles.sourceBadge}>{o.source === 'online' ? 'Online' : 'Winkel'}</span></span></div>
        <div className={styles.lines}>{o.lines.map(l => <span key={l.productId}><b>{l.quantity} ×</b> {shortProductName(l.productId, l.name)}{l.freeQuantity > 0 && <small>incl. {l.freeQuantity} gratis</small>}</span>)}</div>
        <div className={styles.orderAction}>
          <div className={styles.amount}>
            {o.soldInStoreAt ? <small>Niet opgehaald</small> : o.status === 'cancelled' ? <small>Geannuleerd</small> : o.payByInvoice
              ? <strong className={styles.invoiceBadge}>{o.status === 'open' ? 'Niet afrekenen' : 'Op factuur'}</strong>
              : <small>{o.status === 'collected' ? 'Betaald' : 'Bij afhalen'}</small>}
            <b>{money(o.totalCents)}</b>
            {!pickupOnly && o.status === 'open' && <label className={styles.invoiceToggle}>
              <input type="checkbox" checked={!!o.payByInvoice} disabled={!ready}
                aria-label={`Betaalt op factuur · ${o.name} · ${o.number}`}
                onChange={event => run({ action: 'command', store: o.store, command: {
                  kind: 'invoice', orderId: o.id, orderRevision: o.revision, payByInvoice: event.target.checked,
                } })} />
              Betaalt op factuur
            </label>}
          </div>
          <div className={styles.rowButtons}>{o.status === 'open' ? <><button className={styles.collectButton} disabled={!ready} onClick={() => orderAction(o, 'collect')}>{o.payByInvoice ? 'Meegegeven op factuur ✓' : 'Betaald & meegegeven ✓'}</button>{!pickupOnly && <button className={styles.editLink} disabled={!ready} onClick={() => { setEditing(o); setDialog('edit'); setError(''); }}>Bestelling wijzigen</button>}</> : o.status === 'collected' ? <><strong className={styles.collectedLabel}>✓ Meegegeven</strong><button className={styles.undoButton} disabled={!ready} onClick={() => orderAction(o, 'reopen')}>↶ Terugzetten</button></> : o.soldInStoreAt ? <strong>Los verkocht</strong> : <div className={styles.cancelledActions}><strong>Geannuleerd</strong><button type="button" className={styles.deleteButton} disabled={!ready} aria-label={`Geannuleerde bestelling ${o.number} verwijderen`} title="Geannuleerde bestelling verwijderen" onClick={() => { setDeleting(o); setDialog('delete'); setError(''); }}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 10v7m4-7v7" /></svg></button></div>}</div>
        </div>
        {!pickupOnly && <details className={styles.orderDetails}><summary>Contact &amp; details</summary><div><span>{o.phone}{o.email && ` · ${o.email}`}</span><span>{o.source === 'online' ? 'Online besteld' : 'In de winkel ingevoerd'}</span>{o.email && <span>{o.mailStatus === 'sent' ? 'Bevestiging verstuurd' : o.mailStatus === 'uncertain' ? 'Mailstatus onzeker; beheer moet dit controleren.' : 'Bevestiging nog niet verstuurd'}</span>}<span>{reminderLabel(o)}</span>
          {o.payByInvoice && o.status === 'collected' && <span>{o.invoiceCheckStatus === 'sent' ? 'Bake-it-controle naar info verstuurd' : o.invoiceCheckStatus === 'uncertain' ? 'Controleer bij info of de mail over Bake-it is ontvangen.' : 'Bake-it-controle voor info staat klaar voor verzending.'}</span>}
          {o.lastEditId && <span>{o.changeMailStatus === 'sent' ? 'Wijzigingsmail verstuurd' : o.changeMailStatus === 'none' ? 'Gewijzigd zonder klantmail' : o.changeMailStatus === 'uncertain' ? 'Wijzigingsmail: verzendstatus onzeker; beheer moet dit controleren.' : 'Wijzigingsmail volgt; wordt automatisch opnieuw geprobeerd.'}</span>}{o.totalCents > LARGE_ORDER_THRESHOLD_CENTS && <span>{o.largeOrderMailStatus === 'sent' ? 'Grote bestelling: melding naar info verstuurd' : o.largeOrderMailStatus === 'uncertain' ? 'Interne melding: verzendstatus onzeker; beheer moet dit controleren.' : o.status === 'open' ? 'Grote bestelling: melding naar info volgt binnen enkele minuten' : 'Geen interne melding meer nodig'}</span>}<div className={styles.tools}>{o.status === 'open' && <button disabled={!ready} onClick={() => orderAction(o, 'cancel')}>Bestelling annuleren</button>}{o.status === 'open' && ['pending', 'failed'].includes(o.mailStatus) && <button disabled={!ready} onClick={() => run({ action: 'mail', store: o.store, orderId: o.id })}>Bevestiging opnieuw proberen</button>}</div></div></details>}
      </article>)}</div>
      {orders.length === 0 && <p className={styles.empty}>{query ? pickupOnly ? 'Geen bestelling gevonden. Controleer de naam of het bestelnummer.' : 'Geen bestelling gevonden. Probeer ook e-mail, telefoonnummer of bestelnummer.' : 'Geen bestellingen in deze selectie.'}</p>}{orders.length > shown && <button className={styles.more} onClick={() => setShown(shown + 60)}>Meer bestellingen tonen</button>}
    </section>
    {!pickupOnly && <details className={styles.production} data-production><summary>Voorraad & productie</summary><div className={styles.stockHelp}><p>Het winkeltotaal bevat alle bestellingen, inclusief gratis stuks. Houd in de winkel de nog af te halen stuks apart.</p>{data.manager && store && !allShops && <button disabled={!ready} onClick={openExtra}>Extra winkelvoorraad</button>}</div><div className={styles.tableScroll}><table><thead><tr><th>Winkel / product</th><th>Klantbestellingen</th><th>Losse verkoop</th><th>Totaal te leveren</th></tr></thead><tbody>{selectedStates.map(s => <StoreRows key={s.store} state={s} config={data.config} />)}{selectedStates.length > 1 && totals.map(t => <tr className={styles.totalRow} key={t.product.id}><th>Totaal {t.product.name.toLowerCase()}</th><td>{t.ordered}</td><td>{t.extra}</td><td><b>{t.ordered + t.extra}</b></td></tr>)}</tbody></table></div><p className={styles.small}>Afvinken verandert het productietotaal niet. Het aantal nog af te halen stuks neemt wel af. {wholeShopCrates(date) ? 'De verse aantallen zijn afgerond op hele kratten. Beignets van gisteren tellen alleen mee voor de losse verkoop.' : 'De losse verkoop is inclusief de aanvulling tot een halve krat.'}</p></details>}
    {dialog === 'new' && <Modal title="Bestelling invoeren" closeDisabled={entryLocked} onClose={() => setDialog(null)}>
      <NewOrderEntry config={data.config} initialDate={date} stores={data.entryStores} initialStore={entryStore} ipadStore={pickupOnly ? initialStore : undefined} preview={demo} onLockChange={setEntryLocked} onClose={() => setDialog(null)} onSaved={(targetStore, order, id) => {
        if (demo) setData(current => current && ({ ...current, states: current.states.map(s => s.store === targetStore ? addOrder(s, order, current.config, { id, fingerprint: id, mailId: crypto.randomUUID(), source: 'winkel', actor: 'Voorbeeld', at: `${year}-12-30T12:00:00Z` }) : s) }));
        else { invalidateReads(); void load(); }
      }} />
    </Modal>}
    {dialog === 'delete' && deleting && <Modal title="Bestelling verwijderen?" closeDisabled={busy || hasPending} onClose={() => setDialog(null)}>
      <p><strong>{deleting.name}</strong><br />{deleting.number} · {SHOPS.find(s => s.id === deleting.store)?.name}</p>
      <p>Deze geannuleerde bestelling wordt definitief uit de lijst verwijderd. Dit kun je niet terugdraaien.</p>
      {error && <p className={shopStyles.error} role="alert">{error}</p>}
      <div className={styles.confirmActions}><button type="button" disabled={busy || hasPending} onClick={() => setDialog(null)}>Behouden</button><button type="button" className={styles.deleteConfirm} disabled={hasPending ? busy : !ready} onClick={() => hasPending ? void mutate({ action: '' }, true).catch(() => undefined) : run({ action: 'command', store: deleting.store, command: { kind: 'delete', orderId: deleting.id, orderRevision: deleting.revision } })}>{busy ? 'Bezig…' : hasPending ? 'Verwijdering opnieuw controleren' : 'Definitief verwijderen'}</button></div>
    </Modal>}
    {dialog === 'edit' && editing && <Modal title="Bestelling wijzigen" onClose={() => { if (!busy && !hasPending) setDialog(null); }}>
      <EditOrderForm order={editing} config={data.config} stores={data.manager ? data.stores : [editing.store]} disabled={!ready} onSave={(order: OrderInput, targetStore: string, notify: boolean) => run({ action: 'edit', configRevision: data.config.revision, store: editing.store, targetStore, orderId: editing.id, orderRevision: editing.revision, order, notify })} />
      {error && <p className={shopStyles.error} role="alert">{error}</p>}
      {hasPending && !busy && <button onClick={() => { void mutate({ action: '' }, true).catch(() => undefined); }}>Dezelfde wijziging opnieuw controleren</button>}
    </Modal>}
    {countDialog}
    {data.manager && !demo && dialog === 'evening-test' && <Modal title="Avondmail testen" closeDisabled={busy} onClose={() => setDialog(null)}>
      <p>Stuur de krattenlijst en de verdeelvellen voor <strong>{pickupDateLabel(date)}</strong> als twee pdf’s naar <strong>info@strik-patisserie.nl</strong>.</p>
      <p>De proefmail krijgt het label TEST. De automatische avondmail staat gepland om 21.00 uur op de avond vóór het afhalen.</p>
      {error && <p className={shopStyles.error} role="alert">{error}</p>}
      {hasPending ? <button disabled={busy} onClick={() => { void mutate({ action: '' }, true).catch(() => undefined); }}>Opnieuw controleren</button>
        : <button className={shopStyles.primary} disabled={!ready} onClick={() => run({ action: 'evening-test', pickupDate: date })}>Proefmail versturen</button>}
    </Modal>}
    {data.manager && dialog === 'extra' && <Modal title="Extra winkelvoorraad" onClose={() => { if (!busy) setDialog(null); }}><p>Hoeveel stuks wil deze winkel op {pickupDateLabel(date, false)} minimaal voor de losse verkoop?</p><QuantityPicker products={data.config.products} quantities={extra} onChange={setExtra} disabled={busy} prices={false} /><p className={styles.small}>{wholeShopCrates(date) ? 'Beignets van gisteren gaan eerst van de losse verkoop af. Daarna tellen we alle klantbestellingen erbij en ronden we per soort af op hele kratten.' : 'We tellen de klantbestellingen erbij en ronden per soort naar boven af op een halve krat.'}</p>{error && <p className={shopStyles.error} role="alert">{error}</p>}{hasPending && <button onClick={() => { void mutate({ action: '' }, true).catch(() => undefined); }} disabled={busy}>Opnieuw controleren</button>}<button className={shopStyles.primary} disabled={!ready} onClick={() => run({ action: 'command', store, command: { kind: 'extra', pickupDate: date, revision: extraRevision, quantities: extra } })}>Winkelvoorraad opslaan</button></Modal>}
    {data.manager && dialog === 'settings' && draft && <Modal title="Oliebollenshop instellen" onClose={() => { if (!busy) setDialog(null); }}><p>Afhalen {year === 2026 ? 'van 28 t/m 31 december' : 'op 31 december'}. Online bestellen kan tot 20:00 op de avond vóór de afhaaldag.</p><label className={styles.check}><input type="checkbox" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} /> Online bestellen openzetten</label><div className={styles.settingsProducts}>{draft.products.map(p => <div key={p.id}><label><input type="checkbox" checked={p.active} onChange={e => setDraft({ ...draft, products: draft.products.map(x => x.id === p.id ? { ...x, active: e.target.checked } : x) })} />{p.name}</label><label>Prijs incl. btw<input aria-label={`Prijs ${p.name}`} type="number" step="0.01" min="0.01" value={p.priceCents === null ? '' : p.priceCents / 100} onChange={e => setDraft({ ...draft, products: draft.products.map(x => x.id === p.id ? { ...x, priceCents: e.target.value ? Math.round(Number(e.target.value) * 100) : null } : x) })} /></label></div>)}</div><p className={styles.small}>10 + 1 gratis geldt ook voor een mix van naturel en rozijnen. De gratis stuks worden apart getoond en meegeteld bij productie.</p>{configurationProblems(draft).map(p => <p key={p} className={shopStyles.error}>{p}</p>)}{error && <p className={shopStyles.error} role="alert">{error}</p>}{hasPending && <button onClick={() => { void mutate({ action: '' }, true).catch(() => undefined); }} disabled={busy}>Opnieuw controleren</button>}<button className={shopStyles.primary} disabled={!ready} onClick={() => run({ action: 'config', revision: data.config.revision, config: draft })}>Instellingen opslaan</button></Modal>}
  </div>;
}
function ProductionSummary({ rows, date }: { rows: ReturnType<typeof dayProduction>; date: string }) {
  const sources = [
    ['ordered', 'Klantbestellingen (webshop en winkel)'],
    ['extra', 'Extra winkelvoorraad'],
    ['confirmed', 'B2B bevestigd · nog te leveren'],
    ['delivered', 'B2B al geleverd'],
    ['forecast', 'B2B alleen prognose'],
  ] as const;
  const oliebollen = rows.filter(row => row.product.id === 'naturel' || row.product.id === 'rozijnen').reduce((n, row) => n + row.total, 0);
  return <section className={styles.dayProduction} aria-label="Totale dagproductie">
    <header><div><h2>Totale dagproductie</h2><p>Alle winkels en B2B · {pickupDateLabel(date, false)}</p></div>
      <div className={styles.productionCount}><strong>{oliebollen.toLocaleString('nl-NL')}</strong> {oliebollen === 1 ? 'oliebol' : 'oliebollen'}</div></header>
    <div className={styles.tableScroll}><table><thead><tr><th scope="col">Herkomst</th>{rows.map(({ product }) => <th key={product.id} scope="col">{shortProductName(product.id, product.name)}</th>)}</tr></thead>
      <tbody>{sources.map(([key, label]) => <tr key={key}><th scope="row">{label}</th>{rows.map(row => <td key={row.product.id}>{row[key].toLocaleString('nl-NL')}</td>)}</tr>)}</tbody>
      <tfoot><tr><th scope="row">Totaal incl. prognoses</th>{rows.map(row => <td key={row.product.id}>{row.total.toLocaleString('nl-NL')}</td>)}</tr></tfoot>
    </table></div>
  </section>;
}

function CrateReservation({ productId, pieces }: { productId: string; pieces: number }) {
  const estimate = estimatedReservedCrates(productId, pieces);
  if (estimate === null) return null;
  const unit = estimate === 1 || !Number.isInteger(estimate) ? 'krat' : 'kratten';
  return <div className={styles.crateReservation}>
    {estimate > 0 && '± '}{estimate.toLocaleString('nl-NL')} {unit}
  </div>;
}

function StoreRows({ state, config }: { state: StoreState; config: ShopConfig }) {
  return <>
    <tr className={styles.shopRow}><th colSpan={4}>{SHOPS.find(s => s.id === state.store)?.name}</th></tr>
    {inventory(state, config.products).map(r => <tr key={r.id}>
      <th>{r.name}</th>
      <td>{r.ordered}{r.free > 0 && <small>incl. {r.free} gratis</small>}
        <small>{r.collected} meegegeven</small>
      </td>
      <td>{r.extra}</td><td><b>{r.total}</b>{r.total > 0 && <small>{shopCrateLabel(r.id, r.total)}</small>}</td>
    </tr>)}
  </>;
}

function shortProductName(id: string, fallback: string) {
  return ({ naturel: 'Naturel', rozijnen: 'Met rozijnen', appelbeignet: 'Appelbeignets' } as Record<string, string>)[id] || fallback;
}
