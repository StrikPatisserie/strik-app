'use client';
import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { localDate, pickupDates, piecesPerCrate } from '../model';
import { saveRounds } from './actions';
import { gennepSupplyQuestion, sugarPreference } from './supplyPreferences';
import CustomerIcon from './CustomerIcon';
import { billingKey, customerGroups } from './deliveryTotals';
import ShopPlanningTable from './ShopPlanningTable';
import SplitRoundForm from './SplitRoundForm';
import { planningDay, type ShopPlanning } from './shopPlanning';
import { isAH, orderNote } from './runStatus';
import { canSplitRound, changeBook, deliveryAmounts, effective, isGennep, planned, plannedSupplies, requested, roundKey, normalizePlan, SUPPLIES, NO_SUPPLIES, supplyLabels, type Supplies, sumAmounts, ZERO, type Amounts, type Book, type Change, type Plan, type Round } from './rounds';
import { downloadReceipts, downloadTemplate, planFromSheet } from './sheets';
import type { WorkBook } from 'xlsx';
import styles from './business.module.css';

const columns = [
  { id: 'rozijnen', label: 'Met', name: 'Met rozijnen' },
  { id: 'naturel', label: 'Zonder', name: 'Zonder rozijnen' },
  { id: 'appelbeignet', label: 'Beignet', name: 'Appelbeignets' },
] as const satisfies readonly { id: keyof Amounts; label: string; name: string }[];

function quantityFields(amounts: Amounts) {
  return columns.map(({id,name}) => <label key={id}>{name}<input type="number" inputMode="numeric" name={id} min="0" max="100000" required defaultValue={amounts[id]} /></label>);
}
function supplyFields(company: string, supplies: Supplies = NO_SUPPLIES) {
  const preference = sugarPreference(company);
  return <details className={styles.supplies} open={SUPPLIES.some(p=>supplies[p.id]>0)}>
    <summary>Oliebolzakken en poedersuiker{preference && ' · Voorkeur voor '+preference.label}</summary>
    <div className={styles.fields}>{SUPPLIES.map(p => <label key={p.id} data-preferred={preference?.id===p.id}>{p.name}
      <small>Aantal {p.plural} van {p.size}</small>
      <input type="number" inputMode="numeric" name={p.id} min="0" max="100000" placeholder="0" defaultValue={supplies[p.id] || ''} />
    </label>)}</div>
  </details>;
}
function formAmounts(data: FormData): Amounts {
  return { naturel: Number(data.get('naturel')), rozijnen: Number(data.get('rozijnen')), appelbeignet: Number(data.get('appelbeignet')) };
}
function CratePreview({ company, amounts }: {company: string; amounts: Amounts}) {
  if (!isGennep(company)) return null;
  const load = deliveryAmounts(company, amounts);
  return <p role="status"><b>Volle kratten</b> · {columns.map(({id,label}) => {
    const n = load[id] / piecesPerCrate(id)!;
    return label + ' ' + load[id] + ' (' + n + (n===1?' krat':' kratten') + ')';
  }).join(' · ')}</p>;
}
const amountLabel = (a: Amounts, supplies?: Supplies) => [
  ...columns.filter(({id}) => a[id] > 0).map(({id,name}) => a[id] + ' ' + name.toLowerCase()),
  ...supplyLabels(supplies),
].join(' · ') || '0 stuks';
const dayFormat = new Intl.DateTimeFormat('nl-NL', {weekday:'short', day:'numeric', month:'short', timeZone:'Europe/Amsterdam'});
const dayLabel = (day: string) => dayFormat.format(new Date(day+'T12:00:00Z'));
const formatCount = new Intl.NumberFormat('nl-NL');
function Pieces({ amounts }: { amounts: Amounts }) {
  return columns.map(({ id, label, name }) => <span className={styles.pieces} key={id} title={name}>
    <span>{label} </span><b>{formatCount.format(amounts[id])}</b>
  </span>);
}

function RoundDetails({ round: r }: { round: Round }) {
  const preference = sugarPreference(r.company);
  return <>
    {r.deliveryAddress && <p>{r.deliveryAddress}</p>}
    {preference && <p><b>Voorkeur</b> · {preference.label}</p>}
    {r.forecast && (r.confirmed || r.receipt || isGennep(r.company)) && <p><b>Prognose</b> {amountLabel(r.forecast, r.forecastSupplies)}</p>}
    {r.confirmed && (r.receipt || isGennep(r.company)) && <p><b>Besteld</b> {amountLabel(r.confirmed, r.confirmedSupplies)}</p>}
    {!r.receipt && r.prepared && <p><b>Klaargezet</b> {amountLabel(r.prepared.amounts, r.prepared.supplies)}</p>}
    {r.receipt && <p>Ontvangen door <b>{r.receipt.recipient}</b> · {new Date(r.receipt.at).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam',dateStyle:'short',timeStyle:'short'})} · Afgevinkt door {r.receipt.by}</p>}
  </>;
}

type Editor = { kind: 'forecast'|'confirmed'|'deliver'|'reopen'|'split'; round?: Round; extraFor?: Round };
export default function BusinessDesk({year, initial, initialDay, initialTab, fromDayStart, plans}: {
  plans: ShopPlanning | null;
  year: number; initial: Book; initialDay: string; initialTab: 'plan'|'deliver'; fromDayStart: boolean;
}) {
  const router = useRouter();
  const [savedBook,setBook] = useState(initial);
  const [tab,setTab] = useState<'plan'|'deliver'>(initialTab);
  const [company,setCompany] = useState('');
  const requestedDay = useSearchParams().get('dag') ?? initialDay;
  const [status,setStatus] = useState('open');
  const [expanded,setExpanded] = useState<string|null>(null);
  const [editor,setEditor] = useState<Editor|null>(null);
  const [draftLoad,setDraftLoad] = useState<{company:string; amounts:Amounts}|null>(null);
  const [importOpen,setImportOpen] = useState(false);
  const [workbook,setWorkbook] = useState<WorkBook|null>(null);
  const [sheet,setSheet] = useState('');
  const [preview,setPreview] = useState<Plan[]>([]);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  const [pinnedRevision,setPinnedRevision] = useState<number|null>(null);
  const book = initial.revision > savedBook.revision ? initial : savedBook;
  useEffect(() => {
    if (editor || importOpen || busy) return;
    const refresh = () => { if (document.visibilityState === 'visible') router.refresh(); };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  },[router, editor, importOpen, busy]);
  const companies = customerGroups(book.rounds).map(g=>g.rounds[0].company);
  const dates = Array.from(new Set([...book.rounds.map(r=>r.date), ...pickupDates(year), ...(initialDay ? [initialDay] : [])])).sort();
  const today = localDate();
  const day = planningDay(year,today,requestedDay,dates);
  const startDay = day || dates.find(d=>d>=today) || (today.startsWith(year+'-12-') ? today : year+'-12-28');
  const selected = book.rounds.filter(r=>(!company || billingKey(company)===billingKey(r.company)) && (!day || day===r.date));
  const visible = selected.filter(r=>tab==='plan' || (status==='open' ? !r.receipt : r.receipt));
  const groups = customerGroups(visible);
  const totals = sumAmounts(visible.map(effective));
  function reset() { setExpanded(null); setPinnedRevision(null); setEditor(null); setImportOpen(false); setWorkbook(null); setPreview([]); setError(''); setNotice(''); }
  function begin(next: Editor) {
    setDraftLoad(null);
    reset(); setPinnedRevision(book.revision); setEditor(next);
  }
  async function save(change: Change, message: string) {
    try {
      const question = gennepSupplyQuestion(book,year,change);
      if (question && !window.confirm(question)) return;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Controleer de invoer.'); return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await saveRounds(year,pinnedRevision ?? book.revision,change);
      if (result.book) setBook(result.book);
      if (result.error) {
        if (result.book) reset();
        setError(result.error); return;
      }
      if (!result.book) throw Error();
      reset(); setNotice(message);
    } catch { setError('De opslag kon niet worden bevestigd. Open het overzicht opnieuw om de laatste stand te zien.'); }
    finally { setBusy(false); }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editor || busy) return;
    const data = new FormData(e.currentTarget);
    const amounts = fixedDelivery ? planned(fixedDelivery) : formAmounts(data);
    const supplies = fixedDelivery ? plannedSupplies(fixedDelivery) : { bags: Number(data.get('bags')), sugar: Number(data.get('sugar')), sticks: Number(data.get('sticks')) };
    if (editor.kind === 'deliver' && editor.round) {
      const load = deliveryAmounts(editor.round.company, amounts);
      if (columns.some(({id}) => load[id] !== amounts[id])) {
        // Show the actual piece counts before a receipt is issued to the customer.
        for (const {id} of columns) {
          const field = e.currentTarget.elements.namedItem(id);
          if (field instanceof HTMLInputElement) field.value = String(load[id]);
        }
        setDraftLoad({company:editor.round.company, amounts:load});
        setError('Afgerond op volle kratten. Controleer de geleverde aantallen en vink dan af.');
        return;
      }
      void save({kind:'deliver',key:editor.round.key,amounts,supplies,recipient:String(data.get('recipient') || ''),carryRemainder:data.get('carry')==='on'}, 'Levering afgevinkt.');
    }
    else if (editor.kind==='reopen' && editor.round) void save({kind:'reopen',key:editor.round.key}, 'Deze ronde staat weer open.');
    else if (editor.kind==='forecast' || editor.kind==='confirmed') {
      const row = {company: editor.round?.company ?? String(data.get('company')), date: editor.round?.date ?? String(data.get('date')),
        round: editor.round?.round ?? Number(data.get('round')), deliveryAddress:String(data.get('address') || ''), before:String(data.get('before') || ''), amounts, supplies};
      if (!editor.round) {
        try {
          if (book.rounds.some(r=>r.key===roundKey(normalizePlan(row,year)))) {
            setError('Deze ronde bestaat al. Kies een nieuwe ronde of wijzig de bestaande regel.'); return;
          }
        } catch(e) { setError(e instanceof Error ? e.message : 'Controleer de invoer.'); return; }
      }
      void save({kind:editor.kind,rows:[row]}, editor.kind==='forecast' ? 'Prognose opgeslagen.' : 'Bestelling vastgelegd.');
    }
  }
  async function readSheet(wb: WorkBook, name: string) {
    setSheet(name); setPreview([]); setError('');
    const rows = await planFromSheet(wb,name,year);
    const updated = changeBook(book,year,{kind:'forecast',rows},'','');
    const packages = new Map(updated.rounds.map(r => [r.key, r.forecastSupplies]));
    setPreview(rows.map(r => ({ ...r, supplies: packages.get(roundKey(r)) })));
  }
  async function readFile(file?: File) {
    setWorkbook(null); setPreview([]); setError(''); if (!file) return;
    setBusy(true);
    try {
      if (file.size>5_000_000) throw Error('Kies een bestand van maximaal 5 MB.');
      const xlsx=await import('xlsx');
      const wb=xlsx.read(await file.arrayBuffer(),{type:'array',raw:true});
      if (!wb.SheetNames.length) throw Error('Dit bestand heeft geen werkblad.');
      setWorkbook(wb); await readSheet(wb,wb.SheetNames[0]);
    } catch(e) { setError(e instanceof Error ? e.message : 'Het bestand kon niet worden gelezen.'); }
    finally { setBusy(false); }
  }
  const editing = editor?.round;
  const fixedDelivery = editor?.kind==='deliver' && editing && !isAH(editing.company) ? editing : null;
  const addition = editor?.extraFor;
  const nextRound = addition ? Math.max(...book.rounds.filter(r=>billingKey(r.company)===billingKey(addition.company) && r.date===addition.date).map(r=>r.round)) + 1 : 1;
  const entryAmounts = editing ? (editor?.kind==='forecast' ? editing.forecast ?? ZERO : editor?.kind==='deliver' ? editing.prepared?.amounts ?? planned(editing) : requested(editing)) : ZERO;
  const entrySupplies = editing ? (editor?.kind==='forecast' ? editing.forecastSupplies : editor?.kind==='deliver' && editing.prepared ? editing.prepared.supplies : plannedSupplies(editing)) : NO_SUPPLIES;
  const splitNumber = editing ? Math.max(...book.rounds.filter(r=>r.date===editing.date &&
    r.company.normalize('NFC').toLocaleLowerCase('nl-NL')===editing.company.normalize('NFC').toLocaleLowerCase('nl-NL')).map(r=>r.round)) + 1 : 1;
  const editorForm = editor?.kind==='split' && editing ? <SplitRoundForm key={editing.key} round={editing} newRound={splitNumber} busy={busy} close={reset}
    save={amounts=>void save({kind:'split',key:editing.key,amounts},'Ronde opgesplitst. Het totaal is behouden.')} /> : editor && <form className={styles.form} onSubmit={submit} key={editor.kind+(editing?.key ?? 'new')}
    onChange={event => {
      const data = new FormData(event.currentTarget);
      setDraftLoad({company:editing?.company ?? String(data.get('company')), amounts:formAmounts(data)});
    }}>
    <h3>{editor.kind==='deliver'?'Levering afvinken':editor.kind==='reopen'?'Levering heropenen':editor.kind==='confirmed'?(addition?'Bijbestelling voor een nieuwe ronde':'Bevestigde bestelling'):'Prognose invoeren'}</h3>
    {!editing &&
      <div className={styles.fields}><label>Bedrijf of vestiging<input name="company" list="b2b-companies" defaultValue={addition?.company ?? company} maxLength={100} required /></label>
        <label>Leverdatum<input type="date" name="date" min={year+'-12-01'} max={year+'-12-31'} defaultValue={addition?.date ?? startDay} required /></label>
        <label>Ronde<input type="number" name="round" min="1" max="99" defaultValue={nextRound} required /></label></div>}
    {editor.kind==='reopen' ? <p>Deze aantallen gaan uit het geleverde totaal totdat je de ronde opnieuw afvinkt.{editing?.receipt?.remainderKey && ' De automatisch aangemaakte vervolgronde wordt ook teruggedraaid.'}</p> :
      <>{fixedDelivery ? <p>{amountLabel(planned(fixedDelivery),plannedSupplies(fixedDelivery))}</p> : <>{editor.kind!=='deliver' && <div className={styles.fields}>
        <label>Bezorgadres voor de route<input name="address" maxLength={180} defaultValue={editing?.deliveryAddress ?? addition?.deliveryAddress ?? ''} placeholder="Straat, huisnummer en plaats" /></label>
        <label>Bezorgen vóór<input name="before" type="time" defaultValue={editing?.before ?? ''} /></label>
      </div>}<div className={styles.fields}>{quantityFields(entryAmounts)}</div>
      <CratePreview {...(draftLoad ?? {company:editing?.company ?? addition?.company ?? company, amounts:entryAmounts})} />
      {supplyFields(draftLoad?.company ?? editing?.company ?? addition?.company ?? company,entrySupplies)}</>}
      {editor.kind==='deliver' && <><label>Ontvangen door<input name="recipient" maxLength={100} required placeholder="Naam op de afleverbon" /></label>{!fixedDelivery && <label className={styles.check}><input type="checkbox" name="carry" /> Restant klaarzetten voor een volgende ronde op dezelfde dag</label>}</>}</>}
    <div className={styles.buttons}><button className={styles.primary} disabled={busy}>{editor.kind==='deliver'?'Geleverde aantallen afvinken':editor.kind==='reopen'?'Ja, heropenen':'Opslaan'}</button>
      <button type="button" onClick={reset} disabled={busy}>Annuleren</button></div>
  </form>;
  const trips = new URLSearchParams({ jaar: String(year), tab:'plan' });
  if (fromDayStart) trips.set('van', 'dagstart');
  const tripDay = pickupDates(year).includes(day) ? '&dag='+day : '';
  function chooseDay(date:string) {
    if (busy || day===date) return;
    reset();
    const url=new URL(window.location.href);
    url.searchParams.set('dag',date || 'alle');
    if (fromDayStart) url.searchParams.set('tab',tab);
    window.history.replaceState(null,'',url);
  }
  return <main className={styles.page + ' ' + styles.business} aria-busy={busy}>
    <header className={styles.top}>
      <h1>Logistiek</h1>
      <nav className={styles.tabs} aria-label="Oliebollenlogistiek">
        <button aria-pressed={tab==='plan'} disabled={busy} onClick={()=>{reset();setTab('plan')}}>Planning</button>
        <Link prefetch={false} href={'/feestdagen/oud-en-nieuw/b2b/winkelritten?'+trips+tripDay}>Ritten</Link>
      </nav>
    </header>
    <nav className={styles.deliveryDays} aria-label="Leverdag">
      {dates.map(d=><button key={d} type="button" disabled={busy} aria-current={day===d?'date':undefined} onClick={()=>chooseDay(d)}>
        {d===today?'Vandaag · ':''}{d.slice(-2)} dec
      </button>)}
      <button type="button" disabled={busy} aria-pressed={!day} onClick={()=>chooseDay('')}>Alle dagen</button>
    </nav>
    <div className={styles.toolbar}>
      <div className={styles.filters}>
        <select aria-label="Bedrijf" value={company} disabled={busy} onChange={e=>{reset();setCompany(e.target.value)}}>
          <option value="">Alle bedrijven</option>{companies.map(c=><option key={c}>{c}</option>)}
        </select>
        {tab==='deliver' && <select aria-label="Status" value={status} disabled={busy} onChange={e=>{reset();setStatus(e.target.value)}}>
          <option value="open">Open</option><option value="done">Afgevinkt</option>
        </select>}
      </div>
      {tab==='plan' ? <div className={styles.buttons}>
        <button className={styles.primary} disabled={busy} onClick={()=>begin({kind:'confirmed'})}>+ Bestelling</button>
        <button disabled={busy} onClick={()=>begin({kind:'forecast'})}>+ Prognose</button>
        <button disabled={busy} onClick={()=>{reset();setPinnedRevision(book.revision);setImportOpen(true)}} title="Prognoses inladen">Inladen</button>
        {visible.some(r=>r.receipt) && <button onClick={()=>void downloadReceipts(visible.filter(r=>r.receipt),year)}>Leveringen downloaden</button>}
      </div> : status==='done' && visible.length>0 &&
        <button onClick={()=>void downloadReceipts(visible,year)}>Leveringen downloaden</button>}
    </div>
    {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}
    {editor && !editing && !addition && editorForm}
    {importOpen && <section className={styles.form}><h3>Prognoses inladen</h3><p>Gebruik één regel per bedrijf en leverdatum, of splits een dag in rondes. Een lege ronde geldt als ronde 1. Vul 0 in voor producten die niet meegaan. Vul oliebolzakken en poedersuiker per doos of zak in. Laat je die drie kolommen leeg, dan blijven de bestaande extra’s staan.</p>
      <div className={styles.buttons}><button onClick={()=>void downloadTemplate()}>Excel-sjabloon downloaden</button><label>Bestand kiezen<input type="file" accept=".xlsx,.xls,.csv" disabled={busy} onChange={e=>void readFile(e.target.files?.[0])} /></label></div>
      {workbook && workbook.SheetNames.length>1 && <label>Werkblad<select disabled={busy} value={sheet} onChange={async e=>{setBusy(true); try { await readSheet(workbook,e.target.value) } catch(e) {setError(e instanceof Error?e.message:'Controleer dit werkblad.')} finally {setBusy(false)}}}>{workbook.SheetNames.map(s=><option key={s}>{s}</option>)}</select></label>}
      {preview.length>0 && <div className={styles.preview}><table><caption>Controleer {preview.length} {preview.length===1?'regel':'regels'}</caption><thead><tr>{['Bedrijf','Datum','Ronde',...columns.map(p=>p.name),'Ook meegeven'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{preview.map(r=><tr key={JSON.stringify([r.company,r.date,r.round])}><td>{r.company}</td><td>{dayLabel(r.date)}</td><td>{r.round}</td>{columns.map(({id})=><td key={id}>{r.amounts[id]}</td>)}<td>{supplyLabels(r.supplies).join(' · ') || '–'}</td></tr>)}</tbody></table></div>}
      <div className={styles.buttons}><button className={styles.primary} disabled={busy || !preview.length} onClick={()=>void save({kind:'forecast',rows:preview},'Prognoses ingeladen.')}>Prognoses opslaan</button>
        <button disabled={busy} onClick={reset}>Sluiten</button></div></section>}
    <datalist id="b2b-companies">{companies.map(c=><option key={c} value={c}/>)}</datalist>
    {tab==='plan' && !company && !editor && !importOpen && <ShopPlanningTable key={day} plans={plans} day={day}/>}
    {!visible.length && <p className={styles.empty}>{tab==='plan'?'Geen zakelijke rondes voor deze selectie.':status==='open'?'Geen openstaande leveringen voor deze selectie.':'Er zijn nog geen afgevinkte leveringen voor deze selectie.'}</p>}
    {visible.length>0 && <section className={styles.rounds} aria-label={tab==='plan'?'Prognoses en bestellingen':'Leveringen'}>
      <div className={styles.line + ' ' + styles.headings}>
        <span>Dag</span><span className={styles.customerLabel}>Klant en ronde</span>
        {columns.map(col=><span key={col.id} title={col.name}>{col.label}</span>)}
        <span>{tab==='deliver' && status==='open'?'Actie':'Status'}</span>
      </div>
      <div className={styles.line + ' ' + styles.total}>
        <strong>{tab==='plan'?'Planning incl. geleverd · stuks':status==='open'?'Nog te leveren':'Geleverd'} <small>· {visible.length} {visible.length===1?'ronde':'rondes'}</small></strong>
        <Pieces amounts={totals} />
      </div>
      {groups.map(group=><section key={group.id} aria-label={group.name} className={styles.customer} data-ah={group.ah}>
        <div className={styles.line+' '+styles.customerTotal}>
          <h3>{group.ah && <CustomerIcon/>}{group.name}</h3>
          {group.delivered.length ? <>
            <Pieces amounts={group.amounts}/>
            <span className={styles.received}>Geleverd</span>
          </> : <span className={styles.pending}>Nog niets geleverd</span>}
        </div>
        {group.rounds.map((r,index)=>{
          const isEditing = editing?.key===r.key || addition?.key===r.key;
          const open = isEditing || expanded === r.key;
          const toDeliver = tab==='deliver' && !r.receipt;
          const note=orderNote(r,book.rounds);
          const extras = supplyLabels(r.receipt ? r.receipt.supplies : plannedSupplies(r));
          const newDay = index>0 && r.date!==group.rounds[index-1].date;
          const state = r.receipt ? 'Geleverd' : r.prepared && (Object.values(r.prepared.amounts).some(Boolean) || Object.values(r.prepared.supplies).some(Boolean)) ? 'Klaargezet' : r.confirmed ? 'Bevestigd' : 'Prognose';
          return <article key={r.key} className={newDay ? styles.newDay : undefined}>
            <button type="button" className={styles.line + ' ' + styles.summary} disabled={busy}
              aria-expanded={open} onClick={()=>{
                if (isEditing) reset();
                else if (toDeliver) begin({kind:'deliver',round:r});
                else setExpanded(open ? null : r.key);
              }}>
              <span className={styles.day}>{dayLabel(r.date)}</span>
              <span className={styles.company}>Ronde {r.round}{r.before && <small>vóór {r.before}</small>}{note && <em className={styles.orderNote}>{note}</em>}</span>
              <Pieces amounts={effective(r)} />
              <span className={styles.badge} data-status={toDeliver?'open':state}>{toDeliver?'Afvinken':state}</span>
              <span aria-hidden="true" className={styles.chevron} />
              {extras.length>0 && <span className={styles.extras}><b aria-hidden="true">!</b>{extras.join(' · ')}</span>}
            </button>
            {open && <div className={styles.details}>
              <RoundDetails round={r} />
              {!isEditing && <div className={styles.buttons}>
                {tab==='plan' && !r.receipt && <>
                  <button disabled={busy} onClick={()=>begin({kind:'forecast',round:r})}>Prognose wijzigen</button>
                  <button className={styles.primary} disabled={busy} onClick={()=>begin({kind:'confirmed',round:r})}>{r.confirmed?'Bestelling wijzigen':'Bestelling bevestigen'}</button>
                  {canSplitRound(r) && <button disabled={busy} onClick={()=>begin({kind:'split',round:r})}>Ronde opsplitsen</button>}
                </>}
                {tab==='plan' && isAH(r.company) && <button disabled={busy} onClick={()=>{
                  if (!r.receipt || window.confirm('Let op, je maakt een nieuwe ronde voor '+r.company+' op '+dayLabel(r.date)+'.')) begin({kind:'confirmed',extraFor:r});
                }}>+ Bijbestelling</button>}
                {tab==='plan' && !r.receipt && (pickupDates(year).includes(r.date)
                  ? <Link className={styles.primary} href={'/feestdagen/oud-en-nieuw/b2b/winkelritten?'+trips+'&dag='+r.date}>Naar ritten · {dayLabel(r.date)}</Link>
                  : <button disabled={busy} onClick={()=>begin({kind:'deliver',round:r})}>Levering afvinken</button>)}
                {r.receipt && <button disabled={busy} onClick={()=>begin({kind:'reopen',round:r})}>Afvinken terugdraaien</button>}
              </div>}
            </div>}
            {isEditing && editorForm}
          </article>;
        })}
      </section>)}
    </section>}
  </main>;
}
