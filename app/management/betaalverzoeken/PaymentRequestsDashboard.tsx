'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { StrikPageHeader, StrikShell, strikIcons } from '../../StrikUI';
import { euro, paymentInput, paymentMail, paymentReference } from './paymentRequests';
import type { PaymentSummary } from './paymentServer';
import { displayDay, feeCents, feeEligible, lastFreeDay, localDay, nextReminder, stageName, stages, type CustomerStage } from './reminderSchedule';
import s from './payments.module.css';

const date=(value:string|null)=>value?new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',dateStyle:'medium',timeStyle:'short'}).format(new Date(value)):'—';
const shortDate=(value:string)=>new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',day:'numeric',month:'short'}).format(new Date(value));
type Preview={subject:string;html:string;recipient:string;sent_at:string|null;legacy?:boolean;row?:PaymentSummary;stage?:CustomerStage};
function status(row:PaymentSummary){
 if(row.paid_at)return row.settlement_method==='bank'?'Betaald via bank':row.settlement_method==='store'?'Betaald in winkel':'Betaald';
 if(row.link_state==='uncertain')return 'Controle nodig';
 if(row.link_state==='creating')return 'Wordt aangemaakt';
 if(row.customer_mail_state!=='sent')return 'Mail niet bevestigd';
 if(row.check_error)return 'Controle nodig';
 const last=stages.filter(stage=>row[`${stage}_sent_at`]).at(-1);
 return last?stageName[last]+' verstuurd':'Open';
}
async function api(body?:unknown,query=''){
 const response=await fetch(`/api/management-payment-requests${query}`,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{cache:'no-store'});
 const result=await response.json();if(!response.ok)throw Error(result.message||'Betaalverzoeken zijn tijdelijk niet beschikbaar.');return result;
}
function MailPreview({html}:{html:string}){
 const frame=useRef<HTMLDivElement>(null);
 const [width,setWidth]=useState(0);
 useEffect(()=>{
  if(!frame.current)return;
  // Some tablet web views give the embedded document a wider layout viewport.
  const observer=new ResizeObserver(([entry])=>setWidth(Math.floor(entry.contentRect.width)));
  observer.observe(frame.current);
  return ()=>observer.disconnect();
 },[]);
 const content=html.replace(/ href="[^"]*"/g,'').replace('<body style="','<body style="max-width:'+width+'px;');
 return <div ref={frame}>{width>0&&<iframe key={width} className={s.mailFrame} sandbox="" referrerPolicy="no-referrer" title="Voorbeeld betaalmail" srcDoc={content}/>}</div>;
}
export default function PaymentRequests(){
 const [creating,setCreating]=useState(false),[expanded,setExpanded]=useState('');
 const [email,setEmail]=useState(''),[amount,setAmount]=useState(''),[description,setDescription]=useState('');
 const [requests,setRequests]=useState<PaymentSummary[]>([]),[total,setTotal]=useState(0),[offset,setOffset]=useState(0),[view,setView]=useState('open'),[epoch,setEpoch]=useState(0);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[active,setActive]=useState(''),[error,setError]=useState(''),[message,setMessage]=useState('');
 const [hasSubmission,setHasSubmission]=useState(false);
 const [preview,setPreview]=useState<Preview|null>(null),[paidRow,setPaidRow]=useState<PaymentSummary|null>(null),[paidMethod,setPaidMethod]=useState<'bank'|'store'>('bank'),[paidNote,setPaidNote]=useState('');
 const [confirmed,setConfirmed]=useState(false);
 const [received,setReceived]=useState(''),[now,setNow]=useState(()=>Date.now());
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(timer);},[]);
 const dialog=useRef<HTMLDialogElement>(null),actionLock=useRef(false);
 useEffect(()=>{if(preview||paidRow)dialog.current?.showModal();},[preview,paidRow]);
 const submission=useRef<string|null>(null),sending=useRef(false);
 useEffect(()=>{let cancelled=false;setLoading(true);api(undefined,`?offset=${offset}&view=${view}`).then(data=>{if(!cancelled){setRequests(data.requests);setTotal(data.total||0);if(offset>0&&offset>=data.total)setOffset(Math.max(0,offset-50));}}).catch(e=>{if(!cancelled)setError((e as Error).message);}).finally(()=>{if(!cancelled)setLoading(false);});return()=>{cancelled=true;};},[offset,view,epoch]);
 function reset(){submission.current=null;setHasSubmission(false);setEmail('');setAmount('');setDescription('');setError('');}
 async function send(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(sending.current)return;
  const id=submission.current||crypto.randomUUID();
  try{paymentInput({id,email,amount,description});}catch(e){setError((e as Error).message);return;}
  submission.current=id;setHasSubmission(true);sending.current=true;setBusy(true);setError('');setMessage('');
  try{
   const data=await api({action:'create',id,email,amount,description});const row=data.request as PaymentSummary;
   setOffset(0);setView('open');setEpoch(value=>value+1);
   if(row.customer_mail_state==='sent'){reset();setCreating(false);setMessage(`Betaalverzoek ${paymentReference(row.id)} is naar ${row.recipient_email} verstuurd.`);}
   else setError(row.last_error||'Het verzoek is bewaard. Controleer de status hieronder voordat je opnieuw verstuurt.');
  }catch(e){setError((e as Error).message);setEpoch(value=>value+1);}finally{sending.current=false;setBusy(false);}
 }
 async function action(id:string,kind:'sync'|'retry_mail'|'remind_customer'|'mark_paid'|'remind_again',stage?:CustomerStage){
  if(actionLock.current)return null;actionLock.current=true;setActive(id);setError('');setMessage('');
  try{
   const data=await api({action:kind,id,...(kind==='mark_paid'?{method:paidMethod,note:paidNote,expectedCents:paidRow?.amount_cents}:{}),...(kind==='remind_again'?{stage,received,noReply:confirmed,confirmFee:confirmed&&stage==='fourth'}:{})});const row=data.request as PaymentSummary;
   setRequests(current=>current.map(item=>item.id===id?row:item));setEpoch(value=>value+1);
   if(data.message)setError(data.message);
   else if(stage){
    if(row.paid_at)setMessage('Dit verzoek is al betaald. Er is geen herinnering verstuurd.');
    else if(row[`${stage}_sent_at`])setMessage(`${stageName[stage]} verstuurd naar ${row.recipient_email} · ${euro(row.amount_cents)}`);
    else setError(row.last_error||'Verzending nog niet bevestigd. Controleer de status.');
   }
   else if(kind==='mark_paid'){if(row.paid_at)setMessage('De betaling is vastgelegd. Verdere herinneringen stoppen.');else setError('De betaling is nog niet vastgelegd.');}
   else if(kind==='retry_mail'&&row.customer_mail_state!=='sent'&&!row.paid_at)setError(row.last_error||'De mail is nog niet bevestigd.');
   else setMessage(row.paid_at?`Betaling vastgelegd${row.settlement_method==='bank'?' via bank':row.settlement_method==='store'?' in de winkel':' door Mollie'}.`:kind==='retry_mail'?'De mail is bevestigd.':'Status bij Mollie gecontroleerd; het verzoek staat nog open.');
   if(row.archive_error)setError(row.archive_error);return row;
  }catch(e){setError((e as Error).message);return null;}finally{actionLock.current=false;setActive('');}
 }
 async function showMail(row:PaymentSummary,kind:'customer'|CustomerStage='customer',compose=false){
  if(actionLock.current)return;
  actionLock.current=true;setActive(row.id);setError('');setMessage('');
  try{
   const value=await api(undefined,`?id=${encodeURIComponent(row.id)}&mail=${kind}`);
   setConfirmed(false);setReceived(row.fee_notice_received_on||'');
   setPreview({...value,...(compose&&!value.sent_at&&kind!=='customer'?{row,stage:kind}:{})});
  }catch(e){setError((e as Error).message);}
  finally{actionLock.current=false;setActive('');}
 }
 function previewNew(){
  try{const id=submission.current||crypto.randomUUID(),values=paymentInput({id,email,amount,description});setPreview({...paymentMail({...values,created_at:new Date().toISOString(),sent_at:null,mail_version:2,checkout_url:'https://payment-links.mollie.com/voorbeeld',customer_reminder_sent_at:null}),recipient:values.recipient_email,sent_at:null});}catch(e){setError((e as Error).message);}
 }
 function closeDialog(){if(active)return;setPreview(null);setPaidRow(null);}
 const locked=busy||hasSubmission;
 const disabled=busy||!!active;
 const fourth=preview?.stage==='fourth', notice=preview?.row?.third_sent_at||null;
 const lastFree=fourth?lastFreeDay(received):null;
 const canCharge=!!lastFree&&feeEligible(notice,received,now);
 const canSend=(preview?.stage==='customer_reminder'||confirmed)&&(!fourth||canCharge);
 return <StrikShell wide backHref="/management"><div className={s.root}>
  <StrikPageHeader title="Betaalverzoeken" icon={strikIcons.managementCashCount}/>
  <div className={s.bar}>
   <div className={s.tabs} role="group" aria-label="Betaalstatus filteren">
    {[['open','Open'],['paid','Betaald'],['all','Alle']].map(([key,label])=><button type="button" key={key} aria-pressed={view===key} onClick={()=>{setView(key);setOffset(0);setError('');setMessage('');}}>{label}{view===key&&!loading?' · '+total:''}</button>)}
   </div>
   <button type="button" disabled={loading||disabled} onClick={()=>setEpoch(value=>value+1)} aria-label="Overzicht vernieuwen" title="Vernieuwen" className={s.refresh}>
    <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M20 5v6h-6M20 11a8 8 0 1 0-1.6 6"/></svg>
   </button>
   <button type="button" className={s.primary} aria-expanded={creating} onClick={()=>setCreating(!creating)}>{creating?'Sluiten':'+ Nieuw verzoek'}</button>
  </div>
  {creating&&<form onSubmit={send} className={s.form}>
   <label>E-mailadres<input type="email" autoComplete="email" required maxLength={254} value={email} disabled={locked} onChange={event=>setEmail(event.target.value)} placeholder="klant@voorbeeld.nl"/></label>
   <label>Bedrag (€)<input type="text" inputMode="decimal" required maxLength={10} value={amount} disabled={locked} onChange={event=>setAmount(event.target.value)} placeholder="25,00"/></label>
   <label>Omschrijving<input maxLength={180} value={description} disabled={locked} onChange={event=>setDescription(event.target.value)} placeholder="Optioneel"/></label>
   <div className={s.actions}><button type="button" disabled={disabled} onClick={previewNew}>Voorbeeld</button><button type="submit" disabled={disabled} className={s.primary}>{busy?'Versturen…':'Verstuur verzoek'}</button>{hasSubmission&&!busy?<button type="button" onClick={reset}>Nieuw formulier</button>:null}</div>
  </form>}
  {error&&!preview&&!paidRow?<p role="alert" className={s.error}>{error}</p>:null}
  {message?<p role="status" className={s.success}>{message}</p>:null}
  <section className={s.overview} aria-label="Betaalverzoeken">
   {loading?<p role="status" className={s.empty}>Laden…</p>:requests.length?<div>
    <div className={s.columns} aria-hidden="true"><span>Datum</span><span>Klant en bestelling</span><span>Bedrag</span><span>Status</span><span>Volgende stap</span><span/></div>
    {requests.map(row=>{
     const next=nextReminder(row,now),stage=next?.stage;
     const retry=stage&&row[`${stage}_mail_state`]==='failed';
     const problem=row.archive_error||row.last_error||row.check_error;
     const opened=expanded===row.id;
     return <article className={s.row} key={row.id}>
      <div className={s.line}>
       <time dateTime={row.sent_at||row.created_at}>{shortDate(row.sent_at||row.created_at)}</time>
       <div className={s.identity}><strong title={row.recipient_email}>{row.recipient_email}</strong>{row.description!=='Betaalverzoek Strik Patisserie'&&<small title={row.description}>{row.description}</small>}</div>
       <div className={s.money}>{euro(row.amount_cents)}{row.fee_cents>0&&<small>incl. € 25 kosten</small>}{row.mode==='test'&&<small>Testmodus</small>}</div>
       <div className={s.status}><span className={row.paid_at?s.paid:problem||next?.ready?s.attention:s.open}>{status(row)}</span></div>
       <div className={s.step}>
        {row.paid_at?<small>{shortDate(row.paid_at)}</small>:row.link_state!=='ready'?null:row.customer_mail_state!=='sent'?
         <button disabled={disabled} onClick={()=>void action(row.id,'retry_mail')}>Mail opnieuw proberen</button>:
         next?.ready&&stage?<button className={s.primary} disabled={disabled} onClick={()=>void showMail(row,stage,true)}>
          {retry?'Opnieuw · ':''}{stageName[stage]}{stage==='fourth'?(row.fee_cents?' incl. € 25':' + € 25'):''}
         </button>:next?<small>{next.wait}</small>:null}
       </div>
       <button className={s.expand} aria-label={`Details van ${row.recipient_email}`} aria-expanded={opened} onClick={()=>setExpanded(opened?'':row.id)}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m3 6 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2"/></svg>
       </button>
      </div>
      {problem&&<p className={s.rowError}>{problem}</p>}
      {opened&&<div className={s.details}>
       <p><strong>{paymentReference(row.id)}</strong> · {row.recipient_email} · {row.description}</p>
       {row.fee_cents>0&&<p>{euro(row.amount_cents-row.fee_cents)} + {euro(row.fee_cents)} incassokosten = <b>{euro(row.amount_cents)}</b></p>}
       <div className={s.actions}>
        {!row.paid_at&&row.link_state==='ready'&&<button disabled={disabled} onClick={()=>{setError('');setPaidMethod('bank');setPaidNote('');setPaidRow(row);}}>Handmatig betaald</button>}
        {row.checkout_url&&!row.paid_at&&<a href={row.checkout_url} target="_blank" rel="noopener noreferrer">Betaallink</a>}
        {row.link_state==='ready'&&<button disabled={disabled} onClick={()=>void action(row.id,'sync')}>Controleer betaling</button>}
       </div>
       <div className={s.history}>
        <button disabled={disabled} onClick={()=>void showMail(row)}>Betaalverzoek · {date(row.sent_at||row.created_at)}</button>
        {stages.map(kind=>row[`${kind}_sent_at`]?<button key={kind} disabled={disabled} onClick={()=>void showMail(row,kind)}>{stageName[kind]} · {date(row[`${kind}_sent_at`])}</button>:null)}
       </div>
       {row.fee_notice_received_on&&<small>Laatste aanmaning ontvangen op {displayDay(row.fee_notice_received_on)}</small>}
       {row.manual_paid_note&&<small>{row.manual_paid_note}</small>}
       <small>{[row.paid_at&&'Betaald '+date(row.paid_at),row.reminded_at&&'Interne melding '+date(row.reminded_at),row.followup_sent_at&&'Vervolgmelding '+date(row.followup_sent_at),row.checked_at&&'Laatste controle '+date(row.checked_at)].filter(Boolean).join(' · ')}</small>
      </div>}
     </article>;
    })}
   </div>:<p className={s.empty}>{view==='open'?'Geen openstaande betaalverzoeken.':'Geen betaalverzoeken in deze selectie.'}</p>}
   {total>50&&<footer><button disabled={loading||offset===0} onClick={()=>setOffset(value=>Math.max(0,value-50))}>Vorige</button><span>{offset+1}–{Math.min(offset+50,total)} van {total}</span><button disabled={loading||offset+50>=total} onClick={()=>setOffset(value=>value+50)}>Volgende</button></footer>}
  </section>
  {(preview||paidRow)&&<dialog ref={dialog} className={s.dialog} onCancel={event=>{event.preventDefault();closeDialog();}} aria-label={preview?'Voorbeeld betaalmail':'Betaling vastleggen'}>
   <header><h2>{preview?(preview.stage?stageName[preview.stage]:'Betaalmail bekijken'):'Betaling vastleggen'}</h2><button disabled={disabled} onClick={closeDialog}>Sluiten</button></header>
   {preview?<><div className={s.meta}><strong>{preview.recipient}</strong> · {preview.sent_at?`Verstuurd ${date(preview.sent_at)}`:'Voorbeeld'}<p>{preview.subject}</p></div>
   <MailPreview html={preview.html}/>
   {preview.stage&&preview.row&&<form className={s.dialogBody} onSubmit={async event=>{
     event.preventDefault();
     if(!preview.row||!preview.stage||!canSend)return;
     const row=await action(preview.row.id,preview.stage==='customer_reminder'?'remind_customer':'remind_again',preview.stage);
     if(row)setPreview(null);
    }}>
    {fourth&&<div className={s.notice}>
     <label>Ontvangstdatum 3e herinnering<input type="date" min={notice?localDay(notice):undefined} max={localDay(now)} value={received} disabled={disabled||!!preview.row.fee_notice_received_on} onChange={e=>setReceived(e.target.value)} required/></label>
     <p>{lastFree?'Kosteloos t/m '+displayDay(lastFree)+'. ':'Controleer wanneer de klant de aanmaning ontving. '}{preview.row.fee_cents?'De kosten zijn al verwerkt.':`De oude link wordt vervangen door een link voor ${euro(preview.row.amount_cents+feeCents)}.`}</p>
    </div>}
    {preview.stage!=='customer_reminder'&&<label className={s.confirm}><input type="checkbox" required checked={confirmed} onChange={event=>setConfirmed(event.target.checked)} disabled={disabled}/>Ik heb gecontroleerd dat er geen reactie of (deel)betaling is ontvangen{fourth?' en dat de kosten verschuldigd zijn':''}.</label>}
    {error&&<p role="alert" className={s.error}>{error}</p>}
    <button className={s.primary} type="submit" disabled={disabled||!canSend}>{disabled?'Bezig…':fourth&&!preview.row.fee_cents?'Verstuur met € 25 incassokosten':'Verstuur '+stageName[preview.stage]}</button>
   </form>}</>:paidRow?<form className={s.dialogBody} onSubmit={async event=>{event.preventDefault();const row=await action(paidRow.id,'mark_paid');if(row?.paid_at)setPaidRow(null);}}>
    <p>{paidRow.recipient_email} · <strong>{euro(paidRow.amount_cents)}</strong><br/>{paidRow.description}</p>
    <label>Waar is het bedrag ontvangen?<select value={paidMethod} disabled={disabled} onChange={e=>setPaidMethod(e.target.value as 'bank'|'store')}><option value="bank">Bank</option><option value="store">Winkel</option></select></label>
    <label>Toelichting<input maxLength={300} value={paidNote} disabled={disabled} onChange={e=>setPaidNote(e.target.value)} placeholder="Optioneel"/></label>
    <p>Bevestig alleen als het volledige bedrag is ontvangen. De betaallink wordt gesloten.</p>
    {error&&<p className={s.error} role="alert">{error}</p>}<button className={s.primary} type="submit" disabled={disabled}>{disabled?'Vastleggen…':'Markeer als betaald'}</button>
   </form>:null}
  </dialog>}
 </div></StrikShell>;
}
