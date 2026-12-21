import type { MatrixArticle } from "./matrix";
import plan from "./shopPlan2026.json" with { type: "json" };

export const forecastDelivery = "2026-12-24";

// Kerst verkoop 2025.xlsx, 23-12-25 en 24-12-25, alleen D (Winkel).
// De winkellijsten en deze momentopname gebruiken dezelfde maat en verkoopeenheid.
// Een leeg vak is onbekend. Een expliciete nul blijft een nul.
type Day = "dec23" | "dec24";
type Row = { name: string; dec23: (number | null)[]; dec24: (number | null)[]; source: string };
const articles = new Map<string, Row>(Object.entries(plan.articles));
function sum(values: (number | null)[]) {
  const known = values.filter((x): x is number => x !== null);
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}

export function distributionFor(code: string) {
  const row = articles.get(code);
  if (!row) return null;
  return {
    source: row.source, dec23: sum(row.dec23), dec24: sum(row.dec24),
    shops: plan.shops.map((shop, i) => ({ shop, dec23: row.dec23[i], dec24: row.dec24[i] })),
  };
}

// Voor de productieplanning rekent planningOrders de verkoopeenheden één keer om.
export function shopTargets(day: Day) {
  return Array.from(articles).flatMap(([code, row]) => {
    const total = sum(row[day]);
    return total === null ? [] : [{ code, name: row.name, total }];
  });
}

export function forecastArticle(item: MatrixArticle) {
  if (/^bezorgkosten\b/i.test(item.name)) return null;
  const row = articles.get(item.code);
  if (!row) return null;
  const extra = sum(row.dec24);
  if (extra === null) return null;
  const total = Math.round((item.total + extra) * 1000) / 1000;
  if (row.dec24.every(x => x === row.dec24[0])) return { extra, total, perShop: extra / plan.shops.length };
  return { extra, total };
}

export const christmasHighlights = [
  "20831", "20830", "10831", "10829", "10402", "20833.658", "20833.660",
  "20106.686", "20106.689", "10601", "160584", "160583", "10700",
];

// Alleen de weergave groeperen. Houd de echte bonnen en de smaken in de import intact.
export function matrixWithShopPlan(products: MatrixArticle[]) {
  const rows: MatrixArticle[] = [];
  let combined: MatrixArticle | undefined;
  for (const item of products) {
    if (/^10700(?:\.(?:949|991|992|993))?$/.test(item.code)) {
      if (!combined) {
        combined = { code: "10700", name: plan.articles["10700"].name, shop: 0, named: 0, total: 0 };
        rows.push(combined);
      }
      // Behoud de exacte productaanduiding als de bon lactose-arm vermeldt.
      if (/lactose[- ]?arm/i.test(item.name)) combined.name = "Glutenvrij / lactose-arm gebak";
      for (const key of ["shop", "named", "total"] as const) {
        combined[key] = Math.round((combined[key] + item[key]) * 1000) / 1000;
      }
    } else {
      rows.push(item.code === "10601" ? { ...item, name: plan.articles["10601"].name } : item);
    }
  }
  for (const code of christmasHighlights) {
    const row = articles.get(code);
    if (!row || rows.some(item => item.code === code)) continue;
    const loose = code === "10601" ? rows.findIndex(item => item.code.startsWith("10602.")) : -1;
    rows.splice(loose < 0 ? rows.length : loose + 1, 0, { code, name: row.name, shop: 0, named: 0, total: 0 });
  }
  return rows;
}

// Bestellingen en prognoses blijven in verkoopeenheden. Reken alleen voor
// de weergave van de totalen expliciete vier- en vijfverpakkingen om.
export function packBreakdown(name: string, packs: number) {
  const match = name.match(/(?:^|[\s(])([45])\s*st(?:uks?)?\b/i)
    ?? name.match(/\b(?:per|(?:zakje|zak|doosje|doos|koker|verpakking)\s+(?:van|à))\s*([45])(?=\s*(?:\)|$))/i);
  if (!match || !Number.isSafeInteger(packs) || packs < 0) return null;
  const size = Number(match[1]);
  const unit = /\bzak(?:je)?\b/i.test(name) ? (packs === 1 ? "zak" : "zakken")
    : /\bkoker\b/i.test(name) ? (packs === 1 ? "koker" : "kokers")
    : /\b(?:doos(?:je)?|tiramisu|bonbons?)\b/i.test(name) ? (packs === 1 ? "doosje" : "doosjes")
    : "verp.";
  return { pieces: packs * size, size, unit };
}
