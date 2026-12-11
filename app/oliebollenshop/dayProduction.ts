import { effective, PRODUCTS, ZERO, type Amounts, type Round } from './business/rounds';

type BusinessDay = { confirmed: Amounts; delivered: Amounts; forecast: Amounts };
export type BusinessByDate = Record<string, BusinessDay>;

export function businessTotalsByDate(rounds: Round[]): BusinessByDate {
  const days: BusinessByDate = {};
  for (const round of rounds) {
    const day = days[round.date] ??= { confirmed: { ...ZERO }, delivered: { ...ZERO }, forecast: { ...ZERO } };
    const bucket = round.receipt ? day.delivered : round.confirmed ? day.confirmed : day.forecast;
    const amounts = effective(round);
    for (const { id } of PRODUCTS) bucket[id] += amounts[id];
  }
  return days;
}

type ShopTotal = { product: { id: string; name: string; active: boolean }; ordered: number; extra: number };

export function dayProduction(shops: ShopTotal[], business?: BusinessDay) {
  const knownProducts = new Map(shops.map(row => [row.product.id, row]));
  for (const product of PRODUCTS) {
    if (!knownProducts.has(product.id)) knownProducts.set(product.id, { product: { ...product, active: false }, ordered: 0, extra: 0 });
  }
  return Array.from(knownProducts.values(), ({ product, ordered, extra }) => {
    const businessId = PRODUCTS.find(p => p.id === product.id)?.id;
    const confirmed = businessId ? business?.confirmed[businessId] ?? 0 : 0;
    const delivered = businessId ? business?.delivered[businessId] ?? 0 : 0;
    const forecast = businessId ? business?.forecast[businessId] ?? 0 : 0;
    return { product, ordered, extra, confirmed, delivered, forecast, total: ordered + extra + confirmed + delivered + forecast };
  }).filter(row => row.product.active || row.total > 0);
}
