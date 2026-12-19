"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import OperationalDialog from "../../productie/OperationalDialog";
import { fetchB2BOrders } from "../sinterklaasApi";
import type { SinterklaasB2BOrder } from "../types";
import { workOverviewEnd, workOverviewRangeValid, workOverviewToday, type WorkOverviewEntry, type WorkOverviewOptions } from "./workOverview";
import { createCustomerSlips } from "./orderPrint";
import { distributionCustomers, distributionDays, distributionExcludedCount } from "./distributionList";
import { createDistributionPdf } from "./distributionPdf";
import s from "./WorkOverview.module.css";

type Result = { key: string; url: string; previews: string[]; pages: number };
export default function B2BDistributionList({ year, buildEntry, onClose }: {
  year: string; buildEntry: (order: SinterklaasB2BOrder) => WorkOverviewEntry; onClose: () => void;
}) {
  const [format, setFormat] = useState<"list" | "slips">("list");
  const slips = format === "slips";
  const [from, setFrom] = useState(() => workOverviewToday());
  const [to, setTo] = useState(() => workOverviewEnd(workOverviewToday()));
  const [season, setSeason] = useState<WorkOverviewOptions["season"]>("all");
  const [snapshot, setSnapshot] = useState<{ entries: WorkOverviewEntry[]; generatedAt: string } | null>(null);
  const [refresh, setRefresh] = useState(0), [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  useEffect(() => {
    let active = true;
    fetchB2BOrders(year).then(orders => {
      if (active) { setSnapshot({ entries: orders.map(buildEntry), generatedAt: new Date().toISOString() }); setError(""); }
    }).catch(failure => { if (active) { setSnapshot(null); setError(failure instanceof Error ? failure.message : "Bestellingen ophalen mislukt."); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [year, refresh, buildEntry]);
  const options = useMemo(() => ({ from, to, year, season, generatedAt: snapshot?.generatedAt || "" }), [from, to, year, season, snapshot]);
  const valid = !!to && workOverviewRangeValid(options);
  const days = useMemo(() => slips ? [] : distributionDays(snapshot?.entries || [], options), [slips, snapshot, options]);
  const customers = useMemo(() => slips ? distributionCustomers(snapshot?.entries || [], options) : [], [slips, snapshot, options]);
  const excluded = useMemo(() => slips ? 0 : distributionExcludedCount(snapshot?.entries || [], options), [slips, snapshot, options]);
  const count = slips ? customers.reduce((sum, orders) => sum + orders.length, 0) : days.reduce((sum, day) => sum + day.rows.length, 0);
  const title = slips ? "Verdeelbonnen per klant" : "Verdeellijst per dag";
  const printKey = JSON.stringify([options, format]);
  const current = result?.key === printKey ? result : null;
  useEffect(() => {
    if (!snapshot || loading || !valid || !count) return;
    let active = true, url = "";
    const controller = new AbortController();
    const document = slips
      ? createCustomerSlips(customers, `Strik verdeelbonnen ${from} t/m ${to}`, controller.signal)
      : createDistributionPdf(days, options);
    document.then(pdf => {
      if (!active) return;
      url = URL.createObjectURL(pdf.blob);
      setResult({ key: printKey, url, previews: pdf.previews, pages: pdf.pages }); setError("");
    }).catch(failure => { if (active) setError(failure instanceof Error ? failure.message : "PDF maken mislukt."); });
    return () => { active = false; controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [days, customers, count, slips, from, to, options, printKey, valid, snapshot, loading]);
  function reload() { setResult(null); setLoading(true); setError(""); setRefresh(value => value + 1); }
  function dateChange(which: "from" | "to", value: string) { setResult(null); setError(""); if (which === "from") setFrom(value); else setTo(value); }
  return createPortal(<OperationalDialog className={s.dialog} labelledBy="distribution-title" busy={false} onClose={onClose} closeOnBackdrop>
    <header><div><h2 id="distribution-title">Print verdeellijst</h2></div><button type="button" onClick={onClose} aria-label="Verdeellijst sluiten">×</button></header>
    <fieldset className={s.formats}>
      <legend>Wat wil je printen?</legend>
      {(["list", "slips"] as const).map(value => <label key={value}>
        <input type="radio" name="distribution-format" checked={format === value} onChange={() => { setResult(null); setError(""); setFormat(value); }} />
        {value === "list" ? "Compacte verdeellijst per dag" : "Verdeelbonnen · één A4 per klant"}
      </label>)}
    </fieldset>
    <div className={s.controls}>
      <label>Levering vanaf<input type="date" value={from} onChange={event => dateChange("from", event.target.value)} /></label>
      <label>Tot en met<input type="date" min={from} value={to} onChange={event => dateChange("to", event.target.value)} /></label>
      <label>Bestellingen<select value={season} onChange={event => { setResult(null); setError(""); setSeason(event.target.value as WorkOverviewOptions["season"]); }}><option value="all">Sint & Kerst</option><option value="sint">Sint</option><option value="kerst">Kerst</option></select></label>
      <button type="button" disabled={loading} onClick={reload}>Verversen</button>
      {current && valid && !loading && !error && count > 0 ? <>
        <a className={s.print} href={current.url} target="_blank" rel="noreferrer">Open om te printen</a>
        <a href={current.url} download={`Strik-${slips ? "verdeelbonnen" : "verdeellijst"}-${from}-tm-${to}.pdf`}>Download PDF</a>
      </> : <button type="button" className={s.print} disabled>Open om te printen</button>}
    </div>
    <p className={s.hint}>{slips
      ? "Definitieve, nog te leveren bestellingen per klant, met adres en betaling. Een overlappende leverweek of -periode staat één keer op de bon."
      : "Definitieve, nog te leveren bestellingen. Eén afstreeplijst per vaste leverdag."}
      {excluded > 0 && ` Alleen een leverweek of -periode bij ${excluded} ${excluded === 1 ? "bestelling" : "bestellingen"}. Deze vind je bij de klantbonnen.`}</p>
    {!valid && <p role="alert" className={s.error}>Kies een geldige begin- en einddatum.</p>}
    {error && <p role="alert" className={s.error}>{error}</p>}
    {loading ? <p role="status">Actuele bestellingen ophalen…</p> : valid && !error && count > 0 && !current ? <p role="status">PDF maken…</p> : null}
    {!loading && valid && !error && count === 0 && <p role="status">Geen nog te leveren bestellingen{slips ? "" : " met een vaste datum"} in deze periode.</p>}
    {!loading && valid && !error && current && count > 0 && <>
      <p className={s.result} role="status">{count} {count === 1 ? "bestelling" : "bestellingen"} · {current.pages} {slips ? (current.pages === 1 ? "klant" : "klanten") : (current.pages === 1 ? "leverdag" : "leverdagen")} · {current.pages} A4</p>
      <div className={s.preview}>{current.previews.map((src, index) => <div className={s.sheet} key={index}>
        {/* Exact artwork used in the PDF. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={`${title}, ${slips ? customers[index][0].customer : days[index].date}, pagina ${index + 1}`} />
        {slips && <span className={s.slipLogo} aria-hidden="true" />}
      </div>)}</div>
    </>}
  </OperationalDialog>, document.body);
}
