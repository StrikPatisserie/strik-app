'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';

import { COLUMNS } from '../crateOverview';
import { saveShopTrip } from './shopTripActions';
import { saveRounds } from './actions';
import { gennepSupplyQuestion } from './supplyPreferences';
import { tripDay, type TripBook, type TripDemand } from './shopTrips';
import { customerKey } from './bon';
import { planned, plannedSupplies, requested, supplyLabels, NO_SUPPLIES, ZERO, type Amounts, type Book, type Change, type Round } from './rounds';
import { asCrates, CountCells, Packages, RoundDialog, type Load } from './RunControls';
import { PrintButton } from './RunPrint';
import css from './runs.module.css';

type Draft = Load & {key:string; revision:number};
type Popup = {round:Round; revision:number; adding:boolean};
type Row = { key:string; name:string; target:Amounts; current:Load; revision:number; round?:Round; opening?:number|null };
const isAH=(r:Round)=>/^ah (malden|gennep)$/.test(customerKey(r.company));
const byCompany=(a:Round,b:Round)=>a.company.localeCompare(b.company,'nl',{sensitivity:'base'}) || a.round-b.round;

export default function ShopTripsDesk({ year, dates, demand, initial, initialBusiness, navigation, today }: {
  year:number; dates:string[]; demand:TripDemand; initial:TripBook; initialBusiness:Book; navigation:string; today:string;
}) {
  const router = useRouter();
  const [saved,setSaved]=useState(initial);
  const [business,setBusiness]=useState(initialBusiness);
  const shops=initial.revision>=saved.revision ? initial : saved;
  const book=initialBusiness.revision>=business.revision ? initialBusiness : business;
  const [draft,setDraft]=useState<Draft|null>(null);
  const [popup,setPopup]=useState<Popup|null>(null);
  const [busy,setBusy]=useState(false);
  const inFlight=useRef(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const date=demand.date;
  const rounds=book.rounds.filter(r=>r.date===date).sort(byCompany);
  const ah=rounds.filter(isAH);
  const done=rounds.filter(r=>r.receipt);
  const rows:Row[]=demand.shops.map(s=>{
    const target={...ZERO}, amounts={...ZERO};
    for (const {id} of COLUMNS) {
      const day=tripDay(s,id,shops);
      target[id]=day.planned;
      amounts[id]=day.sent;
    }
    return {key:s.id,name:s.name,target,current:{amounts,supplies:NO_SUPPLIES},revision:shops.revision,opening:s.opening};
  });
  for (const r of rounds) if (!r.receipt) rows.push({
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
  async function save(revision:number,message:string,action:Change | {kind:'ready';shop:string;amounts:Amounts}){
    if(inFlight.current) return;
    if(action.kind!=='ready'){
      const question=gennepSupplyQuestion(book,year,action);
      if(question && !window.confirm(question)) return;
    }
    inFlight.current=true;setBusy(true);setError('');setNotice('');
    try {
      if(action.kind==='ready'){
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
      {ah.length>1 && !locked && <PrintButton rounds={ah} label="alle AH-bonnen"/>}
    </div>
    {today!==date && <p className={css.warning}>Je werkt op {date.slice(-2)} december {year}.</p>}
    {stale && <div role="alert" className={css.alert}>De aantallen zijn intussen gewijzigd. <button disabled={busy} onClick={clear}>Toon de nieuwe stand</button></div>}
    {error && !popup && <p role="alert" className={css.alert}>{error}</p>}
    {notice && <p role="status" className={css.notice}>{notice}</p>}
    <div className={css.board}>
      <div className={css.head}>
        <span>Klaar / gepland<br/>in kratten</span>
        {COLUMNS.map(({id,title})=><span key={id}>{title}<small>{id==='appelbeignet'?90:60} per krat</small></span>)}
        <span>Actie</span>
      </div>
      {rows.map(row=>{
        const {key,name,target,current,round:r,opening}=row;
        const active=draft?.key===key;
        const load=active?draft:current;
        const disabled=busy || !!stale || (!!draft && !active);
        const original=r && requested(r);
        const different=original && COLUMNS.some(p=>original[p.id]!==target[p.id]);
        const packages=r && plannedSupplies(r);
        const complete=COLUMNS.every(p=>load.amounts[p.id]>=target[p.id]) &&
          (!packages || Object.keys(packages).every(k=>load.supplies[k as keyof typeof packages]>=packages[k as keyof typeof packages]));
        return <section className={css.row} aria-label={name+(r?' ronde '+r.round:'')} key={key} data-active={active}>
          <div className={css.name}><strong>{name}</strong>
            {r && <small>Ronde {r.round} · {r.confirmed?'Besteld':'Prognose'}{r.before && ' · vóór '+r.before}</small>}
            {different && <small>Besteld {COLUMNS.map(p=>original[p.id]).join(' / ')} st.</small>}
            {r && !locked && <PrintButton rounds={[r]} label={name+' ronde '+r.round}/>}
          </div>
          <CountCells name={name} disabled={disabled} draft={load.amounts} ordered={original} target={target} opening={opening}
            edit={amounts=>edit(row,{...load,amounts})}/>
          <div className={css.actions}>
            <button type="button" className={css.primary} disabled={disabled || (!active && complete)}
              onClick={()=>{
                if(!active){
                  const amounts={...load.amounts};
                  for(const p of COLUMNS) amounts[p.id]=Math.max(amounts[p.id],target[p.id]);
                  const supplies={...load.supplies};
                  for(const id of Object.keys(supplies) as (keyof typeof supplies)[]) supplies[id]=Math.max(supplies[id],packages?.[id] ?? 0);
                  edit(row,{amounts,supplies});return;
                }
                void save(draft.revision,name+' · Klaargezet',r?
                  {kind:'prepare',key,amounts:load.amounts,supplies:load.supplies} :
                  {kind:'ready',shop:key,amounts:load.amounts});
              }}>{active?'Klaargezet':complete?'✓ Klaar':'Klaarzetten'}</button>
            {active ? <button type="button" disabled={busy} onClick={clear}>Annuleren</button> :
              r && <button type="button" disabled={locked} onClick={()=>show(r)}>Afvinken</button>}
          </div>
          {r && <Packages company={name} value={load.supplies} target={packages} disabled={disabled} edit={supplies=>edit(row,{...load,supplies})}/>}
        </section>;
      })}
      <div className={css.total}><strong>Nog klaarzetten{draft && <small> · na opslaan</small>}</strong>
        {COLUMNS.map(({id,title})=><span key={id}><b className={css.mobile}>{title} </b>{asCrates(id,remaining[id])} <small>({remaining[id]} st.)</small></span>)}
      </div>
    </div>
    {done.length>0 && <section className={css.done}>
      <h2>Geleverd</h2>
      {done.map(r=>{
        const receipt=r.receipt!;
        const group=rounds.filter(s=>customerKey(s.company)===customerKey(r.company));
        const latest=group.every(s=>s.receipt && s.round<=r.round);
        return <article key={r.key}>
          <div><strong>{r.company} · ronde {r.round}</strong>
            <small>{COLUMNS.map(p=>receipt.amounts[p.id]+' '+p.title.toLowerCase()).join(' · ')}</small>
            {!!supplyLabels(receipt.supplies).length && <small>{supplyLabels(receipt.supplies).join(' · ')}</small>}
          </div>
          <div className={css.buttons}>
            {latest && <button type="button" disabled={locked} onClick={()=>show(r,true)}>+ Ronde {r.round+1}</button>}
            {!locked && <PrintButton rounds={[r]} label={r.company+' ronde '+r.round}/>}
          </div>
        </article>;
      })}
    </section>}
    {popup && <RoundDialog round={popup.round} adding={popup.adding} close={clear} busy={busy} error={error}
      save={({amounts,supplies},recipient,carryRemainder)=>{
        const key=popup.round.key;
        void save(popup.revision,popup.round.company+(popup.adding?' · Bijbestelling klaargezet':' · Geleverd'),
          popup.adding?{kind:'additional',key,amounts,supplies}:{kind:'deliver',key,amounts,supplies,recipient,carryRemainder});
      }}/>}
  </main>;
}
