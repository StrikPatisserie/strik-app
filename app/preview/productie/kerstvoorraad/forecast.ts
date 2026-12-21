import { preparationProposal } from "../../../productie/recipePlanning";
import type { DemoRecipe, DepartmentId, ItemUnit, PreviewState } from "../../../productie/planning";
import type { StockCategory } from "./assortment";
import { forecastCakeSizes, salesArticleCodes, usableSalesArticle } from "./salesArticles";
import { cakeSizesOverlap } from "../../../productie/cakeFormats";
import { christmasCakeVariant, hiddenStockProduct } from "./christmasCakes";

import { STOL_ARTICLE, stolSubcode } from "../../../productie/christmasStollen";

export type SalesProduct = {
  id: string; name: string; group: StockCategory; department: "patisserie" | "bak" | "chocolade";
  cashCode: string; bakeCode: string; cash: number | null; bake: number | null;
  needsSalesReview: boolean; note: string; folderProduct: boolean;
  /** Newly introduced products have a manual forecast, never a 2025 sales basis. */
  introducedYear?: number;
  unitUnconfirmed?: boolean;
  unitsPerSale?: number;
  quantityLabel?: string;
  overviewSubtitle?: string;
  searchNames?: string[];
  articleAmbiguous?: boolean;
  dispatchSizes?: string[];
  dispatchSubcode?: string;
  /** Glasses of this flavour issued per mixed retail pack in 2026. */
  dispatchUnitsPerPack?: number;
  members?: SalesProduct[];
  wholeCakeArticle?: boolean;
  combinedFlan?: { cashCodes: string[] };
  debtorSources?: { code: string; subcode: string; name: string; quantity: number; row: number }[];
  articleGroup?: string;
  salesVariant?: string;
  salesName?: string;
  assortedSales?: { cash: number; bake: number; week52?: number };
  week52?: { cash: number; bake: number; issue?: string };
};
export type ProductAdjustment = {
  growthPercent?: number;
  periodTotal?: number;
  week52Total?: number;
  name2026?: string;
  cashCode2026?: string;
  hidden?: boolean;
  /** Make this season total once, without weekly stock targets. */
  totalOnly?: boolean;
  /** The target that was marked made; a different target is open again. */
  madeTotal?: number;
};
export type ProductChoice = {
  target: number | null; stock: number | null; recipeId: string;
  checked: boolean; storageChecked: boolean; phase: "components" | "whole";
  week52Base?: number | null;
  productionItemId?: string;
  adjustment?: ProductAdjustment;
};
export type ForecastRow = {
  product: SalesProduct; choice: ProductChoice; historical: number | null;
  forecast: number | null; remaining: number | null; issues: string[];
};
export type ComponentTotal = {
  id: string; name: string; unit: ItemUnit; needed: number; stock: number | null;
  remaining: number | null; batches: number | null; make: number | null; department: DepartmentId;
  forProducts: string[];
  finishedStockDeducted: boolean;
};
export type ForecastPlan = { rows: ForecastRow[]; components: ComponentTotal[]; errors: string[] };
export const emptyChoice = (): ProductChoice => ({ target: null, stock: null, recipeId: "", checked: false, storageChecked: false, phase: "components" });
const rounded = (value: number) => Math.round(value * 1e6) / 1e6;
const amount = (value: number | null) => value !== null && Number.isFinite(value) && value >= 0 && value <= 1e6;

export function projectedSales(base: number | null, growth: number): number | null {
  return base === null || !Number.isFinite(base) || base < 0 ? null : Math.ceil(rounded(base * (1 + growth / 100)));
}

export function productProjection(product: SalesProduct, choice: ProductChoice, growth: number) {
  const adjustment = choice.adjustment || {};
  const uplift = adjustment.growthPercent ?? growth;
  const historical = product.introducedYear === 2026 || product.cash === null && product.bake === null ? null : ((product.cash ?? 0) + (product.bake ?? 0)) * (product.unitsPerSale ?? 1);
  const period = adjustment.periodTotal ?? (product.unitUnconfirmed ? null : projectedSales(historical, uplift));
  const weekBase = product.introducedYear === 2026 ? null : choice.week52Base ?? (product.week52 && !product.week52.issue ? (product.week52.cash + product.week52.bake) * (product.unitsPerSale ?? 1) : null);
  const week52 = adjustment.totalOnly ? null : adjustment.week52Total ?? (product.unitUnconfirmed ? null : projectedSales(weekBase, uplift));
  const issue = period !== null && week52 !== null && week52 > period
    ? "Week 52 is groter dan de prognose voor de hele periode" : null;
  const weeklyTarget = adjustment.totalOnly || period === null ? null : Math.ceil(period / 4);
  return { historical, period, week52: issue ? null : week52, weeklyTarget, growth: uplift, issue };
}

export function totalProductionMade(choice: ProductChoice, target: number | null): boolean {
  return choice.adjustment?.totalOnly === true && target !== null && choice.adjustment.madeTotal === target;
}

/** A replacement keeps its historical basis but needs its own receipt and
 * production links. Never continue subtracting the retired article's sales. */
export function productFor2026(product: SalesProduct, choice: ProductChoice): SalesProduct {
  const adjustment = choice.adjustment;
  if (!adjustment?.name2026) {
    if (christmasCakeVariant(product)?.size === "4–6p") return {
      ...product, name: "Xmas Slagroomtaart · 4–6p", overviewSubtitle: "2025: 6–8p · dit jaar 4–6p",
    };
    return product;
  }
  if (adjustment.name2026 === product.name && adjustment.cashCode2026 && !product.members && !product.combinedFlan) {
    return { ...product, cashCode: adjustment.cashCode2026, articleAmbiguous: false };
  }
  return { ...product, name: adjustment.name2026, salesVariant: undefined, cashCode: adjustment.cashCode2026 || "", members: undefined, wholeCakeArticle: undefined, combinedFlan: undefined, unitsPerSale: undefined, quantityLabel: undefined, overviewSubtitle: undefined,
    articleAmbiguous: !adjustment.cashCode2026, searchNames: [...(product.searchNames || []), product.name] };
}

export function mappedProductsFor2026(products: SalesProduct[], choices: Record<string, ProductChoice>, growth: number): SalesProduct[] {
  const current = products.map(product => productFor2026(product, choices[product.id] || emptyChoice()));
  // Stored groups may predate daily article mapping. Validate their complete
  // member list, including formats outside the group that reuse an article.
  const articles = current.map(salesArticleCodes);
  const mapped = current.map((product, index) => product.members ? {
    ...product,
    articleAmbiguous: articles[index].some(code => !usableSalesArticle(code))
      || current.some((other, otherIndex) => otherIndex !== index
        && !hiddenStockProduct(other, choices[other.id])
        && articles[otherIndex].some(code => articles[index].includes(code))),
  } : product);
  const counts = new Map<string, number>();
  for (const [index, product] of mapped.entries()) {
    if (hiddenStockProduct(product, choices[product.id])) continue;
    const { period, week52 } = productProjection(products[index], choices[product.id] || emptyChoice(), growth);
    if ((period ?? week52 ?? 0) <= 0) continue;
    for (const code of salesArticleCodes(product).filter(usableSalesArticle)) counts.set(code, (counts.get(code) || 0) + 1);
  }
  const sizes = mapped.map(forecastCakeSizes);
  // The 2026 dessert box contains two classic and two pistachio glasses.
  // The historical one-person trifle used the same number.
  const tiramisuFlavours = new Set(["new-2026-tiramisu-normaal", "new-2026-tiramisu-pistache"]);
  const packFlavour = (p: SalesProduct) => p.cashCode === "10831" && !p.members && tiramisuFlavours.has(p.id);
  const hasTiramisuPack = mapped.some(packFlavour);
  const byArticle = new Map<string, number[]>();
  articles.forEach((codes, index) => {
    for (const code of codes) {
      const indices = byArticle.get(code) ?? [];
      indices.push(index);
      byArticle.set(code, indices);
    }
  });
  return mapped.map((product, index) => {
    if (hasTiramisuPack && articles[index].includes("10831")) {
      return { ...product, articleAmbiguous: true, dispatchUnitsPerPack: packFlavour(product) ? 2 : undefined };
    }
    const ambiguous = articles[index].some(code => (counts.get(code) || 0) > 1);
    const family = byArticle.get(product.cashCode) ?? [];
    const siblings = family.filter(i => i !== index && !hiddenStockProduct(mapped[i], choices[mapped[i].id]));
    if (product.cashCode === STOL_ARTICLE) {
      const target = stolSubcode(product.salesVariant || "");
      const overlap = siblings.some(i => stolSubcode(mapped[i].salesVariant || "") === target);
      return { ...product, articleAmbiguous: true, dispatchSubcode: target && !overlap ? target : undefined };
    }
    if (sizes[index].length && (product.articleAmbiguous || family.length > 1)) {
      const overlaps = siblings.some(i => sizes[i].some(other => sizes[index].some(size =>
        cakeSizesOverlap(size, other))));
      return { ...product, articleAmbiguous: true, dispatchSizes: overlaps ? undefined : sizes[index] };
    }
    const sharesSizedArticle = siblings.some(i => sizes[i].length > 0);
    return ambiguous || sharesSizedArticle ? { ...product, articleAmbiguous: true } : product;
  });
}

export function forecastRow(product: SalesProduct, choice: ProductChoice, growth: number): ForecastRow {
  const { historical, period: forecast } = productProjection(product, choice, growth);
  const issues: string[] = [];
  if (!choice.checked) issues.push(product.needsSalesReview ? "Artikel en eenheid controleren" : "Artikelkoppeling controleren");
  if (!amount(choice.target)) issues.push("Doel vóór kerst invullen");
  if (!amount(choice.stock)) issues.push("Voorraad tellen");
  if (!choice.recipeId) issues.push("Recept koppelen");
  if (!choice.storageChecked) issues.push("Bewaarfase bevestigen");
  return { product, choice, historical, forecast, issues, remaining: amount(choice.target) && amount(choice.stock) ? Math.max(0, rounded(choice.target! - choice.stock!)) : null };
}

/** Uses the existing recipe expansion. Shared preparations are combined by ID.
 * Stock and whole-batch rounding are applied before dependent preparations,
 * so using a mousse from stock also removes its upstream requirements.
 */
export function buildForecastPlan(products: SalesProduct[], choices: Record<string, ProductChoice>, recipes: DemoRecipe[], componentStocks: Record<string, number | null>, growth: number, date: string): ForecastPlan {
  const state: PreviewState = { version: 1, tasks: [], items: recipes.map(recipe => ({ id: `recipe:${recipe.id}`, recipeId: recipe.id, name: recipe.name, unit: recipe.unit, kind: recipe.type === "finalProduct" ? "product" : "component", departmentId: recipe.id.includes("bodem") || recipe.id.includes("soes") ? "bak" : "luxe", stock: 0, note: "" })) };
  const rows = products.map(product => forecastRow(product, choices[product.id] || emptyChoice(), growth));
  const nodes = new Map<string, { needed: number; requires: string[]; forProducts: Set<string>; department: DepartmentId }>();
  const wholeProducts = new Set<string>();
  const errors: string[] = [];
  function proposal(recipeId: string, quantity: number) {
    return preparationProposal(state, recipes, { task: { id: `forecast:${recipeId}`, itemId: `recipe:${recipeId}`, date, departmentId: "luxe", operation: "Voorbereiden", status: "planned", note: "", source: "manual", batchId: `forecast:${recipeId}`, recordsOutput: true }, amount: quantity, amountMode: "quantity", preparation: { daysBefore: 0, choices: {} } });
  }
  for (const row of rows) {
    const recipe = recipes.find(recipe => recipe.id === row.choice.recipeId);
    if (row.choice.recipeId && !recipe) row.issues.push("Gekoppeld recept ontbreekt");
    if (!recipe || row.remaining === null || row.issues.length) continue;
    if (row.remaining === 0) continue;
    if (!Number.isFinite(recipe.yield) || recipe.yield <= 0 || recipe.reviewRequired || (!recipe.ingredients.length && !recipe.semiFinishedItems?.length)) {
      row.issues.push("Recept aanvullen en controleren"); continue;
    }
    if (recipe.unit !== "stuks") { row.issues.push("Omrekening van verkoop naar recept controleren"); continue; }
    const result = proposal(recipe.id, row.remaining);
    if (result.errors.length) { row.issues.push(...result.errors); continue; }
    if (result.rows.some(item => {
      const child = recipes.find(candidate => candidate.id === item.recipeId);
      return !child || (!child.ingredients.length && !child.semiFinishedItems?.length);
    })) { row.issues.push("Een onderdeel heeft nog een leeg recept"); continue; }
    if (row.choice.phase === "components" && !result.rows.length) { row.issues.push("Voor te bereiden onderdelen vastleggen"); continue; }
    if (row.choice.phase === "whole") wholeProducts.add(recipe.id);
    const requirements = row.choice.phase === "whole"
      ? [{ recipeId: recipe.id, quantity: row.remaining, requires: (recipe.semiFinishedItems || []).map(line => line.recipeId), departmentId: row.product.department === "bak" ? "bak" as const : "luxe" as const }, ...result.rows]
      : result.rows;
    for (const requirement of requirements) {
      const current = nodes.get(requirement.recipeId) || { needed: 0, requires: requirement.requires, forProducts: new Set<string>(), department: requirement.departmentId };
      current.needed = rounded(current.needed + requirement.quantity);
      current.forProducts.add(row.product.name);
      nodes.set(requirement.recipeId, current);
    }
  }
  const ordered: string[] = [], visited = new Set<string>();
  function visit(id: string) {
    if (visited.has(id)) return;
    visited.add(id);
    for (const child of nodes.get(id)?.requires || []) visit(child);
    ordered.push(id);
  }
  nodes.forEach((_, id) => visit(id));
  const components: ComponentTotal[] = [];
  for (const id of ordered.reverse()) {
    const node = nodes.get(id), recipe = recipes.find(recipe => recipe.id === id);
    if (!node || !recipe) continue;
    // Finished stock was already deducted at product level.
    const stock = wholeProducts.has(id) ? 0 : componentStocks[id] ?? null;
    const remaining = amount(stock) ? Math.max(0, rounded(node.needed - stock!)) : null;
    const batches = remaining === null ? null : Math.ceil(rounded(remaining / recipe.yield));
    const make = batches === null ? null : rounded(batches * recipe.yield);
    components.push({ id, name: recipe.name, unit: recipe.unit, needed: node.needed, stock, remaining, batches, make, department: node.department, forProducts: [...node.forProducts], finishedStockDeducted: wholeProducts.has(id) });
    if (remaining === null) errors.push(`${recipe.name} · voorraad tellen`);
    if (make !== null && node.requires.length) {
      const difference = rounded(make - node.needed);
      if (difference) {
        const adjustment = proposal(id, Math.abs(difference));
        if (adjustment.errors.length) errors.push(...adjustment.errors);
        for (const child of adjustment.rows) {
          const descendant = nodes.get(child.recipeId);
          if (descendant) descendant.needed = Math.max(0, rounded(descendant.needed + Math.sign(difference) * child.quantity));
        }
      }
    }
  }
  return { rows, components, errors: [...new Set(errors)] };
}
