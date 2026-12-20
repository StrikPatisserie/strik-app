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

// 24 december 2026. Aantallen per winkel in de besteleenheid van de matrix.
// Deze afspraken vervangen de historische schatting, ook bij een nieuwe import.
const fixedPerShop = new Map<string, number>([
  ["20831", 15], // Bûche Alaska
  ["10829", 50], // Kerst Robijn
  ["10831", 25], // Tiramisu, doosjes van vier
  ["10402", 25], // Feest Parel
  ["20833.658", 15], // Nougatine Ster Schuimtaart 6–8 personen
  ["20833.660", 0], // 10–12 personen
]);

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
