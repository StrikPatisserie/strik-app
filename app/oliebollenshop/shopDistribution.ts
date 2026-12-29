import { SHOPS, shopPlanForDate, beignetStock, stockNote, wholeShopCrates, type Product, type StoreState } from './model';

export function shopDistribution(states: StoreState[], products: Product[], date: string) {
  const productNames = new Map(products.filter(p => p.active).map(p => [p.id, p.name]));
  const shops = SHOPS.map(shop => {
    const state = states.find(s => s.store === shop.id);
    if (!state) throw new Error('Afhaallijst ontbreekt.');
    const { orders, extra } = shopPlanForDate(state, date);
    const ordered = new Map<string, number>();
    for (const order of orders) {
      if (order.status === 'cancelled' || order.movedTo) continue;
      for (const line of order.lines) {
        if (!productNames.has(line.productId)) productNames.set(line.productId, line.name);
        ordered.set(line.productId, (ordered.get(line.productId) || 0) + line.quantity);
      }
    }
    for (const id of Object.keys(extra)) {
      if (!productNames.has(id)) productNames.set(id, products.find(p => p.id === id)?.name ?? id);
    }
    return { shop, ordered, extra, note: wholeShopCrates(date) ? stockNote(beignetStock(state,date)) : '' };
  });
  const columns = Array.from(productNames, ([id, name]) => ({ id, name }));
  return {
    date, products: columns,
    stores: shops.map(({ shop, ordered, extra, note }) => ({
      ...(note ? {note} : {}),
      id: shop.id, name: shop.name,
      lines: columns.map(({ id }) => ({ id, ordered: ordered.get(id) ?? 0, extra: extra[id] ?? 0 })),
    })),
  };
}
export type ShopDistribution = ReturnType<typeof shopDistribution>;
