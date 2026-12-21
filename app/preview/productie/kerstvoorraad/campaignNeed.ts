import { addDays } from "../../../productie/planning";
import { articleKey, CHRISTMAS_ROBIJN_START, mergeDispatchDays, type DispatchDay } from "../../../productie/inventory";
import { acceptsCakeSize, cakeArticle, verifiedCakeSize } from "../../../productie/cakeFormats";
import type { SalesProduct } from "./forecast";
import { salesArticleCodes, usableSalesArticle } from "./salesArticles";
import { ASSORTED_ARTICLE, ASSORTED_PASTRIES, assortedShares } from "./assortedPastries";

import { STOL_ARTICLE } from "../../../productie/christmasStollen";

export const CAMPAIGN_START = "2026-11-16";
export const CAMPAIGN_END = "2026-12-31";
export const CHRISTMAS_WEEK_START = "2026-12-21";
export const CHRISTMAS_WEEK_END = "2026-12-27";
export const isChristmasRobijn = (product: SalesProduct) => product.id === "new-2026-kerst-robijn" && product.cashCode === "10829";
export function robijnDispatch(day: DispatchDay) {
  const line = day.date >= CHRISTMAS_ROBIJN_START ? day.lines.find(line => line.article === "10829") : undefined;
  return { date: day.date, total: line?.quantity ?? 0, stores: line ? line.christmasByStore : {} };
}
export type CampaignReceipts = { mode: "example" | "live"; available: boolean; days: DispatchDay[]; checkedAt?: string; error?: string };
export type RemainingNeed = {
  remaining: number | null; issued: number | null; through: string | null; note: string;
  provisional?: boolean; missingDays?: number; unresolvedLines?: number; assortedIssued?: number;
  christmas?: { issued: number | null; remaining: number; setsMinimum: boolean };
};

function daysThrough(start: string, end: string, through: string) {
  const last = through < end ? through : end;
  return Math.max(0, (Date.parse(last) - Date.parse(start)) / 86_400_000 + 1);
}

const seasonDays = daysThrough(CAMPAIGN_START, CAMPAIGN_END, CAMPAIGN_END);
const christmasDays = daysThrough(CHRISTMAS_WEEK_START, CHRISTMAS_WEEK_END, CHRISTMAS_WEEK_END);

/** The sales source supplies two totals, not a daily demand curve.
 * Compare the receipts to a guide that preserves each period's budget. */
export function dispatchPaceAlert(season: number | null, christmas: number | null, need: RemainingNeed) {
  const { issued, through } = need;
  if (season === null || issued === null || !through || through < CAMPAIGN_START) return null;
  if (issued > season) return { kind: "season" as const, through, expected: season, difference: issued - season };
  if (christmas === null || christmas > season) return null;

  const elapsed = daysThrough(CAMPAIGN_START, CAMPAIGN_END, through);
  const elapsedChristmas = daysThrough(CHRISTMAS_WEEK_START, CHRISTMAS_WEEK_END, through);
  const expected = Math.round(
    (season - christmas) * (elapsed - elapsedChristmas) / (seasonDays - christmasDays)
    + christmas * elapsedChristmas / christmasDays,
  );
  const difference = issued - expected;
  if (difference < 10 || difference * 100 < expected * 10) return null;
  return { kind: "pace" as const, through, expected, difference };
}
type DispatchTotals = { quantities: Map<string, number>; christmasRobijn?: number };
export type CampaignWindow = DispatchTotals & {
  through: string | null; problem: string | null; unsplitArticles?: Set<string>;
  cakeVariants?: Map<string, Map<string, string | undefined>>; missingDays?: number;
  unresolvedLines?: number; assortedQuantities?: Map<string, number>; beforeChristmas?: DispatchTotals;
  christmasWindow?: CampaignWindow;
};
export function todayInAmsterdam() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function validCampaignDays(value: unknown): value is DispatchDay[] {
  return Array.isArray(value) && value.length <= 1000 && value.every(day => {
    if (!day || typeof day.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day.date) || typeof day.importedAt !== "string" || !Number.isFinite(Date.parse(day.importedAt)) || !Number.isInteger(day.unknownLines) || day.unknownLines < 0 || !Array.isArray(day.lines)) return false;
    try { if (addDays(day.date, 0) !== day.date) return false; } catch { return false; }
    return day.lines.every((line: DispatchDay["lines"][number]) => typeof line.article === "string" && typeof line.description === "string" && Number.isFinite(line.quantity) && Math.abs(line.quantity) <= 1e6
      && (line.christmasByStore === undefined || line.christmasByStore !== null && typeof line.christmasByStore === "object" && !Array.isArray(line.christmasByStore)
        && Object.values(line.christmasByStore).every(amount => Number.isFinite(amount) && Math.abs(amount) <= 1e6))
      && (line.subcodes === undefined || line.subcodes !== null && typeof line.subcodes === "object" && !Array.isArray(line.subcodes)
        && Object.entries(line.subcodes).every(([code, value]) => /^[A-Z0-9]{1,8}$/.test(code) && Number.isFinite(value)))
      && (line.subcodeSizes === undefined || line.subcodeSizes !== null && typeof line.subcodeSizes === "object" && !Array.isArray(line.subcodeSizes)
        && Object.entries(line.subcodeSizes).every(([code, size]) => Object.hasOwn(line.subcodes ?? {}, code) && typeof size === "string" && /^(?:\d{1,2}(?:-\d{1,2})?|cut14|conflict)$/.test(size))));
  });
}

/** Prepare the daily coverage and article totals once for the whole table. */
export function campaignWindow(receipts: CampaignReceipts, today: string): CampaignWindow {
  const quantities = new Map<string, number>();
  if (today <= CAMPAIGN_START) return { through: null, problem: null, quantities };
  if (!receipts.available) return { through: null, problem: "Bonnen niet bereikbaar", quantities };
  const through = [addDays(today, -1), CAMPAIGN_END].sort()[0];
  const days = mergeDispatchDays([], receipts.days).filter(day => day.date >= CAMPAIGN_START && day.date <= through);
  const covered = new Set(days.map(day => day.date));
  let missing = 0;
  for (let date = CAMPAIGN_START; date <= through; date = addDays(date, 1)) if (!covered.has(date)) missing++;
  if (!days.length) return { through, problem: "Nog geen bonnen in deze periode", quantities };
  const window = summedDispatchWindow(days, through, missing);
  if (through >= CHRISTMAS_WEEK_START && through <= CHRISTMAS_WEEK_END) {
    // Use the same corrected days and cumulative allocation of assorted pastries
    // on both sides of the boundary. Never restart rounding on Monday.
    window.beforeChristmas = summedDispatchWindow(
      days.filter(day => day.date < CHRISTMAS_WEEK_START), addDays(CHRISTMAS_WEEK_START, -1),
    );
    // Older receipts can lack a size even when this week's receipts are complete.
    const week = days.filter(day => day.date >= CHRISTMAS_WEEK_START);
    window.christmasWindow = summedDispatchWindow(week, through, daysThrough(CHRISTMAS_WEEK_START, CHRISTMAS_WEEK_END, through) - week.length);
  }
  return window;
}

/** Input dates are finalized, deduplicated and already limited to the requested window. */
export function summedDispatchWindow(days: DispatchDay[], through: string, missing = 0): CampaignWindow {
  const quantities = new Map<string, number>();
  const unsplitArticles = new Set<string>();
  const cakeVariants = new Map<string, Map<string, string | undefined>>();
  for (const day of days) for (const line of day.lines) {
    const key = articleKey(line.article);
    const dotted = key.match(/^((?:20|25|30)\d{3}|155830)\.([A-Z0-9]{1,8})$/);
    const article = dotted?.[1] ?? key;
    quantities.set(article, (quantities.get(article) ?? 0) + line.quantity);
    const breakdown = line.subcodes ?? (dotted ? { [dotted[2]]: line.quantity } : undefined);
    let classified = 0;
    for (const [subcode, quantity] of Object.entries(breakdown ?? {})) {
      const qualified = article + "." + subcode;
      quantities.set(qualified, (quantities.get(qualified) ?? 0) + quantity);
      classified += quantity;
      if (cakeArticle(article)) {
        const variants = cakeVariants.get(article) ?? new Map<string, string | undefined>();
        const previous = variants.get(subcode) ?? verifiedCakeSize(article, subcode);
        const size = line.subcodeSizes?.[subcode];
        variants.set(subcode, previous && size && previous !== size ? "conflict" : previous ?? size);
        cakeVariants.set(article, variants);
      }
    }
    // A legacy archive can have a balanced total under the truncated code 95.
    if (!breakdown || article === STOL_ARTICLE && Object.keys(breakdown).some(code => code !== "950" && code !== "951")
      || Math.abs(classified - line.quantity) > 0.000001) unsplitArticles.add(article);
  }
  const assortedQuantities = new Map<string, number>();
  const assorted = quantities.get(ASSORTED_ARTICLE) ?? 0;
  quantities.delete(ASSORTED_ARTICLE);
  // Allocate the deduplicated campaign total, not each day separately. Small
  // daily remainders must not always be assigned to the first pastry.
  assortedShares(assorted).forEach((quantity, index) => {
    if (!quantity) return;
    const article = ASSORTED_PASTRIES[index].article;
    assortedQuantities.set(article, quantity);
    quantities.set(article, (quantities.get(article) ?? 0) + quantity);
  });
  const christmasRobijn = days.reduce((sum, day) => sum + robijnDispatch(day).total, 0);
  return { through, problem: null, quantities, unsplitArticles, cakeVariants, missingDays: missing, assortedQuantities, christmasRobijn, unresolvedLines: days.reduce((total, day) => total + day.unknownLines, 0) };
}

/** Remaining dispatch demand, not a stock balance. Today's requirement is
 * still needed today. Recipe/stock links are independent of receipt articles.
 * Incomplete lines keep a visibly provisional total; incomplete day coverage marks the known subtotal as provisional. */
export function remainingNeed(product: SalesProduct, forecast: number | null, receipts: CampaignReceipts, today: string,
  window = campaignWindow(receipts, today), christmasTarget: number | null = null): RemainingNeed {
  const unknown = (note: string): RemainingNeed => ({ remaining: null, issued: null, through: null, note });
  const activeWeek = christmasTarget !== null && christmasTarget > 0
    && (forecast === null || christmasTarget <= forecast) && today <= CHRISTMAS_WEEK_END;
  if (forecast === null && !activeWeek) return unknown("Prognose controleren");
  if (today <= CAMPAIGN_START && !window.through) return { remaining: forecast ?? christmasTarget, issued: 0, through: null, note: "Start 16 nov" };
  if (window.problem) return unknown(window.problem);
  if (product.members && product.articleAmbiguous !== false && !product.dispatchSizes) return unknown(product.combinedFlan ? "Vlaaiformaat op bon controleren" : "Varianten op bon koppelen");
  if (product.articleAmbiguous && !product.dispatchSizes && !product.dispatchUnitsPerPack && !product.dispatchSubcode) return unknown(product.combinedFlan ? "Vlaaiformaat op bon controleren" : "Artikel/formaat koppelen");
  if (product.unitUnconfirmed) return unknown("Eenheid op bon controleren");
  const codes = salesArticleCodes(product);
  if (!codes.length || codes.some(code => !usableSalesArticle(code))) return unknown("Bonartikel koppelen");
  const parent = articleKey(product.cashCode);
  let articles = [...new Set(codes.map(articleKey))];
  if (product.dispatchSubcode) {
    if (window.unsplitArticles?.has(parent)) return unknown("Stolmaat op een bon controleren");
    articles = [parent + "." + product.dispatchSubcode];
  }
  if (product.dispatchSizes) {
    if (window.unsplitArticles?.has(parent)) return unknown("Subcode ontbreekt op een bon");
    articles = [];
    for (const [suffix, size] of window.cakeVariants?.get(parent) ?? []) {
      if (!size || size === "conflict") return unknown(`Formaat van bonartikel ${parent}.${suffix} controleren`);
      if (product.dispatchSizes.some(target => acceptsCakeSize(target, size))) articles.push(parent + "." + suffix);
      else if (parent === "25300" && size === "4-6" && product.dispatchSizes.includes("6-8")) {
        return unknown("Bon vermeldt 4–6p · controleer de koppeling met 6–8p");
      }
    }
  }
  if (articles.includes(ASSORTED_ARTICLE)) return unknown("Verdeling gesorteerd controleren");
  const unitsPerDispatch = product.dispatchUnitsPerPack ?? product.unitsPerSale ?? 1;
  const round = (n: number) => Math.round(n * 1e6) / 1e6;
  const issuedFor = (totals: DispatchTotals) => isChristmasRobijn(product) ? (totals.christmasRobijn ?? 0)
    : round(articles.reduce((total, code) => total + (totals.quantities.get(code) ?? 0) * unitsPerDispatch, 0));
  const issued = issuedFor(window);
  const seasonRemaining = forecast === null ? 0 : Math.max(0, Math.ceil(round(forecast - issued)));
  // The week is part of the season. Protect it from early deliveries until
  // the last day closes, then let bakeryBalance deduct available stock once.
  let christmas: RemainingNeed["christmas"];
  if (activeWeek) {
    const weekIssued = window.beforeChristmas ? round(issued - issuedFor(window.beforeChristmas)) : 0;
    const weekRemaining = Math.max(0, Math.ceil(round(christmasTarget - weekIssued)));
    christmas = { issued: weekIssued, remaining: weekRemaining, setsMinimum: forecast === null || weekRemaining > seasonRemaining };
  }
  const remaining = Math.max(seasonRemaining, christmas?.remaining ?? 0);
  const assortedIssued = articles.reduce((total, article) => total + (window.assortedQuantities?.get(article) ?? 0), 0);
  const provisional = !!window.missingDays || !!window.unresolvedLines || assortedIssued !== 0;
  const note = window.missingDays ? `${window.missingDays} bondag${window.missingDays === 1 ? "" : "en"} zonder gegevens · voorlopig aantal` : window.unresolvedLines ? `${window.unresolvedLines} bonregels controleren · voorlopig aantal`
    : forecast !== null && issued > forecast ? `${round(issued - forecast)} boven prognose` : "Afgeronde bondagen verwerkt";
  return { remaining, issued, christmas, through: window.through, note: assortedIssued ? `${note} · ${assortedIssued} uit gesorteerd gebak (geschat)` : note, provisional, missingDays: window.missingDays, unresolvedLines: window.unresolvedLines, assortedIssued };
}

/** A physical count includes the deliveries of its own date. The calendar
 * date still determines whether Christmas week is active, even on Sunday. */
export function stockDemand(product: SalesProduct, season: number | null, week: number | null,
  receipts: CampaignReceipts, today: string, window: CampaignWindow): RemainingNeed {
  const need = remainingNeed(product, week ? season : season ?? 0, receipts, today, window, week);
  if (need.issued !== null || !window.christmasWindow || window.problem || product.unitUnconfirmed ||
      !week || week < 0 || (season !== null && week > season) || today > CHRISTMAS_WEEK_END) return need;

  // Never claim a season total or assign an ambiguous receipt to a variant.
  // A fresh count still permits a separate, explicitly provisional week estimate.
  const current = remainingNeed(product, week, receipts, today, window.christmasWindow);
  return {
    ...need, provisional: true, through: window.through,
    christmas: { issued: current.issued, remaining: current.remaining ?? week, setsMinimum: true },
  };
}

/** Deliberately future-dated fixtures for the preview date selector. */
export function exampleCampaignReceipts(products: SalesProduct[]): CampaignReceipts {
  const quantities: Record<string, number[]> = {
    "bakery:bossche bol": [100, 120, 80], "bakery:hazelnootbol": [50, 40, 60],
    "bakery:passievol bombe": [20, 40, 20], "folder:stol-groot": [5, 10, 5], "folder:tulband": [2, 1, 3],
  };
  return { mode: "example", available: true, days: ["2026-11-16", "2026-11-17", "2026-11-18"].map((date, index) => ({ date, importedAt: `${date}T18:00:00.000Z`, unknownLines: 0, lines: products.flatMap(product => quantities[product.id] && product.cashCode ? [{ article: product.cashCode, description: product.name, quantity: quantities[product.id][index] }] : []) })) };
}
