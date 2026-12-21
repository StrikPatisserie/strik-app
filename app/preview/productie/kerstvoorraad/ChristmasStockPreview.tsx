"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ProductionWordmark } from "../../../StrikUI";
import Icon from "../../../productie/ProductionIcon";
import SearchableChoice from "../../../productie/SearchableChoice";
import { addDays, matchesProductionSearch, type DemoRecipe, type PreviewState } from "../../../productie/planning";
import { buildForecastPlan, emptyChoice, mappedProductsFor2026, productFor2026, productProjection, totalProductionMade, type ProductChoice, type SalesProduct } from "./forecast";
import { ADJUSTMENTS_STORAGE_KEY, parseForecastSettings, type ForecastMapping } from "./adjustments";
import { choicesFromSettings, forecastProductSettings, type ForecastCommand, type SharedForecastSettings } from "./sharedSettings";
import { exampleChoices, exampleRecipes } from "./examples";
import { normalizePetitProducts } from "./petitProducts";
import { alsoInChristmasAssortment, cheesecakeSalesInPieces, christmasCakeVariant, hiddenStockProduct } from "./christmasCakes";
import { compareStockProducts } from "./productOrder";
import { combineKruidcakes, combinePetitFours, combineWholeCakes, includeInStockOverview, isChristmasBakery, normalizeStockCategories, salesVolume, stockCategories } from "./assortment";
import { CHRISTMAS_ROBIJN_START } from "../../../productie/inventory";
import { campaignWindow, dispatchPaceAlert, exampleCampaignReceipts, isChristmasRobijn, robijnDispatch, stockDemand, todayInAmsterdam, validCampaignDays, type CampaignReceipts, type CampaignWindow, type RemainingNeed } from "./campaignNeed";
import { exampleProduction, productInventory, type ProductionReading, type StockRow, type StockOverview } from "./productionOverview";
import { allocateAssortedSales } from "./assortedPastries";
import { combineLargeFlans } from "./flanVariants";
import { registerStockCount, type StockCountInput } from "./stockCount";
import { afterCount, bakeryBalance, countProductKey } from "./bakeryBalance";
import { orderSignal, planningOrders, type OrderedArticle, type OrderStand } from "./ordered";
import { TotalProductionEditor } from "./TotalProduction";
import s from "./ChristmasStockPreview.module.css";

const number = (value: number | null | undefined) => value == null ? "—" : value.toLocaleString("nl-NL", { maximumFractionDigits: 2 });
const dateLabel = (date: string) => new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short" }).format(new Date(`${date}T12:00:00`));
const upliftLabel = (value: number) => `${value > 0 ? "+" : ""}${number(value)}%`;
const readAmount = (value: FormDataEntryValue | null) => {
  const text = String(value ?? "").trim().replace(",", ".");
  return text && /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : null;
};

type OverviewRow = {
  product: SalesProduct;
  currentProduct: SalesProduct;
  choice: ProductChoice;
  projection: number | null;
  week52: number | null;
  forecastIssue: string | null;
  paceAlert: ReturnType<typeof dispatchPaceAlert>;
  stock: StockRow | null;
  recipeId: string;
  recipeIssue: string | null;
  sharedStock?: boolean;
  bakery: ReturnType<typeof bakeryBalance>;
};

function countFormula(need: RemainingNeed, balance: number | null) {
  const label = need.remaining === null ? "voor de kerstweek" : "nog te leveren";
  return `${number(need.remaining ?? need.christmas?.remaining)} ${label} − ${number(balance)} op voorraad`;
}

function weekWarning(need: RemainingNeed) {
  return need.christmas?.issued === null ? "Zonder aftrek van bonnen" : "Alleen kerstweek";
}

async function readCampaignReceipts(signal: AbortSignal): Promise<CampaignReceipts> {
  const response = await fetch("/api/preview/kerstvoorraad/bonnen", { cache: "no-store", signal });
  if (!response.ok) throw Error("Bonnen zijn nu niet bereikbaar.");
  const data = await response.json();
  if (!validCampaignDays(data.days)) throw Error("Controleer de bonnenbron.");
  return { mode: "live", available: true, days: data.days, checkedAt: data.checkedAt };
}

function Dialog({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className={s.dialog} aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <header className={s.dialogHeader}>
      <div><small>KERSTVOORRAAD</small><h2>{title}</h2></div>
      <button type="button" className={s.iconButton} onClick={onClose} aria-label="Sluiten"><Icon name="close" size={24} /></button>
    </header>
    {children}
  </dialog>;
}

function DispatchSignal({ alert, need, name, unit }: {
  alert: NonNullable<OverviewRow["paceAlert"]>; need: RemainingNeed; name: string; unit: string;
}) {
  const [open, setOpen] = useState(false);
  const overSeason = alert.kind === "season";
  const label = overSeason ? "Boven seizoensdoel" : "Voor op richttempo";
  return <>
    <button type="button" className={s.paceSignal} data-kind={alert.kind} aria-haspopup="dialog"
      title={`${label} · +${number(alert.difference)} ${unit}`}
      aria-label={`${label} · ${name} · +${number(alert.difference)} ${unit} · bekijk berekening`} onClick={() => setOpen(true)}>
      <span className={s.paceMark} aria-hidden="true">!</span>
      <span>+{number(alert.difference)}</span>
    </button>
    {open && <Dialog title={`${label} · ${name}`} onClose={() => setOpen(false)}>
      <div className={s.editor}>
        <p>Op de dagstartbonnen t/m {dateLabel(alert.through)} staan <b>{number(need.issued)} {unit}</b>.
          {" "}{overSeason ? "Het hele seizoensdoel is" : "Het geschatte richtaantal t/m die dag is"} <b>{number(alert.expected)} {unit}</b>.</p>
        {!overSeason && <p>Het aantal voor de kerstweek is gelijk verdeeld over 21–27 december. De rest van de seizoensprognose is gelijk verdeeld over de overige dagen. Het teken verschijnt vanaf 10% én 10 {unit} voorsprong.</p>}
        {need.provisional && <p className={s.small}>Voorlopige bonnenstand · {need.note}</p>}
      </div>
    </Dialog>}
  </>;
}

function OrderedArticleList({ title, items, children }: { title: string; items: OrderedArticle[]; children: ReactNode }) {
  if (!items.length) return null;
  return <details className={s.countRegister}><summary>{title} ({items.length})</summary>
    <p>{children}</p>
    <ul>{items.map(article => <li key={article.code}><span>{article.name}</span><small>{article.code}</small><strong>{number(article.total)}</strong></li>)}</ul>
  </details>;
}

function ProductDetails({ row, source, receipts, today, recipes, growth, shared, onSave, onCount, onClose }: {
  receipts: CampaignReceipts; today: string;
  row: OverviewRow; source: ProductionReading; recipes: DemoRecipe[]; growth: number;
  shared: boolean; onSave: (choice: ProductChoice, previous: ProductChoice) => Promise<void>; onCount: () => void; onClose: () => void;
}) {
  const [draft, setDraft] = useState({ ...row.choice, recipeId: row.recipeId });
  const [inputs, setInputs] = useState({
    growth: String(row.choice.adjustment?.growthPercent ?? ""),
    period: String(row.choice.adjustment?.periodTotal ?? ""),
    week: String(row.choice.adjustment?.week52Total ?? ""),
  });
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const previous = useRef(row.choice);
  const adjustment = { ...draft.adjustment,
    growthPercent: readAmount(inputs.growth) ?? undefined,
    periodTotal: readAmount(inputs.period) ?? undefined,
    week52Total: readAmount(inputs.week) ?? undefined,
  };
  // Growth may be reduced below last year as well as increased.
  if (/^-\d+(?:[.,]\d+)?$/.test(inputs.growth)) adjustment.growthPercent = Number(inputs.growth.replace(",", "."));
  const projection = productProjection(row.product, { ...draft, adjustment }, growth);
  const currentProduct = { ...productFor2026(row.product, { ...draft, adjustment }) };
  if (currentProduct.cashCode === row.currentProduct.cashCode && currentProduct.name === row.currentProduct.name) {
    currentProduct.articleAmbiguous = row.currentProduct.articleAmbiguous;
    currentProduct.dispatchSubcode = row.currentProduct.dispatchSubcode;
    currentProduct.dispatchUnitsPerPack = row.currentProduct.dispatchUnitsPerPack;
  }
  const selected = recipes.find(recipe => recipe.id === draft.recipeId);
  const stock = productInventory(currentProduct, draft, source);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    for (const [field, text] of Object.entries(inputs)) {
      if (!text.trim()) continue;
      const value = field === "growth" ? adjustment.growthPercent : readAmount(text);
      if (value == null || !Number.isFinite(value) || value < (field === "growth" ? -100 : 0)
        || value > (field === "growth" ? 500 : 1e6) || field !== "growth" && !Number.isInteger(value)) {
        setError("Gebruik hele aantallen en een opslag tussen −100% en +500%, of laat het veld leeg."); return;
      }
    }
    if (projection.issue) { setError(projection.issue); return; }
    if (adjustment.cashCode2026 && (!adjustment.name2026?.trim() || !/^\d{1,20}$/.test(adjustment.cashCode2026) || adjustment.cashCode2026 === "9999999999")) {
      setError("Vul de productnaam en een uniek artikelnummer voor 2026 in."); return;
    }
    setSaving(true); setError("");
    try { await onSave({ ...draft, adjustment: { ...adjustment, name2026: adjustment.name2026?.trim() || undefined } }, previous.current); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Opslaan mislukt. Je invoer blijft staan."); }
    finally { setSaving(false); }
  }
  function replaceProduct(field: "name2026" | "cashCode2026", value: string) {
    setDraft(current => ({ ...current, checked: false, recipeId: "", productionItemId: undefined,
      adjustment: { ...current.adjustment, ...(field === "cashCode2026" && value ? { name2026: current.adjustment?.name2026 || row.currentProduct.name } : {}), [field]: value } }));
  }
  return <Dialog title={row.currentProduct.name} onClose={onClose}>
    <form onSubmit={event => void submit(event)} className={s.editor}>
      {row.product.introducedYear === 2026 && <p className={s.formula}><b>Nieuw product 2026 · handmatige prognose</b><br />Geen verkoopcijfers uit 2025. Vul de verwachte aantallen voor dit nieuwe product in.</p>}
      <div className={s.forecastEditor}>
        {row.product.introducedYear !== 2026 && <label>Opslag voor dit product<input aria-label="Opslag voor dit product (%)" inputMode="decimal" value={inputs.growth} onChange={event => setInputs(current => ({ ...current, growth: event.target.value }))} placeholder={`Algemeen +${growth}%`} /><small>Leeg = algemene groei gebruiken</small></label>}
        <label>Seizoensprognose · 16 nov t/m 31 dec<input aria-label="Prognose hele periode" inputMode="numeric" value={inputs.period} onChange={event => setInputs(current => ({ ...current, period: event.target.value }))} placeholder={number(productProjection(row.product, { ...draft, adjustment: { ...adjustment, periodTotal: undefined } }, growth).period)} /><small>{inputs.period ? "Handmatig totaal" : row.product.introducedYear === 2026 ? "Nog geen prognose ingevuld" : "Automatisch uit verkoopbasis en opslag"} · uitkomst <b>{number(projection.period)}</b></small></label>
        <label>Kerstweek · 21 t/m 27 dec<input aria-label="Prognose week 52" inputMode="numeric" value={inputs.week} onChange={event => setInputs(current => ({ ...current, week: event.target.value }))} placeholder={number(productProjection(row.product, { ...draft, adjustment: { ...adjustment, week52Total: undefined } }, growth).week52)} /><small>{inputs.week ? "Handmatig totaal" : row.product.introducedYear === 2026 ? "Nog geen weekprognose ingevuld" : "Automatisch uit week-52-Excel en opslag"} · uitkomst <b>{number(projection.week52)}</b></small></label>
      </div>
      <p className={s.small}>{row.product.introducedYear === 2026 ? "Je prognose wordt rechtstreeks overgenomen, zonder extra groeipercentage. Een lege kerstweek blijft nog te verdelen." : "Lege aantallen volgen de bron en opslag. Ingevulde aantallen zijn je definitieve prognose, inclusief groei."}</p>
      {row.product.introducedYear !== 2026 && row.product.week52 && <p className={s.small}>Basis week 52 uit Excel · {number(row.product.week52.cash)} Cash-it + {number(row.product.week52.bake)} debiteuren{row.product.week52.issue && <> · {row.product.week52.issue}</>}</p>}
      <details className={s.recipeBox} open={!!draft.adjustment?.name2026 || undefined}><summary>Productnaam en artikelnummer</summary>
        {row.product.introducedYear !== 2026 && <p className={s.small}>Verkoopbasis 2025 · {row.product.name}</p>}
        {row.currentProduct.dispatchSizes && <p className={s.small}>Uitleveringen worden per formaat geteld op de subcode van bonartikel {row.currentProduct.cashCode}.</p>}
        {row.currentProduct.dispatchUnitsPerPack && <p className={s.small}>Een doos Tiramisu Dessert bevat twee klassieke glaasjes en twee pistache. Per uitgeleverde doos tellen hier twee glaasjes mee.</p>}
        <div className={s.replacementFields}>
          <label>Productnaam 2026<input aria-label="Productnaam 2026" maxLength={150} value={draft.adjustment?.name2026 || ""} onChange={event => replaceProduct("name2026", event.target.value)} placeholder={row.product.name} /></label>
          <label>Cash-it-artikelnummer 2026<input aria-label="Cash-it-artikelnummer 2026" inputMode="numeric" maxLength={20} value={draft.adjustment?.cashCode2026 || ""} onChange={event => replaceProduct("cashCode2026", event.target.value)} placeholder={row.currentProduct.cashCode || "Artikelnummer op de bon"} /></label>
        </div>
        {row.product.introducedYear !== 2026 && draft.adjustment?.name2026 && <p className={s.small}>De bonnenteller gebruikt het artikelnummer van de vervanger.</p>}
      </details>
      {row.product.unitsPerSale && <p className={s.small}>Verkoopeenheid: 1 verpakking = {row.product.unitsPerSale} stuks. Verkoopbasis 2025: {number((row.product.cash ?? 0) + (row.product.bake ?? 0))} doosjes × {row.product.unitsPerSale} = {number(projection.historical)} losse stuks. Prognoses en dagelijks verloop zijn omgerekend naar stuks.</p>}
      {row.product.quantityLabel && <p className={s.small}>Aantallen in {row.product.quantityLabel}. Het gewicht bepaalt niet hoeveel losse soesjes erin zitten.</p>}
      <section className={s.stockDetails} aria-label="Stand voor de bakkerij">
        <div><span>Uitgeleverd op bonnen</span><b>{number(row.bakery.need.issued)}</b><small>t/m {dateLabel(row.bakery.through)}</small></div>
        <div><span>Op voorraad</span><b>{number(row.bakery.balance)}</b><small>{row.bakery.count ? `${number(row.bakery.countedQuantity)} ${row.currentProduct.quantityLabel || "stuks"} geteld op ${dateLabel(row.bakery.count.date)}` : "Nog niet geteld"}</small></div>
        <div><span>Nog te maken</span><b>{row.bakery.provisional && row.bakery.toMake !== null ? "ca. " : ""}{number(row.bakery.toMake)}</b><small>{row.bakery.toMake === null ? row.bakery.note : countFormula(row.bakery.need, row.bakery.balance)}</small></div>
      </section>
      {row.bakery.need.christmas && <p className={s.small}>
        Kerstweek · {number(row.week52)} verwacht
        {row.bakery.need.christmas.issued !== null && <> · {number(row.bakery.need.christmas.issued)} uitgeleverd sinds 21 dec</>}
        {row.bakery.weekToMake !== null && <> · {number(row.bakery.weekToMake)} bijmaken voor de kerstweek</>}
        {row.bakery.need.issued === null && <span className={s.orderSignal}>! {weekWarning(row.bakery.need)} · {row.bakery.need.note}</span>}
      </p>}
      {isChristmasRobijn(row.currentProduct) && <details className={s.countRegister}>
        <summary>Uitleveringen per dag en winkel</summary>
        <p className={s.small}>Alle bonregels van artikel 10829 vanaf 9 december tellen mee.</p>
        {receipts.available ? <ul>{receipts.days.filter(day => day.date >= CHRISTMAS_ROBIJN_START && day.date <= today).map(robijnDispatch).reverse().map(day =>
          <li key={day.date}><time dateTime={day.date}>{dateLabel(day.date)}</time>
            <small>{day.stores ? Object.entries(day.stores).map(([name, amount]) => `${name} ${number(amount)}`).join(" · ") : "Winkelverdeling ontbreekt"}</small>
            <strong>{number(day.total)}</strong></li>)}</ul> : <p>Bonnen niet bereikbaar.</p>}
      </details>}
      {row.stock?.latest && <p className={s.small}>Laatst gemaakt op {dateLabel(row.stock.latest.date)} · {number(row.stock.latest.quantity)} {row.stock.unit}</p>}
      <button type="button" className={s.secondary} onClick={onCount}><Icon name="stock" size={18} />Voorraad tellen</button>
      {row.product.members && <details className={s.recipeBox}><summary>{row.product.members.length} samengevoegde varianten</summary><div className={s.variantList}>{row.product.members.map(member => <div key={member.id}><span>{member.name}<small>Cash-it {member.cashCode || "onbekend"} · Bake-it {member.bakeCode || "onbekend"}</small></span><b>{member.cash === null && member.bake === null ? "Nog geen verkoop gekoppeld" : number((member.cash ?? 0) + (member.bake ?? 0))}</b></div>)}</div></details>}
      <details className={s.recipeBox}><summary>Productieartikel en recept (optioneel)</summary>
      {source.mode === "live" && (!currentProduct.members || currentProduct.wholeCakeArticle) && <SearchableChoice label="Productieartikel" value={stock?.itemId || draft.productionItemId || ""}
        choices={source.overview.rows.filter(item => item.kind === "product" && item.unit === "stuks").map(item => ({ id: item.itemId, name: item.name, description: item.link?.article ? `Artikel ${item.link.article}` : "Nog geen verkoopartikel gekoppeld" }))}
        onChange={id => setDraft(current => ({ ...current, productionItemId: id, recipeId: source.items.find(item => item.id === id)?.recipeId || "", checked: false }))}
        placeholder="Zoek het juiste productieartikel…" />}
      <section className={s.recipeBox}>
        <div className={s.sectionLabel}><Icon name="book" /><b>Recept</b><span>{source.mode === "example" ? "Voorbeeldrecepten" : "Uit productie"}</span></div>
        <SearchableChoice label="Recept zoeken" value={draft.recipeId}
          choices={recipes.filter(recipe => recipe.type === "finalProduct").map(recipe => ({ id: recipe.id, name: recipe.name, description: `${number(recipe.yield)} ${recipe.unit} per basisrecept`, badge: recipe.reviewRequired ? "Aanvullen" : undefined }))}
          onChange={id => setDraft(current => ({ ...current, recipeId: id, checked: false }))} placeholder="Zoek een recept…" />
        {selected ? <div className={s.recipeChain}>
          <strong>{selected.name}<small>{number(selected.yield)} {selected.unit} per basisrecept</small></strong>
          {selected.semiFinishedItems?.map(line => <span key={line.recipeId}><Icon name="link" size={15} />{recipes.find(recipe => recipe.id === line.recipeId)?.name || "Onderdeel ontbreekt"}<b>{number(line.quantity)} {line.unit}</b></span>)}
          {selected.reviewRequired && <p className={s.warningText}>Recept aanvullen en controleren</p>}
        </div> : <p className={s.warningText}>Geen recept gekozen.</p>}
        <label className={s.check}><input type="checkbox" checked={draft.checked} onChange={event => setDraft(current => ({ ...current, checked: event.target.checked }))} />Artikel, eenheid en receptkoppeling gecontroleerd</label>
      </section>
      </details>
      {row.product.assortedSales && <p className={s.small}>Inclusief {number(row.product.assortedSales.cash + row.product.assortedSales.bake)} gesorteerd gebak over week 47–53{row.product.assortedSales.week52 !== undefined && <> · {number(row.product.assortedSales.week52)} in week 52</>}. Gelijk verdeeld over 15 soorten; geschatte verdeling, geen afzonderlijk getelde verkopen.</p>}
      {row.product.introducedYear !== 2026 && <p className={s.small}>Verkoopbasis 2025 · {number(row.product.cash)} Cash-it + {number(row.product.bake)} debiteuren · opslag {projection.growth}%.</p>}
      <p className={s.small}>{row.product.note}{!row.product.members && <> · Cash-it {row.product.cashCode || "onbekend"} · Bake-it {row.product.bakeCode || "onbekend"}</>}</p>
      {error && <p role="alert" className={s.formError}>{error}</p>}
      <footer className={s.dialogFooter}><button type="button" className={s.secondary} onClick={onClose}>Sluiten</button><button type="submit" disabled={saving} className={s.primary}>{saving ? "Opslaan…" : shared ? "Opslaan" : "Proef bewaren"}</button></footer>
    </form>
  </Dialog>;
}

function StockCountDialog({ row, today, receipts, directCountId, onSave, onClose }: {
  row: OverviewRow; today: string; receipts: CampaignReceipts; directCountId: string | null; onSave: (input: StockCountInput, row: OverviewRow, previousDirectId: string | null) => Promise<void>; onClose: () => void;
}) {
  const [date, setDate] = useState(today);
  const [amount, setAmount] = useState("");
  const [who, setWho] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const action = useRef({ signature: "", id: "" });
  const startingRow = useRef(row);
  const initialCountId = useRef(row.stock?.count?.id || null);
  const priorDirect = useRef(directCountId);
  const demand = useMemo(() => stockDemand(row.currentProduct, row.projection, row.week52, receipts, today,
    campaignWindow(receipts, addDays(today, 1))), [row.currentProduct, row.projection, row.week52, receipts, today]);
  const quantity = readAmount(amount);
  const preview = afterCount(demand, quantity !== null && Number.isInteger(quantity) && quantity <= 1e6 ? quantity : null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (quantity === null || !Number.isInteger(quantity) || quantity < 0 || quantity > 1e6) {
      setError("Vul het getelde aantal stuks in, ook als dit 0 is."); return;
    }
    if (!date || date > today || date < "2026-11-15") { setError("Controleer de teldatum, uiterlijk vandaag."); return; }
    if (who.trim().length < 2) { setError("Vul je naam in."); return; }
    const signature = JSON.stringify([date, quantity, who.trim()]);
    if (action.current.signature !== signature) action.current = { signature, id: crypto.randomUUID() };
    setSaving(true); setError("");
    try {
      await onSave({ id: action.current.id, itemId: row.stock?.itemId || row.product.id, previousCountId: initialCountId.current, date, quantity, who: who.trim() }, startingRow.current, priorDirect.current);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Opslaan mislukt. Je invoer blijft staan."); }
    finally { setSaving(false); }
  }
  return <Dialog title={`Voorraad tellen · ${row.currentProduct.name}`} onClose={() => { if (!saving) onClose(); }}>
    <form className={s.editor} onSubmit={event => void submit(event)}>
      <fieldset className={s.countFields} disabled={saving}>
        <label>Teldatum<input type="date" required min="2026-11-15" max={today} value={date} onChange={event => setDate(event.target.value)} /></label>
        <label>Getelde voorraad ({row.currentProduct.quantityLabel || "stuks"})<input inputMode="numeric" required value={amount} onChange={event => setAmount(event.target.value)} placeholder="Bijv. 300" /></label>
        <label>Jouw naam<input required maxLength={80} value={who} onChange={event => setWho(event.target.value)} autoComplete="name" /></label>
      </fieldset>
      {date === today && demand.christmas && !row.sharedStock && <div className={s.countSummary} aria-live="polite">
        <div><b>Kerstweek · {number(row.week52)} verwacht</b>
          {demand.christmas.issued === null
            ? <span className={s.orderSignal}>! {weekWarning(demand)} · Controleer de uitleveringen</span>
            : <small>{number(demand.christmas.issued)} uitgeleverd · {number(demand.christmas.remaining)} nog te leveren</small>}
        </div>
        {preview.toMake !== null && <div><b>Nog te maken · {demand.provisional ? "ca. " : ""}{number(preview.toMake)}</b>
          <small>{preview.weekOnly ? "Alleen kerstweek" : demand.christmas.setsMinimum ? "Kerstweek" : `Waarvan ${number(preview.weekToMake)} voor de kerstweek`}</small>
        </div>}
      </div>}
      <p className={s.small}>Tel na de productie en uitleveringen van de gekozen dag. {!row.stock && "Tel opnieuw wanneer je bijmaakt."}</p>
      {row.bakery.count && <p className={s.small}>Vorige telling · {dateLabel(row.bakery.count.date)} · {number(row.bakery.countedQuantity)} {row.currentProduct.quantityLabel || "stuks"}</p>}
      {error && <p role="alert" className={s.formError}>{error}</p>}
      <footer className={s.dialogFooter}><button type="button" disabled={saving} className={s.secondary} onClick={onClose}>Annuleren</button><button type="submit" disabled={saving} className={s.primary}>{saving ? "Opslaan…" : "Telling opslaan"}</button></footer>
    </form>
  </Dialog>;
}

function recipeIssue(product: SalesProduct, recipeId: string, recipes: DemoRecipe[]): string | null {
  if (!recipeId) return "Recept koppelen";
  const choice = { ...emptyChoice(), checked: true, storageChecked: true, target: 1, stock: 0, recipeId, phase: "whole" as const };
  const result = buildForecastPlan([product], { [product.id]: choice }, recipes, {}, 0, "2026-12-21");
  return result.rows[0].issues[0] || null;
}

type Props = {
  products: SalesProduct[];
  today: string;
  error?: string;
  week52Error?: string;
  returnHref?: string;
  planningHref?: string;
  production?: ProductionReading;
  campaignReceipts?: CampaignReceipts;
  productionError?: string;
  sharedSettings?: SharedForecastSettings;
  orderStand?: OrderStand | null;
  shopPlan?: { dec23: OrderedArticle[]; dec24: OrderedArticle[] };
};

export default function ChristmasStockPreview({
  products: sourceProducts, today, error, week52Error, production, campaignReceipts, productionError, sharedSettings, shopPlan, orderStand: initialOrderStand,
  returnHref = "/preview/productie?view=feestdagen", planningHref = "/preview/productie",
}: Props) {
  const products = useMemo(() => {
    const sales = sourceProducts.map(cheesecakeSalesInPieces);
    const cakes = combineWholeCakes(normalizeStockCategories(normalizePetitProducts(sales)));
    return combineKruidcakes(combinePetitFours(combineLargeFlans(allocateAssortedSales(cakes))));
  }, [sourceProducts]);
  const shared = !!sharedSettings;
  const [orderStand, setOrderStand] = useState(initialOrderStand ?? null);
  const sharedRef = useRef(sharedSettings);
  const [stockCounts, setStockCounts] = useState(sharedSettings?.stockCounts || {});
  const [previousCounts, setPreviousCounts] = useState(sharedSettings?.previousStockCounts || {});
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [choices, setChoices] = useState(() => {
    const initial = production ? Object.fromEntries(products.map(product => [product.id, emptyChoice()])) : exampleChoices(products);
    return sharedSettings ? choicesFromSettings(products, sharedSettings, initial) : initial;
  });
  const [recipes, setRecipes] = useState(production?.recipes || exampleRecipes);
  const [source, setSource] = useState(() => production || exampleProduction(products, exampleChoices(products), exampleRecipes));
  const [receipts, setReceipts] = useState<CampaignReceipts>(() => campaignReceipts || (production ? { mode: "live", available: false, days: [] } : exampleCampaignReceipts(products)));
  const [actualDate, setActualDate] = useState(today), [demoDate, setDemoDate] = useState<string | null>(null);
  const viewDate = source.mode === "example" ? demoDate || actualDate : actualDate;
  const [group, setGroup] = useState("all"), [department, setDepartment] = useState("all");
  const [query, setQuery] = useState(""), [status, setStatus] = useState("all"), [volume, setVolume] = useState("all");
  const [growth, setGrowth] = useState(sharedSettings?.growth ?? 10), [page, setPage] = useState(0), [pageSize, setPageSize] = useState(9);
  const [xl, setXl] = useState(false), [productId, setProductId] = useState<string | null>(null);
  const [countId, setCountId] = useState<string | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(productionError || "");
  const [settingsReady, setSettingsReady] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const savedMappings = useRef<Record<string, ForecastMapping>>({});
  useEffect(() => {
    if (shared) return;
    try {
      const settings = parseForecastSettings(localStorage.getItem(ADJUSTMENTS_STORAGE_KEY));
      setGrowth(settings.growth);
      savedMappings.current = settings.mappings;
      setChoices(current => Object.fromEntries(Object.entries(current).map(([id, choice]) => [id, {
        ...choice, ...(production ? settings.mappings[id] : {}), ...(!settings.mappings[id] && settings.adjustments[id]?.name2026 ? { recipeId: "", productionItemId: undefined, checked: false } : {}),
        adjustment: settings.adjustments[id],
      }])));
    } catch { setMessage("Browseropslag niet bereikbaar. Bijstellingen blijven deze sessie zichtbaar."); }
    setSettingsReady(true);
  }, [production, shared]);
  useEffect(() => {
    if (shared || !settingsReady) return;
    try {
      if (source.mode === "live") savedMappings.current = Object.fromEntries(Object.entries(choices).map(([id, choice]) => [id, {
        recipeId: choice.recipeId, productionItemId: choice.productionItemId, checked: choice.checked,
      }]));
      localStorage.setItem(ADJUSTMENTS_STORAGE_KEY, JSON.stringify({ version: 1, growth, mappings: savedMappings.current,
        adjustments: Object.fromEntries(Object.entries(choices).filter(([, choice]) => choice.adjustment).map(([id, choice]) => [id, choice.adjustment])) }));
    } catch { setMessage("Bijstellingen konden niet worden bewaard. Houd deze pagina open."); }
  }, [choices, growth, settingsReady, source.mode, shared]);
  useEffect(() => {
    const resize = () => setPageSize(window.innerWidth <= 650 ? 10 : Math.max(10, Math.min(28, Math.floor((window.innerHeight - 260) / 44))));
    resize(); window.addEventListener("resize", resize);
    return () => { window.removeEventListener("resize", resize); controller.current?.abort(); };
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setActualDate(todayInAmsterdam()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (source.mode !== "live" || shared) return;
    let pending: AbortController | null = null;
    const refresh = async () => {
      if (pending || document.visibilityState !== "visible" || !navigator.onLine) return;
      const abort = new AbortController(); pending = abort;
      try { const next = await readCampaignReceipts(abort.signal); if (!abort.signal.aborted) setReceipts(next); }
      catch { if (!abort.signal.aborted) setReceipts(current => ({ ...current, available: false, error: "Bonnen niet bereikbaar" })); }
      finally { pending = null; }
    };
    const timer = window.setInterval(() => void refresh(), 60_000);
    const visible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", visible); window.addEventListener("online", visible);
    return () => { window.clearInterval(timer); pending?.abort(); document.removeEventListener("visibilitychange", visible); window.removeEventListener("online", visible); };
  }, [source.mode, shared]);
  const acceptSharedSettings = useCallback((next: SharedForecastSettings) => {
    if (next.version !== 1 || next.revision <= (sharedRef.current?.revision ?? -1)) return;
    sharedRef.current = next;
    setStockCounts(next.stockCounts || {});
    setPreviousCounts(next.previousStockCounts || {});
    setGrowth(next.growth);
    setChoices(current => choicesFromSettings(products, next, current));
  }, [products]);
  const refreshShared = useCallback(async (signal: AbortSignal, settingsOnly: boolean) => {
    const response = await fetch(`/api/productie/kerstvoorraad${settingsOnly ? "?settings=1" : ""}`, { cache: "no-store", signal });
    if (!response.ok) throw Error("Verbinding onderbroken. Ververs om de actuele gegevens te laden.");
    const next = await response.json();
    if (signal.aborted) return;
    acceptSharedSettings(next.sharedSettings);
    setMessage(current => current.startsWith("Verbinding onderbroken") ? "" : current);
    if (!settingsOnly) {
      if (!next.productionError || next.production?.items?.length) {
        setSource(current => (next.production.inventoryRevision ?? -1) >= (current.inventoryRevision ?? -1) ? next.production : current); setRecipes(next.production.recipes);
      }
      setOrderStand(next.orderStand ?? null);
      setReceipts(next.campaignReceipts);
      setActualDate(todayInAmsterdam());
      if (next.productionError) setMessage(next.productionError);
    }
  }, [acceptSharedSettings]);
  useEffect(() => {
    if (!shared) return;
    let pending: AbortController | null = null;
    let lastProduction = 0;
    const refresh = async () => {
      if (pending || savingRef.current || document.visibilityState !== "visible" || !navigator.onLine) return;
      const abort = new AbortController(); pending = abort;
      const settingsOnly = Date.now() - lastProduction < 60_000;
      try {
        await refreshShared(abort.signal, settingsOnly);
        if (!settingsOnly) lastProduction = Date.now();
      } catch {
        if (!abort.signal.aborted) {
          setMessage("Verbinding onderbroken · actuele gegevens worden opnieuw opgehaald");
          setReceipts(current => ({ ...current, available: false, error: "Bonnen niet bereikbaar" }));
        }
      }
      finally { pending = null; }
    };
    const timer = window.setInterval(() => void refresh(), 15_000);
    const visible = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", visible); window.addEventListener("online", visible);
    return () => { window.clearInterval(timer); pending?.abort(); document.removeEventListener("visibilitychange", visible); window.removeEventListener("online", visible); };
  }, [shared, refreshShared]);
  async function saveShared(command: ForecastCommand) {
    if (savingRef.current) throw Error("Wacht tot de vorige bijstelling is opgeslagen.");
    savingRef.current = true; setSaving(true); setMessage("Opslaan…");
    try {
      const response = await fetch("/api/productie/kerstvoorraad", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command) });
      const data = await response.json();
      if (!response.ok) throw Error(data.message || "Opslaan mislukt. Je invoer blijft staan.");
      acceptSharedSettings(data.sharedSettings);
      setMessage("Opgeslagen · gedeeld met de bakkerij");
    } catch (failure) {
      setMessage(failure instanceof Error ? failure.message : "Opslaan mislukt.");
      throw failure;
    } finally { savingRef.current = false; setSaving(false); }
  }
  async function saveProduct(id: string, choice: ProductChoice, previous: ProductChoice) {
    if (shared) await saveShared({ kind: "product", productId: id, value: forecastProductSettings(choice), previous: forecastProductSettings(previous) });
    else { setChoices(current => ({ ...current, [id]: choice })); setMessage("Proef aangepast · alleen lokaal bewaard"); }
  }
  async function saveCount(input: StockCountInput, row: OverviewRow, previousDirectId: string | null) {
    if (!row.stock || source.mode === "example") {
      const count = { id: input.id, quantity: input.quantity, date: input.date, who: input.who, productKey: countProductKey(row.currentProduct) };
      if (shared) await saveShared({ kind: "count", productId: row.product.id, previousId: previousDirectId, count });
      else {
        const previous = stockCounts[row.product.id];
        if (previous) setPreviousCounts(current => ({ ...current, [row.product.id]: [...(current[row.product.id] || []), previous] }));
        setStockCounts(current => ({ ...current, [row.product.id]: count }));
      }
      setCountId(null);
      return;
    }
    if (savingRef.current) throw Error("Wacht tot de vorige wijziging is opgeslagen.");
    savingRef.current = true; setSaving(true);
    try {
      const overview = await registerStockCount(input);
      setSource(current => ({ ...current, overview, history: overview.history ?? current.history, inventoryRevision: overview.revision }));
      setCountId(null);
      setMessage(`Opgeslagen · ${number(input.quantity)} stuks geteld op ${dateLabel(input.date)}`);
    } finally { savingRef.current = false; setSaving(false); }
  }
  async function changeGrowth(value: number) {
    if (shared) await saveShared({ kind: "growth", value, previous: growth }).catch(() => undefined);
    else setGrowth(value);
  }
  const coverage = useMemo(() => campaignWindow(receipts, viewDate), [receipts, viewDate]);
  const rows = useMemo<OverviewRow[]>(() => {
    const stockWindows = new Map<string, CampaignWindow>([[addDays(viewDate, -1), coverage]]);
    const currentProducts = mappedProductsFor2026(products, choices, growth);
    const result = products.map((product, index) => {
      const choice = choices[product.id] || emptyChoice();
      const currentProduct = currentProducts[index];
      const stock = productInventory(currentProduct, choice, source);
      const recipeId = choice.recipeId || source.items.find(item => item.id === stock?.itemId)?.recipeId || "";
      const projection = productProjection(product, choice, growth);
      const bakery = bakeryBalance(currentProduct, projection.period, viewDate, stock, stockCounts[product.id], through => {
        if (!stockWindows.has(through)) stockWindows.set(through, campaignWindow(receipts, addDays(through, 1)));
        return stockDemand(currentProduct, projection.period, projection.week52, receipts, viewDate, stockWindows.get(through)!);
      });
      return { product, currentProduct, choice, stock, bakery, recipeId, projection: projection.period,
        paceAlert: dispatchPaceAlert(projection.period, projection.week52, bakery.need),
        recipeIssue: recipeIssue(currentProduct, recipeId, recipes), week52: projection.week52, forecastIssue: projection.issue };
    });
    const stockUses = new Map<string, number>();
    for (const row of result) if (row.stock && !hiddenStockProduct(row.product, row.choice) && includeInStockOverview(row.product, growth)) stockUses.set(row.stock.itemId, (stockUses.get(row.stock.itemId) || 0) + 1);
    return result.map(row => row.stock && (stockUses.get(row.stock.itemId) || 0) > 1
      ? { ...row, sharedStock: true, bakery: { ...row.bakery, toMake: null, weekToMake: null, balance: null, note: "Voorraad over varianten verdelen" } } : row);
  }, [products, choices, source, recipes, growth, receipts, viewDate, stockCounts, coverage]);
  const orders = useMemo(() => {
    const active = rows.filter(row => !hiddenStockProduct(row.product, row.choice) && includeInStockOverview(row.product, growth));
    const selected = active.map(row => row.currentProduct);
    const { quantities, other, review } = planningOrders(selected, orderStand);
    const shop23 = shopPlan ? planningOrders(selected, { items: shopPlan.dec23 }, true).quantities : null;
    const shop24 = shopPlan ? planningOrders(selected, { items: shopPlan.dec24 }, true).quantities : null;
    const signals = new Map<string, NonNullable<ReturnType<typeof orderSignal>>>();
    for (const row of active) {
      const quantity = quantities.get(row.product.id);
      const signal = orderSignal(quantity?.amount ?? null, row.week52, row.choice.adjustment?.totalOnly || isChristmasRobijn(row.currentProduct) ? row.projection : null);
      if (signal) signals.set(row.product.id, signal);
    }
    return { quantities, other, review, signals, shop23, shop24 };
  }, [rows, growth, orderStand, shopPlan]);
  const [preparingDecorationPrint, setPreparingDecorationPrint] = useState(false);
  async function downloadDecorations() {
    setPreparingDecorationPrint(true);
    try {
      const [{ chocolateDecorations }, { chocolateDecorationPdf }, logo] = await Promise.all([
        import("./chocolateDecorations"), import("./chocolateDecorationPdf"), fetch("/STRIK_LOGO_2021_BW.png"),
      ]);
      if (!logo.ok) throw Error();
      const report = chocolateDecorations(rows.filter(row => !hiddenStockProduct(row.product, row.choice)), receipts, viewDate);
      const pdf = await chocolateDecorationPdf(report, new Uint8Array(await logo.arrayBuffer()), viewDate);
      const url = URL.createObjectURL(new Blob([new Uint8Array(pdf)], { type: "application/pdf" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `Chocoladedecoratie-vanaf-${viewDate}.pdf`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      setMessage("De decoratielijst kon niet worden gemaakt. Probeer het opnieuw.");
    } finally {
      setPreparingDecorationPrint(false);
    }
  }
  const recordedCounts = useMemo(() => {
    const itemNames = new Map(source.items.map(item => [item.id, item.name]));
    const counts = (source.history || []).map(entry => ({
      id: entry.id, date: entry.date, at: entry.at, name: itemNames.get(entry.itemId) || entry.itemId,
      quantity: entry.stockUse?.countedQuantity ?? entry.quantity, unit: entry.unit, who: entry.who, origin: "Voorraadbeheer",
    }));
    for (const [id, latest] of Object.entries(stockCounts)) {
      for (const entry of [...(previousCounts[id] || []), latest]) {
        let name = id, unit = "stuks";
        try {
          const identity = JSON.parse(entry.productKey);
          if (Array.isArray(identity)) { name = identity[0] || id; unit = identity[3] || unit; }
        } catch { /* Older records without a stored display name retain the product ID. */ }
        counts.push({ id: `${id}:${entry.id}`, date: entry.date, at: entry.recordedAt || "", name, quantity: entry.quantity, unit, who: entry.who, origin: "Feestdagenplanning" });
      }
    }
    return counts.sort((a, b) => b.date.localeCompare(a.date) || b.at.localeCompare(a.at) || a.name.localeCompare(b.name, "nl"));
  }, [source.items, source.history, stockCounts, previousCounts]);
  const filtered = rows.filter(row => {
    const balance = row.bakery.balance;
    const band = salesVolume(row.product);
    return (status === "hidden" ? hiddenStockProduct(row.product, row.choice) : !hiddenStockProduct(row.product, row.choice) && includeInStockOverview(row.product, growth))
      && (group === "all" || row.product.group === group || (group === "kerstbakkerij" || group === "bak") && isChristmasBakery(row.currentProduct) || group === "kerst" && alsoInChristmasAssortment(row.currentProduct))
      && (department === "all" || row.product.department === department)
      && (volume === "all" || band === volume || group === "kerst" && !!christmasCakeVariant(row.product))
      && (status === "all" || status === "hidden" || (status === "recipe" && (!!row.recipeIssue || !row.choice.checked) || status === "stock" && balance === null || status === "week52" && row.week52 === null || status === "ahead" && !!row.paceAlert || status === "orders" && orders.signals.has(row.product.id)))
      && matchesProductionSearch(query, [row.currentProduct.name, row.currentProduct.cashCode, row.product.name, row.product.cashCode, row.product.bakeCode, ...(row.product.searchNames || [])]);
  }).sort((a, b) => compareStockProducts(a.currentProduct, b.currentProduct));
  const lastPage = Math.max(0, Math.ceil(filtered.length / pageSize) - 1), currentPage = Math.min(page, lastPage);
  const selected = rows.find(row => row.product.id === productId);
  const counting = rows.find(row => row.product.id === countId);
  const removing = rows.find(row => row.product.id === removeId);
  const hiddenCount = rows.filter(row => hiddenStockProduct(row.product, row.choice)).length;
  const changeFilter = (action: () => void) => { action(); setPage(0); };
  async function hideProduct(id: string, hidden: boolean) {
    const previous = choices[id] || emptyChoice();
    try {
      await saveProduct(id, { ...previous, adjustment: { ...previous.adjustment, hidden } }, previous);
      setRemoveId(null);
      setMessage(hidden ? "Product weggelaten · terugzetten via ‘Weggelaten’" : "Product teruggezet");
    } catch { /* Keep the confirmation visible when saving fails. */ }
  }
  function reset() {
    controller.current?.abort();
    const defaults = parseForecastSettings(null);
    savedMappings.current = {};
    setChoices(Object.fromEntries(Object.entries(exampleChoices(products)).map(([id, choice]) => [id, {
      ...choice, ...(defaults.adjustments[id]?.name2026 ? { recipeId: "", productionItemId: undefined, checked: false } : {}), adjustment: defaults.adjustments[id],
    }]))); setGrowth(defaults.growth); setRecipes(exampleRecipes);
    setStockCounts({}); setPreviousCounts({});
    setSource(exampleProduction(products, exampleChoices(products), exampleRecipes));
    setReceipts(exampleCampaignReceipts(products)); setDemoDate(null);
    setMessage("Voorbeelden hersteld"); setBusy(false);
  }
  async function loadProduction() {
    controller.current?.abort(); const abort = new AbortController(); controller.current = abort;
    setBusy(true); setMessage("");
    try {
      if (shared) { await refreshShared(abort.signal, false); setMessage("Productie en bonnen bijgewerkt"); return; }
      const receiptReading = readCampaignReceipts(abort.signal).catch((): CampaignReceipts => ({ mode: "live", available: false, days: [], error: "Bonnen niet bereikbaar" }));
      const responses = await Promise.all([fetch("/api/productie/voorraad", { cache: "no-store", signal: abort.signal }), fetch("/api/productie", { cache: "no-store", signal: abort.signal })]);
      if (responses.some(response => response.status === 401 || response.status === 403)) throw Error("Log in om productiegegevens te lezen.");
      if (responses.some(response => !response.ok)) throw Error("Productiegegevens zijn nu niet bereikbaar. De huidige gegevens blijven staan.");
      const [inventory, production] = await Promise.all(responses.map(response => response.json())) as [StockOverview, { state: PreviewState; recipes: DemoRecipe[] }];
      if (!Array.isArray(inventory.rows) || !Array.isArray(production.state?.items) || !Array.isArray(production.recipes)) throw Error("De productiegegevens hebben geen herkenbaar formaat.");
      if (abort.signal.aborted) return;
      const next: ProductionReading = { mode: "live", overview: inventory, items: production.state.items, recipes: production.recipes, inventoryRevision: (inventory as StockOverview & { revision?: number }).revision };
      const nextReceipts = await receiptReading;
      if (abort.signal.aborted) return;
      setReceipts(nextReceipts); setDemoDate(null); setActualDate(todayInAmsterdam());
      setSource(next); setRecipes(next.recipes);
      setChoices(current => Object.fromEntries(products.map(product => {
        const old = { ...(current[product.id] || emptyChoice()), ...(source.mode === "example" ? savedMappings.current[product.id] : {}) };
        const currentProduct = productFor2026(product, old);
        const stock = productInventory(currentProduct, { ...emptyChoice(), productionItemId: old.productionItemId }, next);
        const recipeId = next.recipes.some(recipe => recipe.id === old.recipeId) ? old.recipeId : next.items.find(item => item.id === stock?.itemId)?.recipeId || "";
        return [product.id, { ...emptyChoice(), adjustment: old.adjustment, week52Base: old.week52Base, productionItemId: stock?.itemId, recipeId, checked: old.recipeId === recipeId && old.productionItemId === stock?.itemId && old.checked }];
      })));
      setMessage(nextReceipts.available ? "Productie en bonnen ingelezen · bonnen verversen elke minuut" : "Productie ingelezen · bonnen zijn nog niet bereikbaar");
    } catch (failure) {
      if (!abort.signal.aborted) setMessage(failure instanceof Error ? failure.message : "Inlezen mislukt.");
    } finally { if (!abort.signal.aborted) setBusy(false); }
  }
  return <main className={s.shell}>
    {!xl && <aside className={s.sidebar}><ProductionWordmark className={s.logo} /><Link href={planningHref}><Icon name="grid" />Weekplanning</Link><Link href={returnHref}><Icon name="gift" />Feestdagen</Link><span className={s.sideActive}><Icon name="stock" />Kerstvoorraad</span></aside>}
    <section className={s.content}>
      <div className={s.topReserve} aria-hidden="true" />
      <header className={s.header}>
        <div className={s.title}>{xl && <ProductionWordmark className={s.miniLogo} />}<div><span>STRAK VOOR KERST</span><h1>Kerstvoorraad <small>2026</small></h1></div></div>
        <div className={s.headerDate}>Seizoen 2026</div><span className={s.previewBadge}>{shared ? "Gedeeld" : "Lokale preview"}</span>
      </header>
      <details className={s.forecastIntro}>
        <summary>Prognose 16 nov – 31 dec · basis 2025 {upliftLabel(growth)}</summary>
        <p><b>Seizoensprognose</b> is de verwachte afzet van 16 november t/m 31 december 2026. De kerstweek (21–27 december) zit al in dat totaal.</p>
        <p>De basis is de winkelverkoop (Cash-it, exclusief Wijchen) en verkoop op factuur (Bake-it) uit 2025, met {upliftLabel(growth)} verwachte groei. Bij een eigen doel staat ‘Handmatig’.</p>
        {shared && <p>Winkelprognose toont de losse verkoop per dag uit de winkellijsten, in de productie-eenheid van het artikel. Deze aantallen vallen binnen de kerstweek. Ze tellen niet extra mee bij de bestellingen of bij ‘Nog te maken’.</p>}
      {shared && <p>Tot nu toe besteld telt de winkellijsten en bestellingen op naam voor 24 december. Vanaf 80% van de kerstweekprognose verschijnt een signaal. Bij producten met alleen een seizoensdoel geldt dat doel.</p>}
      </details>
      <div className={s.sourceBar}><span>{source.mode === "example" ? "Voorbeeldbonnen" : "Dagstartbonnen per artikel"} · {coverage.problem || (coverage.through ? `16 nov t/m ${dateLabel(coverage.through)}` : "vanaf 16 nov")}</span>{source.mode === "example" && <label className={s.demoDate}>Proefdatum<input aria-label="Proefdatum voor bonnenteller" type="date" min="2026-11-01" max="2027-01-01" value={viewDate} onInput={event => { setDemoDate(event.currentTarget.value || null); setPage(0); }} onChange={event => { setDemoDate(event.target.value || null); setPage(0); }} /></label>}<span>{[week52Error, coverage.missingDays ? `${coverage.missingDays} dagen zonder bonnen` : "", coverage.unresolvedLines ? "bonregels zonder herkenbaar aantal of artikel" : ""].filter(Boolean).join(" · ")}</span></div>
      {shared && <div className={s.orderSource}>
        <span>{orderStand ? `Besteld voor 24 dec · stand ${dateLabel(orderStand.printed.slice(0, 10))} om ${orderStand.printed.slice(11, 16)}` : "Bestelstand voor 24 dec niet beschikbaar"}</span>
        {orderStand && <button type="button" aria-pressed={status === "orders"} onClick={() => changeFilter(() => {
          setStatus(status === "orders" ? "all" : "orders"); setGroup("all"); setDepartment("all"); setVolume("all"); setQuery("");
        })}>Bestelsignalen ({orders.signals.size})</button>}
      </div>}
      <section className={s.board} aria-label="Kerstvoorraad overzicht">
        <div className={s.toolbar}>
          {shared && <button className={s.secondary} type="button" disabled={saving || preparingDecorationPrint || !!error} onClick={() => void downloadDecorations()}><Icon name="chocolate" size={16} />{preparingDecorationPrint ? "PDF maken…" : "Decoratielijst (PDF)"}</button>}
          <div className={s.segment} aria-label="Productcategorie">{[{ id: "all", name: "Alles" }, stockCategories[0], { id: "kerstbakkerij", name: "Kerstbakkerij" }, ...stockCategories.slice(1)].map(filter => <button type="button" key={filter.id} aria-pressed={group === filter.id} onClick={() => changeFilter(() => { setGroup(filter.id); setVolume("all"); if (filter.id === "kerst" || filter.id === "kerstbakkerij") { setDepartment("all"); setStatus("all"); setQuery(""); } })}>{filter.name}</button>)}</div>
          <label className={s.search}><Icon name="search" size={18} /><input aria-label="Zoek product of artikelnummer" placeholder="Zoek product of nummer…" value={query} onChange={event => changeFilter(() => { setQuery(event.target.value); setVolume("all"); })} /></label>
          <details className={s.filterOptions}><summary>Meer filters</summary><div>
          <select aria-label="Afdeling" value={department} onChange={event => changeFilter(() => setDepartment(event.target.value))}><option value="all">Alle afdelingen</option><option value="patisserie">Patisserie</option><option value="bak">Bak</option><option value="chocolade">Chocolade</option></select>
          <select aria-label="Controlefilter" value={status} onChange={event => changeFilter(() => { setStatus(event.target.value); if (event.target.value === "hidden") { setGroup("all"); setDepartment("all"); setVolume("all"); setQuery(""); } })}><option value="all">Alle statussen</option><option value="ahead">Voor op prognose</option>{shared && <option value="orders">Bestelsignalen 24 dec</option>}<option value="recipe">Recept controleren</option><option value="stock">Voorraad onbekend</option><option value="week52">Week 52 controleren</option><option value="hidden">Weggelaten ({hiddenCount})</option></select>
          <select aria-label="Verkoopvolume" value={volume} onChange={event => changeFilter(() => setVolume(event.target.value))}><option value="all">Alle volumes</option><option value="high">Hardlopers</option><option value="medium">Gemiddeld</option><option value="low">Klein volume</option></select>
          <label className={s.growth}>Groei<select aria-label="Groei" value={growth} disabled={saving} onChange={event => void changeGrowth(Number(event.target.value))}><option value={0}>0%</option><option value={5}>+5%</option><option value={8}>+8%</option><option value={10}>+10%</option><option value={15}>+15%</option></select></label></div></details>
        </div>
        <div className={s.tableWrap}>
          <table className={s.bakerTable}>
            <thead><tr>
              <th scope="col">Product</th>
              <th scope="col">Seizoensprognose<small>16 nov – 31 dec</small></th>
              <th scope="col">Waarvan kerstweek<small>21–27 dec · week 52</small></th>
              {shared && <th scope="col">Tot nu toe besteld<small>Voor 24 dec</small></th>}
              <th scope="col">Uitgeleverd<small>{coverage.through ? `Standaard t/m ${dateLabel(coverage.through)}` : "Dagstartbonnen"}</small></th>
              <th scope="col">Voorraad<small>Aantal · teldatum</small></th>
              <th scope="col">Nog te maken<small>Vanaf {dateLabel(viewDate)} t/m 31 dec</small></th>
            </tr></thead>
            <tbody>{filtered.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(row => {
              const { need, count, balance, toMake, provisional, note, through } = row.bakery;
              const unit = row.currentProduct.quantityLabel || "stuks";
              const ordered = orders.quantities.get(row.product.id);
              const shop23 = orders.shop23?.get(row.product.id);
              const shop24 = orders.shop24?.get(row.product.id);
              const signal = orders.signals.get(row.product.id);
              const made = totalProductionMade(row.choice, row.projection);
              const checkNote = row.projection === null && !need.christmas ? "Prognose invullen" : need.remaining === null || count ? note : null;
              return <tr key={row.product.id}>
                <td><button className={s.productButton} onClick={() => setProductId(row.product.id)}><b>{row.currentProduct.name}</b></button>
                  {row.choice.adjustment?.totalOnly && <label className={s.madeToggle}><input type="checkbox" checked={made} disabled={saving || row.projection === null}
                    onChange={event => void saveProduct(row.product.id, { ...row.choice, adjustment: { ...row.choice.adjustment, madeTotal: event.target.checked ? row.projection ?? undefined : undefined } }, row.choice).catch(() => undefined)} />Hele doel gemaakt</label>}
                  {!christmasCakeVariant(row.product) && <button className={s.removeButton} title="Zichtbaarheid aanpassen" aria-label={`${row.choice.adjustment?.hidden ? "Terugzetten" : "Weglaten"} ${row.currentProduct.name}`} disabled={saving}
                    onClick={() => row.choice.adjustment?.hidden ? void hideProduct(row.product.id, false) : setRemoveId(row.product.id)}><Icon name={row.choice.adjustment?.hidden ? "refresh" : "trash"} size={14} /></button>}
                </td>
                <td data-label="Seizoen"><b>{number(row.projection)}</b>
                  {row.choice.adjustment?.periodTotal !== undefined ? <small>Handmatig</small> : row.choice.adjustment?.growthPercent !== undefined && <small>{upliftLabel(row.choice.adjustment.growthPercent)}</small>}
                </td>
                <td data-label="Kerstweek"><b>{number(row.week52)}</b>
                  {(shop23 || shop24) && <small><strong>Winkelprognose</strong>
                    {shop23 && <span className="block">23 dec · {shop23.complete ? "" : "≥ "}{number(shop23.amount)} {unit}</span>}
                    {shop24 && <span className="block">24 dec · {shop24.complete ? "" : "≥ "}{number(shop24.amount)} {unit}</span>}
                  </small>}
                  {row.forecastIssue ? <small>Weekdoel controleren</small> : row.choice.adjustment?.week52Total !== undefined && <small>Handmatig</small>}
                </td>
                {shared && <td data-label="Besteld · 24 dec">
                  <b>{ordered && (ordered.complete || ordered.amount > 0) ? `${ordered.complete ? "" : "≥ "}${number(ordered.amount)}` : "—"}</b>
                  {ordered && !ordered.complete && <small>Koppeling controleren</small>}
                  {signal && <span className={s.orderSignal} data-level={signal.level}><b aria-hidden="true">!</b> {signal.label}</span>}
                </td>}
                <td data-label="Uitgeleverd" title={need.note}><div className={s.issuedLine}><b>{number(need.issued)}</b>
                  {row.paceAlert && <DispatchSignal alert={row.paceAlert} need={need} name={row.currentProduct.name} unit={unit} />}</div>
                  {need.issued !== null && need.through && need.through !== coverage.through && <small>t/m {dateLabel(need.through)}</small>}
                </td>
                <td data-label="Voorraad">
                  <button type="button" className={s.countButton} aria-label={`Voorraad tellen ${row.currentProduct.name}${count ? ` · ${number(row.bakery.countedQuantity)} ${unit} geteld op ${dateLabel(count.date)}` : ""}`} disabled={saving} onClick={() => setCountId(row.product.id)}>
                    <Icon name="stock" size={14} />{count ? <><b>{number(row.bakery.countedQuantity)}{unit !== "stuks" && ` ${unit}`}</b><time dateTime={count.date}>{dateLabel(count.date)}</time></> : "Tellen"}
                  </button>
                  {balance !== null && count?.date !== through && <small>Stand {dateLabel(through)} · {provisional ? "ca. " : ""}{number(balance)} {unit}</small>}
                </td>
                <td className={s.workQuantity} data-label="Nog te maken">{toMake !== null ? <><strong title={countFormula(need, balance)}>{provisional ? "ca. " : ""}{number(toMake)}{unit !== "stuks" && ` ${unit}`}</strong>
                  {row.bakery.weekOnly ? <span className={s.orderSignal} title={need.note}>! {weekWarning(need)}</span>
                    : row.bakery.weekToMake !== null && <small>{need.christmas?.setsMinimum ? "Kerstweek" : `Waarvan ${number(row.bakery.weekToMake)} voor de kerstweek`}</small>}</>
                  : made && !count ? <><strong>0</strong><small>Hele doel afgevinkt</small></>
                  : checkNote ? <small>{checkNote}</small> : <span aria-label="Eerst voorraad tellen" title="Eerst voorraad tellen">—</span>}
                </td>
              </tr>;
            })}</tbody>
          </table>{!filtered.length && <p className={s.empty}>Geen producten in deze selectie.</p>}</div>
        <div className={s.pager}><span>{filtered.length} producten · aantallen in stuks, tenzij anders vermeld</span><div><button type="button" className={s.iconButton} disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)} aria-label="Vorige producten"><Icon name="back" /></button><b>{currentPage + 1} / {lastPage + 1}</b><button type="button" className={s.iconButton} disabled={currentPage === lastPage} onClick={() => setPage(currentPage + 1)} aria-label="Volgende producten"><Icon name="arrow" /></button></div></div>
      </section>
      {shared && <>
        <OrderedArticleList title="Controleer artikel of formaat" items={orders.review}>
          Deze bestellingen voor 24 december hebben een bekend artikelnummer. Controleer bij welke planregel de variant of verpakking hoort.
        </OrderedArticleList>
        <OrderedArticleList title="Besteld buiten de planning" items={orders.other}>
          Deze artikelen staan in de matrix voor 24 december. Het aantal is weergegeven in de besteleenheid.
        </OrderedArticleList>
      </>}
      <details className={s.countRegister}><summary>Eerdere tellingen ({recordedCounts.length})</summary>
        {recordedCounts.length ? <ul>{recordedCounts.map(entry => <li key={entry.id}>
          <div><b>{entry.name}</b><small>{entry.origin} · {entry.who}</small></div>
          <time dateTime={entry.date}>{dateLabel(entry.date)} {entry.date.slice(0,4)}</time><strong>{number(entry.quantity)} {entry.unit}</strong>
        </li>)}</ul> : <p>Er zijn nog geen tellingen opgehaald.</p>}
      </details>
      <p className={s.sourceNote}>De hoogste resterende prognose geldt. De voorraad gaat er één keer af. ‘Ca.’ betekent dat het aantal een schatting is. Controleer bij ‘Zonder aftrek van bonnen’ eerst de uitleveringen.</p>
      <footer className={s.bottomBar}>
        <Link href={returnHref}><Icon name="back" size={17} />Feestdagen</Link>
        <span role="status">{error || message || (shared ? "Bijstellingen gedeeld · automatisch bijgewerkt" : "Klik op een product of prognose om bij te stellen · bijstellingen bewaard op deze browser")}</span>
        <button type="button" className={s.secondary} disabled={busy} onClick={() => void loadProduction()}><Icon name="refresh" size={17} />{busy ? "Inlezen…" : "Productie ophalen"}</button>
        <button type="button" className={s.secondary} aria-pressed={xl} onClick={() => setXl(value => !value)}><Icon name="screen" size={17} />XL weergave</button>
        {source.mode === "example" && <button type="button" className={s.iconButton} onClick={reset} aria-label="Proef herstellen" title="Proef herstellen"><Icon name="refresh" size={17} /></button>}
      </footer>
    </section>
    {selected?.choice.adjustment?.totalOnly && <Dialog title={selected.currentProduct.name} onClose={() => setProductId(null)}>
      <TotalProductionEditor key={selected.product.id} row={selected} growth={growth} onClose={() => setProductId(null)}
        onSave={async (choice, previous) => { await saveProduct(selected.product.id, choice, previous); setProductId(null); }} />
    </Dialog>}
    {selected && !selected.choice.adjustment?.totalOnly && <ProductDetails key={selected.product.id} row={selected} source={source} receipts={receipts} today={viewDate} recipes={recipes} growth={growth} shared={shared} onCount={() => { setProductId(null); setCountId(selected.product.id); }} onClose={() => setProductId(null)} onSave={async (choice, previous) => { await saveProduct(selected.product.id, choice, previous); setProductId(null); }} />}
    {counting && <StockCountDialog key={counting.product.id} row={counting} today={viewDate} receipts={receipts} directCountId={stockCounts[counting.product.id]?.id ?? null} onSave={saveCount} onClose={() => setCountId(null)} />}
    {removing && <Dialog title="Product weglaten?" onClose={() => setRemoveId(null)}><div className={s.editor}><p><b>{removing.currentProduct.name}</b></p><p className={s.small}>Dit product verdwijnt uit je kerstvoorraadoverzicht. Je kunt het via het filter ‘Weggelaten’ terugzetten.</p><footer className={s.dialogFooter}><button type="button" className={s.secondary} onClick={() => setRemoveId(null)}>Annuleren</button><button type="button" className={s.primary} disabled={saving} onClick={() => void hideProduct(removing.product.id, true)}>Product weglaten</button></footer></div></Dialog>}
  </main>;
}
