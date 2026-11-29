import type { ProductionBatchSeed } from "./ProductionPlanningClient";
import { productionRemaining, productionTotals } from "./productionChecklist";
import { compareProductionRows } from "./productionPresentation";

type SplitPart = { number: number; date: string; total: number; produced: number; remaining: number };
export type ProductionSplitSummary = {
  number: number;
  subtitle: string;
  total: number;
  produced: number;
  remaining: number;
  parts: SplitPart[];
};

// Totals follow the saved allocations and their own completion counts. A surplus
// in one part never hides unfinished work in another part.
export function productionBatchViews(batches: ProductionBatchSeed[]): ProductionBatchSeed[] {
  return batches.flatMap(batch => {
    const supplements = batch.checklist?.supplements || [];
    const splitParts = supplements.filter(part => part.split);
    const runs = [{ date: batch.startDate, rows: batch.rows }, ...splitParts];
    const parts = runs.map((run, index) => {
      const totals = productionTotals(run.rows);
      return { number: index + 1, date: run.date, total: totals.orders + totals.stock, produced: totals.produced, remaining: productionRemaining(run.rows) };
    });
    const summary = splitParts.length ? {
      total: parts.reduce((n, part) => n + part.total, 0),
      produced: parts.reduce((n, part) => n + part.produced, 0),
      remaining: parts.reduce((n, part) => n + part.remaining, 0), parts,
    } : undefined;
    return [{ ...batch, split: summary ? { ...summary, number: 1, subtitle: splitParts[0].split!.mainSubtitle } : undefined }, ...supplements.map(supplement => ({
      ...batch, id: supplement.id, parentBatchId: batch.id, supplementId: supplement.id,
      supplementName: supplement.name, startDate: supplement.date, date: supplement.date,
      createdAt: supplement.createdAt, createdByName: supplement.createdByName,
      storeOrders: [], rows: [...supplement.rows].sort(compareProductionRows),
      split: summary && supplement.split ? { ...summary, number: splitParts.indexOf(supplement) + 2, subtitle: supplement.split.subtitle } : undefined,
      checklist: { ...batch.checklist!, changes: [], orderChanges: [], pendingOrderChanges: [], supplements: [], lockedAt: supplement.lockedAt || null, planRevision: supplement.planRevision },
    }))];
  });
}

const quantity = (n: number) => new Intl.NumberFormat("nl-NL").format(n);
export function productionSplitText(split: ProductionSplitSummary) {
  return {
    title: `Deel ${split.number} van ${split.parts.length}`,
    total: `Totale opdracht: ${quantity(split.total)} stuks — verdeeld over ${split.parts.length} delen`,
    progress: `${quantity(split.produced)} al gemaakt · nog te maken: ${quantity(split.remaining)} stuks`,
    parts: split.parts.map(part => `Deel ${part.number} · ${new Intl.DateTimeFormat("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${part.date}T12:00:00Z`))}: ${quantity(part.total)} totaal, ${quantity(part.produced)} gemaakt, ${quantity(part.remaining)} nog maken`).join(" | "),
  };
}
