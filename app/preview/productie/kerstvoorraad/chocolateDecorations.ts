import { forecastCakeSizes } from "./salesArticles";
import type { SalesProduct } from "./forecast";
import { CAMPAIGN_START, CAMPAIGN_END, CHRISTMAS_WEEK_START, CHRISTMAS_WEEK_END, remainingNeed, summedDispatchWindow, type CampaignReceipts } from "./campaignNeed";
import { mergeDispatchDays } from "../../../productie/inventory";
import { addDays } from "../../../productie/planning";

type Decoration = { name: string; perCake: number };
type Group = { product: string; article: string; smallOnly?: boolean; decorations: Decoration[] };
type Contribution = { product: string; perCake: number; cakes: number | null };
type ForecastRow = { product: SalesProduct; currentProduct: SalesProduct; projection: number | null; week52: number | null };
const one = (name: string): Decoration => ({ name, perCake: 1 });
const smallBall = "Ronde chocoladebal klein";

const groups: Group[] = [
  { product: "Red Velvet", article: "20100", smallOnly: true,
    decorations: [one("Chocolade kerstbalstokje"), { name: smallBall, perCake: 2 }] },
  { product: "Brownie Salty Caramel", article: "20102", smallOnly: true,
    decorations: [{ name: "Pure chocoladedriehoek", perCake: 6 }] },
  { product: "Framboyant", article: "20101", smallOnly: true,
    decorations: [one("Chocoladester groot"), one("Chocoladester klein"), one(smallBall), one("Schildje ‘Merry Christmas’")] },
  { product: "Marsepeintaart · alle maten", article: "25831", decorations: [one("Chocoladeschild · chipolata")] },
  { product: "Marsepeintaart · alle maten", article: "25832", decorations: [one("Chocoladeschild · kers-bitterkoekjes")] },
  { product: "Kerstslagroomtaarten", article: "25830", decorations: [one("Chocoladeschild met kaarsje")] },
  { product: "Nougatinestertaart", article: "20833", decorations: [one("Chocolade kerstster XL")] },
  { product: "Kerstcheesecake", article: "20106", smallOnly: true,
    decorations: [{ name: "Witte chocolade-crunchschots", perCake: 3 }] },
  { product: "Kerstkroon", article: "20830", decorations: [{ name: "Melkchocoladerondje zonder opdruk", perCake: 6 }] },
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
    let openPeak = peakDays, openOrdinary = remainingDays - peakDays;
    for (const { day, window, next } of days) {
      const issued = remainingNeed(row.currentProduct, row.projection ?? 0, receipts, next, window).issued;
      // An unresolved line could be this cake. An unconfirmed zero isn't a count.
      if (issued === null || (issued === 0 && day.unknownLines > 0)) continue;
      // A settled delivery date contributes no further decorating work.
      if (day.date >= CHRISTMAS_WEEK_START && day.date <= CHRISTMAS_WEEK_END) openPeak--;
      else openOrdinary--;
    }
    const peak = peakTarget(row);
    if (openPeak + openOrdinary === 0) return 0;
    if (row.projection === null) return null;
    const expected = peak === null
      ? row.projection * (openPeak + openOrdinary) / seasonLength
      : peak * openPeak / peakLength + (row.projection - peak) * openOrdinary / (seasonLength - peakLength);
    return Math.max(0, Math.ceil(Math.round(expected * 1e6) / 1e6));
  }

  const contributions = new Map<string, Contribution[]>();
  for (const group of groups) {
    const quantities = rows.filter(row => row.currentProduct.cashCode === group.article
      && (!group.smallOnly || forecastCakeSizes(row.currentProduct)[0] === "6-8")).map(demand);
    const cakes = quantities.length && quantities.every(q => q !== null)
      ? quantities.reduce((sum, q) => sum + q, 0) : null;
    const product = group.product + (group.smallOnly ? " · 6–8p" : "");
    for (const { name, perCake } of group.decorations) {
      const parts = contributions.get(name) ?? [];
      parts.push({ product, perCake, cakes });
      contributions.set(name, parts);
    }
  }
  return Array.from(contributions, ([name, parts]) => {
    const total = parts.reduce<number | null>((sum, { cakes, perCake }) =>
      sum === null || cakes === null ? null : sum + cakes * perCake, 0);
    return { name, parts, total, toMake: total === null ? null : Math.ceil(total / 10) * 10 };
  });
}
