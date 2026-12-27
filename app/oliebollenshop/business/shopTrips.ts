import { pickupDates, piecesPerCrate, SHOPS, ShopError, slotsForDate, storeForDate, type Product, type StoreState } from '../model';
import { PICKUP_STARTS } from '../reminders';

type Counts = Record<string, number>;
type ShopPlan = { shop: string; product: string; later: Counts };
export type Handoff = {
  id: string; shop: string; product: string; start: string; quantity: number; crates?: number;
  by: string; at: string; undone?: { by: string; at: string }; edited?: { by: string; at: string };
};
export type TripBook = { revision: number; plans: ShopPlan[]; handoffs: Handoff[] };
export function crateLabel(count: number) {
  return count.toLocaleString('nl-NL') + (count === 1 ? ' krat' : ' kratten');
}
export function handoffLabel(entry: Pick<Handoff, 'quantity' | 'crates'>) {
  const pieces = entry.quantity.toLocaleString('nl-NL') + ' stuks';
  return entry.crates === undefined ? pieces : crateLabel(entry.crates) + ' (' + pieces + ')';
}
export const emptyTripBook = (): TripBook => ({ revision: 0, plans: [], handoffs: [] });
export function tripBookKey(year: number, date: string) {
  if (!Number.isInteger(year) || year < 2026 || year > 2099 || !pickupDates(year).includes(date))
    throw new ShopError('Kies een afhaaldag van de oliebollenshop.');
  return 'oliebollen:winkelritten:' + date;
}
export type TripChange = { shop: string; product: string } & (
  { kind: 'dispatch' | 'edit'; id: string; start: string; crates: number; pieces?: number } |
  { kind: 'undo' | 'restore'; id: string } |
  { kind: 'plan'; quantities: Counts }
);

export function tripDemand(states: StoreState[], products: Product[], date: string, book: TripBook) {
  const productIds = new Set(products.filter(p => p.active).map(p => p.id));
  const names = new Map(products.map(p => [p.id, p.name]));
  const starts = new Set(slotsForDate(date).map(slot => PICKUP_STARTS[slot.id]));
  const shops = SHOPS.map(shop => {
    const state = states.find(s => s.store === shop.id);
    if (!state) throw new ShopError('De afhaallijst van ' + shop.name + ' ontbreekt.');
    const { orders, extra } = storeForDate(state, date);
    const ordered: Record<string, Counts> = {};
    for (const order of orders) {
      if (order.status === 'cancelled' || order.movedTo) continue;
      const start = PICKUP_STARTS[order.slot];
      if (!start) throw new ShopError('Een winkelbestelling heeft een onbekend afhaaltijdvak.');
      starts.add(start);
      const counts = ordered[start] ??= {};
      for (const line of order.lines) {
        productIds.add(line.productId);
        if (!names.has(line.productId)) names.set(line.productId, line.name);
        counts[line.productId] = (counts[line.productId] ?? 0) + line.quantity;
      }
    }
    for (const id of Object.keys(extra)) if (extra[id] > 0) productIds.add(id);
    return { id: shop.id, name: shop.name.replace(/^Strik /, ''), extra, ordered };
  });
  for (const plan of book.plans) {
    productIds.add(plan.product);
    for (const start of Object.keys(plan.later)) starts.add(start);
  }
  for (const entry of book.handoffs) {
    starts.add(entry.start);
    productIds.add(entry.product);
  }
  const windows = Array.from(starts).sort().map(start => ({
    start, arrival: String(Number(start.slice(0, 2)) - 1).padStart(2, '0') + ':00',
  }));
  return { date, shops, windows, products: Array.from(productIds, id => ({ id, name: names.get(id) ?? id })) };
}
export type TripDemand = ReturnType<typeof tripDemand>;
export type TripShop = TripDemand['shops'][number];

// Later trips have explicit allocations. Anything left from the daily forecast goes on the first trip.
export function looseStock(shop: TripShop, product: string, demand: TripDemand, book: TripBook) {
  const plan = book.plans.find(p => p.shop === shop.id && p.product === product);
  let unassigned = shop.extra[product] ?? 0;
  const counts: Counts = {};
  for (const { start } of demand.windows.slice(1)) {
    const qty = Math.min(unassigned, plan?.later[start] ?? 0);
    counts[start] = qty;
    unassigned -= qty;
  }
  counts[demand.windows[0].start] = unassigned;
  return counts;
}
export function tripRows(demand: TripDemand, book: TripBook, product: string, start: string) {
  const capacity = piecesPerCrate(product);
  return demand.shops.map(shop => {
    const entries = book.handoffs.filter(e => !e.undone && e.shop === shop.id && e.product === product && e.start === start);
    const sent = entries.reduce((sum, e) => sum + e.quantity, 0);
    const sentCrates = entries.reduce((sum, e) => sum + (e.crates ?? 0), 0);
    const legacyPieces = entries.reduce((sum, e) => sum + (e.crates === undefined ? e.quantity : 0), 0);
    const ordered = shop.ordered[start]?.[product] ?? 0;
    const loose = looseStock(shop, product, demand, book)[start] ?? 0;
    const remaining = Math.max(0, ordered + loose - sent);
    // The orders are labelled separately. Allocate earlier handoffs to those first.
    const customerLeft = Math.max(0, ordered - sent);
    const cratesNeeded = capacity ? Math.ceil(customerLeft / capacity) + Math.ceil((remaining - customerLeft) / capacity) : null;
    return { shop, ordered, loose, sent, sentCrates, legacyPieces, remaining, cratesNeeded, last: entries.at(-1) };
  });
}
export function applyTripChange(book: TripBook, demand: TripDemand, change: TripChange, by: string, at: string): TripBook {
  const shop = demand.shops.find(s => s.id === change?.shop);
  if (!shop || !demand.products.some(p => p.id === change.product)) throw new ShopError('Kies een geldige winkel en een product.');
  const next = { ...book, revision: book.revision + 1 };
  if (change.kind === 'dispatch' || change.kind === 'edit') {
    if (!demand.windows.some(w => w.start === change.start)) throw new ShopError('Kies een geldig tijdvak.');
    const capacity = piecesPerCrate(change.product);
    if (!capacity) throw new ShopError('Voor dit product is geen kratinhoud ingesteld.');
    if (change.crates === undefined) throw new ShopError('Vernieuw Winkelritten om hele kratten te registreren.');
    if (!Number.isSafeInteger(change.crates) || change.crates < 1 || change.crates > Math.floor(100000 / capacity))
      throw new ShopError('Vul een geldig aantal hele kratten in.');
    const quantity = change.pieces === undefined ? change.crates * capacity : change.pieces;
    if (!Number.isSafeInteger(quantity) || quantity < change.crates || quantity > change.crates * capacity)
      throw new ShopError('Controleer het werkelijke aantal stuks in de kratten.');
    if (typeof change.id !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(change.id))
      throw new ShopError('Open de rit opnieuw.');
    const existing = book.handoffs.find(e => e.id === change.id);
    const { id, product, start, crates } = change;
    const fields = { id, shop: shop.id, product, start, crates, quantity };
    if (change.kind === 'edit' && (!existing || existing.undone)) throw new ShopError('Deze rit is niet meer actief.');
    if (existing) {
      if (existing.shop === shop.id && existing.product === change.product && existing.start === change.start && existing.crates === change.crates && existing.quantity === quantity) return book;
      if (change.kind === 'edit') {
        return { ...next, handoffs: book.handoffs.map(e => e === existing ? { ...e, ...fields, edited: { by, at } } : e) };
      }
      throw new ShopError('Deze rit is al geregistreerd.');
    }
    return { ...next, handoffs: [...book.handoffs, { ...fields, by, at }] };
  }
  if (change.kind === 'undo' || change.kind === 'restore') {
    const entry = book.handoffs.find(e => e.id === change.id && e.shop === shop.id && e.product === change.product);
    if (change.kind === 'restore') {
      if (!entry?.undone) throw new ShopError('Deze rit is niet verwijderd.');
      const restored = { ...entry };
      delete restored.undone;
      return { ...next, handoffs: book.handoffs.map(e => e === entry ? restored : e) };
    }
    if (!entry || entry.undone) throw new ShopError('Deze invoer staat niet meer open.');
    return { ...next, handoffs: book.handoffs.map(e => e === entry ? { ...e, undone: { by, at } } : e) };
  }
  if (change.kind !== 'plan' || !change.quantities || typeof change.quantities !== 'object') throw new ShopError('Controleer de verdeling.');
  const starts = demand.windows.map(w => w.start);
  const values = starts.map(start => change.quantities[start]);
  if (Object.keys(change.quantities).length !== starts.length || values.some(n => !Number.isSafeInteger(n) || n < 0)
      || values.reduce((a,b) => a+b, 0) !== (shop.extra[change.product] ?? 0))
    throw new ShopError('Verdeel precies de huidige losse dagvoorraad over de ritten.');
  const plans = book.plans.filter(p => p.shop !== shop.id || p.product !== change.product);
  const later = Object.fromEntries(starts.slice(1).filter(s => change.quantities[s] > 0).map(s => [s, change.quantities[s]]));
  if (Object.keys(later).length) plans.push({ shop: shop.id, product: change.product, later });
  return { ...next, plans };
}
