"use client";

import { useEffect, useRef, useState } from "react";
import { b2bPaymentLabel, b2bPaymentHint } from "./handling";
import styles from "./B2BEntryHelp.module.css";

type Entry = {
  id: string; customerName: string; delivery: string;
  rows: { article: string; description: string; quantity: number; unit: number | null; total: number | null; subtext?: boolean }[];
  subtotal: number | null; total: number | null; difference: number | null;
  notes: string; priceAgreement: string; invoiceInfo: string; importantNotes: string;
  paidInStore: boolean; fromWebshop?: boolean; paymentMethod?: "invoice" | "store"; warnings: string[];
};

const euro = (cents: number | null) => cents === null ? "Nog invullen" : new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);

export default function B2BEntryHelp({ orderId, onClose }: { orderId: string; onClose: () => void }) {
  const [entry, setEntry] = useState<Entry | null>(null);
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
        const response = await fetch(`/api/sinterklaas-b2b-orders?entryId=${encodeURIComponent(orderId)}`, { cache: "no-store", signal: abort.signal });
        const data = await response.json();
        if (!response.ok || data.entry?.id !== orderId || !Array.isArray(data.entry?.rows)) throw new Error(data.message || "Het invoerhulpje kon niet worden geladen.");
        if (!abort.signal.aborted) setEntry(data.entry);
      } catch (reason) {
        if (!abort.signal.aborted) setError(reason instanceof Error ? reason.message : "Laden is mislukt.");
      }
    }
    void load();
    return () => abort.abort();
  }, [orderId, reload]);

  return <dialog ref={dialog} className={styles.dialog} aria-labelledby="b2b-entry-title" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className={styles.header}>
      <div><p>Bake-it</p><h2 id="b2b-entry-title">Invoerhulpje</h2></div>
      <button type="button" className={styles.close} onClick={onClose} aria-label="Invoerhulpje sluiten" autoFocus>×</button>
    </header>
    <div className={styles.body}>
      {error ? <div role="alert" className={styles.warning}>{error}<button type="button" onClick={() => { setError(""); setReload(n => n + 1); }}>Opnieuw proberen</button></div> : !entry ? <p role="status">Opgeslagen prijzen ophalen…</p> : <>
        <div className={styles.customer}><h3>{entry.customerName}</h3><p>{entry.delivery}</p></div>
        <p className={styles.hint}>{entry.fromWebshop ? <strong>Komt via webshop · niet opnieuw invoeren in Bake-it. De bedragen hieronder zijn alleen ter controle.</strong> : <>Voer de stuksprijzen hieronder in. Alle bedragen zijn <strong>exclusief btw</strong>. Logo zit in de productprijs; cadeaupapier is een subtekst.</>}</p>
        {entry.warnings.length > 0 && <div className={styles.warning} role="status"><strong>Even controleren</strong><ul>{entry.warnings.map(warning => <li key={warning}>{warning}</li>)}</ul></div>}
        <div className={styles.tableWrap}>
          <table><caption className={styles.srOnly}>Artikelen en prijzen voor invoer in Bake-it</caption><thead><tr><th>Art.nr.</th><th>Product / subtekst</th><th>Aantal</th><th>Invoeren p.st.<small>excl. btw</small></th><th>Regelbedrag<small>excl. btw</small></th></tr></thead>
            <tbody>{entry.rows.map((row, i) => <tr key={i} className={row.subtext ? styles.subtext : undefined}><td>{row.subtext ? "Subtekst" : row.article || "Nog invullen"}</td><td>{row.description}</td><td>{row.quantity}×</td><td><strong>{euro(row.unit)}</strong></td><td>{euro(row.total)}</td></tr>)}</tbody>
          </table>
        </div>
        {!entry.rows.length && <p>Er zijn nog geen afzonderlijke artikelprijzen vastgelegd. Bekijk de orderafspraken hieronder.</p>}
        <div className={styles.totals}>
          <p><span>Som van de regels excl. btw</span><strong>{euro(entry.subtotal)}</strong></p>
          {entry.difference !== null && entry.difference !== 0 && <p className={styles.difference}><span>Verschil met prijsafspraak</span><strong>{euro(entry.difference)}</strong></p>}
          <p className={styles.grandTotal}><span>Afgesproken totaalbonwaarde<small>exclusief btw</small></span><strong>{euro(entry.total)}</strong></p>
        </div>
        {entry.priceAgreement && <section className={styles.agreement}><h4>Prijsafspraak / factuurkorting</h4><p>{entry.priceAgreement}</p></section>}
        <p className={styles.payment}>{b2bPaymentLabel(entry)} · {b2bPaymentHint(entry)}</p>
        {(entry.invoiceInfo || entry.importantNotes || entry.notes) && <details className={styles.details}><summary>Factuurgegevens en orderafspraken</summary>{entry.invoiceInfo && <section><h4>Factuurgegevens</h4><p>{entry.invoiceInfo}</p></section>}{entry.importantNotes && <section><h4>Belangrijk</h4><p>{entry.importantNotes}</p></section>}{entry.notes && <section><h4>Orderafspraken</h4><p>{entry.notes}</p></section>}</details>}
      </>}
    </div>
    <footer className={styles.footer}><span>Controlehulp · de bestelling wordt niet gewijzigd</span><button type="button" onClick={onClose}>Sluiten</button></footer>
  </dialog>;
}
