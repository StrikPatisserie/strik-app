"use client";
import { useEffect, useRef, useState } from "react";
import { InvoiceContext, InvoiceDraft, InvoiceReview, invoiceEuro } from "./invoices";
import s from "./OrderPrint.module.css";

export default function PrintInvoice({ orderId, busy, setBusy }: { orderId: string; busy: boolean; setBusy: (value: boolean) => void }) {
  const [context, setContext] = useState<InvoiceContext | null>(null);
  const [draft, setDraft] = useState<InvoiceDraft | null>(null);
  const [review, setReview] = useState<InvoiceReview | null>(null);
  const [checked, setChecked] = useState(false), [error, setError] = useState("");
  const [download, setDownload] = useState<{ url: string; name: string } | null>(null);
  const running = useRef(false);
  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/business-invoices?id=${encodeURIComponent(orderId)}&print=1`, { cache: "no-store", signal: abort.signal });
        const data = await response.json();
        if (!response.ok) throw Error(data.message);
        if (!abort.signal.aborted) { setContext(data); setDraft(data.draft); }
      } catch (e) { if (!abort.signal.aborted) setError(e instanceof Error ? e.message : "Laden mislukt."); }
    })();
    return () => abort.abort();
  }, [orderId]);
  useEffect(() => () => { if (download) URL.revokeObjectURL(download.url); }, [download]);
  function update(next: InvoiceDraft) { setDraft(next); setReview(null); setChecked(false); setError(""); }
  async function act(print: boolean) {
    if (!context || !draft || running.current) return;
    running.current = true; setBusy(true); setError("");
    try {
      const response = await fetch("/api/business-invoices", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: print ? "print" : "review-print", id: orderId, sourceHash: context.sourceHash, draft, reviewToken: review?.reviewToken, confirmed: checked, notPreviouslyInvoiced: checked }) });
      if (!response.ok) { const data = await response.json(); throw Error(data.message || "Bon maken mislukt."); }
      if (!print) { setReview(await response.json()); return; }
      const name = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || "btw-bon.pdf";
      const url = URL.createObjectURL(await response.blob());
      setDownload({ url, name });
      const link = document.createElement("a"); link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove();
    } catch (e) { setError(e instanceof Error ? e.message : "Bon maken mislukt."); }
    finally { running.current = false; setBusy(false); }
  }
  const snapshot = review?.snapshot || (context?.mode === "print" ? context.snapshot : null);
  return <section className={s.invoice} aria-label="Btw-bon om mee te geven">
    <p className={s.hint}>A4 met btw-specificatie · alleen downloaden, geen e-mail.</p>
    {error && <p role="alert" className={s.error}>{error}</p>}
    {!context || !draft ? <p className={s.hint}>{error ? "Sluit dit venster en probeer opnieuw." : "Factuurgegevens ophalen…"}</p> : context.reason ? <p className={s.error}>{context.reason}</p> : download ? <>
      <p role="status" className={s.hint}>De bon is opgeslagen en wordt gedownload. Er is geen e-mail verstuurd.</p>
      <footer><a href={download.url} download={download.name}>PDF opnieuw downloaden</a></footer>
    </> : <>
      <p className={s.payment}>{context.paid ? "Voldaan · nog te betalen € 0,00" : "Nog niet betaald · betalen in de winkel"}</p>
      {!snapshot && <fieldset disabled={busy} className={s.invoiceFields}>
        <label>Factuur op naam van<input value={draft.name} onChange={e => update({ ...draft, name: e.target.value })}/></label>
        <label>Factuuradres<textarea rows={2} placeholder="Straat, huisnummer, postcode en plaats" value={draft.address} onChange={e => update({ ...draft, address: e.target.value })}/></label>
        <label>Inkoopnummer / referentie (optioneel)<input value={draft.reference} onChange={e => update({ ...draft, reference: e.target.value })}/></label>
        <details><summary>Producten, prijzen en btw controleren</summary>
          {draft.rows.map((row, i) => <div key={i} className={s.invoiceRow}>
            <label className={s.description}>Product<input aria-label={`Product ${i + 1}`} value={row.description} onChange={e => update({ ...draft, rows: draft.rows.map((r, j) => i === j ? { ...r, description: e.target.value } : r) })}/></label>
            <label>Aantal<input aria-label={`Aantal ${i + 1}`} type="number" min="1" step="1" value={row.quantity} onChange={e => update({ ...draft, rows: draft.rows.map((r, j) => i === j ? { ...r, quantity: Number(e.target.value) } : r) })}/></label>
            <label>Prijs excl. btw<input aria-label={`Prijs ${i + 1}`} inputMode="decimal" value={row.unit} onChange={e => update({ ...draft, rows: draft.rows.map((r, j) => i === j ? { ...r, unit: e.target.value } : r) })}/></label>
            <label>Btw<select aria-label={`Btw ${i + 1}`} value={row.vat} onChange={e => update({ ...draft, rows: draft.rows.map((r, j) => i === j ? { ...r, vat: Number(e.target.value) } : r) })}><option value={9}>9%</option><option value={21}>21%</option><option value={0}>Btw bij besteding</option></select></label>
            <button type="button" className={s.icon} aria-label={`Verwijder product ${i + 1}`} onClick={() => update({ ...draft, rows: draft.rows.filter((_, j) => i !== j) })}>×</button>
          </div>)}
          <button type="button" className={s.addRow} onClick={() => update({ ...draft, rows: [...draft.rows, { description: "", quantity: 1, unit: "", vat: 9 }] })}>+ Regel</button>
        </details>
      </fieldset>}
      {snapshot && <>
        <div className={s.receiptSummary}><strong>{snapshot.billing.name}</strong><span className={s.address}>{snapshot.billing.address}</span>
          {snapshot.billing.reference && <span>Referentie: {snapshot.billing.reference}</span>}
          {snapshot.number !== "CONCEPT" && <strong>{snapshot.number}</strong>}
          <ul>{snapshot.billing.rows.map((row, i) => <li key={i}><span>{row.quantity}× {row.description}</span><span>{invoiceEuro(row.net)} excl.</span></li>)}</ul>
          <div className={s.receiptTotals}><span>Excl. btw <strong>{invoiceEuro(snapshot.billing.net)}</strong></span>{snapshot.billing.taxes.map(tax => <span key={tax.rate}>Btw {tax.rate}% <strong>{invoiceEuro(tax.amount)}</strong></span>)}<span>Totaal <strong>{invoiceEuro(snapshot.billing.gross)}</strong></span></div>
        </div>
        {!context.snapshot && <label className={s.check}><input type="checkbox" checked={checked} disabled={busy} onChange={e => setChecked(e.target.checked)}/> Gegevens en btw kloppen; er is nog geen factuur via Bake-it of elders gemaakt.</label>}
      </>}
      <footer>
        {review && !context.snapshot && <button type="button" disabled={busy} onClick={() => { setReview(null); setChecked(false); }}>Aanpassen</button>}
        <button type="button" disabled={busy || Boolean(snapshot && !context.snapshot && !checked)} onClick={() => void act(Boolean(snapshot))}>{busy ? "Even geduld…" : snapshot ? "PDF downloaden" : "Controleer bon"}</button>
      </footer>
    </>}
  </section>;
}
