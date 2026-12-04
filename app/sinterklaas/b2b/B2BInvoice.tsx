"use client";
import { useEffect, useRef, useState } from "react";
import { InvoiceContext, InvoiceDraft, invoiceDate, invoiceEuro } from "./invoices";
import styles from "./B2BInvoice.module.css";
const labels: Record<InvoiceContext["state"], string> = { draft:"Nog controleren", paused:"Automatische factuur uit", scheduled:"Klaar voor automatische verzending", issued:"Factuur vastgesteld", sending:"Verzending controleren", failed:"Verzending niet gelukt", sent:"Factuur verstuurd" };
export default function B2BInvoice({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const dialog=useRef<HTMLDialogElement>(null), [context,setContext]=useState<InvoiceContext|null>(null), [draft,setDraft]=useState<InvoiceDraft|null>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[checked,setChecked]=useState(false),[mail,setMail]=useState("");
  useEffect(()=>{const previous=document.activeElement; const node=dialog.current; node?.showModal(); return()=>{node?.close();if(previous instanceof HTMLElement) previous.focus();};},[]);
  useEffect(()=>{const abort=new AbortController(); void (async()=>{try{const response=await fetch(`/api/business-invoices?id=${encodeURIComponent(orderId)}`,{cache:"no-store",signal:abort.signal});const data=await response.json();if(!response.ok)throw Error(data.message);if(!abort.signal.aborted){setContext(data);setDraft(data.draft);}}catch(e){if(!abort.signal.aborted)setError(e instanceof Error?e.message:"Laden mislukt.");}})();return()=>abort.abort();},[orderId]);
  function update(next: InvoiceDraft) { setDraft(next); setChecked(false); setMail(""); setNotice(""); }
  async function act(action: "preview"|"schedule"|"pause", pdf=false) {
    if(!context||!draft)return; setBusy(true);setError("");setNotice("");
    try {const response=await fetch("/api/business-invoices",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,id:orderId,sourceHash:context.sourceHash,draft,pdf})});
      if(!response.ok){const data=await response.json();throw Error(data.message||"Verwerken mislukt.");}
      if(pdf){const url=URL.createObjectURL(await response.blob());const a=document.createElement("a");a.href=url;a.download="concept-factuur.pdf";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);}
      else {const data=await response.json();if(action==="preview")setMail(data.html);else{setContext(data);setDraft(data.draft);setNotice(action==="pause"?"Automatische verzending uitgezet.":"Factuur gecontroleerd. De app verstuurt deze één dag voor levering.");}}
    }catch(e){setError(e instanceof Error?e.message:"Verwerken mislukt.");}finally{setBusy(false);}
  }
  const locked=Boolean(context?.snapshot), disabled=busy||locked||Boolean(context?.reason);
  const net=draft?.rows.reduce((sum,row)=>sum+Math.sign(Number(row.unit.replace(",",".")))*Math.round(Math.abs(Math.round(Number(row.unit.replace(",","."))*10000)*row.quantity/100)),0)||0;
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="invoice-title" onCancel={e=>{e.preventDefault();onClose();}}>
    <header><div><p>B2B · vanaf 2027</p><h2 id="invoice-title">Factuur</h2></div><button type="button" className={styles.close} onClick={onClose} aria-label="Factuur sluiten" autoFocus>×</button></header>
    <div className={styles.body}>
      {error&&<p role="alert" className={styles.warning}>{error}</p>}{notice&&<p role="status" className={styles.success}>{notice}</p>}
      {!context||!draft?<p>{error?"Sluit dit venster en probeer het opnieuw.":"Factuurgegevens ophalen…"}</p>:<>
        <h3>{context.customer}</h3><p className={styles.status}>{labels[context.state]}{context.number&&` · ${context.number}`}</p>
        <p>Verzending op <strong>{invoiceDate(context.sendDate)}</strong>, één dag voor levering. Betaaltermijn: <strong>14 werkdagen</strong>. Kopie naar facturen@strik-banket.nl.</p>
        {context.reason&&<p className={styles.warning}>{context.reason}</p>}{context.changed&&<p className={styles.warning}>{locked?"De bestelling is gewijzigd nadat de factuur is vastgesteld. Laat de administratie een correctie of creditnota maken.":"De bestelling is gewijzigd. Controleer de regels opnieuw voordat je verzending aanzet."}</p>}{context.error&&<p className={styles.warning}>{context.error}</p>}
        <details><summary>Opgeslagen factuurgegevens en prijsafspraak</summary><p className={styles.pre}>{context.invoiceInfo||"Geen aanvullende factuurgegevens."}</p><p className={styles.pre}>{context.priceAgreement}</p></details>
        <fieldset disabled={disabled}><div className={styles.grid}>
          <label>Bedrijfsnaam<input value={draft.name} onChange={e=>update({...draft,name:e.target.value})}/></label>
          <label>Factuurmailadres<input type="email" value={draft.email} onChange={e=>update({...draft,email:e.target.value})}/></label>
          <label>Volledig factuuradres<textarea rows={3} value={draft.address} onChange={e=>update({...draft,address:e.target.value})}/></label>
          <label>Kopie aan contactpersoon (optioneel)<input type="email" value={draft.cc} onChange={e=>update({...draft,cc:e.target.value})}/></label>
          <label>PO / inkoopnummer / referentie<input value={draft.reference} onChange={e=>update({...draft,reference:e.target.value})}/></label>
          <label className={styles.check}><input type="checkbox" checked={draft.referenceRequired} onChange={e=>update({...draft,referenceRequired:e.target.checked})}/> PO / inkoopnummer verplicht</label>
        </div><div className={styles.tableWrap}><table><thead><tr><th>Omschrijving</th><th>Aantal</th><th>Prijs excl. btw</th><th>Btw</th><th/></tr></thead><tbody>{draft.rows.map((row,i)=><tr key={i}>
          <td><textarea aria-label={`Omschrijving regel ${i+1}`} rows={2} value={row.description} onChange={e=>update({...draft,rows:draft.rows.map((r,j)=>i===j?{...r,description:e.target.value}:r)})}/></td>
          <td><input aria-label={`Aantal regel ${i+1}`} type="number" min="1" step="1" value={row.quantity} onChange={e=>update({...draft,rows:draft.rows.map((r,j)=>i===j?{...r,quantity:Number(e.target.value)}:r)})}/></td>
          <td><input aria-label={`Stuksprijs regel ${i+1}`} inputMode="decimal" value={row.unit} onChange={e=>update({...draft,rows:draft.rows.map((r,j)=>i===j?{...r,unit:e.target.value}:r)})}/></td>
          <td><select aria-label={`Btw regel ${i+1}`} value={row.vat} onChange={e=>update({...draft,rows:draft.rows.map((r,j)=>i===j?{...r,vat:Number(e.target.value)}:r)})}><option value={9}>9%</option><option value={21}>21%</option></select></td>
          <td><button type="button" aria-label={`Verwijder regel ${i+1}`} onClick={()=>update({...draft,rows:draft.rows.filter((_,j)=>i!==j)})}>×</button></td>
        </tr>)}</tbody></table></div>
        <button type="button" className={styles.quiet} onClick={()=>update({...draft,rows:[...draft.rows,{description:"",quantity:1,unit:"",vat:9}]})}>+ Regel toevoegen</button>
        <p className={styles.total}>Regels excl. btw <strong>{invoiceEuro(net)}</strong> · afgesproken <strong>{context.agreedNet===null?"nog invullen":invoiceEuro(context.agreedNet)}</strong></p>
        <p className={styles.small}>Neem ook logo, verpakking, korting en bezorgkosten mee. De factuur moet precies aansluiten op de prijsafspraak.</p>
        <label className={styles.check}><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/> Factuuradres, PO, prijzen, korting, btw en levering gecontroleerd.</label>
        </fieldset>
        <div className={styles.actions}>{!locked?<><button disabled={disabled} onClick={()=>void act("preview",true)}>Bekijk concept-PDF</button><button disabled={disabled} onClick={()=>void act("preview")}>Bekijk factuurmail</button><button className={styles.primary} disabled={disabled||!checked} onClick={()=>void act("schedule")}>Automatisch versturen aanzetten</button>{context.state==="scheduled"&&<button disabled={busy} onClick={()=>void act("pause")}>Uitzetten</button>}</>:<a href={`/api/business-invoices?id=${encodeURIComponent(orderId)}&download=1`} target="_blank" rel="noreferrer">Factuur-PDF openen</a>}</div>
        {mail&&<iframe title="Voorbeeld factuurmail" sandbox="" srcDoc={mail} className={styles.mail}/>}
        <p className={styles.small}>Bake-it: alleen invoeren als B2B productiebestelling voor productie en Qlikview. Geen tweede factuur maken.</p>
      </>}
    </div>
  </dialog>;
}
