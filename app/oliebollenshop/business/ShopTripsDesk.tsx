'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { COLUMNS } from '../crateOverview';
import { saveShopTrip, type PackBon } from './shopTripActions';
import { saveRounds } from './actions';
import { gennepSupplyQuestion } from './supplyPreferences';
import { loadLabel, tripDay, type PickupLabels, type TripBook, type TripDemand } from './shopTrips';
import { isAH, orderNote, samePackages } from './runStatus';
import CustomerIcon from './CustomerIcon';
import { customerGroups } from './deliveryTotals';
import { sameAmounts, type BonOrder } from './bon';
import { isGennep, planned, plannedSupplies, requested, supplyLabels, NO_SUPPLIES, SUPPLIES, ZERO, type Amounts, type Book, type Change, type Round } from './rounds';
import { CrateStep, CountCells, Modal, Packages, RoundDialog, type Load } from './RunControls';
import { PrintButton } from './RunPrint';
import ShopPickups from './ShopPickups';
import css from './runs.module.css';

type Draft = Load & {key:string; revision:number};
type Popup = {round:Round; revision:number; adding:boolean};
type Row = { key:string; name:string; target:Amounts; current:Load; revision:number; round?:Round; opening?:number|null; pickups?:TripDemand['shops'][number]['pickups'] };
type FixedBon = BonOrder & {signature:string};
const byCompany=(a:Round,b:Round)=>a.company.localeCompare(b.company,'nl',{sensitivity:'base'}) || a.round-b.round;

function ConfirmAll({row,latest,date,busy,close,confirm}:{
  row:Row;latest?:Row;date:string;busy:boolean;close:()=>void;confirm:(load:Load)=>void;
}) {
  const {name,round,current,target,revision}=row;
  const changed=latest?.revision!==revision || !sameAmounts(latest.target,target);
  const amounts={...current.amounts}, supplies={...current.supplies};
  const packages=round && plannedSupplies(round);
  for(const {id} of COLUMNS) amounts[id]=Math.max(amounts[id],target[id]);
  for(const {id} of SUPPLIES) supplies[id]=Math.max(supplies[id],packages?.[id] ?? 0);
  return <Modal title="Alles klaarzetten?" busy={busy} close={close}>
    <p><strong>{name}</strong>{round && ' · Ronde '+round.round} · {date.slice(-2)} december</p>
    {changed ? <p role="alert" className={css.warning}>De aantallen zijn intussen gewijzigd. Controleer de nieuwe stand.</p> :
      <div className={css.fixedSummary}>
        {COLUMNS.map(({id,title})=>amounts[id]>current.amounts[id] &&
          <div key={id}><strong>{title}</strong> · {loadLabel(id,current.amounts[id])} → <strong>{loadLabel(id,amounts[id])}</strong></div>)}
        {SUPPLIES.map(({id,name,unit,plural})=>supplies[id]>current.supplies[id] &&
          <div key={id}><strong>{name}</strong> · {current.supplies[id]} → <strong>{supplies[id]} {supplies[id]===1?unit:plural}</strong></div>)}
      </div>}
    <div className={css.buttons}>
      <button type="button" onClick={close}>{changed?'Terug':'Annuleren'}</button>
      {!changed && <button type="button" className={css.primary} disabled={busy}
        onClick={()=>confirm({amounts,supplies})}>Ja, alles klaarzetten</button>}
    </div>
  </Modal>;
}

export default function ShopTripsDesk({ year, dates, demand, initial, initialBusiness, navigation, today, labels, bons=[], checks=[] }: {
  labels:PickupLabels|null;
  bons?:FixedBon[]; checks?:string[];
  year:number; dates:string[]; demand:TripDemand; initial:TripBook; initialBusiness:Book; navigation:string; today:string;
}) {
  const router = useRouter();
  const [saved,setSaved]=useState(initial);
  const [business,setBusiness]=useState(initialBusiness);
  const shops=initial.revision>=saved.revision ? initial : saved;
  const book=initialBusiness.revision>=business.revision ? initialBusiness : business;
  const [draft,setDraft]=useState<Draft|null>(null);
  const [pendingAll,setPendingAll]=useState<Row|null>(null);
  const [popup,setPopup]=useState<Popup|null>(null);
  const [busy,setBusy]=useState(false);
  const inFlight=useRef(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [half,setHalf]=useState(false);
  const date=demand.date;
  const rounds=book.rounds.filter(r=>r.date===date).sort(byCompany);
  const ah=rounds.filter(r=>isAH(r.company));
  const groups=customerGroups(rounds,bons);
  const rows:Row[]=demand.shops.map(s=>{
    const target={...ZERO}, amounts={...ZERO};
    for (const {id} of COLUMNS) {
      const day=tripDay(s,id,shops);
      target[id]=day.planned;
      amounts[id]=day.sent;
    }
    return {key:s.id,name:s.name,target,current:{amounts,supplies:NO_SUPPLIES},revision:shops.revision,opening:s.opening,pickups:s.pickups};
  });
  for (const r of rounds) if (!r.receipt && isAH(r.company)) rows.push({
    key:r.key, name:r.company, target:planned(r), revision:book.revision, round:r,
    current:r.prepared ?? {amounts:ZERO,supplies:NO_SUPPLIES},
  });

  useEffect(()=>{
    if (busy) return;
    const refresh=()=>{if (!document.hidden) router.refresh();};
    const interval=window.setInterval(refresh,30_000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{window.clearInterval(interval);document.removeEventListener('visibilitychange',refresh);};
  },[router,busy]);
  useEffect(()=>{
    if (!draft) return;
    const guard=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true;};
    window.addEventListener('beforeunload',guard);
    return ()=>window.removeEventListener('beforeunload',guard);
  },[draft]);
  function clear(){ setDraft(null);setPopup(null);setNotice('');setError(''); }
  function edit(row:Row,load:Load) {
    setNotice('');setError('');
    const changed=COLUMNS.some(p=>load.amounts[p.id]!==row.current.amounts[p.id]) ||
      Object.entries(load.supplies).some(([id,n])=>n!==row.current.supplies[id as keyof Load['supplies']]);
    setDraft(changed ? {...load,key:row.key,revision:draft?.revision ?? row.revision} : null);
  }
  async function save(revision:number,message:string,action:Change | PackBon | {kind:'ready';shop:string;amounts:Amounts}){
    if(inFlight.current) return;
    if(action.kind!=='ready' && action.kind!=='packBon'){
      const question=gennepSupplyQuestion(book,year,action);
      if(question && !window.confirm(question)) return;
    }
    inFlight.current=true;setBusy(true);setError('');setNotice('');
    try {
      if(action.kind==='ready' || action.kind==='packBon'){
        const result=await saveShopTrip(year,date,revision,action);
        if(result.book) setSaved(result.book);
        if(result.error){setError(result.error);return;}
      }else{
        const result=await saveRounds(year,revision,action);
        if(result.book) setBusiness(result.book);
        if(result.error){setError(result.error);return;}
      }
      clear();setNotice(message);
    }catch{setError('Opslaan niet bevestigd. Controleer de actuele stand.');}
    finally{inFlight.current=false;setBusy(false);router.refresh();}
  }
  function show(round:Round,adding=false){clear();setPopup({round,adding,revision:book.revision});}
  const stale=draft && rows.find(row=>row.key===draft.key)?.revision!==draft.revision;
  const locked=busy || !!draft;
  const remaining={...ZERO};
  for (const {id} of COLUMNS) remaining[id]=rows.reduce((n,r)=>n+Math.max(0,r.target[id]-
    (draft?.key===r.key ? draft : r.current).amounts[id]),0);
  const fixed=rounds.filter(r=>!isAH(r.company));
  const readyFixed=(r:Round)=>!!r.prepared && sameAmounts(r.prepared.amounts,planned(r)) && samePackages(r.prepared.supplies,plannedSupplies(r));
  const readyBon=(b:FixedBon)=>shops.packedBons?.[b.id]?.signature===b.signature;
  for(const r of fixed) if(!r.receipt && !readyFixed(r)) for(const p of COLUMNS) remaining[p.id]+=planned(r)[p.id];
  for(const b of bons) if(!readyBon(b)) for(const p of COLUMNS) remaining[p.id]+=b.amounts[p.id];

  function header(name:string,units:string){
    return <div className={css.head}>
      <h2>{name}<small>{units}</small></h2>
      {COLUMNS.map(({id,title})=><span key={id}>{title}</span>)}
      <span>Actie</span>
    </div>;
  }
  function prepare(row:Row,{amounts,supplies}:Load,revision:number){
    void save(revision,row.name+' · Klaargezet',row.round?
      {kind:'prepare',key:row.key,amounts,supplies} : {kind:'ready',shop:row.key,amounts});
  }
  function counters(row:Row) {
    const {key,name,target,current,round:r,opening}=row;
    const active=draft?.key===key;
    const load=active?draft:current;
    const disabled=busy || !!stale || (!!draft && !active);
    const original=r && requested(r);
    const packages=r && plannedSupplies(r);
    const complete=COLUMNS.every(p=>load.amounts[p.id]>=target[p.id]) &&
      (!packages || Object.keys(packages).every(k=>load.supplies[k as keyof typeof packages]>=packages[k as keyof typeof packages]));
    const note=r ? orderNote(r,rounds) : '';
    return <section className={css.row} aria-label={name+(r?' ronde '+r.round:'')} key={key} data-active={active}>
      <div className={css.name}><strong>{r?'Ronde '+r.round:<><CustomerIcon shop/>{name}</>}</strong>
        {r && !locked && <PrintButton rounds={[r]} label={name+' ronde '+r.round}/>}
        {r && (r.before || isGennep(name)) && <small>{[r.before && 'Vóór '+r.before,isGennep(name) && 'Hele kratten'].filter(Boolean).join(' · ')}</small>}
        {note && <em className={css.orderNote}>{note}</em>}
      </div>
      <CountCells name={name} half={half} disabled={disabled} draft={load.amounts} ordered={original} target={target} targetLabel={r?r.confirmed?'Besteld':'Prognose':'Plan'} opening={opening}
        edit={amounts=>edit(row,{...load,amounts})}/>
      <div className={css.actions}>
        {!active && complete ? <span className={css.ready}>✓ Klaargezet</span> :
          <button type="button" className={css.primary} disabled={disabled}
            onClick={()=>active?prepare(row,draft,draft.revision):setPendingAll(row)}>{active?'Opslaan':'Alles klaarzetten'}</button>}
        {active ? <button type="button" disabled={busy} onClick={clear}>Annuleren</button> :
          r && <button type="button" disabled={locked} onClick={()=>show(r)}>Geleverd</button>}
      </div>
      {row.pickups && <ShopPickups shop={name} shopId={key} year={year} date={date} windows={row.pickups} initial={labels}/>}
      {r && <Packages company={name} value={load.supplies} target={packages} disabled={disabled} edit={supplies=>edit(row,{...load,supplies})}/>}
    </section>;
  }
  function delivered(r:Round,latest:boolean) {
    const receipt=r.receipt!;
    const note=orderNote(r,rounds);
    const packages=supplyLabels(receipt.supplies);
    return <article className={css.done} key={r.key} aria-label={r.company+' ronde '+r.round}>
      <div><strong>Ronde {r.round}</strong> <span className={css.ready}>Geleverd · {new Date(receipt.at).toLocaleTimeString('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'})}</span>
        {note && <em className={css.orderNote}>{note}</em>}
        <small>{COLUMNS.map(p=>receipt.amounts[p.id]+' '+p.title.toLowerCase()).join(' · ')}{packages.length>0 && ' · '+packages.join(' · ')}</small>
      </div>
      <div className={css.buttons}>
        {latest && isAH(r.company) && <button type="button" disabled={locked} onClick={()=>show(r,true)}>+ Ronde {r.round+1}</button>}
        {!locked && <PrintButton rounds={[r]} label={r.company+' ronde '+r.round}/>}
      </div>
    </article>;
  }
  function customer(group:typeof groups[number]){
    const {id,name,ah,delivered:receipts,amounts}=group;
    return <div key={id} className={css.customer} role="group" aria-label={name}>
      <div className={css.customerHead}>
        <h3>{ah && <CustomerIcon/>}{name}</h3>
        {!!receipts.length && <span>Geleverd · stuks {COLUMNS.map(p=><span key={p.id}><b>{amounts[p.id]}</b> {p.title.toLowerCase()}</span>)}</span>}
      </div>
      {group.rounds.map((r,i)=>{
        if(r.receipt) return delivered(r,i===group.rounds.length-1 && receipts.length===group.rounds.length);
        return ah ? counters(rows.find(row=>row.round===r)!) : fixedRow(r);
      })}
      {group.bons.map(fixedRow)}
    </div>;
  }
  function fixedRow(item:Round|FixedBon){
    const r='key' in item ? item : undefined;
    const amounts='key' in item ? planned(item) : item.amounts;
    const supplies='key' in item ? plannedSupplies(item) : item.supplies;
    const ready='key' in item ? readyFixed(item) : readyBon(item);
    const key='key' in item ? item.key : item.id;
    function toggle(){
      const msg=item.company+(ready?' · Weer open':' · Klaargezet');
      if('key' in item) void save(book.revision,msg,{kind:'prepare',key,amounts:ready?ZERO:amounts,supplies:ready?NO_SUPPLIES:supplies});
      else void save(shops.revision,msg,{kind:'packBon',id:item.id,signature:item.signature,ready:!ready});
    }
    return <section className={css.row} key={key} aria-label={item.company}>
      <div className={css.name}><strong>{r?'Ronde '+r.round:'Bake-it'}</strong>
        {r && !locked && <PrintButton rounds={[r]} label={r.company+' ronde '+r.round}/>}
        <small>{'key' in item ? (item.before?'vóór '+item.before:'') : item.detail}</small>
      </div>
      {COLUMNS.map(({id,title})=><div key={id}><b className={css.mobile}>{title}</b><strong>{amounts[id] || '–'}</strong></div>)}
      <div className={css.actions}>
        <button type="button" aria-pressed={ready} disabled={locked} onClick={toggle}>{ready?'✓ Klaargezet':'Klaarzetten'}</button>
        {r && <button type="button" disabled={locked} onClick={()=>show(r)}>Geleverd</button>}
      </div>
      {!!supplyLabels(supplies).length && <b className={css.fixedPackages}>{item.company} · {supplyLabels(supplies).join(' · ')}</b>}
    </section>;
  }
  return <main className={css.desk} aria-busy={busy}>
    <header className={css.top}>
      <h1>Logistiek</h1>
      <nav aria-label="Oliebollenlogistiek">
        <Link prefetch={false} href={'/feestdagen/oud-en-nieuw/b2b?'+navigation+'&tab=plan&dag='+date}
          onClick={e=>{if(locked)e.preventDefault();}}>Planning</Link>
        <span aria-current="page">Ritten</span>
      </nav>
    </header>
    <div className={css.toolbar}>
      <nav aria-label="Leverdag">{dates.map(d=><Link key={d} prefetch={false} aria-current={d===date?'date':undefined}
        href={'?'+navigation+(d===today?'':'&dag='+d)} onClick={e=>{if(locked)e.preventDefault();}}>
        {d===today?'Vandaag · ':''}{d.slice(-2)} dec</Link>)}</nav>
      <CrateStep half={half} setHalf={setHalf}/>
      {ah.length>1 && !locked && <PrintButton rounds={ah} label="alle AH-bonnen"/>}
    </div>
    {today!==date && <p className={css.warning}>Je werkt op {date.slice(-2)} december {year}.</p>}
    {stale && <div role="alert" className={css.alert}>De aantallen zijn intussen gewijzigd. <button disabled={busy} onClick={clear}>Toon de nieuwe stand</button></div>}
    {error && !popup && <p role="alert" className={css.alert}>{error}</p>}
    {notice && <p role="status" className={css.notice}>{notice}</p>}
    {checks.map((message,i)=><p key={i} className={css.warning}>{message}</p>)}
    <section className={css.board} aria-label="Winkels">
      {header('Winkels','Klaar in kratten')}
      {rows.filter(r=>!r.round).map(counters)}
    </section>
    {groups.some(g=>g.ah) && <section className={css.board} data-kind="ah" aria-label="Albert Heijn">
      {header('Albert Heijn','Klaar in kratten')}
      {groups.filter(g=>g.ah).map(customer)}
    </section>}
    {groups.some(g=>!g.ah) && <section className={css.board} data-kind="fixed" aria-label="Vaste bezorgingen">
      {header('Vaste bezorgingen','Aantal stuks')}
      {groups.filter(g=>!g.ah).map(customer)}
    </section>}
    <div className={css.total}><strong>Nog klaarzetten · stuks{draft && <small> · na opslaan</small>}</strong>
      {COLUMNS.map(({id,title})=><span key={id}><b>{title}</b> {remaining[id]}</span>)}
    </div>
    {pendingAll && <ConfirmAll row={pendingAll} latest={rows.find(item=>item.key===pendingAll.key)} date={date} busy={busy}
      close={()=>setPendingAll(null)} confirm={load=>{setPendingAll(null);prepare(pendingAll,load,pendingAll.revision);}}/>}
    {popup && <RoundDialog initialHalf={half} above={!!orderNote(popup.round,rounds)} round={popup.round} adding={popup.adding} close={clear} busy={busy} error={error}
      save={({amounts,supplies},recipient,carryRemainder)=>{
        const key=popup.round.key;
        void save(popup.revision,popup.round.company+(popup.adding?' · Bijbestelling klaargezet':' · Geleverd'),
          popup.adding?{kind:'additional',key,amounts,supplies}:{kind:'deliver',key,amounts,supplies,recipient,carryRemainder});
      }}/>}
  </main>;
}
