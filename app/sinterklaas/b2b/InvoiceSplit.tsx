"use client";
import { useState } from "react";
import { InvoiceContext, InvoiceDraft, invoiceEuro } from "./invoices";
import styles from "./B2BInvoice.module.css";

type Props = {
  context: InvoiceContext;
  draft: InvoiceDraft;
  onSaved: (context: InvoiceContext) => void;
  onBack: () => void;
};
export default function InvoiceSplit({ context, draft, onSaved, onBack }: Props) {
  const [references, setReferences] = useState(["", ""]);
  const [first, setFirst] = useState(draft.rows.map(() => 0));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      const response = await fetch("/api/business-invoices", {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({action: "create-split", id: context.orderId, sourceHash: context.sourceHash,
          draft, references, allocation: first}),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.message || "Verdeling opslaan mislukt.");
      onSaved(result);
    } catch (e) { setError(e instanceof Error ? e.message : "Opslaan mislukt."); }
    finally { setBusy(false); }
  }
  return <section><h3>Factuur verdelen</h3>
    <p>{draft.name} · {draft.email}{draft.cc && <> · cc {draft.cc}</>}</p>
    <fieldset disabled={busy}><div className={styles.grid}>{references.map((value, i) =>
      <label key={i}>Inkoopnummer deel {i+1}<input value={value} onChange={e =>
        setReferences(references.map((v,j) => i===j ? e.target.value : v))}/></label>
    )}</div>
    <div className={styles.tableWrap}><table><thead><tr><th>Omschrijving</th><th>Deel 1</th><th>Deel 2</th></tr></thead>
    <tbody>{draft.rows.map((row,i) => <tr key={i}><td>{row.description}</td><td>
      <input type="number" aria-label={`Aantal deel 1 regel ${i+1}`} min="0" max={row.quantity} step="1" value={first[i]}
        onChange={e=>setFirst(first.map((v,j)=> j===i ? Number(e.target.value) : v))}/></td>
      <td>{row.quantity-first[i]}</td></tr>)}</tbody></table></div>
    <p>Totaal excl. btw <strong>{invoiceEuro(context.agreedNet ?? 0)}</strong></p>
    {error && <p role="alert" className={styles.warning}>{error}</p>}
    <div className={styles.actions}><button type="button" onClick={onBack}>Terug</button>
    <button type="button" className={styles.primary} onClick={()=>void save()}>Verdeling opslaan</button></div>
    </fieldset></section>;
}
