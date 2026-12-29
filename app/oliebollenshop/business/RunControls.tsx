'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { COLUMNS } from '../crateOverview';
import { piecesPerCrate } from '../model';
import { isGennep, NO_SUPPLIES, planned, plannedSupplies, SUPPLIES, supplyLabels, ZERO, type Amounts, type Round, type Supplies } from './rounds';
import { loadLabel } from './shopTrips';
import { sugarPreference } from './supplyPreferences';
import { isAH, samePackages } from './runStatus';
import css from './runs.module.css';

export type Load = { amounts:Amounts; supplies:Supplies };
export function Modal({ title,busy,close,children }: { title:string; busy:boolean; close:()=>void; children:ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const dialog=ref.current!;
    dialog.showModal();
    return ()=>dialog.close();
  },[]);
  return <dialog ref={ref} className={css.modal} aria-label={title} onCancel={e=>{ e.preventDefault(); if(!busy) close(); }}>
    <header><h2>{title}</h2><button disabled={busy} type="button" aria-label="Sluiten" onClick={close}>×</button></header>
    {children}
  </dialog>;
}

export function asCrates(id:string, pieces:number) {
  const size=piecesPerCrate(id)!;
  return pieces % (size/2) ? pieces+' st.' : String(pieces/size).replace('.',',');
}

export function CrateStep({half,setHalf}:{half:boolean;setHalf:(half:boolean)=>void}) {
  return <div className={css.stepChoice} role="group" aria-label="Stap voor plus en min">
    <span>±</span>
    <button type="button" aria-pressed={!half} onClick={()=>setHalf(false)}>1 krat</button>
    <button type="button" aria-pressed={half} onClick={()=>setHalf(true)}>½ krat</button>
  </div>;
}

function deltaLabel(id:string,amount:number){
  const size=piecesPerCrate(id)!;
  return amount%(size/2) ? loadLabel(id,amount) : asCrates(id,amount)+' '+(amount<=size?'krat':'kratten');
}
export function CountCells({name,target,draft,disabled,edit,opening,ordered,half}:{
  name:string;target?:Amounts;draft:Amounts;disabled:boolean;edit:(amounts:Amounts)=>void;opening?:number|null;ordered?:Amounts;
  half:boolean;
}) {
  const [field,setField]=useState<keyof Amounts|null>(null);
  return <>{COLUMNS.map(({id,title})=>{
    const amount=draft[id],size=piecesPerCrate(id)!;
    const useHalf=half && !isGennep(name), step=useHalf ? size/2 : size;
    const stepText=useHalf?'½ krat':'1 krat';
    const left=target ? target[id]-amount : 0;
    const update=(pieces:number)=>edit({...draft,[id]:pieces});
    const label=name+' '+title;
    return <div key={id} className={css.counter} role="group" aria-label={label}>
      <b className={css.mobile}>{title}</b>
      <div className={css.steps}>
        <button type="button" disabled={disabled || !amount} aria-label={label+' min '+stepText} onClick={()=>update(Math.max(0,amount-step))}>−</button>
        <button type="button" className={css.number} disabled={disabled} onClick={()=>setField(id)}
          title="Stuks aanpassen" aria-label={label+' '+amount+' stuks aanpassen'}>
          {asCrates(id,amount)}{target && <span> / {asCrates(id,target[id])}</span>}
        </button>
        <button type="button" disabled={disabled || amount+step>100000} aria-label={label+' plus '+stepText} onClick={()=>update(amount+step)}>+</button>
      </div>
      <small data-state={left>0?'open':left<0?'extra':'done'}>
        {!target ? amount+' stuks' : left>0 ? 'Nog '+deltaLabel(id,left) : left<0 ? deltaLabel(id,-left)+' extra' :
          amount ? '✓ '+amount+' st.' : '–'}
      </small>
      {id==='appelbeignet' && opening!==undefined && <small className={css.opening}>{opening===null?'Gisteren niet geteld':opening+' van gisteren'}</small>}
      {field===id && <Modal title={label} close={()=>setField(null)} busy={disabled}>
        <form onSubmit={e=>{e.preventDefault();update(Number(new FormData(e.currentTarget).get('pieces')));setField(null);}}>
          {target && <p>Gepland {target[id]} stuks{ordered && ordered[id]!==target[id] && ' · besteld '+ordered[id]}</p>}
          <label>Klaargezet in stuks<input name="pieces" defaultValue={amount} type="number" inputMode="numeric"
            step={isGennep(name)?size:1} min={0} max={100000} required autoFocus onFocus={e=>e.currentTarget.select()}/></label>
          <button type="submit" className={css.primary}>Overnemen</button>
        </form>
      </Modal>}
    </div>;
  })}</>;
}

export function Packages({company,value,target,edit,disabled}:{
  company:string;value:Supplies;target?:Supplies;edit:(s:Supplies)=>void;disabled:boolean;
}) {
  const labels=supplyLabels(target);
  const preference=sugarPreference(company);
  const filled=supplyLabels(value);
  const same=target && samePackages(value,target);
  return <details className={css.supplies}>
    <summary data-filled={!!(labels.length || filled.length)}>
      {labels.length || filled.length ? <><b>{company} · </b>
        {labels.length>0 && labels.join(' · ')}
        {same ? ' ✓' : filled.length ? (labels.length?' · Ingevuld ':'')+filled.join(' · ') : ' · nog klaarzetten'}
      </> : 'Zakken en poedersuiker'}
      {preference && !labels.length && !filled.length && <span className={css.preference}>Voorkeur voor {preference.label}</span>}
    </summary>
    {preference && (labels.length>0 || filled.length>0) && <small>Voorkeur voor {preference.label}</small>}
    <div>{SUPPLIES.map(p=><label key={p.id} data-preferred={p.id===preference?.id}>{p.name} ({p.plural})
      <input type="number" inputMode="numeric" min="0" max="100000" disabled={disabled} value={value[p.id]||''} placeholder="0"
        onChange={e=>edit({...value,[p.id]:Number(e.target.value)})}/>
    </label>)}</div>
  </details>;
}

export function RoundDialog({round,adding,save,busy,close,error,initialHalf=false,above=false}:{
  round:Round;adding:boolean;save:(load:Load,recipient:string,carry:boolean)=>void;busy:boolean;close:()=>void;error:string;
  initialHalf?:boolean;above?:boolean;
}) {
  const fixed=!isAH(round.company);
  const [half,setHalf]=useState(initialHalf);
  const [draft,setDraft] = useState<Load>(()=>adding ? {amounts:ZERO,supplies:NO_SUPPLIES} :
    (!fixed && round.prepared) || {amounts:planned(round),supplies:plannedSupplies(round)});
  const [recipient,setRecipient]=useState('');
  const [carry,setCarry]=useState(true);
  const target=planned(round), packages=plannedSupplies(round);
  const partial=COLUMNS.some(p=>draft.amounts[p.id]<target[p.id]) || SUPPLIES.some(p=>draft.supplies[p.id]<packages[p.id]);
  const empty=!Object.values(draft.amounts).some(Boolean) && !Object.values(draft.supplies).some(Boolean);
  return <Modal title={round.company+' · ronde '+(round.round+Number(adding))} close={close} busy={busy}>
    {adding ? <p><b>Let op, je maakt ronde {round.round+1} aan.</b> Deze bijbestelling wordt alleen klaargezet.
      {above && <em className={css.orderNote}>Vooraf bestelde producten geleverd. Deze ronde is extra.</em>}</p> :
      <p>Bevestig alleen als de klant de bestelling heeft ontvangen.{isGennep(round.company) && ' Ruud krijgt dan een mail.'}</p>}
    {fixed ? <div className={css.fixedSummary}>
      <b>{COLUMNS.map(p=>target[p.id]+' '+p.title).join(' · ')}</b>
      {supplyLabels(packages).join(' · ')}
    </div> : <>
    {isGennep(round.company) ? <small>Alleen hele kratten</small> : <CrateStep half={half} setHalf={setHalf}/>}
    <div className={css.dialogGrid}>
      {COLUMNS.map(p=><strong key={p.id}>{p.title}</strong>)}
      <CountCells half={half} draft={draft.amounts} disabled={busy} name={round.company} edit={amounts=>setDraft({...draft,amounts})}/>
    </div>
    <Packages company={round.company} value={draft.supplies} target={adding?undefined:packages} disabled={busy} edit={supplies=>setDraft({...draft,supplies})}/>
    </>}
    {!adding && <>
      <label>Ontvangen door<input value={recipient} disabled={busy} maxLength={100} onChange={e=>setRecipient(e.target.value)}/></label>
      {partial && <label className={css.check}><input type="checkbox" checked={carry} onChange={e=>setCarry(e.target.checked)}/>Restant in een nieuwe ronde zetten</label>}
    </>}
    {error && <p className={css.alert} role="alert">{error}</p>}
    <div className={css.buttons}><button type="button" onClick={close} disabled={busy}>Annuleren</button>
      <button type="button" className={css.primary} disabled={busy || empty || (!adding && !recipient.trim())}
        onClick={()=>save(draft,recipient,!adding && partial && carry)}>{adding?'Ronde '+(round.round+1)+' klaarzetten':'Geleverd bevestigen'}</button>
    </div>
  </Modal>;
}
