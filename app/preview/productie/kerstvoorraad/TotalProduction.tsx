"use client";

import { useRef, useState, type FormEvent } from "react";
import { productProjection, type ProductChoice, type SalesProduct } from "./forecast";
import s from "./ChristmasStockPreview.module.css";

export type TotalProductionRow = {
  product: SalesProduct; currentProduct: SalesProduct; choice: ProductChoice; projection: number | null;
};
const number = (value: number | null) => value === null ? "—" : value.toLocaleString("nl-NL");

function Comparison({ row, growth }: { row: TotalProductionRow; growth: number }) {
  const historical = productProjection(row.product, row.choice, growth).historical;
  return row.product.introducedYear === 2026
    ? <span>Nieuw 2026 · geen verkoop in 2025</span>
    : <span>{row.product.name}<small>{number(historical)} stuks verkocht in 2025</small></span>;
}

export function TotalProductionEditor({ row, growth, onSave, onClose }: {
  row: TotalProductionRow; growth: number;
  onSave: (choice: ProductChoice, previous: ProductChoice) => Promise<void>; onClose: () => void;
}) {
  const previous = useRef(row.choice);
  const initialName = useRef(row.currentProduct.name);
  const [name, setName] = useState(row.currentProduct.name);
  const startingCode = row.currentProduct.cashCode;
  const [initialArticle] = useState(/^\d{1,20}$/.test(startingCode) && startingCode !== "9999999999" ? startingCode : "");
  const [article, setArticle] = useState(initialArticle);
  const [target, setTarget] = useState(row.projection === null ? "" : String(row.projection));
  const [saving, setSaving] = useState(false), [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const quantity = Number(target.trim());
    if (!/^\d+$/.test(target.trim()) || quantity > 1e6 || !name.trim() || name.trim().length > 150) {
      setError("Vul een productnaam en een heel aantal van 0 tot 1.000.000 in."); return;
    }
    if (article && (!/^\d{1,20}$/.test(article) || article === "9999999999")) {
      setError("Vul een geldig artikelnummer in of laat het leeg."); return;
    }
    const articleChanged = article !== initialArticle;
    const renamed = name.trim() !== initialName.current;
    const adjustment = { ...previous.current.adjustment, totalOnly: true, periodTotal: quantity };
    if (renamed || articleChanged) {
      adjustment.name2026 = name.trim();
      adjustment.cashCode2026 = article || undefined;
      delete adjustment.madeTotal;
    }
    setSaving(true); setError("");
    try {
      await onSave({ ...previous.current, ...(renamed || articleChanged ? { recipeId: "", productionItemId: undefined, checked: false } : {}), adjustment }, previous.current);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Opslaan mislukt. Je invoer blijft staan."); }
    finally { setSaving(false); }
  }
  return <form className={s.editor} onSubmit={event => void submit(event)}>
    <div className={s.totalComparison}><b>Vergelijking</b><Comparison row={row} growth={growth} /></div>
    <fieldset className={s.totalFields} disabled={saving}>
      <label>Productnaam 2026<input aria-label="Productnaam 2026" required maxLength={150} value={name} onChange={event => { setName(event.target.value); if (name === initialName.current) setArticle(""); }} /></label>
      <label>Artikelnummer op de bon<input aria-label="Artikelnummer op de bon" inputMode="numeric" maxLength={20} value={article} onChange={event => setArticle(event.target.value.trim())} /></label>
      <label>Seizoensprognose 16 nov – 31 dec 2026 (stuks)<input aria-label="Totaalprognose 2026 (stuks)" required inputMode="numeric" value={target} onChange={event => setTarget(event.target.value)} /></label>
    </fieldset>
    <p className={s.small}>Dit is het doel voor het hele seizoen, van 16 november t/m 31 december. Je ingevulde aantal wordt rechtstreeks gebruikt. Afvinken doe je in het overzicht zodra alles gemaakt is.</p>
    {error && <p role="alert" className={s.formError}>{error}</p>}
    <footer className={s.dialogFooter}><button type="button" className={s.secondary} disabled={saving} onClick={onClose}>Sluiten</button><button type="submit" className={s.primary} disabled={saving}>{saving ? "Opslaan…" : "Opslaan"}</button></footer>
  </form>;
}
