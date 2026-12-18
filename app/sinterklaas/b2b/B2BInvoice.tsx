"use client";
import { useEffect, useRef, useState } from "react";
import { InvoiceContext, InvoiceDraft, InvoiceReview, invoiceDate, invoiceEuro } from "./invoices";
import InvoiceSplit from "./InvoiceSplit";
import styles from "./B2BInvoice.module.css";
const labels: Record<InvoiceContext["state"], string> = { draft:"Concept", paused:"Automatische factuur uit", scheduled:"Klaar voor automatische verzending", issued:"Factuur vastgesteld", sending:"Verzending controleren", failed:"Verzending niet gelukt", sent:"Factuur verstuurd" };
export default function B2BInvoice({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const dialog=useRef<HTMLDialogElement>(null), [context,setContext]=useState<InvoiceContext|null>(null), [draft,setDraft]=useState<InvoiceDraft|null>(null);
  const [part,setPart]=useState<number|null>(null), [splitting,setSplitting]=useState(false);
  const query = `id=${encodeURIComponent(orderId)}${part ? `&part=${part}` : ""}`;
  function openPart(next: number|null) {
    setContext(null); setDraft(null); setPart(next); setReview(null); setChecked(false); setNotInvoiced(false); setMail(""); setNotice(""); setError("");
  }
  function applyContext(next: InvoiceContext) {
    setContext(next); setDraft(next.draft); setSplitting(false); setChecked(false); setReview(null); setError(""); setNotice("");
  }
  async function undoSplit() {
    if (!context || busy) return;
    setBusy(true);
    try {
      const r=await fetch("/api/business-invoices",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({action:"undo-split",id:orderId,sourceHash:context.sourceHash})});
      const data=await r.json(); if (!r.ok) throw Error(data.message); applyContext(data);
    } catch (e) {setError(e instanceof Error?e.message:"Verdeling opheffen mislukt.");}
    finally {setBusy(false);}
  }
  const sending=useRef(false), reviewHeading=useRef<HTMLHeadingElement>(null);
  const [review,setReview]=useState<InvoiceReview|null>(null),[notInvoiced,setNotInvoiced]=useState(false);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[checked,setChecked]=useState(false),[mail,setMail]=useState("");
  useEffect(()=>{const previous=document.activeElement; const node=dialog.current; node?.showModal(); return()=>{node?.close();if(previous instanceof HTMLElement) previous.focus();};},[]);
  useEffect(()=>{const abort=new AbortController(); void (async()=>{try{const response=await fetch(`/api/business-invoices?${query}`,{cache:"no-store",signal:abort.signal});const data=await response.json();if(!response.ok)throw Error(data.message);if(!abort.signal.aborted){setContext(data);setDraft(data.draft);}}catch(e){if(!abort.signal.aborted)setError(e instanceof Error?e.message:"Laden mislukt.");}})();return()=>abort.abort();},[query]);
  useEffect(()=>{if(review)reviewHeading.current?.focus();},[review]);
  function update(next: InvoiceDraft) { setError(""); setDraft(next); setChecked(false); setReview(null); setNotInvoiced(false); setMail(""); setNotice(""); }
  async function act(action: "preview"|"review-now"|"send-now"|"schedule"|"pause", pdf=false, confirm=false) {
    if(!context||!draft||sending.current)return; sending.current=true; setBusy(true);setError("");setNotice("");
    try {const response=await fetch("/api/business-invoices",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,id:orderId,part,sourceHash:context.sourceHash,draft,pdf,saveDraft:!part && confirm && action==="review-now" && context.state==="draft" && !context.snapshot,draftRevision:context.draftRevision??0,reviewToken:review?.reviewToken,confirmed:checked,notPreviouslyInvoiced:notInvoiced})});
      if(!response.ok){const data=await response.json();throw Error(data.message||"Verwerken mislukt.");}
      if(pdf){const url=URL.createObjectURL(await response.blob());const a=document.createElement("a");a.href=url;a.download="concept-factuur.pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
      else {const data=await response.json();if(action==="preview"||action==="review-now"){if(confirm){if(data.draftRevision)setContext({...context,draftRevision:data.draftRevision});setReview(data);setNotInvoiced(false);setMail("");}else setMail(data.html);}else{setContext(data);setDraft(data.draft);setReview(null);setChecked(false);setNotice(action==="pause"?"Automatische verzending uitgezet.":action==="send-now"?"Factuur verstuurd naar de klant, met een kopie naar facturen@strik-banket.nl.":"Factuur gecontroleerd. De app verstuurt deze één dag voor levering.");}}
    }catch(e){setError(e instanceof Error?e.message:"Verwerken mislukt.");if(action==="send-now"){setReview(null);setChecked(false);try{const response=await fetch(`/api/business-invoices?${query}`,{cache:"no-store"});if(response.ok){const data=await response.json();setContext(data);setDraft(data.draft);}else{setContext(null);}}catch{/* Reopen to read authoritative status before retrying. */setContext(null);}}}finally{sending.current=false;setBusy(false);}
  }
  async function enableLogistics(enabled: boolean) {
    if(!context||sending.current)return;
    sending.current=true;setBusy(true);setError("");setNotice("");
    try {
      const response=await fetch("/api/business-invoices",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"logistics",id:orderId,sourceHash:context.sourceHash,enabled})});
      const data=await response.json();if(!response.ok)throw Error(data.message||"Opslaan mislukt.");
      setContext(data); // Keep the user's unsaved invoice draft and review intact.
      setNotice(enabled?"Facturatie via de app aangezet.":"Facturatie via de app uitgezet.");
    }catch(e){setError(e instanceof Error?e.message:"Opslaan mislukt.");}
    finally{sending.current=false;setBusy(false);}
  }
  const locked=Boolean(context?.snapshot), disabled=busy||locked||Boolean(context?.reason)||Boolean(review);
  const manualReady=context?.manualAvailable===true&&!context.reason&&(!locked||!context.changed&&context.mode==="manual"&&["issued","failed"].includes(context.state));
  const previewAction=context?.manualAvailable?"review-now":"preview";
  const invoice=review?.snapshot;
  const net=draft?.rows.reduce((sum,row)=>sum+Math.sign(Number(row.unit.replace(",",".")))*Math.round(Math.abs(Math.round(Number(row.unit.replace(",","."))*10000)*row.quantity/100)),0)||0;
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="invoice-title" onCancel={e=>{e.preventDefault();if(!busy)onClose();}}>
    <header><div><h2 id="invoice-title">Factuur</h2></div><button type="button" className={styles.close} disabled={busy} onClick={onClose} aria-label="Factuur sluiten" autoFocus>×</button></header>
    <div className={styles.body}>
      {error&&<p role="alert" className={styles.warning}>{error}</p>}{notice&&<p role="status" className={styles.success}>{notice}</p>}
      {!context||!draft?<p>{error?"Sluit dit venster en probeer het opnieuw.":"Factuurgegevens ophalen…"}</p>:<>
        {part && <button className={styles.quiet} disabled={busy} onClick={()=>openPart(null)}>← Beide deelfacturen</button>}
        <h3>{context.customer}{part ? ` · deel ${part}` : ""}</h3><p className={styles.status}>{context.mode==="print"?"Factuur om mee te geven · geen e-mail":labels[context.state]}{context.number&&` · ${context.number}`}</p>
        {context.parts ? <section><h3>Deelfacturen</h3>
          {context.parts.map(item=><p key={item.part}><button className={styles.quiet} onClick={()=>openPart(item.part)}>
            {item.reference} · {invoiceEuro(item.net)} excl. btw · {item.number || "Concept"}{item.state==="sent" ? " · Verstuurd" : ""}</button></p>)}
          {context.parts.every(item=>item.state==="draft") && <button disabled={busy} onClick={()=>void undoSplit()}>Verdeling opheffen</button>}
        </section> : splitting ? <InvoiceSplit context={context} draft={draft} onSaved={applyContext} onBack={()=>setSplitting(false)}/> : <>
        {context.mode!=="print" && !part && <label className={styles.check}><input type="checkbox" checked={Boolean(context.logisticsEnabled)} disabled={busy||locked||context.state==="scheduled"||Boolean(context.reason)||Boolean(review)} onChange={e=>void enableLogistics(e.target.checked)}/> Facturatie via app</label>}
        {context.snapshot?.corrected&&<p className={styles.success}>Gecorrigeerd op {invoiceDate(context.snapshot.correctionDate || "")}. De huidige factuur vervangt de oorspronkelijke versie. <a href={`/api/business-invoices?${query}&download=1&original=1`} target="_blank" rel="noreferrer">Oorspronkelijke versie bekijken</a></p>}
        {context.sentAt&&<p>Verstuurd op {new Intl.DateTimeFormat("nl-NL",{dateStyle:"long",timeStyle:"short",timeZone:"Europe/Amsterdam"}).format(new Date(context.sentAt))}.</p>}
        {context.reason&&<p className={styles.warning}>{context.reason}</p>}{context.changed&&<p className={styles.warning}>{locked?"De bestelling is gewijzigd nadat de factuur is vastgesteld. Laat de administratie een correctie of creditnota maken.":"De bestelling is gewijzigd. Controleer de regels opnieuw voordat je verzending aanzet."}</p>}{context.error&&<p className={styles.warning}>{context.error}</p>}
        {invoice&&review?<section className={styles.review} aria-labelledby="invoice-review-title">
          <h3 id="invoice-review-title" tabIndex={-1} ref={reviewHeading}>Controleer vóór verzending</h3>
          <p>{invoice.number!=="CONCEPT"&&<>Factuurnummer <strong>{invoice.number}</strong>. </>}Controleer de ontvanger en het bedrag.</p>
          <dl className={styles.reviewGrid}>
            <div><dt>Factuur aan</dt><dd>{invoice.billing.name}<br/>{invoice.billing.email}</dd></div>
            <div><dt>Kopie naar</dt><dd>{invoice.accountingEmail}{invoice.billing.cc&&<><br/>{invoice.billing.cc}</>}</dd></div>
            <div><dt>Factuuradres</dt><dd className={styles.pre}>{invoice.billing.address}</dd></div>
            <div><dt>Levering</dt><dd>{invoiceDate(invoice.deliveryDate)}{invoice.deliveryDateEnd&&invoice.deliveryDateEnd!==invoice.deliveryDate&&` t/m ${invoiceDate(invoice.deliveryDateEnd)}`}<br/>{invoice.deliveryMethod}<br/>{invoice.deliveryAddress}</dd></div>
            <div><dt>PO / referentie</dt><dd>{invoice.billing.reference||"Geen"}</dd></div>
            <div><dt>Betaal uiterlijk</dt><dd>{invoiceDate(invoice.dueDate)} · 14 werkdagen</dd></div>
          </dl>
          <div className={styles.tableWrap}><table><thead><tr><th>Omschrijving</th><th>Aantal</th><th>Stuksprijs excl.</th><th>Totaal excl.</th></tr></thead><tbody>{invoice.billing.rows.map((row,i)=><tr key={i}><td>{row.description}</td><td>{row.quantity}</td><td>{new Intl.NumberFormat("nl-NL",{style:"currency",currency:"EUR",maximumFractionDigits:4}).format(row.unit/10000)}</td><td>{invoiceEuro(row.net)}</td></tr>)}</tbody></table></div>
          <div className={styles.reviewTotals}><span>Excl. btw <strong>{invoiceEuro(invoice.billing.net)}</strong></span><span>Btw <strong>{invoiceEuro(invoice.billing.tax)}</strong></span><span>Totaal te betalen <strong>{invoiceEuro(invoice.billing.gross)}</strong></span></div>
          <div className={styles.actions}><button disabled={busy} onClick={()=>void act("review-now",true)}>Bekijk factuur-PDF</button></div>
          <details><summary>Bekijk de mail aan de klant</summary><iframe title="Definitieve factuurmail controleren" sandbox="" srcDoc={review.html} className={styles.mail}/></details>
          <label className={styles.check}><input type="checkbox" disabled={busy} checked={notInvoiced} onChange={e=>setNotInvoiced(e.target.checked)}/> Deze bestelling is nog niet via Bake-it of elders gefactureerd.</label>
          <div className={styles.actions}><button disabled={busy} onClick={()=>{setReview(null);setNotInvoiced(false);}}>Terug naar aanpassen</button><button className={styles.primary} disabled={busy||!notInvoiced} onClick={()=>void act("send-now")}>{busy?"Factuur wordt verstuurd…":"Bevestigen en factuur versturen"}</button></div>
        </section>:<>
        {((context.invoiceInfo && context.invoiceInfo !== draft.address) || context.priceAgreement) && <details><summary>Factuurafspraken</summary>{context.invoiceInfo && context.invoiceInfo !== draft.address && <p className={styles.pre}>{context.invoiceInfo}</p>}{context.priceAgreement && <p className={styles.pre}>{context.priceAgreement}</p>}</details>}
        <fieldset disabled={disabled || Boolean(part)}><div className={styles.grid}>
          <label>Bedrijfsnaam<input value={draft.name} onChange={e=>update({...draft,name:e.target.value})}/></label>
          <label>Factuurmailadres<input type="email" value={draft.email} onChange={e=>update({...draft,email:e.target.value})}/></label>
          <label>Factuuradres<textarea rows={3} value={draft.address} onChange={e=>update({...draft,address:e.target.value})}/></label>
          <label>Kopie aan contactpersoon (optioneel)<input type="email" value={draft.cc} onChange={e=>update({...draft,cc:e.target.value})}/></label>
          <label>Inkoopnummer of referentie<input value={draft.reference} onChange={e=>update({...draft,reference:e.target.value})}/></label>
          <label className={styles.check}><input type="checkbox" checked={draft.referenceRequired} onChange={e=>update({...draft,referenceRequired:e.target.checked})}/> Inkoopnummer verplicht</label>
        </div><div className={styles.tableWrap}><table><thead><tr><th>Omschrijving</th><th>Aantal</th><th>Prijs excl. btw</th><th>Btw</th><th/></tr></thead><tbody>{draft.rows.map((row,i)=><tr key={i}>
          <td><textarea aria-label={`Omschrijving regel ${i+1}`} rows={2} value={row.description} onChange={e=>update({...draft,rows:draft.rows.map((r,j)=>i===j?{...r,description:e.target.value}:r)})}/></td>
          <td><input aria-label={`Aantal regel ${i+1}`} type="number" min="1" step="1" value={row.quantity} onChange={e=>update({...draft,rows:draft.rows.map((r,j)=>i===j?{...r,quantity:Number(e.target.value)}:r)})}/></td>
          <td><input aria-label={`Stuksprijs regel ${i+1}`} inputMode="decimal" value={row.unit} onChange={e=>update({...draft,rows:draft.rows.map((r,j)=>i===j?{...r,unit:e.target.value}:r)})}/></td>
          <td><select aria-label={`Btw regel ${i+1}`} value={row.vat} onChange={e=>update({...draft,rows:draft.rows.map((r,j)=>i===j?{...r,vat:Number(e.target.value)}:r)})}><option value={9}>9%</option><option value={21}>21%</option><option value={0}>Meervoudige cadeaubon · btw bij besteding</option></select></td>
          <td><button type="button" aria-label={`Verwijder regel ${i+1}`} onClick={()=>update({...draft,rows:draft.rows.filter((_,j)=>i!==j)})}>×</button></td>
        </tr>)}</tbody></table></div>
        <button type="button" className={styles.quiet} onClick={()=>update({...draft,rows:[...draft.rows,{description:"",quantity:1,unit:"",vat:9}]})}>+ Regel toevoegen</button>
        <p className={styles.total}>Regels excl. btw <strong>{invoiceEuro(net)}</strong> · afgesproken <strong>{context.agreedNet===null?"nog invullen":invoiceEuro(context.agreedNet)}</strong></p>
        </fieldset>
        <label className={styles.check}><input type="checkbox" disabled={disabled} checked={checked} onChange={e=>setChecked(e.target.checked)}/> Factuurgegevens en bedragen gecontroleerd.</label>
        <div className={styles.actions}>{!locked?<><button disabled={disabled} onClick={()=>void act(previewAction,true)}>Bekijk concept-PDF</button><button disabled={disabled} onClick={()=>void act(previewAction)}>Bekijk factuurmail</button></>:(context.state==="sent"||context.mode==="print")?<a href={`/api/business-invoices?${query}&download=1${context.mode==="print"?"&print=1":""}`} target="_blank" rel="noreferrer">Factuur-PDF openen</a>:null}
        {manualReady&&<button className={styles.primary} disabled={busy||(!locked&&!checked)} onClick={()=>{if(locked)setChecked(true);void act("review-now",false,true);}}>Naar verzendcontrole</button>}</div>
        {!part&&!locked&&!context.reason&&["draft","paused"].includes(context.state)&&context.mode!=="print"&&<button type="button" className={styles.quiet} disabled={disabled} onClick={()=>setSplitting(true)}>Verdelen over twee facturen</button>}
        {!part&&!locked&&!context.scheduleReason&&!context.reason&&<details><summary>Automatisch één dag vóór levering</summary><p>Versturen op <strong>{invoiceDate(context.sendDate)}</strong>, nadat je de factuurgegevens hebt gecontroleerd.</p><div className={styles.actions}><button disabled={disabled||!checked} onClick={()=>void act("schedule")}>Automatisch versturen aanzetten</button>{context.state==="scheduled"&&<button disabled={busy} onClick={()=>void act("pause")}>Uitzetten</button>}</div></details>}
        {mail&&<iframe title="Voorbeeld factuurmail" sandbox="" srcDoc={mail} className={styles.mail}/>}
        </>}
        </>}
      </>}
    </div>
  </dialog>;
}
