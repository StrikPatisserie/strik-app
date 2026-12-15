import { forecastCakeSizes } from "./salesArticles";
import type { SalesProduct } from "./forecast";
import { CAMPAIGN_START, CAMPAIGN_END, CHRISTMAS_WEEK_START, CHRISTMAS_WEEK_END, remainingNeed, summedDispatchWindow, type CampaignReceipts } from "./campaignNeed";
import { mergeDispatchDays } from "../../../productie/inventory";
import { addDays } from "../../../productie/planning";

type Cake = { article: string; label: string; smallOnly?: boolean };
type Decoration = { name: string; perCake: number; approximate?: boolean };
type Group = { product: string; cakes: Cake[]; decorations: Decoration[] };
type ForecastRow = { product: SalesProduct; currentProduct: SalesProduct; projection: number | null; week52: number | null };
const one = (name: string): Decoration => ({ name, perCake: 1 });

const groups: Group[] = [
  { product: "Red Velvet", cakes: [{ article: "20100", label: "Red Velvet", smallOnly: true }],
    decorations: [one("Chocolade kerstbalstokje")] },
  { product: "Brownie Salty Caramel", cakes: [{ article: "20102", label: "Brownie", smallOnly: true }],
    decorations: [{ name: "Pure chocoladedriehoek", perCake: 6 }] },
  { product: "Framboyant", cakes: [{ article: "20101", label: "Framboyant", smallOnly: true }],
    decorations: [one("Chocoladester groot"), one("Chocoladester klein"), one("Ronde chocoladebal klein"), one("Schildje ‘Merry Christmas’")] },
  { product: "Kerstmarsepeintaarten", cakes: [{ article: "25831", label: "Marsepein chipolata" }, { article: "25832", label: "Marsepein kers/bitterkoek" }],
    decorations: [one("Chocoladeschild met kerstboompje")] },
  { product: "Kerstslagroomtaarten", cakes: [{ article: "25830", label: "Kerstslagroomtaart" }],
    decorations: [one("Chocoladeschild met kaarsje")] },
  { product: "Nougatinestertaart", cakes: [{ article: "20833", label: "Nougatinestertaart" }],
    decorations: [one("Chocolade kerstster XL")] },
  { product: "Kerstcheesecake", cakes: [{ article: "20106", label: "Kerstcheesecake", smallOnly: true }],
    decorations: [{ name: "Witte chocolade-crunchschots", perCake: 3, approximate: true }] },
  { product: "Kerstkroon", cakes: [{ article: "20830", label: "Kerstkroon" }],
    decorations: [{ name: "Melkchocoladerondje zonder opdruk", perCake: 6 }] },
];

function daysBetween(start: string, end: string) {
  return Math.max(0, (Date.parse(end) - Date.parse(start)) / 86400000 + 1);
}

const seasonLength = daysBetween(CAMPAIGN_START, CAMPAIGN_END);
const peakLength = daysBetween(CHRISTMAS_WEEK_START, CHRISTMAS_WEEK_END);

// When a single manual season target replaces the week target (Kerstkroon),
// preserve the comparable product’s historical Christmas-week share if known.
function peakTarget({ projection, week52, product }: ForecastRow) {
  if (projection === null || week52 !== null) return week52;
  const season = (product.cash ?? 0) + (product.bake ?? 0);
  const week = product.week52;
  if (!week || week.issue || season <= 0) return null;
  const share = (week.cash + week.bake) / season;
  return share >= 0 && share <= 1 ? projection * share : null;
}

export function chocolateDecorations(rows: ForecastRow[], receipts: CampaignReceipts, today: string) {
  const start = today < CAMPAIGN_START ? CAMPAIGN_START : today;
  const remainingDays = daysBetween(start, CAMPAIGN_END);
  const peakDays = daysBetween(start > CHRISTMAS_WEEK_START ? start : CHRISTMAS_WEEK_START, CHRISTMAS_WEEK_END);
  const days = mergeDispatchDays([], receipts.available ? receipts.days : [])
    .filter(day => day.date >= start && day.date <= CAMPAIGN_END)
    .map(day => ({ day, window: summedDispatchWindow([day], day.date), next: addDays(day.date, 1) }));

  function demand(row: ForecastRow) {
    let confirmed = 0;
    let openPeak = peakDays, openOrdinary = remainingDays - peakDays;
    for (const { day, window, next } of days) {
      const issued = remainingNeed(row.currentProduct, row.projection ?? 0, receipts, next, window).issued;
      // An unresolved line could be this cake. An unconfirmed zero isn't a count.
      if (issued === null || (issued === 0 && day.unknownLines > 0)) continue;
      confirmed += Math.max(0, issued);
      if (day.date >= CHRISTMAS_WEEK_START && day.date <= CHRISTMAS_WEEK_END) openPeak--;
      else openOrdinary--;
    }
    const peak = peakTarget(row);
    let estimate: number | null = null;
    if (openPeak + openOrdinary === 0) estimate = 0;
    else if (row.projection !== null) {
      const expected = peak === null
        ? row.projection * (openPeak + openOrdinary) / seasonLength
        : peak * openPeak / peakLength + (row.projection - peak) * openOrdinary / (seasonLength - peakLength);
      estimate = Math.ceil(Math.round(expected * 1e6) / 1e6);
    }
    return { confirmed, quantity: estimate === null ? null : confirmed + estimate };
  }
  return groups.map(group => {
    const parts = group.cakes.map(cake => {
      const variants = rows.filter(row => row.currentProduct.cashCode === cake.article)
        .map(row => ({ size: forecastCakeSizes(row.currentProduct)[0], ...demand(row) }))
        .filter(row => !cake.smallOnly || row.size === "6-8")
        .sort((a, b) => parseInt(a.size || "0") - parseInt(b.size || "0"));
      const quantity = variants.length && variants.every(row => row.quantity !== null)
        ? variants.reduce((sum, row) => sum + (row.quantity ?? 0), 0) : null;
      return { label: cake.label, variants, quantity, confirmed: variants.reduce((sum, row) => sum + row.confirmed, 0) };
    });
    const cakes = parts.some(part => part.quantity === null) ? null : parts.reduce((sum, part) => sum + (part.quantity ?? 0), 0);
    return {
      product: group.product, parts, cakes,
      decorations: group.decorations.map(item => ({ ...item, total: cakes === null ? null : cakes * item.perCake })),
    };
  });
}
