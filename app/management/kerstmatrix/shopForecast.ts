import type { MatrixArticle } from "./matrix";

export const salesKey = "kerst_winkelverkoop_2025-12-24";
export const forecastDelivery = "2026-12-24";
export const forecastPercent = 90;

// Cash-it, tabblad 24-12-25, uitsluitend kolom Winkel per oud artikelnummer.
export type ShopSales = {
  date: string;
  stores: Record<string, Record<string, number>>;
};
type ArticleLink = { previousNumber: string | null; newNumber: string | null };
const shops = ["Ziekerstraat", "Heyendaal", "Daalseweg", "Lent"];

// Kerst verkoop 2025.xlsx, artikel 505, kolom Winkel op 23-12-25 en 24-12-25.
// Voor kerst 2026 één op één overgenomen als vaste aantallen doosjes van zes.
const boxDistribution = [
  { shop: "Ziekerstraat", dec23: 4, dec24: 11 },
  { shop: "Heyendaal", dec23: 6, dec24: 8 },
  { shop: "Daalseweg", dec23: 2, dec24: 10 },
  { shop: "Lent", dec23: 12, dec24: 11 },
];
export const xmasPetitGateau = {
  code: "10601",
  name: "XMAS Petit Gateau (doosje van 6)",
  distribution: boxDistribution,
  dec23: boxDistribution.reduce((total, row) => total + row.dec23, 0),
  dec24: boxDistribution.reduce((total, row) => total + row.dec24, 0),
};

// Alleen de presentatie aanpassen. De ingelezen matrix blijft ongewijzigd.
export function withPetitGateauBoxes(products: MatrixArticle[]) {
  const { code, name } = xmasPetitGateau;
  const existing = products.find(item => item.code === code);
  const box = existing ? { ...existing, name } : { code, name, shop: 0, named: 0, total: 0 };
  const rows = products.filter(item => item.code !== code);
  const assorted = rows.findIndex(item => item.code === "10602.617");
  const loose = assorted >= 0 ? assorted : rows.findIndex(item => item.code.startsWith("10602."));
  rows.splice(loose >= 0 ? loose + 1 : rows.length, 0, box);
  return rows;
}

// 24 december 2026. Aantallen per winkel in de besteleenheid van de matrix.
// Deze afspraken vervangen de historische schatting, ook bij een nieuwe import.
const fixedPerShop = new Map<string, number>([
  ["20831", 15], // Bûche Alaska
  ["10829", 50], // Kerst Robijn
  ["10831", 25], // Tiramisu, doosjes van vier
  ["160584", 25], // Afbakcroissants, zakken van vijf
  ["160583", 25], // Luxe afbakbroodjes, zakken van vijf
  ["65302", 0], // Petit Four met logo, uitsluitend op bestelling
  ["10402", 25], // Feest Parel
  ["20833.658", 15], // Nougatine Ster Schuimtaart 6–8 personen
  ["20833.660", 0], // 10–12 personen
]);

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

// Gewijzigde subcodes tussen de dagverkoop van 2025 en de verdeelmatrix.
// Iedere oude maat krijgt één bestemming, ook als de oude maat nog op de lijst staat.
const newFormats: Record<string, string> = {
  "201.729": "20100.686", "201.730": "20100.687",
  "202.681": "20101.686", "202.685": "20101.689",
  "205.628": "20102.686", "205.630": "20102.689",
  "303711.731": "20106.686", "303711.732": "20106.689",
  "2523.209": "25830.208", // Kleine kerstslagroomtaart is nu 4–6p.
  "230.209": "25300.109",
};

export function shopSalesByArticle(sales: ShopSales | null, catalog: ArticleLink[]) {
  if (sales?.date !== "2025-12-24" || !shops.every(shop => Object.keys(sales.stores?.[shop] ?? {}).length)) return null;

  // Een gedeeld oud nummer is geen betrouwbare koppeling naar één nieuw artikel.
  const numbers = new Map<string, string | null>();
  for (const { previousNumber, newNumber } of catalog) {
    if (!previousNumber || !newNumber || newNumber === "9999999999") continue;
    numbers.set(previousNumber, numbers.has(previousNumber) ? null : newNumber);
  }
  const totals = new Map<string, number>();
  for (const shop of shops) {
    for (const [oldCode, amount] of Object.entries(sales.stores[shop])) {
      if (!Number.isSafeInteger(amount) || amount < 0) return null;
      // De macaronkokers zijn van 9 naar 7 en van 6 naar 5 stuks gegaan.
      if (oldCode === "504112" || oldCode === "504116") continue;
      const [base, suffix] = oldCode.split(".");
      const parent = numbers.get(base);
      const code = newFormats[oldCode] ?? (parent && (suffix ? parent + "." + suffix : parent));
      if (!code) continue;
      totals.set(code, (totals.get(code) ?? 0) + amount);
    }
  }
  return totals;
}

export function forecastArticle(item: MatrixArticle, sales: Map<string, number> | null) {
  if (/^bezorgkosten\b/i.test(item.name)) return null;
  if (item.code === xmasPetitGateau.code) {
    // De verdeelmatrix bevat uitsluitend de bestellingen voor de 24e.
    const extra = xmasPetitGateau.dec24;
    return { extra, total: item.total + extra };
  }
  const perShop = fixedPerShop.get(item.code);
  if (perShop !== undefined) {
    const extra = perShop * shops.length;
    return { extra, total: item.total + extra, perShop };
  }
  const sold = sales?.get(item.code);
  if (sold === undefined) return null;
  // De kassa registreert deze twee artikelen in grammen, de matrix per 100 g.
  const grams = item.code === "70005" || item.code === "70314";
  if (!grams && /(?:per\s*100\s*g|\/100gr)/i.test(item.name) && item.code !== "70313") return null;
  const extra = Math.round(sold * forecastPercent / 100) / (grams ? 100 : 1);
  return { extra, total: Math.round((item.total + extra) * 1000) / 1000 };
}
