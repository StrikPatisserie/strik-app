"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { defaultProductionSteps, type Item } from "./planning";
import ProductionStepsField from "./ProductionStepsField";
import type { IngredientView } from "./workspaceData";
import { WORK_RECIPE_UNITS, workRecipeComponentError, type WorkRecipeComponent, type WorkRecipeInput } from "./workRecipe";
import SearchableChoice from "./SearchableChoice";
import s from "./requests.module.css";
import recipeStyle from "./QuickRecipeForm.module.css";
import { clearRecipeDraft, readRecipeDraft, recipeDraftKey, writeRecipeDraft } from "./recipeDraftStorage";
import RecipeLineOrder, { moveRecipeLine } from "./RecipeLineOrder";

type ComponentRow = Omit<WorkRecipeComponent, "quantity"> & { key: number; quantity: string };
type LoadedRecipe = {
  draft: WorkRecipeInput;
  revision: number;
  recipeRevision: number;
  semiFinished: { id: string; name: string }[];
  notice?: string;
  requiresPermanent?: boolean;
};
type RecipeFields = { who: string; yield: string; instructions: string; workInstructions: string; finishingInstructions: string };
type QuickBackup = {
  fields: RecipeFields; rows: ComponentRow[]; steps: string[]; scope: "once" | "permanent";
  revision: number; recipeRevision: number;
};
type Props = {
  accountId?: string;
  taskId?: string;
  item: Item;
  ingredients: IngredientView[];
  getRevision: () => number;
  recipeRevision: number;
  onSaved: () => Promise<void>;
  onClose: () => void;
};

export default function QuickRecipeForm({ accountId, item, ingredients, getRevision, recipeRevision, onSaved, onClose, taskId }: Props) {
  const storageKey = recipeDraftKey(accountId, "werkrecept", item.id, item.recipeId || "", taskId || "");
  const [fields, setFields] = useState<RecipeFields>({ who: "", yield: "", instructions: "", workInstructions: "", finishingInstructions: "" });
  const [dirty, setDirty] = useState(false);
  const [restored, setRestored] = useState(false);
  const [backupWarning, setBackupWarning] = useState(false);
  const editing = Boolean(item.recipeId);
  const revisionAtOpen = useRef(getRevision());
  const recipesAtOpen = useRef(recipeRevision);
  const nextRow = useRef(1);
  const [rows, setRows] = useState<ComponentRow[]>([{ key: 0, kind: "ingredient", linkedId: "", quantity: "", unit: "gram" }]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showValidation, setShowValidation] = useState(false);
  const [scope, setScope] = useState<"once" | "permanent">(taskId && editing ? "once" : "permanent");
  const [loaded, setLoaded] = useState<LoadedRecipe | null>(null);
  const [defaultSteps] = useState(() => item.productionSteps || defaultProductionSteps(item) || ["Produceren"]);
  const [productionSteps, setProductionSteps] = useState(defaultSteps);

  useEffect(() => {
    const backup = readRecipeDraft<QuickBackup>(storageKey);
    function restore(saved: QuickBackup, requiresPermanent = false) {
      setRows(saved.rows);
      nextRow.current = Math.max(0, ...saved.rows.map(row => row.key)) + 1;
      setFields(saved.fields);
      setProductionSteps(saved.steps);
      setScope(requiresPermanent ? "permanent" : saved.scope);
      revisionAtOpen.current = saved.revision;
      recipesAtOpen.current = saved.recipeRevision;
      setRestored(true);
      setDirty(true);
    }
    const usable = backup?.fields && Array.isArray(backup.rows) && Array.isArray(backup.steps);
    if (!item.recipeId) {
      if (usable) restore(backup);
      return;
    }
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch(`/api/productie/snel-recept?itemId=${encodeURIComponent(item.id)}${taskId ? `&taskId=${encodeURIComponent(taskId)}` : ""}`, { cache: "no-store" });
        const data = await response.json() as LoadedRecipe & { message?: string };
        if (!response.ok) throw Error(data.message || "Werkrecept laden mislukt.");
        if (cancelled) return;
        const components: ComponentRow[] = [
          ...data.draft.ingredients.map(line => ({ kind: "ingredient" as const, linkedId: line.ingredientId || "", quantity: Number.isFinite(line.quantity) ? String(line.quantity) : "", unit: line.unit || "", label: line.label, sortOrder: line.sortOrder, sourceIndex: line.sourceIndex })),
          ...data.draft.semiFinishedItems.map(line => ({ kind: "semiFinished" as const, linkedId: line.recipeId || "", quantity: Number.isFinite(line.quantity) ? String(line.quantity) : "", unit: line.unit || "", label: line.label, sortOrder: line.sortOrder, sourceIndex: line.sourceIndex })),
        ].map((line, key) => ({ ...line, key })).sort((a, b) => (a.sortOrder ?? a.key) - (b.sortOrder ?? b.key));
        nextRow.current = components.length;
        setRows(components);
        setLoaded(data);
        if (usable) { restore(backup, data.requiresPermanent); return; }
        revisionAtOpen.current = data.revision;
        recipesAtOpen.current = data.recipeRevision;
        setFields({ who: "", yield: String(data.draft.yield ?? ""), instructions: data.draft.instructions || "", workInstructions: data.draft.workInstructions || "", finishingInstructions: data.draft.finishingInstructions || "" });
        setProductionSteps(data.draft.productionSteps || defaultSteps);
        if (data.requiresPermanent) setScope("permanent");
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      }
    }
    void load();
    return () => { cancelled = true; };
  }, [item.id, item.recipeId, taskId, defaultSteps, storageKey]);

  useEffect(() => {
    if (!dirty || !storageKey) return;
    const ok = writeRecipeDraft<QuickBackup>(storageKey, { fields, rows, scope, steps: productionSteps, revision: revisionAtOpen.current, recipeRevision: recipesAtOpen.current });
    setBackupWarning(!ok);
  }, [dirty, storageKey, fields, rows, scope, productionSteps]);

  function changeField(name: keyof RecipeFields, value: string) {
    setFields(current => ({ ...current, [name]: value }));
    setDirty(true);
  }
  function editRows(change: (current: ComponentRow[]) => ComponentRow[]) {
    setRows(change);
    setDirty(true);
  }

  const semiFinished = loaded?.semiFinished || [];
  const ingredientChoices = useMemo(() => ingredients.map(ingredient => ({
    id: ingredient.id,
    name: ingredient.name,
    description: ingredient.supplier,
    searchValues: [ingredient.id, ingredient.unit],
  })), [ingredients]);
  const semiFinishedChoices = useMemo(() => (loaded?.semiFinished || []).map(recipe => ({
    id: recipe.id,
    name: recipe.name,
    searchValues: [recipe.id],
  })), [loaded]);
  const ingredientIds = ingredients.map(ingredient => ingredient.id);
  const semiFinishedIds = semiFinished.map(recipe => recipe.id);
  const rowErrors = rows.map(row => workRecipeComponentError(
    { ...row, quantity: Number(row.quantity) },
    row.kind === "ingredient" ? ingredientIds : semiFinishedIds,
  ));

  function updateRow(key: number, patch: Partial<ComponentRow>) {
    editRows(current => current.map(row => row.key === key ? { ...row, ...patch } : row));
  }

  function addRow(kind: ComponentRow["kind"]) {
    const key = nextRow.current++;
    editRows(current => [...current, { key, kind, linkedId: "", quantity: "", unit: "gram" }]);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || editing && !loaded) return;
    setShowValidation(true);
    if (!rows.length || rowErrors.some(Boolean)) {
      setError(rows.length ? "Controleer de gemarkeerde receptregels." : "Voeg minimaal één grondstof of halffabricaat toe.");
      return;
    }
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const command = {
        itemId: item.id,
        ...(scope === "permanent" ? { productionSteps } : {}),
        yield: Number(form.get("yield")),
        instructions: String(form.get("instructions")),
        ingredients: rows.flatMap((row, sortOrder) => row.kind === "ingredient" ? [{ ingredientId: row.linkedId, quantity: Number(row.quantity), unit: row.unit, label: row.label, sortOrder, sourceIndex: row.sourceIndex }] : []),
        ...(editing ? {
          recipeId: loaded!.draft.recipeId,
          workInstructions: String(form.get("workInstructions")),
          finishingInstructions: String(form.get("finishingInstructions")),
          semiFinishedItems: rows.flatMap((row, sortOrder) => row.kind === "semiFinished" ? [{ recipeId: row.linkedId, quantity: Number(row.quantity), unit: row.unit, label: row.label, sortOrder, sourceIndex: row.sourceIndex }] : []),
        } : {}),
      };
      const response = await fetch("/api/productie/snel-recept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ who: String(form.get("who")), scope, taskId, revision: revisionAtOpen.current, recipeRevision: recipesAtOpen.current, command }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.message || "Recept opslaan mislukt.");
      clearRecipeDraft(storageKey);
      setDirty(false);
      await onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (editing && !loaded) return <div className={s.panel}>
    {error ? <p role="alert" className={s.error}>{error} Sluit dit venster en open het opnieuw.</p> : <p role="status">Werkrecept laden…</p>}
    <button type="button" onClick={onClose}>Sluiten</button>
  </div>;


  return <form className={`${s.panel} ${s.form}`} onSubmit={submit}>
    <p>{scope === "once" ? "Alleen voor deze productie. Het vaste recept blijft bewaard." : editing ? "Vast werkrecept aanpassen. Controleer daarna de geplande producties." : "Werkrecept vastleggen. Controleer daarna de allergenen in receptenbeheer."}</p>
    {restored && <p role="status">Je receptconcept is teruggezet.</p>}
    {backupWarning && <p role="alert">Je browser kan dit concept niet bewaren. Houd dit tabblad open tot het recept is opgeslagen.</p>}
    {loaded?.notice && <p role="status">{loaded.notice}</p>}
    <label>Jouw naam<input name="who" value={fields.who} onChange={event => changeField("who", event.target.value)} required minLength={2} maxLength={80} disabled={busy} /></label>
    {taskId && editing && !loaded?.requiresPermanent && <label>Toepassen
      <select value={scope} onChange={event => { setScope(event.target.value as "once" | "permanent"); setDirty(true); }} disabled={busy}>
        <option value="once">Alleen deze productie</option>
        <option value="permanent">Vast recept aanpassen</option>
      </select>
    </label>}
    <label>Batchgrootte ({item.unit})<input name="yield" type="number" min="0.000001" max="1000000" step="any" required disabled={busy} value={fields.yield} onChange={event => changeField("yield", event.target.value)} /></label>
    <p>Een grondstof mag op meerdere regels staan. Sleep de greep of gebruik de pijltjes.</p>
    <div data-recipe-lines>
    {rows.map((row, index) => {
      const choices = row.kind === "ingredient" ? ingredients : semiFinished;
      const missing = Boolean(row.linkedId) && !choices.some(choice => choice.id === row.linkedId);
      const rowError = missing || showValidation ? rowErrors[index] : undefined;
      const errorId = `recipe-line-${row.key}-error`;
      const label = row.kind === "ingredient" ? "Grondstof" : "Halffabricaat";
      return <fieldset key={row.key} className={`${recipeStyle.line} ${editing ? "" : recipeStyle.newLine}`} data-recipe-line-key={row.key}>
        <legend>Receptregel {index + 1}</legend>
        <RecipeLineOrder rowKey={row.key} index={index} keys={rows.map(line => line.key)} disabled={busy} onMove={target => editRows(current => moveRecipeLine(current, row.key, target))}/>
        {editing && <label>Soort onderdeel
          <select value={row.kind} disabled={busy} onChange={event => updateRow(row.key, { kind: event.target.value as ComponentRow["kind"], linkedId: "", sourceIndex: undefined })}>
            <option value="ingredient">Grondstof</option>
            <option value="semiFinished">Halffabricaat</option>
          </select>
        </label>}
        <div className={recipeStyle.choice}><SearchableChoice label={label} name={`component-${row.key}`} value={row.linkedId}
          choices={row.kind === "ingredient" ? ingredientChoices : semiFinishedChoices}
          disabled={busy} required invalid={Boolean(rowError)} describedBy={rowError ? errorId : undefined}
          placeholder={`Zoek ${label.toLocaleLowerCase("nl-NL")}${row.kind === "ingredient" ? " of leverancier" : ""}…`}
          onChange={linkedId => updateRow(row.key, { linkedId })}/></div>
        <label>Hoeveelheid<input name={`quantity-${row.key}`} type="number" min="0.000001" max="1000000" step="any" required disabled={busy} value={row.quantity} onChange={event => updateRow(row.key, { quantity: event.target.value })} /></label>
        <label>Eenheid
          <select name={`unit-${row.key}`} disabled={busy} value={row.unit} onChange={event => updateRow(row.key, { unit: event.target.value })}>
            {!WORK_RECIPE_UNITS.includes(row.unit) && <option value={row.unit} disabled>Controleer eenheid ({row.unit || "ontbreekt"})</option>}
            {WORK_RECIPE_UNITS.map(unit => <option key={unit}>{unit}</option>)}
          </select>
        </label>
        <label className={recipeStyle.rowLabel}>Naam in recept (optioneel)<input name={`label-${row.key}`} maxLength={160} disabled={busy} placeholder="Bijv. Water 1 (koud)" value={row.label || ""} onChange={event => updateRow(row.key, { label: event.target.value })}/></label>
        {rowError && <p id={errorId} role="alert" className={`${s.error} ${recipeStyle.error}`}>{missing ? "Deze koppeling bestaat niet meer. " : ""}{rowError}</p>}
        {(editing || rows.length > 1) && <button type="button" className={recipeStyle.remove} aria-label={`Receptregel ${index + 1} verwijderen`} disabled={busy} onClick={() => editRows(current => current.filter(line => line.key !== row.key))}>×</button>}
      </fieldset>;
    })}
    </div>
    <div className={recipeStyle.actions}><button type="button" disabled={busy || rows.length >= (editing ? 100 : 50)} onClick={() => addRow("ingredient")}>+ Grondstof</button>
    {editing && <button type="button" disabled={busy || rows.length >= 100} onClick={() => addRow("semiFinished")}>+ Halffabricaat</button>}</div>
    {scope === "permanent" && <ProductionStepsField value={productionSteps} onChange={steps => { setProductionSteps(steps); setDirty(true); }} disabled={busy}/>}
    {editing && <>
      <label>Voorbereiding<textarea name="workInstructions" rows={3} maxLength={10000} disabled={busy} value={fields.workInstructions} onChange={event => changeField("workInstructions", event.target.value)} /></label>
    </>}
    <label>Bereiding<textarea name="instructions" rows={4} required={!editing} maxLength={10000} disabled={busy} placeholder="Hoe maken jullie dit?" value={fields.instructions} onChange={event => changeField("instructions", event.target.value)} /></label>
    {editing && <label>Afwerking<textarea name="finishingInstructions" rows={3} maxLength={10000} disabled={busy} value={fields.finishingInstructions} onChange={event => changeField("finishingInstructions", event.target.value)} /></label>}
    {error && <p role="alert" className={s.error}>{error}</p>}
    <button type="submit" disabled={busy}>{busy ? "Opslaan…" : "Werkrecept opslaan"}</button>
    <button type="button" disabled={busy} onClick={() => { if (editing) clearRecipeDraft(storageKey); onClose(); }}>{editing ? "Annuleren" : "Later aanvullen"}</button>
  </form>;
}
