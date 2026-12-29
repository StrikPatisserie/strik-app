import type { ShopDistribution } from '../../oliebollenshop/shopDistribution';
import type { Dispatch } from '../../oliebollenshop/business/dispatch';
import { supplyLabels } from '../../oliebollenshop/business/rounds';
import { COLUMNS } from '../../oliebollenshop/crateOverview';
import type { LogisticsOrders } from '../../oliebollenshop/business/bon';

export type DistributionDay = ShopDistribution & { deliveries: Dispatch[] } & Partial<LogisticsOrders>;

export function oliebollenDayTable(data: DistributionDay) {
  // Use the print order throughout, even if a product is absent in the shops.
  const columns = new Map<string,string>(COLUMNS.map(p => [p.id, p.title]));
  for (const product of data.products) {
    if (!columns.has(product.id)) columns.set(product.id, product.name);
  }
  const ids = [...columns.keys()];
  const counts = new Map<string, number>();
  for (const { company } of data.deliveries) counts.set(company, (counts.get(company) ?? 0) + 1);
  const customers = data.deliveries.map(d => {
    const pieces = new Map(Object.entries(d.amounts));
    return {
      id: d.id, name: d.company, round: (counts.get(d.company) ?? 0) > 1 ? d.round : null,
      extras: supplyLabels(d.supplies), missingAddress: !d.address,
      quantities: ids.map(id => pieces.get(id) ?? 0),
    };
  });
  const shops = data.stores.map(store => {
    // The shop plan already includes stock and crate rounding.
    const pieces = new Map(store.lines.map(line => [line.id, line.ordered + line.extra]));
    return {
      id: store.id, name: store.name.replace(/^Strik /, ''), round: null,
      extras: [], note: store.note, missingAddress: false, quantities: ids.map(id => pieces.get(id) ?? 0),
    };
  });
  const receipts = (data.bonOrders ?? []).map(bon => {
    const pieces = new Map(Object.entries(bon.amounts));
    return {
      id: bon.id, name: bon.company + ' · ' + bon.detail, round: null,
      extras: supplyLabels(bon.supplies), missingAddress: false, quantities: ids.map(id => pieces.get(id) ?? 0),
    };
  });
  const rows = [...customers, ...receipts, ...shops];
  const totals = ids.map((_, i) => rows.reduce((sum, row) => sum + row.quantities[i], 0));
  return { columns: [...columns.values()], rows, totals, total: totals.reduce((sum, n) => sum + n, 0) };
}
