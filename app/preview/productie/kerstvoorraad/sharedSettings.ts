import { parseForecastSettings, type ForecastSettings } from "./adjustments";
import type { ProductChoice, SalesProduct } from "./forecast";

export const SALES_KEY = "production-christmas-forecast-sales-2026";
export const SETTINGS_KEY = "production-christmas-forecast-settings-2026";
export type HolidayCount = { id: string; date: string; quantity: number; who: string; productKey: string; recordedAt?: string };
export type SharedForecastSettings = ForecastSettings & {
  version: 1; revision: number; updatedAt: string | null; updatedBy: string | null;
  /** Kept apart from imported historical sales, including during a re-import. */
  newProducts?: SalesProduct[];
  stockCounts?: Record<string, HolidayCount>;
  previousStockCounts?: Record<string, HolidayCount[]>;
};
export type ForecastProductSettings = {
  adjustment: NonNullable<ProductChoice["adjustment"]>;
  mapping: ForecastSettings["mappings"][string];
};
export type ForecastCommand =
  | { kind: "count"; productId: string; previousId: string | null; count: HolidayCount }
  | { kind: "growth"; value: number; previous: number }
  | { kind: "product"; productId: string; value: ForecastProductSettings; previous: ForecastProductSettings };
export type ForecastSales = {
  version: 1; revision: number; products: SalesProduct[]; importedAt: string; sources: string[];
};
export const emptySharedSettings = (): SharedForecastSettings => ({
  ...parseForecastSettings(null), version: 1, revision: 0, updatedAt: null, updatedBy: null,
});
/** Merge the current assortment without manufacturing historical sales. */
export function forecastProducts(historical: SalesProduct[], settings: SharedForecastSettings): SalesProduct[] {
  const products = [...historical], ids = new Set(historical.map(product => product.id));
  for (const product of settings.newProducts || []) {
    if (product.introducedYear !== 2026 || ids.has(product.id)) continue;
    products.push({ ...product, cash: null, bake: null, week52: undefined, assortedSales: undefined });
    ids.add(product.id);
  }
  return products;
}
export function forecastProductSettings(choice?: Partial<ProductChoice>): ForecastProductSettings {
  const settings = parseForecastSettings(JSON.stringify({ version: 1, adjustments: { product: choice?.adjustment || {} }, mappings: { product: choice || {} } }));
  return { adjustment: settings.adjustments.product, mapping: settings.mappings.product };
}
export function settingsForProduct(settings: ForecastSettings, id: string): ForecastProductSettings {
  return forecastProductSettings({ adjustment: settings.adjustments[id], ...settings.mappings[id] });
}
export function choicesFromSettings(products: SalesProduct[], settings: ForecastSettings, choices: Record<string, ProductChoice>): Record<string, ProductChoice> {
  return Object.fromEntries(products.map(product => [product.id, {
    ...choices[product.id], ...settingsForProduct(settings, product.id).mapping, adjustment: settings.adjustments[product.id],
  }]));
}
function validateProduct(input: unknown): ForecastProductSettings {
  if (!input || typeof input !== "object") throw Error("Controleer de productbijstelling.");
  const { adjustment, mapping } = input as ForecastProductSettings;
  if (!adjustment || typeof adjustment !== "object" || Array.isArray(adjustment) || !mapping || typeof mapping !== "object") throw Error("Controleer de productbijstelling.");
  const normalized = forecastProductSettings({ ...mapping, adjustment });
  for (const [key, value] of Object.entries(adjustment)) {
    if (key === "hidden" && value === false) continue;
    if (value !== undefined && value !== "" && normalized.adjustment[key as keyof typeof adjustment] !== value) throw Error("Controleer de prognose, productnaam en het artikelnummer.");
  }
  if (typeof mapping.recipeId !== "string" || mapping.recipeId.length > 200 || typeof mapping.checked !== "boolean"
    || mapping.productionItemId !== undefined && (typeof mapping.productionItemId !== "string" || mapping.productionItemId.length > 200)) throw Error("Controleer de receptkoppeling.");
  return normalized;
}
export class ForecastConflictError extends Error {}
/** Compare the edited product only. Independent edits can be merged after a CAS retry. */
export function applyForecastCommand(current: SharedForecastSettings, input: unknown, productIds: Set<string>, actor: string, now: string): SharedForecastSettings {
  if (!input || typeof input !== "object") throw Error("Ongeldige bijstelling.");
  const command = input as ForecastCommand;
  let next: SharedForecastSettings;
  if (command.kind === "growth") {
    if (![0, 5, 8, 10, 15].includes(command.value) || ![0, 5, 8, 10, 15].includes(command.previous)) throw Error("Kies een geldige algemene groei.");
    if (current.growth === command.value) return current;
    if (current.growth !== command.previous) throw new ForecastConflictError("De algemene groei is intussen aangepast. Controleer de actuele waarde.");
    next = { ...current, growth: command.value };
  } else if (command.kind === "count") {
    if (!productIds.has(command.productId)) throw Error("Onbekend product.");
    const count = command.count;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
    if (!count || typeof count.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(count.id)
      || typeof count.who !== "string" || count.who.trim().length < 2 || count.who.length > 80
      || typeof count.productKey !== "string" || !count.productKey || count.productKey.length > 1000
      || !Number.isInteger(count.quantity) || count.quantity < 0 || count.quantity > 1e6
      || !/^\d{4}-\d{2}-\d{2}$/.test(count.date) || count.date < "2026-11-15" || count.date > today
      || !Number.isFinite(Date.parse(count.date)) || new Date(count.date).toISOString().slice(0, 10) !== count.date) throw Error("Controleer de teldatum, naam en voorraad.");
    const previous = current.stockCounts?.[command.productId];
    if (previous?.id === count.id && previous.productKey === count.productKey && previous.quantity === count.quantity && previous.date === count.date && previous.who === count.who.trim()) return current;
    if ((previous?.id ?? null) !== command.previousId || previous && previous.date > count.date) throw new ForecastConflictError("Er is een nieuwere telling. Open de telling opnieuw.");
    const previousCounts = current.previousStockCounts?.[command.productId] || [];
    if (previous?.id === count.id || previousCounts.some(entry => entry.id === count.id)) throw new ForecastConflictError("Deze telling is al verwerkt. Open de laatste telling opnieuw.");
    next = { ...current, ...(previous ? { previousStockCounts: { ...current.previousStockCounts, [command.productId]: [...previousCounts, previous] } } : {}), stockCounts: { ...current.stockCounts, [command.productId]: {
      id: count.id, quantity: count.quantity, date: count.date, who: count.who.trim(), productKey: count.productKey, recordedAt: now,
    } } };
  } else if (command.kind === "product") {
    if (!productIds.has(command.productId)) throw Error("Dit product staat niet in de verkoopbasis.");
    const value = validateProduct(command.value), previous = validateProduct(command.previous);
    const actual = settingsForProduct(current, command.productId);
    if (JSON.stringify(actual) === JSON.stringify(value)) return current;
    if (JSON.stringify(actual) !== JSON.stringify(previous)) throw new ForecastConflictError("Dit product is intussen door iemand anders aangepast. Je invoer blijft staan. Open het product opnieuw om de actuele bijstelling te vergelijken.");
    next = { ...current, adjustments: { ...current.adjustments, [command.productId]: value.adjustment }, mappings: { ...current.mappings, [command.productId]: value.mapping } };
  } else throw Error("Ongeldige bijstelling.");
  return { ...next, revision: current.revision + 1, updatedAt: now, updatedBy: actor };
}
