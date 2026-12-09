"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import PrintInvoice from "./PrintInvoice";
import OperationalDialog from "../../productie/OperationalDialog";
import { createOrderPrint, type OrderPrintData, type OrderPrintOptions } from "./orderPrint";
import s from "./OrderPrint.module.css";

export default function OrderPrintMenu({ data, invoiceOrderId }: { data: OrderPrintData; invoiceOrderId?: string }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className={s.icon} title="Verdeelvel, etiket of btw-bon als PDF" aria-haspopup="dialog" aria-label={`PDF bestelling ${data.customer}`} onClick={() => setOpen(true)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 3h8l10 10a2 2 0 0 1 0 2.8l-5.2 5.2a2 2 0 0 1-2.8 0L3 11V3Z"/>
        <circle cx="7.5" cy="7.5" r="1"/>
      </svg>
    </button>
    {open && createPortal(<PrintDialog data={data} invoiceOrderId={invoiceOrderId} onClose={() => setOpen(false)}/>, document.body)}
  </>;
}
function PrintDialog({ data, invoiceOrderId, onClose }: { data: OrderPrintData; invoiceOrderId?: string; onClose: () => void }) {
  const [format, setFormat] = useState<OrderPrintOptions["format"] | "invoice">("a4");
  const [copies, setCopies] = useState("1");
  const [products, setProducts] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  function changed() { setUrl(""); setError(""); }
  async function download() {
    if (format === "invoice") return;
    setBusy(true); setError("");
    try {
      const blob = await createOrderPrint(data, { format, copies: Number(copies), products });
      const downloadUrl = URL.createObjectURL(blob);
      setUrl(downloadUrl);
      // Download the file directly; embedded PDF viewers cannot always be printed.
      const link = document.createElement("a");
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) { setError(error instanceof Error ? error.message : "Printvel maken is mislukt."); }
    finally { setBusy(false); }
  }
  const filename = `${data.customer.replace(/[^\p{L}\p{N} -]/gu, "").slice(0, 80)}-${format}.pdf`;
  return <OperationalDialog className={s.dialog} labelledBy="order-print-title" busy={busy} onClose={onClose} closeOnBackdrop>
    <header><h2 id="order-print-title">{data.customer}</h2><button type="button" className={s.icon} disabled={busy} aria-label="PDF-venster sluiten" onClick={onClose}>×</button></header>
    <div className={`${s.form} ${format === "invoice" ? s.printForm : ""}`}>
      <label>Afdruk<select value={format} disabled={busy} onChange={event => { changed(); setFormat(event.target.value as OrderPrintOptions["format"] | "invoice"); }}><option value="a4">A4-verdeelvel</option><option value="zebra">Zebra-etiket · 76 × 51 mm</option>{invoiceOrderId && <option value="invoice">Btw-bon / factuur meegeven</option>}</select></label>
      {format !== "invoice" && <label>Exemplaren<input type="number" min="1" max="100" step="1" value={copies} disabled={busy} onChange={event => { changed(); setCopies(event.target.value); }}/></label>}
      {format === "zebra" && <label className={s.check}><input type="checkbox" checked={products} disabled={busy} onChange={event => { changed(); setProducts(event.target.checked); }}/>Productregels tonen</label>}
    </div>
    {format === "invoice" && invoiceOrderId ? <PrintInvoice orderId={invoiceOrderId} busy={busy} setBusy={setBusy}/> : <>
    <p className={s.hint}>{format === "zebra" ? "Papier 76 × 51 mm · werkelijke grootte / 100% · printer op 1 exemplaar." : "A4 · werkelijke grootte / 100% · printer op 1 exemplaar. Het PDF bevat alle gekozen exemplaren."}</p>
    {error && <p role="alert" className={s.error}>{error}</p>}
    <p className={s.hint}>Download de PDF en open het bestand om af te drukken.</p>
    <footer>{url ? <a href={url} download={filename}>PDF downloaden</a> : <button type="button" disabled={busy} onClick={() => void download()}>{busy ? "PDF voorbereiden…" : "PDF downloaden"}</button>}</footer>
    {url && <p role="status" className={s.hint}>De PDF staat klaar. Start de download niet vanzelf? Klik nogmaals op PDF downloaden.</p>}
    </>}
  </OperationalDialog>;
}
