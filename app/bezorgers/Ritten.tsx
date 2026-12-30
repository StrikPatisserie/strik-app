"use client";
/* eslint-disable @next/next/no-img-element */
import {useEffect,useRef,useState} from 'react';
import {strikIcons} from '../StrikUI';
import {oliebollenLoadFromDetail} from '../bakkerij/logistiek/roadRouting';
import {OliebollenNote} from '../bakkerij/logistiek/SupplyNotice';
import {isOliebollenShopStop,newYearVehicleName} from '../bakkerij/logistiek/shopRoutes';
import {assignedDriverName,assignmentGroups,previousRound,scheduledRound,waitingForPreviousRound} from './rondes';
import {dateOf,depotReturn,duration,runStatus,schedule,shops,stopInfo,timeOf} from './ritmodel.mjs';
import type {Action,Counts,Stop} from './types';
import KratForm from './KratForm';
import RitMeter from './RitMeter';
import {useRitten} from './useRitten';
import styles from './ritten.module.css';

type Props={day:string;planner:boolean;actor:string;name:string;previewRound?:string};
type Fields=Omit<Partial<Action>,'kind'>;
type Submit=(kind:Action['kind'],fields?:Fields)=>Promise<boolean>;
export default function Ritten({day,planner,actor,name,previewRound}:Props){
 const preview=Boolean(previewRound);
 const {data,runs,error,pending,act,sync,blocked,discard}=useRitten(day,preview,actor,name);
 const [chosen,setChosen]=useState(previewRound||''),[crateId,setCrate]=useState(''),[other,setOther]=useState(''),[extra,setExtra]=useState(false),[extraPlace,setExtraPlace]=useState('hey');
 const [confirmed,setConfirmed]=useState(''),[feedback,setFeedback]=useState('');
 const popup=useRef<HTMLDialogElement>(null);
 const groups=assignmentGroups(runs);
 // Saved and offline runs keep the vehicle key in the title and assignment log.
 const routeTitle=(title:string)=>title.replace(/\bBus [A-D]$/,vehicle=>newYearVehicleName(day,vehicle));
 const pairedVehicle=newYearVehicleName(day,'Bus A');
 const selected=runs.find(r=>r.bus===chosen);
 const group=groups.find(items=>selected && items.includes(selected))||(preview?undefined:groups[0])||[];
 const active=selected || group.find(r=>!r.state.returnedAt && r.state.stops.length)||group.findLast(r=>r.state.returnedAt) || group[0];
 const prev=active&&previousRound(runs,active);
 const [clock,setClock]=useState(Date.now);
 useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),15000);return ()=>clearInterval(timer);},[]);
 const now=day===dateOf(clock)?clock:active?.plannedStart||0;
 const run=active&&scheduledRound(active,prev,data?.stats||{},now,runs);
 const locked=Boolean(run && waitingForPreviousRound(run,prev));
 const assignedName=run?assignedDriverName(run,data?.drivers||[]):'';
 function selectRound(id:string){
   setChosen(id);setCrate('');setOther('');setExtra(false);setFeedback('');
 }
 const open=run?.state.stops.filter(s=>!s.done)||[],first=open[0],info=first&&stopInfo(first);
 const crateStop=run?.state.stops.find(s=>s.id===crateId),displayDay=new Date(day+'T12:00Z').toLocaleDateString('nl-NL',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Amsterdam'});
 const notice=first?.arr&&first.noticeId?(preview?'voorbeeld:':'strik-stop:')+actor+':'+day+':'+run.bus+':'+first.id+':'+first.noticeId:'';
 useEffect(()=>{const dialog=popup.current;if(!dialog)return;
   if(notice && confirmed!==notice && !localStorage.getItem(notice)){if(!dialog.open)dialog.showModal();}
   else if(dialog.open)dialog.close();
 },[notice,confirmed]);
 function acknowledge(){if(notice&&!preview)localStorage.setItem(notice,'1');setConfirmed(notice);popup.current?.close();}
 const submit:Submit=async(kind,fields={})=>{
   if(!run || preview)return false;
   const ok=await act(run,{kind,stop:kind==='note'?undefined:first?.id,...fields});
   if(ok && kind==='return' && group[0]?.bus===run.bus && group[1]?.state.stops.length)selectRound(group[1].bus);
   if(ok){setOther('');setExtra(false);setFeedback(kind==='crates'?'Kratten geregistreerd op dit toestel.':'');}
   return ok;
 };
 async function saveCrates(delivered:Counts,returned:Counts){
   if(crateStop&&await submit('crates',{stop:crateStop.id,delivered,returned}))setCrate('');
 }
 function crateButton(stop:Stop) {
   const label = 'Kratten melden bij ' + stopInfo(stop).name;
   return <button type="button" className={styles.crateButton} aria-label={label} title={label} aria-haspopup="dialog"
     onClick={() => {setCrate(stop.id); setFeedback('');}}>
     <img src={strikIcons.kratten} alt="" width="40" height="40" />
   </button>;
 }
 return <main className={styles.page}>
  {preview&&<aside className={styles.preview}><strong>Voorbeeld · alleen bekijken</strong><a href={'/bakkerij/logistiek/dagstart?date='+day}>Terug naar Dagstart</a></aside>}
  <p className={styles.kicker}>{displayDay}{preview?(assignedName?' · '+assignedName:''):' · '+name}</p>
  <h1>Mijn route vandaag</h1>
  {planner&&!preview&&<a href={'/bakkerij/logistiek/dagstart?date='+day}>Dagstart</a>}
  {pending.length>0&&<p role="status" className={styles.status}>{pending.length} {pending.length===1?'registratie wacht':'registraties wachten'} op synchronisatie.</p>}
  {error&&<div role="alert" className={styles.status}>{error} <button onClick={()=>void sync()}>Opnieuw proberen</button>
  {blocked&&pending.length>0&&<button onClick={()=>{if(confirm('De eerste nog niet verwerkte registratie laten vervallen en de actuele rit ophalen?'))discard();}}>Registratie laten vervallen</button>}</div>}
  {feedback&&!pending.length&&<p role="status">{feedback}</p>}
  {!data&&!error&&<p>Ritten ophalen…</p>}
  {data&&!run&&<section className={styles.card}><h2>{preview?'Nog geen opgeslagen rit':'Nog geen rit toegewezen'}</h2><p>{preview?'Sla deze ronde eerst op in Dagstart.':'Je rit verschijnt hier zodra Logistiek die aan je koppelt.'}</p></section>}
  {run&&<>
  {groups.length>1&&<label>Kies rit<select value={group[0].bus} onChange={e=>selectRound(e.target.value)}>
    {groups.map(items=><option key={items[0].bus} value={items[0].bus}>{items.length===2?pairedVehicle+' · ronde 1 en 2':routeTitle(items[0].title)}</option>)}
  </select></label>}
  {group.length===2&&<div role="group" aria-label={'Rondes van '+pairedVehicle} className={styles.rounds}>
    {group.map((r,i)=><button type="button" key={r.bus} aria-pressed={r.bus===run.bus} onClick={()=>selectRound(r.bus)}>
      <strong>Ronde {i+1}</strong><small>{r.state.returnedAt?'Terug in Malden':r.state.stops.length?r.state.stops.length+(r.state.stops.length===1?' stop':' stops'):'Nog geen stops'}</small>
    </button>)}
  </div>}
  <RitMeter title={routeTitle(run.title)} done={run.state.stops.length-open.length} total={run.state.stops.length} status={first?.arr?'Op locatie':runStatus(run)}/>
  {run.roundNote&&<p className={styles.note}><strong>Opmerking voor deze ronde</strong><br/>{run.roundNote}</p>}
  {run.state.returnedAt?<section className={styles.card}><p className={styles.kicker}>Ronde afgerond</p><h2>Terug in Malden</h2><p>{shops.basis.address} · {timeOf(run.state.returnedAt)}</p>
    {group[0]?.bus===run.bus && group[1]&&<button onClick={()=>selectRound(group[1].bus)}>Bekijk ronde 2</button>}
  </section>:!run.state.stops.length?<section className={styles.card}><h2>Nog geen stops</h2><p>De adressen verschijnen zodra de planning deze ronde in Dagstart opslaat.</p></section>:
  <section className={styles.card}><p className={styles.kicker}>{!run.state.start?'Vertrekpunt':first?.arr?'Op locatie':first?'Volgende stop':'Terugkomst'}</p>
  <h2 className={run.state.start && first && isOliebollenShopStop(first) ? styles.olieShop : undefined}>{!run.state.start||!first?shops.basis.name:info.name}</h2>
  <p>{!run.state.start||!first?shops.basis.address:info.address}</p>
  {!run.state.start&&first&&<p className={isOliebollenShopStop(first) ? styles.olieShop : undefined}>Eerste stop · {info.name}</p>}
  {first && info.note && info.note !== first.note && <p><OliebollenNote note={info.note}/></p>}
  {first?.note && <p className={styles.note}>{first.note}</p>}
  {locked&&<p>Deze ronde begint na terugkomst van de vorige ronde in Malden.</p>}
  <button className={styles.primary} disabled={preview||blocked||locked} onClick={()=>void submit(!run.state.start?'start':!first?'return':first.arr?'leave':'arrive')}>{!run.state.start?'Vertrek uit Malden':!first?'Ik ben terug in Malden':first.arr?'Klaar en vertrekken':'Ik ben aangekomen'}</button>
  {run.state.start>0&&<div className={styles.links}>{first&&info.address&&crateButton(first)}{(!first||info.address)&&<a target="_blank" rel="noopener noreferrer" href={'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(first?info.address:shops.basis.address)}>Navigeren ↗</a>}</div>}</section>}
  {run.state.start>0&&!run.state.returnedAt&&<details className={styles.card}><summary>Route aanpassen</summary>
     {open.length>1&&!first?.arr&&<><label>Andere stop eerst<select value={other} onChange={e=>setOther(e.target.value)}><option value="">Kies een adres</option>{open.slice(1).map(s=><option key={s.id} value={s.id}>{stopInfo(s).name}</option>)}</select></label>
     {other&&<div className={styles.links}><button disabled={preview} onClick={()=>void submit('first',{stop:other})}>Deze eerst rijden</button><button disabled={preview} onClick={()=>void submit('arrive',{stop:other})}>Ik ben hier al</button></div>}</>}
     <button onClick={()=>setExtra(!extra)}>Stop toevoegen</button>
     {extra&&<form className={styles.form} onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void submit('add',{place:extraPlace,title:String(f.get('title')||''),address:String(f.get('address')||'')});}}>
       <label>Extra bezoek<select value={extraPlace} onChange={e=>setExtraPlace(e.target.value)}>{Object.entries(shops).filter(([id])=>id!=='basis').map(([id,s])=><option key={id} value={id}>{s.name}</option>)}<option value="anders">Ander adres</option></select></label>
       {extraPlace==='anders'&&<><label>Naam<input name="title" required maxLength={70}/></label><label>Straat, huisnummer en plaats<input name="address" required maxLength={160}/></label></>}
       <button className={styles.primary} disabled={preview}>Toevoegen als volgende stop</button></form>}
  </details>}
  <details className={styles.card}><summary>Mijn stops</summary>
  <article className={styles.depot}><strong>Vertrek · Bakkerij Malden</strong><p>{shops.basis.address}</p><p>{run.state.start?'Vertrokken '+timeOf(run.state.start):prev || run.predecessor?'Na terugkomst van de vorige ronde · gepland '+timeOf(run.plannedStart):'Gepland '+timeOf(run.plannedStart)}</p></article>
  {schedule(run,data?.stats||{},now).map((s:Stop & {eta:number;travel:number|null;plannedTravel:number;source:string;service:number|null},i:number)=><article className={styles.balance} key={s.id}>
   <div className={styles.stopHeading}><strong className={isOliebollenShopStop(s) ? styles.olieShop : undefined}>{s.done?'✓':i+1+'.'} {stopInfo(s).name}</strong>{stopInfo(s).address&&crateButton(s)}</div><p>{stopInfo(s).address}</p>
   {oliebollenLoadFromDetail(s.custom?.note) && <p className={styles.note}><OliebollenNote note={oliebollenLoadFromDetail(s.custom?.note)}/></p>}
   <p>{s.done?'Vertrokken '+timeOf(s.done):s.arr?'Aangekomen '+timeOf(s.arr):'Verwacht '+timeOf(s.eta)}{s.done&&s.arr?' · aankomst '+timeOf(s.arr):''}{s.travel!=null?' · reistijd '+duration(s.travel):' · '+s.plannedTravel+' min rijden'+(s.source==='Schatting'?' (schatting)':'')}</p>
   {s.changed&&<span className={styles.tag}>{s.changed}</span>}{s.note&&<p>{s.noticeId?'Melding bij aankomst · ':''}{s.note}</p>}
   </article>)}
  {!run.state.stops.length&&<p>Nog geen afleveradressen opgeslagen in Dagstart.</p>}
  <article className={styles.depot}><strong>Terugkomst · Bakkerij Malden</strong><p>{shops.basis.address}</p>
    <p>{run.state.returnedAt?'Terug om '+timeOf(run.state.returnedAt):run.state.stops.length?'Verwacht '+timeOf(depotReturn(run,data?.stats||{},now).eta):'Tijd volgt na het inplannen van stops.'}</p>
  </article></details>
  <details className={styles.card}><summary>Ritlogboek</summary>{run.events.length?[...run.events].reverse().map(e=><p key={e.id}>{timeOf(e.at)} · {e.kind==='assign'?e.message.replace(/^Bus A\b/,pairedVehicle):e.message} <small>{e.name}</small></p>):<p>Nog geen handelingen.</p>}</details>
  </>}
  <dialog ref={popup} className={styles.dialog} onCancel={e=>{e.preventDefault();acknowledge();}} aria-labelledby="stop-title"><p className={styles.kicker}>Bericht van de planning</p><h2 id="stop-title">{info?.name}</h2><p>{first?.note}</p><button className={styles.primary} onClick={acknowledge}>Begrepen</button></dialog>
  {crateStop&&<CrateDialog preview={preview} key={crateStop.id} stop={crateStop} close={()=>setCrate('')} save={saveCrates}/>}
 </main>;
}
function CrateDialog({stop,close,save,preview}:{preview:boolean;stop:Stop;close:()=>void;save:(delivered:Counts,returned:Counts)=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const dialog=ref.current;dialog?.showModal();return ()=>dialog?.close();},[]);
 return <dialog ref={ref} className={styles.dialog} aria-label="Kratten melden" onCancel={e=>{e.preventDefault();close();}}><KratForm readOnly={preview} stop={stop} save={save} close={close}/></dialog>;
}
