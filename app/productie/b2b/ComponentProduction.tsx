'use client';
import { businessProductLabel } from '../../lib/businessProductLabels';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEPARTMENTS, type DepartmentId } from '../planning';
import { compatible, departmentName, displayAmount, type Component, type Composition, type DemandGroup, type SourceRow } from './components';
import type { DemandProgress } from './planning';
import s from './components.module.css';
type Group=DemandGroup&{progress:Record<string,DemandProgress>};
type Data={revision:number;plannerRevision:number;rows:SourceRow[];groups:Group[];issues:{orderId:string;customer:string;message:string}[];catalog:Component[];items:{id:string;name:string;unit:string;departmentId:DepartmentId;hasRecipe:boolean}[];departments:DepartmentId[];canConfigure:boolean;generatedAt:string};
const dateLabel=(d:string)=>d?new Intl.DateTimeFormat('nl-NL',{day:'numeric',month:'short',timeZone:'Europe/Amsterdam'}).format(new Date(`${d}T12:00:00Z`)):'Datum afspreken';
const today=()=>new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Europe/Amsterdam'}).format(new Date());
export default function ComponentProduction({initialYear}:{initialYear:string}){
 const [year,setYear]=useState(initialYear),[season,setSeason]=useState('all'),[department,setDepartment]=useState('bak');
 const [from,setFrom]=useState(today),[to,setTo]=useState(''),[mode,setMode]=useState<'production'|'packages'>('production'),[showMade,setShowMade]=useState(false);
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [editor,setEditor]=useState<SourceRow|null>(null),[plan,setPlan]=useState<Group|null>(null);
 const sequence=useRef(0);
 const endpoint=`/api/productie/b2b-onderdelen?year=${year}&season=${season}`;
 const reload=useCallback(async()=>{const seq=++sequence.current;setLoading(true);try{const r=await fetch(endpoint,{cache:'no-store'}),j=await r.json();if(!r.ok)throw Error(j.message||'Laden mislukt.');if(seq===sequence.current){setData(j);setError('');}}catch(e){if(seq===sequence.current)setError(e instanceof Error?e.message:'Laden mislukt.');}finally{if(seq===sequence.current)setLoading(false);}},[endpoint]);
 // The sequence invalidates in-flight data when the selected year changes.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{setData(null);void reload();return()=>{sequence.current++;};},[reload]);
 useEffect(()=>{const id=setInterval(()=>{if(!document.hidden&&!busy&&!editor&&!plan)void reload();},60000);return()=>clearInterval(id);},[reload,busy,editor,plan]);
 async function save(body:Record<string,unknown>){setBusy(true);try{const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),j=await r.json();if(!r.ok)throw Error(j.message||'Opslaan mislukt.');setEditor(null);setPlan(null);await reload();}finally{setBusy(false);}}
 const inRange=(d:{date:string;end:string})=>!d.date||(!from||(d.end||d.date)>=from)&&(!to||d.date<=to);
 const rows=(data?.rows||[]).filter(r=>inRange(r)&&(showMade||!r.packed));
 const rowKeys=new Set(rows.map(r=>r.key));
 const groups=(data?.groups||[]).map(g=>({...g,demands:g.demands.filter(d=>rowKeys.has(d.rowKey)&&(showMade||g.progress[d.key].made<d.amount))})).filter(g=>g.demands.length&&(department==='all'||g.component.departmentId===department));
 const issues=(data?.issues||[]).filter(i=>rows.some(r=>r.orderId===i.orderId)||!(data?.rows||[]).some(r=>r.orderId===i.orderId));
 return <section className={s.root}>
  <header className={s.header}><div><h2>Productie per afdeling</h2><p>Losse onderdelen uit B2B-bestellingen en pakketten</p></div><div className={s.actions}><button onClick={()=>void reload()} disabled={busy||loading}>Verversen</button><button onClick={()=>window.print()} disabled={!data||loading||!!error}>Print afdeling</button></div></header>
  <div className={s.filters}>
   <label>Jaar<input type="number" min="2020" max="2099" value={year} onChange={e=>setYear(e.target.value)} /></label>
   <label>Seizoen<select value={season} onChange={e=>setSeason(e.target.value)}><option value="all">Sint & Kerst</option><option value="sint">Sint</option><option value="kerst">Kerst</option></select></label>
   <label>Levering vanaf<input type="date" value={from} onChange={e=>setFrom(e.target.value)} /></label><label>Tot en met<input type="date" min={from} value={to} onChange={e=>setTo(e.target.value)} /></label>
   <label className={s.check}><input type="checkbox" checked={showMade} onChange={e=>setShowMade(e.target.checked)} /> Ook gemaakt tonen</label>
  </div>
  <nav className={s.tabs} aria-label="Productieoverzicht"><button aria-pressed={mode==='production'} onClick={()=>setMode('production')}>Per afdeling</button><button aria-pressed={mode==='packages'} onClick={()=>setMode('packages')}>Pakketten & samenstellingen</button></nav>
  {loading&&<p role="status">Actuele bestellingen laden…</p>}{error&&<p role="alert" className={s.warning}>{error} De getoonde gegevens kunnen verouderd zijn.</p>}
  {data&&<>
   {!!issues.length&&<details className={s.issues} open={mode==='packages'}><summary>{issues.length} controlepunten · niet alles is al uitgesplitst</summary>{issues.map((i,n)=><p key={`${i.orderId}:${n}`}><b>{i.customer}</b> · {i.message}</p>)}</details>}
   {mode==='production'&&<>
    <nav className={s.departments} aria-label="Afdeling"><button aria-pressed={department==='all'} onClick={()=>setDepartment('all')}>Alle</button>{DEPARTMENTS.filter(d=>['bak','kapsel','luxe','chocolade','dessert'].includes(d.id)||data.groups.some(g=>g.component.departmentId===d.id)).map(d=><button key={d.id} aria-pressed={department===d.id} onClick={()=>setDepartment(d.id)}>{d.name}</button>)}</nav>
    <p className={s.hint}>Benodigd vóór het inpakken: standaard 1 dag vóór levering, aanpasbaar per samenstelling. Bestaande losse planning telt alleen mee als je deze via dit overzicht hebt ingepland.</p>
    <div className={s.printTitle}>{department==='all'?'Alle afdelingen':departmentName(department as DepartmentId)} · {from?dateLabel(from):'Alle leveringen'}{to?` t/m ${dateLabel(to)}`:''} · {year}</div>
    {groups.map(g=>{const total=g.demands.reduce((n,d)=>n+d.amount,0),made=g.demands.reduce((n,d)=>n+g.progress[d.key].made,0),planned=g.demands.reduce((n,d)=>n+g.progress[d.key].planned,0),remaining=g.demands.reduce((n,d)=>n+g.progress[d.key].remaining,0),external=g.component.method==='letters';return <article key={g.component.id} className={s.group}>
     <header><div><small>{departmentName(g.component.departmentId)}{g.component.method==='buy'?' · Inkoop / klaarzetten':''}</small><h3>{g.component.name}</h3></div><strong>{displayAmount(total,g.component.unit)}</strong></header>
     {!external&&<div className={s.progress}><span>{displayAmount(made,g.component.unit)} gemaakt</span><span>{displayAmount(planned,g.component.unit)} ingepland</span><b>{displayAmount(remaining,g.component.unit)} {g.component.method==='buy'?'klaarzetten':'nog inplannen'}</b></div>}
     {external&&<p className={s.hint}>Aantallen en voortgang staan in de bestaande <Link href={`/bakkerij/productie/feestdagen/sint?year=${year}`}>letterplanning</Link>. Niet opnieuw inplannen.</p>}
     <div className={s.tableWrap}><table><thead><tr><th>Klaar vóór</th><th>Hoeveelheid / verdeling</th><th>Klant · levering</th><th>Planning</th></tr></thead><tbody>{g.demands.map(d=>{const p=g.progress[d.key];return <tr key={d.key}><td><strong>{dateLabel(d.readyDate)}</strong>{!d.date&&<small>Datum ontbreekt</small>}</td><td><b>{displayAmount(d.amount,g.component.unit)}</b><small>{d.packages} × {d.portion||g.component.name}</small></td><td>{d.customer}<small>Levering {dateLabel(d.date)}{d.end&&d.end!==d.date?` t/m ${dateLabel(d.end)}`:''}</small></td><td>{d.externallyDone?<span>✓ Gemaakt volgens bestelling</span>:external?'Zie letterplanning':p.tasks.length?p.tasks.map(t=><Link key={t.id} href={t.url}>{dateLabel(t.date)} · {t.status==='done'?'gemaakt':'ingepland'}</Link>):'Nog open'}{p.warnings.map((w,i)=><small className={s.warning} key={i}>{w}</small>)}{p.remaining>0&&p.tasks.length>0&&<small>{displayAmount(p.remaining,g.component.unit)} nog open</small>}</td></tr>})}</tbody></table></div>
     {g.component.method==='make'&&remaining>0&&data.departments.includes(g.component.departmentId)&&<footer><button disabled={busy||loading||!!error} onClick={()=>setPlan(g)}>Inplannen in Strak gepland</button></footer>}
    </article>})}
    {!groups.length&&!loading&&<p>Geen open onderdelen voor deze afdeling en periode.</p>}
   </>}
   {mode==='packages'&&<><p className={s.hint}>Per product of pakket de inhoud vastleggen. Een standaard geldt ook volgend jaar; een afwijking bewaar je alleen bij deze bestelling. Inkooponderdelen blijven apart van wat de bakkers maken.</p>{rows.map(row=><article className={s.package} key={row.key}><header><div><strong>{row.customer}</strong><small>Levering {dateLabel(row.date)}{row.end!==row.date?` t/m ${dateLabel(row.end)}`:''}</small></div>{data.canConfigure&&<button disabled={busy||loading||!!error} onClick={()=>setEditor(row)}>Samenstelling</button>}</header><h3>{row.quantity} × {businessProductLabel(row.description)}</h3>{!row.composition.complete&&<p className={s.warning}>Samenstelling nog controleren / aanvullen</p>}<ul>{row.composition.parts.map((p,i)=>{const c=data.catalog.find(c=>c.id===p.componentId);return <li key={i}>{c?`${displayAmount(p.amount*row.quantity,c.unit)} ${c.name}`:'Onderdeel ontbreekt'}{p.portion?` · ${row.quantity} × ${p.portion}`:''}</li>})}</ul>{(row.packaging||row.note)&&<details><summary>Verpakking & afspraken</summary><p className={s.notes}>{row.packaging}{row.note?`\n${row.note}`:''}</p></details>}</article>)}</>}

   <small className={s.hint}>Bijgewerkt {new Intl.DateTimeFormat('nl-NL',{hour:'2-digit',minute:'2-digit'}).format(new Date(data.generatedAt))}</small>
  </>}
  {editor&&data&&<CompositionEditor row={editor} catalog={data.catalog} busy={busy} onClose={()=>setEditor(null)} onSave={(composition,scope)=>save({kind:'composition',rowKey:editor.key,signature:editor.signature,revision:data.revision,scope,composition})}/>}
  {plan&&data&&<PlanEditor group={plan} items={data.items} busy={busy} onClose={()=>setPlan(null)} onSave={(command)=>save({kind:'plan',revision:data.revision,command})}/>}
 </section>;
}
function Modal({title,children,onClose,busy}:{title:string;children:React.ReactNode;onClose:()=>void;busy:boolean}){
 const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const dialog=ref.current;dialog?.showModal();return()=>dialog?.close();},[]);
 return <dialog ref={ref} className={s.dialog} onCancel={e=>{e.preventDefault();if(!busy)onClose();}}><header><h2>{title}</h2><button type="button" disabled={busy} aria-label="Sluiten" onClick={onClose}>×</button></header>{children}</dialog>;
}
function CompositionEditor({row,catalog,busy,onClose,onSave}:{row:SourceRow;catalog:Component[];busy:boolean;onClose:()=>void;onSave:(v:Composition,scope:string)=>Promise<void>}){
 const [value,setValue]=useState<Composition>(()=>structuredClone(row.composition)),[scope,setScope]=useState('order'),[error,setError]=useState('');
 return <Modal title="Samenstelling per pakket / product" onClose={onClose} busy={busy}><form onSubmit={async e=>{e.preventDefault();setError('');try{await onSave(value,scope);}catch(e){setError(e instanceof Error?e.message:'Opslaan mislukt.');}}}>
  <p><b>{row.customer}</b><br/>{row.quantity} × {businessProductLabel(row.description)}</p><p className={s.hint}>Vul de inhoud voor één pakket of één besteld product in. Gram wordt voor de bakker opgeteld tot kilogram.</p>
  {value.parts.map((p,i)=>{const c=catalog.find(c=>c.id===p.componentId);return <div className={s.part} key={i}><label>Onderdeel<select value={p.componentId} required disabled={busy} onChange={e=>setValue({...value,parts:value.parts.map((v,n)=>n===i?{...v,componentId:e.target.value}:v)})}><option value="">Kies onderdeel</option>{catalog.map(c=><option key={c.id} value={c.id}>{c.name} · {c.unit} · {departmentName(c.departmentId)}{c.method==='buy'?' (inkoop)':''}</option>)}</select></label><label>Aantal / {c?.unit||'eenheid'}<input type="number" required min="0.001" step="any" max="1000000" value={p.amount} disabled={busy} onChange={e=>setValue({...value,parts:value.parts.map((v,n)=>n===i?{...v,amount:Number(e.target.value)}:v)})}/></label><label>Portie / snijden<input maxLength={180} placeholder="Bijv. portie 150 g" value={p.portion} disabled={busy} onChange={e=>setValue({...value,parts:value.parts.map((v,n)=>n===i?{...v,portion:e.target.value}:v)})}/></label><button type="button" disabled={busy} aria-label={`Onderdeel ${i+1} verwijderen`} onClick={()=>setValue({...value,parts:value.parts.filter((_,n)=>n!==i)})}>×</button></div>})}
  <button type="button" disabled={busy} onClick={()=>setValue({...value,parts:[...value.parts,{componentId:'',amount:1,portion:''}]})}>+ Onderdeel toevoegen</button>
  <div className={s.filters}><label>Dagen vóór levering klaar<input type="number" min="0" max="30" required value={value.daysBefore} onChange={e=>setValue({...value,daysBefore:Number(e.target.value)})}/></label><label>Of vaste gereeddatum<input type="date" value={value.readyDate||''} onChange={e=>setValue({...value,readyDate:e.target.value})}/></label><label>Bewaren voor<select value={scope} onChange={e=>setScope(e.target.value)}><option value="order">Alleen deze bestelling</option><option value="template">Alle producten met deze uitvoering, ook volgend jaar</option></select></label></div>
  <label className={s.check}><input type="checkbox" checked={value.complete} onChange={e=>setValue({...value,complete:e.target.checked})}/> Inhoud volledig gecontroleerd</label>
  {scope==='template'&&<p className={s.hint}>Bestaande afwijkingen per bestelling blijven gelden. Een vaste datum hoort alleen bij één bestelling.</p>}
  {error&&<p role="alert" className={s.warning}>{error}</p>}<footer><button type="button" disabled={busy} onClick={onClose}>Annuleren</button><button disabled={busy} type="submit">{busy?'Opslaan…':'Samenstelling bewaren'}</button></footer>
 </form></Modal>;
}
function PlanEditor({group,items,busy,onClose,onSave}:{group:Group;items:Data['items'];busy:boolean;onClose:()=>void;onSave:(command:Record<string,unknown>)=>Promise<void>}){
 const open=group.demands.filter(d=>group.progress[d.key].remaining>0),[keys,setKeys]=useState(open.map(d=>d.key)),[date,setDate]=useState(today),[itemId,setItemId]=useState(group.component.itemId||''),[error,setError]=useState('');
 const [operationId]=useState(()=>crypto.randomUUID());
 const amount=open.filter(d=>keys.includes(d.key)).reduce((n,d)=>n+group.progress[d.key].remaining,0);
 const deadline=open.filter(d=>keys.includes(d.key)).map(d=>d.readyDate).filter(Boolean).sort()[0];
 return <Modal title={group.component.name} busy={busy} onClose={onClose}><form onSubmit={async e=>{e.preventDefault();setError('');try{await onSave({operationId,componentId:group.component.id,keys,date,itemId,version:JSON.stringify(group.demands.filter(d=>keys.includes(d.key)).map(d=>[d.key,d.signature,group.progress[d.key]]))});}catch(e){setError(e instanceof Error?e.message:'Inplannen mislukt.');}}}>
  <p><strong>{displayAmount(amount,group.component.unit)}</strong> samen maken · {departmentName(group.component.departmentId)}</p>
  {open.map(d=><label className={s.selection} key={d.key}><input type="checkbox" checked={keys.includes(d.key)} onChange={e=>setKeys(e.target.checked?[...keys,d.key]:keys.filter(k=>k!==d.key))}/><span>{d.customer}<small>{displayAmount(group.progress[d.key].remaining,group.component.unit)} · klaar {dateLabel(d.readyDate)}{d.portion?` · ${d.packages} × ${d.portion}`:''}</small></span></label>)}
  <div className={s.filters}><label>Productiedatum<input type="date" required max={deadline} value={date} onChange={e=>setDate(e.target.value)}/></label><label>Recept / onderdeel in planning<select value={itemId} onChange={e=>setItemId(e.target.value)}><option value="">{group.component.name} · zonder recept</option>{items.filter(i=>i.departmentId===group.component.departmentId&&compatible(group.component.unit,i.unit)).map(i=><option key={i.id} value={i.id}>{i.name} ({i.unit}){i.hasRecipe?' · recept':''}</option>)}</select></label></div>
  <p className={s.hint}>Vink de taak na productie af in de weekplanning. Het gemaakte aantal komt hier terug. Losse bestaande productie wordt niet automatisch aan deze bestellingen toegewezen.</p>
  {error&&<p role="alert" className={s.warning}>{error}</p>}<footer><button type="button" disabled={busy} onClick={onClose}>Annuleren</button><button type="submit" disabled={busy||!keys.length||!amount}>{busy?'Opslaan…':'Inplannen'}</button></footer>
 </form></Modal>;
}
