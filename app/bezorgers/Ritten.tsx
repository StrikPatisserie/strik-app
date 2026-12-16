"use client";
/* eslint-disable @next/next/no-img-element */
import {useEffect,useRef,useState} from 'react';
import {dateOf,duration,runStatus,schedule,shops,stopInfo,timeOf} from './ritmodel.mjs';
import type {Action,Counts,Driver,Run,Stop} from './types';
import KratForm from './KratForm';
import RitMeter from './RitMeter';
import {useRitten} from './useRitten';
import styles from './ritten.module.css';

type Props={day:string;office:boolean;planner:boolean;actor:string;name:string};
type Fields=Omit<Partial<Action>,'kind'>;
type Submit=(kind:Action['kind'],fields?:Fields)=>Promise<boolean>;
function Planning({run,drivers,submit,busy}:{run:Run;drivers:Driver[];submit:Submit;busy:boolean}){
 const open=run.state.stops.filter(s=>!s.done);
 const [selected,setSelected]=useState(open[0]?.id||'');
 const stop=open.find(s=>s.id===selected)||open[0];
 return <><section className={styles.card}><h2>{run.title}</h2>
   {run.state.start?<p>Bezorger · {run.events.findLast(e=>e.kind==='start')?.name}</p>:
   <form key={run.state.driver} className={styles.form} onSubmit={e=>{e.preventDefault();void submit('assign',{driver:String(new FormData(e.currentTarget).get('driver'))});}}>
     <label>Bezorger<select name="driver" required defaultValue={run.state.driver}><option value="">Kies een bezorger</option>{drivers.map(d=><option key={d.id} value={d.id}>{d.full_name||'Bezorger'}</option>)}</select></label>
     <button className={styles.primary} disabled={busy}>Rit toewijzen</button>
   </form>}</section>
   {stop&&<details className={styles.card}><summary>Opmerking voor de bezorger</summary>
   <label>Stop<select value={stop.id} onChange={e=>setSelected(e.target.value)}>{open.map((s,i)=><option key={s.id} value={s.id}>{i+1} · {stopInfo(s).name}</option>)}</select></label>
   <form key={stop.id+'-'+(stop.noticeId||'')+'-'+(stop.note||'')} className={styles.form} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void submit('note',{stop:stop.id,note:String(f.get('note')),popup:f.has('popup')});}}>
    <label>Opmerking<input name="note" maxLength={200} defaultValue={stop.note??stop.custom?.note??''}/></label>
    <label className={styles.check}><input name="popup" type="checkbox" defaultChecked={Boolean(stop.noticeId)}/>Toon als melding bij aankomst</label><button disabled={busy}>Opmerking opslaan</button>
   </form></details>}</>;
}

export default function Ritten({day,office,planner,actor,name}:Props){
 const {data,runs,error,pending,saving,act,sync,blocked,discard}=useRitten(day,office,actor,name);
 const [chosen,setChosen]=useState(''),[crateId,setCrate]=useState(''),[other,setOther]=useState(''),[extra,setExtra]=useState(false),[extraPlace,setExtraPlace]=useState('hey');
 const [confirmed,setConfirmed]=useState(''),[feedback,setFeedback]=useState('');
 const popup=useRef<HTMLDialogElement>(null);
 const run=runs.find(r=>r.bus===chosen)||runs[0];
 const open=run?.state.stops.filter(s=>!s.done)||[],first=open[0],info=first&&stopInfo(first);
 const crateStop=run?.state.stops.find(s=>s.id===crateId),displayDay=new Date(day+'T12:00Z').toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Amsterdam'});
 const notice=!office&&first?.arr&&first.noticeId?'strik-stop:'+actor+':'+day+':'+run.bus+':'+first.id+':'+first.noticeId:'';
 useEffect(()=>{const dialog=popup.current;if(!dialog)return;
   if(notice && confirmed!==notice && !localStorage.getItem(notice)){if(!dialog.open)dialog.showModal();}
   else if(dialog.open)dialog.close();
 },[notice,confirmed]);
 function acknowledge(){if(notice)localStorage.setItem(notice,'1');setConfirmed(notice);popup.current?.close();}
 const submit:Submit=async(kind,fields={})=>{
   if(!run)return false;
   const ok=await act(run,{kind,id:crypto.randomUUID(),at:Date.now(),stop:first?.id,...fields});
   if(ok){setOther('');setExtra(false);setFeedback(kind==='crates'?'Kratten geregistreerd op dit toestel.':office?'Opgeslagen.':'');}
   return ok;
 };
 async function saveCrates(delivered:Counts,returned:Counts){
   if(crateStop&&await submit('crates',{stop:crateStop.id,delivered,returned}))setCrate('');
 }
 function crateButton(stop:Stop){return <button className={styles.crateButton} onClick={()=>{setCrate(stop.id);setFeedback('');}}><img src="/krat.svg" alt="" width="24" height="24"/>Kratten melden<span className="sr-only"> bij {stopInfo(stop).name}</span></button>;}
 return <main className={styles.page}>
  {office&&<a href="/bakkerij/logistiek">← Logistiek</a>}
  <p className={styles.kicker}>{displayDay}{!office&&' · '+name}</p>
  <h1>{office?'Bezorgritten':'Mijn route vandaag'}</h1>
  {planner&&<div className={styles.links}>{office?<><a href={'/bakkerij/logistiek/dagstart?date='+day}>Dagstart</a><a href="/bakkerij/logistiek/kratten"><img src="/krat.svg" alt="" width="20" height="20"/>Kratten per adres</a></>:<a href="/bakkerij/logistiek/bezorgritten">Ritten toewijzen en volgen</a>}</div>}
  {office&&<label>Ritdatum<input type="date" value={day} onChange={e=>{if(e.target.value)location.assign('?dag='+e.target.value);}}/></label>}
  {pending.length>0&&<p role="status" className={styles.status}>{pending.length} {pending.length===1?'registratie wacht':'registraties wachten'} op synchronisatie.</p>}
  {error&&<div role="alert" className={styles.status}>{error} <button onClick={()=>void sync()}>Opnieuw proberen</button>
  {blocked&&pending.length>0&&<button onClick={()=>{if(confirm('De eerste nog niet verwerkte registratie laten vervallen en de actuele rit ophalen?'))discard();}}>Registratie laten vervallen</button>}</div>}
  {feedback&&!pending.length&&<p role="status">{feedback}</p>}
  {!data&&!error&&<p>Ritten ophalen…</p>}
  {data&&!run&&<section className={styles.card}><h2>{office?'Nog geen opgeslagen routes':'Nog geen rit toegewezen'}</h2><p>{office?'Sla de routes voor deze datum op in Dagstart. Hier kun je ze daarna aan een bezorger koppelen.':'Je rit verschijnt hier zodra Logistiek die aan je koppelt.'}</p></section>}
  {run&&<>{runs.length>1&&<label>Kies rit<select value={run.bus} onChange={e=>{setChosen(e.target.value);setCrate('');setOther('');setExtra(false);setFeedback('');}}>{runs.map(r=><option key={r.bus} value={r.bus}>{r.title}</option>)}</select></label>}
  {office?<Planning key={run.bus} run={run} drivers={data?.drivers||[]} submit={submit} busy={saving}/>:<>
  <RitMeter title={run.title} done={run.state.stops.length-open.length} total={run.state.stops.length} status={first?.arr?'Op locatie':runStatus(run)}/>
  <section className={styles.card}><p className={styles.kicker}>{first?.arr?'Op locatie':first?'Volgende stop':'Rit afgerond'}</p><h2>{info?.name||'Alles bezorgd'}</h2>
  {first&&<><p>{info.address}</p>{(first.note??info.note)&&<p className={styles.note}>{first.note??info.note}</p>}
  <button className={styles.primary} disabled={blocked} onClick={()=>void submit(!run.state.start?'start':first.arr?'leave':'arrive')}>{!run.state.start?'Start rit':first.arr?'Klaar en vertrekken':'Ik ben aangekomen'}</button>
  {info.address&&<div className={styles.links}>{crateButton(first)}<a target="_blank" rel="noopener noreferrer" href={'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(info.address)}>Navigeren ↗</a></div>}</>}</section>
  {run.state.start>0&&<details className={styles.card}><summary>Route aanpassen</summary>
     {open.length>1&&!first?.arr&&<><label>Andere stop eerst<select value={other} onChange={e=>setOther(e.target.value)}><option value="">Kies een adres</option>{open.slice(1).map(s=><option key={s.id} value={s.id}>{stopInfo(s).name}</option>)}</select></label>
     {other&&<div className={styles.links}><button onClick={()=>void submit('first',{stop:other})}>Deze eerst rijden</button><button onClick={()=>void submit('arrive',{stop:other})}>Ik ben hier al</button></div>}</>}
     <button onClick={()=>setExtra(!extra)}>Stop toevoegen</button>
     {extra&&<form className={styles.form} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void submit('add',{place:extraPlace,title:String(f.get('title')||''),address:String(f.get('address')||'')});}}>
       <label>Extra bezoek<select value={extraPlace} onChange={e=>setExtraPlace(e.target.value)}>{Object.entries(shops).filter(([id])=>id!=='basis').map(([id,s])=><option key={id} value={id}>{s.name}</option>)}<option value="anders">Ander adres</option></select></label>
       {extraPlace==='anders'&&<><label>Naam<input name="title" required maxLength={70}/></label><label>Straat, huisnummer en plaats<input name="address" required maxLength={160}/></label></>}
       <button className={styles.primary}>Toevoegen als volgende stop</button></form>}
  </details>}</>}
  <details className={styles.card} open={office||undefined}><summary>{office?'Stops en tijden':'Mijn stops'}</summary>
  {schedule(run,data?.stats||{},day===dateOf()?Date.now():run.plannedStart).map((s:Stop & {eta:number;travel:number|null;service:number|null},i:number)=><article className={styles.balance} key={s.id}>
   <strong>{s.done?'✓':i+1+'.'} {stopInfo(s).name}</strong><p>{stopInfo(s).address}</p>
   <p>{s.done?'Vertrokken '+timeOf(s.done):s.arr?'Aangekomen '+timeOf(s.arr):'Verwacht '+timeOf(s.eta)}{s.done&&s.arr?' · aankomst '+timeOf(s.arr):''}{s.travel!=null?' · reistijd '+duration(s.travel):''}</p>
   {s.changed&&<span className={styles.tag}>{s.changed}</span>}{s.note&&<p>{s.noticeId?'Melding bij aankomst · ':''}{s.note}</p>}
   {!office && stopInfo(s).address&&crateButton(s)}</article>)}</details>
  <details className={styles.card}><summary>Ritlogboek</summary>{run.events.length?[...run.events].reverse().map(e=><p key={e.id}>{timeOf(e.at)} · {e.message} <small>{e.name}</small></p>):<p>Nog geen handelingen.</p>}</details>
  </>}
  <dialog ref={popup} className={styles.dialog} onCancel={e=>{e.preventDefault();acknowledge();}} aria-labelledby="stop-title"><p className={styles.kicker}>Bericht van de planning</p><h2 id="stop-title">{info?.name}</h2><p>{first?.note}</p><button className={styles.primary} onClick={acknowledge}>Begrepen</button></dialog>
  {crateStop&&<CrateDialog key={crateStop.id} stop={crateStop} close={()=>setCrate('')} save={saveCrates}/>}
 </main>;
}
function CrateDialog({stop,close,save}:{stop:Stop;close:()=>void;save:(delivered:Counts,returned:Counts)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ref.current?.showModal();},[]);
 return <dialog ref={ref} className={styles.dialog} aria-label="Kratten melden" onCancel={e=>{e.preventDefault();close();}}><KratForm stop={stop} save={save} close={close}/></dialog>;
}
