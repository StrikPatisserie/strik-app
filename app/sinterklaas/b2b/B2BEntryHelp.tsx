"use client";

import { useEffect, useRef, useState } from "react";
import { b2bPaymentLabel, b2bPaymentHint } from "./handling";
import styles from "./B2BEntryHelp.module.css";

import { entryPrices, type Entry } from "./entryPrices";
import type { InvoiceContext, InvoiceSnapshot } from "./invoices";

const euro = (cents: number | null) => cents === null ? "Nog invullen" : new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);

export default function B2BEntryHelp({ orderId, invoiceViaApp, canInvoice, onClose }: { orderId: string; invoiceViaApp: boolean; canInvoice: boolean; onClose: () => void }) {
  const [entry, setEntry] = useState<Entry | null>(null);
  const [invoice, setInvoice] = useState<InvoiceSnapshot | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const previous = document.activeElement;
    const node = dialog.current;
    node?.showModal();
    return () => { node?.close(); if (previous instanceof HTMLElement) previous.focus(); };
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    async function load() {
      try {
        const options = { cache: "no-store" as const, signal: abort.signal };
        const id = encodeURIComponent(orderId);
        const [response, invoiceResponse] = await Promise.all([
          fetch(`/api/sinterklaas-b2b-orders?entryId=${id}`, options),
          invoiceViaApp && canInvoice ? fetch(`/api/business-invoices?id=${id}`, options) : null,
        ]);
        const data = await response.json();
        if (!response.ok || data.entry?.id !== orderId || !Array.isArray(data.entry?.rows)) throw new Error(data.message || "Het invoerhulpje kon niet worden geladen.");
        if (invoiceResponse) {
          if (!invoiceResponse.ok) throw new Error("De factuurbedragen konden niet worden opgehaald.");
          const context: InvoiceContext = await invoiceResponse.json();
          if (context.orderId !== orderId) throw new Error("De factuur hoort bij een andere bestelling.");
          if (!abort.signal.aborted) setInvoice(context.snapshot);
        }
        if (!abort.signal.aborted) setEntry(data.entry);
      } catch (reason) {
        if (!abort.signal.aborted) setError(reason instanceof Error ? reason.message : "Laden is mislukt.");
      }
    }
    void load();
    return () => abort.abort();
  }, [orderId, invoiceViaApp, canInvoice, reload]);

  const prices = entry && entryPrices(entry, invoice);
  const warnings = entry?.warnings.filter(warning => {
    if (invoiceViaApp && warning.startsWith("Artikelnummer nog invullen")) return false;
    return !prices?.fromInvoice || /geannuleerd|geen definitieve bestelling/.test(warning);
  }) ?? [];
  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="b2b-entry-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className={styles.header}>
      <div><p>{invoiceViaApp ? "Facturatie via app" : "Bake-it"}</p><h2 id="b2b-entry-title">Invoerhulpje</h2></div>
      <button type="button" className={styles.close} onClick={onClose} aria-label="Invoerhulpje sluiten" autoFocus>×</button>
    </header>
    <div className={styles.body}>
      {error ? <div role="alert" className={styles.warning}>{error}<button type="button" onClick={() => { setError(""); setReload(n => n + 1); }}>Opnieuw proberen</button></div> : !entry || !prices ? <p role="status">Opgeslagen prijzen ophalen…</p> : <>
        <div className={styles.customer}><h3>{entry.customerName}</h3><p>{entry.delivery}</p></div>
        <p className={styles.hint}>{invoiceViaApp ? (prices.fromInvoice ? "Deze bestelling loopt via de app. Je ziet de bedragen van de vastgestelde factuur." : "Deze bestelling loopt via de app. Je ziet de bedragen uit de bestelling.") : entry.fromWebshop ? "Deze bestelling komt via de webshop. Je kunt hier de prijzen controleren." : "Gebruik voor Bake-it de stuksprijs exclusief btw. De prijs inclusief btw staat ernaast."}</p>
        {warnings.length > 0 && <div className={styles.warning} role="status"><strong>Even controleren</strong><ul>{warnings.map(warning => <li key={warning}>{warning}</li>)}</ul></div>}
        <div className={styles.tableWrap}>
          <table><caption className={styles.srOnly}>Artikelen en prijzen van de bestelling</caption><thead><tr>{!invoiceViaApp && <th>Art.nr.</th>}<th>Product / subtekst</th><th>Aantal</th><th>Stuksprijs<small>excl. btw</small></th><th>Stuksprijs<small>incl. btw</small></th><th>Regelbedrag<small>excl. btw</small></th></tr></thead>
            <tbody>{prices.rows.map((row, i) => <tr key={i} className={row.subtext ? styles.subtext : undefined}>{!invoiceViaApp && <td>{row.subtext ? "Subtekst" : row.article || "Nog invullen"}</td>}<td>{row.description}</td><td>{row.quantity}×</td><td>{euro(row.unit)}</td><td><strong>{euro(row.unitIncl)}</strong><small>{row.rate}% btw</small></td><td>{euro(row.total)}</td></tr>)}</tbody>
          </table>
        </div>
        {!prices.rows.length && <p>Er zijn nog geen afzonderlijke artikelprijzen vastgelegd. Bekijk de orderafspraken hieronder.</p>}
        <div className={styles.totals}>
          {!prices.fromInvoice && entry.difference !== null && entry.difference !== 0 && <><p><span>Som van de regels excl. btw</span><strong>{euro(entry.subtotal)}</strong></p><p className={styles.difference}><span>Verschil met prijsafspraak excl. btw</span><strong>{euro(entry.difference)}</strong></p></>}
          <p><span>Totaal excl. btw</span><strong>{euro(prices.net)}</strong></p>
          <p className={styles.grandTotal}><span>Totaal incl. btw</span><strong>{euro(prices.gross)}</strong></p>
        </div>
        {entry.priceAgreement && <section className={styles.agreement}><h4>Prijsafspraak / factuurkorting</h4><p>{entry.priceAgreement}</p></section>}
        {!invoiceViaApp && <p className={styles.payment}>{b2bPaymentLabel(entry)} · {b2bPaymentHint(entry)}</p>}
        {(entry.invoiceInfo || entry.importantNotes || entry.notes) && <details className={styles.details}><summary>Factuurgegevens en orderafspraken</summary>{entry.invoiceInfo && <section><h4>Factuurgegevens</h4><p>{entry.invoiceInfo}</p></section>}{entry.importantNotes && <section><h4>Belangrijk</h4><p>{entry.importantNotes}</p></section>}{entry.notes && <section><h4>Orderafspraken</h4><p>{entry.notes}</p></section>}</details>}
      </>}
    </div>
    <footer className={styles.footer}><span>Controlehulp · de bestelling wordt niet gewijzigd</span><button type="button" onClick={onClose}>Sluiten</button></footer>
  </dialog>;
}
