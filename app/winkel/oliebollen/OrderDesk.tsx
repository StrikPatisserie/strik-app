'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { addOrder, applyCommand, configurationProblems, emptyConfig, emptyStore, inventory, matchesOrder, money, SHOPS, SLOTS, type Command, type OrderInput, type Order, type ShopConfig, type StoreState } from '../../oliebollenshop/model';
import EditOrderForm from './EditOrderForm';
import { editedStates } from '../../oliebollenshop/edits';
import QuantityPicker from '../../oliebollenshop/QuantityPicker';
import { LARGE_ORDER_THRESHOLD_CENTS } from '../../oliebollenshop/largeOrders';
import { reminderLabel } from '../../oliebollenshop/reminders';
import shopStyles from '../../oliebollenshop/shop.module.css';
import styles from './desk.module.css';

type Data = { config: ShopConfig; states: StoreState[]; stores: string[]; manager: boolean };
type Action = { action: string; store?: string; command?: Command; [key: string]: unknown };
function demoData(year: number): Data {
  const config = { ...emptyConfig(year), enabled: true };
  config.products = config.products.map(p => ({ ...p, priceCents: p.id === 'appelbeignet' ? 285 : 150 }));
  let state = emptyStore(year, 'ziekerstraat');
  const names = ['Sam de Vries', 'Robin Jansen', 'Alex Bakker', 'Kim Peters'];
  names.forEach((name, i) => { state = addOrder(state, { name, phone: '0612345678', email: `klant${i + 1}@voorbeeld.invalid`, quantities: { naturel: i === 0 ? 5 : 10, rozijnen: 5, appelbeignet: 4 }, slot: SLOTS[i].id, bonusProductId: 'naturel' }, config, { id: crypto.randomUUID(), fingerprint: `demo${i}`, mailId: crypto.randomUUID(), source: i % 2 ? 'winkel' : 'online', actor: 'Voorbeeld', at: `${year}-12-29T12:00:00Z` }); });
  state.extra = { naturel: 100, rozijnen: 100, appelbeignet: 40 };
  return { config, states: [state, ...SHOPS.slice(1).map(s => emptyStore(year, s.id))], stores: SHOPS.map(s => s.id), manager: true };
}
function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className={styles.dialog} onCancel={e => { e.preventDefault(); onClose(); }} aria-label={title}><header><h2>{title}</h2><button onClick={onClose} aria-label="Sluiten">×</button></header>{children}</dialog>;
}
export default function OrderDesk({ year, previewOnly = false, initialStore = '' }: { year: number; previewOnly?: boolean; initialStore?: string }) {
  const [data, setData] = useState<Data | null>(() => previewOnly ? demoData(year) : null), [demo, setDemo] = useState(previewOnly);
  const [store, setStore] = useState(previewOnly ? 'ziekerstraat' : initialStore), [query, setQuery] = useState(''), [slot, setSlot] = useState(''), [status, setStatus] = useState('open');
  const [error, setError] = useState(''), [notice, setNotice] = useState(''), [fresh, setFresh] = useState(previewOnly), [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'extra' | 'settings' | 'edit' | null>(null), [shown, setShown] = useState(60);
  const [editing, setEditing] = useState<(Order & { store: string }) | null>(null);
  const [extra, setExtra] = useState<Record<string, number>>({}), [extraRevision, setExtraRevision] = useState(0);
  const [draft, setDraft] = useState<ShopConfig | null>(null);
  const pending = useRef<Record<string, unknown> | null>(null);
  const [hasPending, setHasPending] = useState(false);
  function rememberPending(value: Record<string, unknown> | null) { pending.current = value; setHasPending(Boolean(value)); }
  const busyRef = useRef(false), lastRead = useRef(0);
  const invalidateReads = useCallback(() => { ++lastRead.current; }, []);
  const load = useCallback(async () => {
    if (demo) return;
    const request = ++lastRead.current;
    try {
      const response = await fetch(`/api/oliebollenshop/manage?year=${year}`, { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'Laden is niet gelukt.');
      if (request !== lastRead.current) return;
      setData(body); setFresh(true); setStore(current => body.stores.length === 1 ? body.stores[0] : current);
    } catch (e) { if (request === lastRead.current) { setFresh(false); setError(e instanceof Error ? e.message : 'De verbinding is onderbroken.'); } }
  }, [demo, year]);
  useEffect(() => {
    if (demo) return;
    void load(); const interval = setInterval(() => { if (!document.hidden && !busyRef.current) void load(); }, 10000);
    const focus = () => { if (!document.hidden) void load(); };
    document.addEventListener('visibilitychange', focus);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', focus); invalidateReads(); };
  }, [demo, year, load, invalidateReads]);
  async function mutate(action: Action, retry = false) {
    if (!data || busyRef.current || !fresh) return;
    if (pending.current && !retry && action.id !== pending.current.id) throw new Error('Controleer eerst de vorige actie met Opnieuw controleren.');
    const body = pending.current && (retry || action.id === pending.current.id) ? pending.current : { ...action, id: action.id || crypto.randomUUID(), year };
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    ++lastRead.current;
    let successNotice = 'Opgeslagen.';
    try {
      if (demo) {
        if (body.action === 'edit') {
          const source = data.states.find(s => s.store === body.store)!;
          const target = data.states.find(s => s.store === body.targetStore)!;
          const changed = editedStates(source, target, String(body.orderId), Number(body.orderRevision), body.order, body.notify === true, data.config, String(body.id), `${year}-12-30T12:00:00Z`, 'Voorbeeld');
          setData({ ...data, states: data.states.map(s => s.store === source.store ? changed.source : changed.target && s.store === target.store ? changed.target : s) });
        } else if (body.action === 'config') setData({ ...data, config: { ...(body.config as ShopConfig), revision: data.config.revision + 1 } });
        else if (body.action === 'command') setData({ ...data, states: data.states.map(s => s.store === body.store ? applyCommand(s, body.command as Command, data.config, String(body.id), `${year}-12-31T09:00:00Z`, 'Voorbeeld') : s) });
      } else {
        rememberPending(body);
        const response = await fetch('/api/oliebollenshop/manage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const result = await response.json();
        if (!response.ok) {
          if (response.status < 500) rememberPending(null);
          throw Object.assign(new Error(result.message || 'Opslaan is niet bevestigd.'), { definitive: response.status < 500 });
        }
        rememberPending(null);
        if (result.changeMailStatus) successNotice = result.changeMailStatus === 'sent' ? 'Gewijzigd. De wijzigingsmail is verstuurd.' : result.changeMailStatus === 'none' ? 'Gewijzigd zonder klantmail.' : result.changeMailStatus === 'uncertain' ? 'Gewijzigd. De verzendstatus van de mail is onzeker; laat beheer dit controleren.' : 'Gewijzigd. De wijzigingsmail wordt nogmaals geprobeerd.';
        await load();
      }
      setNotice(demo ? 'Voorbeeld bijgewerkt; niets echt opgeslagen.' : successNotice); setDialog(null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Opslaan is niet bevestigd.'); if ((e as Error & { definitive?: boolean }).definitive) setDialog(null); if (!demo) await load(); throw e; }
    finally { busyRef.current = false; setBusy(false); }
  }
  function run(action: Action) { void mutate(action).catch(() => undefined); }
  function openExtra() {
    const selected = data?.states.find(s => s.store === store); if (!selected) return;
    setExtra(Object.fromEntries(data!.config.products.map(p => [p.id, selected.extra[p.id] || 0]))); setExtraRevision(selected.revision); setDialog('extra');
  }
  if (!data) return <div className={`${styles.page} ${styles.compactDesk}`}><h1>Oliebollen · 31 december {year}</h1><p>{error || 'Bestellingen ophalen…'}</p><button onClick={() => void load()}>Opnieuw laden</button></div>;
  const selectedStates = data.states.filter(s => !store || s.store === store);
  const rows = selectedStates.flatMap(s => inventory(s, data.config.products));
  const totals = data.config.products.map(p => ({ product: p, ordered: rows.filter(r => r.id === p.id).reduce((n, r) => n + r.ordered, 0), reserved: rows.filter(r => r.id === p.id).reduce((n, r) => n + r.reserved, 0), collected: rows.filter(r => r.id === p.id).reduce((n, r) => n + r.collected, 0), extra: rows.filter(r => r.id === p.id).reduce((n, r) => n + r.extra, 0) }));
  const orders = selectedStates.flatMap(s => s.orders.filter(o => !o.movedTo).map(o => ({ ...o, store: s.store }))).filter(o => (!status || o.status === status) && (!slot || o.slot === slot) && matchesOrder(o, query)).sort((a, b) => SLOTS.findIndex(s => s.id === a.slot) - SLOTS.findIndex(s => s.id === b.slot) || a.name.localeCompare(b.name, 'nl'));
  const allowedShops = SHOPS.filter(s => data.stores.includes(s.id));
  const ready = fresh && !busy && !hasPending;
  const activeOrders = selectedStates.flatMap(s => s.orders).filter(o => o.status === 'open');
  function orderAction(order: Order & { store: string }, kind: 'collect' | 'reopen' | 'cancel') {
    if (kind === 'cancel' && !window.confirm(`Bestelling ${order.number} van ${order.name} annuleren? De aantallen vervallen voor productie en afhalen.`)) return;
    if (kind === 'reopen' && !window.confirm(`Verkeerd afgevinkt? Zet ${order.number} alleen terug als de klant de producten nog niet heeft meegekregen.`)) return;
    run({ action: 'command', store: order.store, command: { kind, orderId: order.id, orderRevision: order.revision } });
  }
  return <div className={`${styles.page} ${styles.compactDesk}`}>
    <header className={styles.header}>
      <div className={styles.deskTitle}><Link href="/winkel" className={styles.back}>← Winkel</Link><div><h1>Oliebollen afhalen</h1><span>31 december {year}</span>{!data.config.enabled && !demo && <small className={styles.shopStatus}>Online shop dicht</small>}</div></div>
      <div className={styles.tools}>
        <Link className={styles.newOrderLink} href={previewOnly ? '/preview/oliebollen?winkel=1' : `/winkel/oliebollen/bestellen?jaar=${year}&winkel=${store}${demo ? '&voorbeeld=1' : ''}`}>＋ Bestelling invoeren</Link>
        <details className={styles.manageMenu}><summary>Meer</summary><div className={styles.tools}>
          {store && <button disabled={!ready} onClick={openExtra}>Extra winkelvoorraad</button>}
          <button onClick={() => { document.querySelectorAll('details[data-production]').forEach(d => d.setAttribute('open', '')); window.print(); }}>Print totalen</button>
          {data.manager && <>
            <button disabled={busy || hasPending} onClick={() => { setDemo(!demo); setData(demo ? null : demoData(year)); setStore(demo ? '' : 'ziekerstraat'); setFresh(!demo); setError(''); setNotice(''); }}>{demo ? 'Terug naar echte lijst' : 'Voorbeeld proberen'}</button>
            <button disabled={!ready} onClick={() => { setDraft(data.config); setDialog('settings'); }}>Instellingen</button>
            <Link href="/oliebollenshop?voorbeeld=1" target="_blank">Shop bekijken ↗</Link>
          </>}
        </div></details>
      </div>
    </header>
    {demo && <p className={styles.demoNote}>Voorbeeld · verzonnen klanten, niets wordt opgeslagen of gemaild.</p>}
    {error && <div className={shopStyles.error} role="alert">{error}{hasPending && <button disabled={busy} onClick={() => { void mutate({ action: '' }, true).catch(() => undefined); }}>Opnieuw controleren</button>}</div>}
    {!fresh && <p className={shopStyles.error}>Geen actuele verbinding. De getoonde gegevens kunnen verouderd zijn. Afvinken kan weer zodra de verbinding hersteld is.</p>}
    {notice && <p className={styles.notice} role="status">{notice}</p>}
    <section className={styles.stock} aria-label="Nog af te halen">
      <div className={styles.stockHeading}><h2>Nog af te halen</h2><p><b>{activeOrders.length}</b> bestellingen · <b>{totals.reduce((n, t) => n + t.reserved, 0)}</b> stuks</p></div>
      <div className={styles.counters}>{totals.filter(t => t.product.active || t.reserved > 0).map(t => <div key={t.product.id}><strong>{t.reserved}</strong><span>{shortProductName(t.product.id, t.product.name)}</span></div>)}</div>
    </section>
    <section className={styles.orderSection}><div className={styles.filters}>
      <label className={styles.storeFilter}>Winkel<select aria-label="Winkel" value={store} onChange={e => { setStore(e.target.value); setShown(60); }}>{allowedShops.length > 1 && <option value="">Alle winkels</option>}{allowedShops.map(s => <option key={s.id} value={s.id}>{s.name.replace('Strik ', '')}</option>)}</select></label>
      <label className={styles.search}>Zoeken<input type="search" value={query} placeholder="Naam, e-mail, telefoon of bestelnummer" onChange={e => { setQuery(e.target.value); setShown(60); }} /></label>
      <label>Tijdvak<select value={slot} onChange={e => { setSlot(e.target.value); setShown(60); }}><option value="">Alle tijdvakken</option>{SLOTS.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}</select></label>
      <label>Status<select aria-label="Status" value={status} onChange={e => { setStatus(e.target.value); setShown(60); }}><option value="open">Nog afhalen</option><option value="collected">Meegegeven</option><option value="cancelled">Geannuleerd</option><option value="">Alles</option></select></label>
    </div>
      <div className={styles.orderCount}>{orders.length} {orders.length === 1 ? 'bestelling' : 'bestellingen'}{fresh && <span>Wordt automatisch bijgewerkt</span>}</div>
      <div className={styles.orders}>{orders.slice(0, shown).map(o => <article key={o.id} className={`${styles.order} ${o.status === 'collected' ? styles.done : ''}`}>
        <div className={styles.customer}><h3>{o.name}</h3><span className={styles.sourceBadge}>{o.source === 'online' ? 'Online' : 'Winkel'}</span><span>{o.number} · {SLOTS.find(s => s.id === o.slot)?.label}</span>{!store && <small>{SHOPS.find(s => s.id === o.store)?.name}</small>}</div>
        <div className={styles.lines}>{o.lines.map(l => <span key={l.productId}><b>{l.quantity} ×</b> {shortProductName(l.productId, l.name)}{l.freeQuantity > 0 && <small>incl. {l.freeQuantity} gratis</small>}</span>)}</div>
        <div className={styles.orderAction}><b>{money(o.totalCents)}</b><button className={styles.editButton} disabled={!ready || o.status !== 'open'} title={o.status === 'open' ? 'Bestelling wijzigen' : 'Alleen open bestellingen kunnen worden gewijzigd'} onClick={() => { setEditing(o); setDialog('edit'); setError(''); }}>Wijzigen</button>{o.status === 'open' ? <button className={shopStyles.primary} disabled={!ready} onClick={() => orderAction(o, 'collect')}>Betaald & meegegeven ✓</button> : <strong>{o.status === 'collected' ? '✓ Meegegeven' : 'Geannuleerd'}</strong>}</div>
        <details className={styles.orderDetails}><summary>Gegevens & aanpassen</summary><div><span>{o.phone}{o.email && ` · ${o.email}`}</span><span>{o.source === 'online' ? 'Online besteld' : 'In de winkel ingevoerd'}</span>{o.email && <span>{o.mailStatus === 'sent' ? 'Bevestiging verstuurd' : o.mailStatus === 'uncertain' ? 'Mailstatus onzeker; beheer moet dit controleren.' : 'Bevestiging nog niet verstuurd'}</span>}<span>{reminderLabel(o)}</span>{o.lastEditId && <span>{o.changeMailStatus === 'sent' ? 'Wijzigingsmail verstuurd' : o.changeMailStatus === 'none' ? 'Gewijzigd zonder klantmail' : o.changeMailStatus === 'uncertain' ? 'Wijzigingsmail: verzendstatus onzeker; beheer moet dit controleren.' : 'Wijzigingsmail volgt; wordt automatisch opnieuw geprobeerd.'}</span>}{o.totalCents > LARGE_ORDER_THRESHOLD_CENTS && <span>{o.largeOrderMailStatus === 'sent' ? 'Grote bestelling: melding naar info verstuurd' : o.largeOrderMailStatus === 'uncertain' ? 'Interne melding: verzendstatus onzeker; beheer moet dit controleren.' : o.status === 'open' ? 'Grote bestelling: melding naar info volgt binnen enkele minuten' : 'Geen interne melding meer nodig'}</span>}<div className={styles.tools}>{o.status === 'collected' && <button disabled={!ready} onClick={() => orderAction(o, 'reopen')}>Verkeerd afgevinkt? Terugzetten</button>}{o.status === 'open' && <button disabled={!ready} onClick={() => orderAction(o, 'cancel')}>Bestelling annuleren</button>}{o.status === 'open' && ['pending', 'failed'].includes(o.mailStatus) && <button disabled={!ready} onClick={() => run({ action: 'mail', store: o.store, orderId: o.id })}>Bevestiging opnieuw proberen</button>}</div></div></details>
      </article>)}</div>
      {orders.length === 0 && <p className={styles.empty}>{query ? 'Geen bestelling gevonden. Probeer ook e-mail, telefoonnummer of bestelnummer.' : 'Geen bestellingen in deze selectie.'}</p>}{orders.length > shown && <button className={styles.more} onClick={() => setShown(shown + 60)}>Meer bestellingen tonen</button>}
    </section>
    <details className={styles.production} data-production><summary>Voorraad & productie</summary><div className={styles.stockHelp}><p>Online en winkelbestellingen staan samen in deze lijst, inclusief gratis oliebollen. Houd de nog af te halen stuks apart; losse verkoop komt uit de extra winkelvoorraad.</p>{store && <button disabled={!ready} onClick={openExtra}>Extra winkelvoorraad</button>}</div><div className={styles.tableScroll}><table><thead><tr><th>Winkel / product</th><th>Klantbestellingen</th><th>Extra winkel</th><th>Totaal te leveren</th></tr></thead><tbody>{selectedStates.map(s => <StoreRows key={s.store} state={s} config={data.config} />)}{selectedStates.length > 1 && totals.map(t => <tr className={styles.totalRow} key={t.product.id}><th>Totaal {t.product.name.toLowerCase()}</th><td>{t.ordered}</td><td>{t.extra}</td><td><b>{t.ordered + t.extra}</b></td></tr>)}</tbody></table></div><p className={styles.small}>Afvinken verandert het productietotaal niet. Het aantal nog af te halen stuks neemt wel af. Extra winkelvoorraad vul je in als totaal aantal fysieke stuks.</p></details>
    {dialog === 'edit' && editing && <Modal title="Bestelling wijzigen" onClose={() => { if (!busy && !hasPending) setDialog(null); }}>
      <EditOrderForm order={editing} config={data.config} stores={data.manager ? data.stores : [editing.store]} disabled={!ready} onSave={(order: OrderInput, targetStore: string, notify: boolean) => run({ action: 'edit', configRevision: data.config.revision, store: editing.store, targetStore, orderId: editing.id, orderRevision: editing.revision, order, notify })} />
      {error && <p className={shopStyles.error} role="alert">{error}</p>}
      {hasPending && !busy && <button onClick={() => { void mutate({ action: '' }, true).catch(() => undefined); }}>Dezelfde wijziging opnieuw controleren</button>}
    </Modal>}
    {dialog === 'extra' && <Modal title="Extra winkelvoorraad" onClose={() => { if (!busy) setDialog(null); }}><p>Hoeveel stuks wil deze winkel extra voor de losse verkoop? De klantbestellingen komen daar automatisch bovenop.</p><QuantityPicker products={data.config.products} quantities={extra} onChange={setExtra} disabled={busy} prices={false} /><p className={styles.small}>Vul het gewenste totaal in, ook als je dit later wijzigt. 100 vervangen door 120 betekent 20 stuks extra.</p>{error && <p className={shopStyles.error} role="alert">{error}</p>}{hasPending && <button onClick={() => { void mutate({ action: '' }, true).catch(() => undefined); }} disabled={busy}>Opnieuw controleren</button>}<button className={shopStyles.primary} disabled={!ready} onClick={() => run({ action: 'command', store, command: { kind: 'extra', revision: extraRevision, quantities: extra } })}>Winkelvoorraad opslaan</button></Modal>}
    {dialog === 'settings' && draft && <Modal title="Oliebollenshop instellen" onClose={() => { if (!busy) setDialog(null); }}><p>Afhalen op 31 december, betalen in de winkel. Bestellen tot 30 december 20:00.</p><label className={styles.check}><input type="checkbox" checked={draft.enabled} onChange={e => setDraft({ ...draft, enabled: e.target.checked })} /> Online bestellen openzetten</label><div className={styles.settingsProducts}>{draft.products.map(p => <div key={p.id}><label><input type="checkbox" checked={p.active} onChange={e => setDraft({ ...draft, products: draft.products.map(x => x.id === p.id ? { ...x, active: e.target.checked } : x) })} />{p.name}</label><label>Prijs incl. btw<input aria-label={`Prijs ${p.name}`} type="number" step="0.01" min="0.01" value={p.priceCents === null ? '' : p.priceCents / 100} onChange={e => setDraft({ ...draft, products: draft.products.map(x => x.id === p.id ? { ...x, priceCents: e.target.value ? Math.round(Number(e.target.value) * 100) : null } : x) })} /></label></div>)}</div><p className={styles.small}>10 + 1 gratis geldt ook voor een mix van naturel en rozijnen. De gratis stuks worden apart getoond en meegeteld bij productie.</p>{configurationProblems(draft).map(p => <p key={p} className={shopStyles.error}>{p}</p>)}{error && <p className={shopStyles.error} role="alert">{error}</p>}{hasPending && <button onClick={() => { void mutate({ action: '' }, true).catch(() => undefined); }} disabled={busy}>Opnieuw controleren</button>}<button className={shopStyles.primary} disabled={!ready} onClick={() => run({ action: 'config', revision: data.config.revision, config: draft })}>Instellingen opslaan</button></Modal>}
  </div>;
}
function StoreRows({ state, config }: { state: StoreState; config: ShopConfig }) {
  return <><tr className={styles.shopRow}><th colSpan={4}>{SHOPS.find(s => s.id === state.store)?.name}</th></tr>{inventory(state, config.products).map(r => <tr key={r.id}><th>{r.name}</th><td>{r.ordered}{r.free > 0 && <small>incl. {r.free} gratis</small>}<small>{r.collected} meegegeven</small></td><td>{r.extra}</td><td><b>{r.total}</b></td></tr>)}</>;
}

function shortProductName(id: string, fallback: string) {
  return ({ naturel: 'Naturel', rozijnen: 'Met rozijnen', appelbeignet: 'Appelbeignets' } as Record<string, string>)[id] || fallback;
}
