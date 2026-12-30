import { beignetStock, fillToHalfCrate, pickupDates, piecesPerCrate, SHOPS, ShopError, slotsForDate, shopPlanForDate, wholeShopCrates, type Product, type StoreState } from '../model';
import { PICKUP_STARTS } from '../reminders';
import { openPickupWindows } from '../pickupWindows';
import type { Amounts } from './rounds';

type Counts = Record<string, number>;
type ShopPlan = { shop: string; product: string; later: Counts };
export type Handoff = {
  id: string; shop: string; product: string; start: string; quantity: number; crates?: number;
  by: string; at: string; undone?: { by: string; at: string }; edited?: { by: string; at: string };
};
type Prepared = { pieces: number; by: string; at: string };
export type TripBook = { revision: number; plans: ShopPlan[]; handoffs: Handoff[]; ready?: Record<string,Record<string,Prepared>>;
  packedBons?: Record<string,{signature:string; by:string; at:string}> };
// Personal checklist, independent of the shared shop quantities and deliveries.
export type PickupLabels = { revision: number; checked: string[] };
export const pickupLabelId = (shop:string, slot:string, product:keyof Amounts) => shop+':'+slot+':'+product;
// Neither kind of day registration creates or changes a pickup window.
export const EXTRA_RUN = 'extra';
export const DAY_RUN = 'day';
export type ExtraLine = { id: string; product: string; full: number; loose: number };
export function extraQuantity(product: string, full: number, loose: number) {
  const capacity = piecesPerCrate(product);
  if (!capacity || !Number.isSafeInteger(full) || full < 0 || !Number.isSafeInteger(loose) || loose < 0) return null;
  const quantity = full * capacity + loose;
  return quantity <= Math.floor(100000 / capacity) * capacity ? quantity : null;
}
export function loadLabel(product: string, quantity: number) {
  const capacity = piecesPerCrate(product);
  if (!capacity || quantity < capacity) return quantity + (quantity === 1 ? ' stuk' : ' stuks');
  const rest = quantity % capacity;
  return crateLabel(Math.floor(quantity / capacity)) + (rest ? ' + ' + rest + ' los' : '');
}
export function crateLabel(count: number) {
  return count.toLocaleString('nl-NL') + (count === 1 ? ' krat' : ' kratten');
}
// Pieces are the input. A partial crate uses one physical crate but never adds stock.
export function tripLoad(product: string, pieces: number) {
  const capacity = piecesPerCrate(product);
  if (!capacity || !Number.isSafeInteger(pieces) || pieces <= 0 || pieces > Math.floor(100000 / capacity) * capacity) return null;
  const crates = Math.ceil(pieces / capacity);
  const remainder = pieces % capacity;
  const tail = !remainder ? '' : crates === 1 ? ' met ' + remainder : ' · laatste met ' + remainder;
  return { crates, label: crateLabel(crates) + tail };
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
export type TripChange = {kind:'ready'; shop:string; amounts:Counts} | { kind: 'extra'; shop: string; lines: ExtraLine[] } | { kind: 'day'; shop: string; lines: ExtraLine[] } | ({ shop: string; product: string } & (
  { kind: 'dispatch' | 'edit'; id: string; start: string; crates?: number; pieces?: number } |
  { kind: 'undo' | 'restore'; id: string } |
  { kind: 'plan'; quantities: Counts }
));

export function tripDemand(states: StoreState[], products: Product[], date: string, book: TripBook) {
  const productIds = new Set(products.filter(p => p.active).map(p => p.id));
  const names = new Map(products.map(p => [p.id, p.name]));
  const starts = new Set(slotsForDate(date).map(slot => PICKUP_STARTS[slot.id]));
  const shops = SHOPS.map(shop => {
    const state = states.find(s => s.store === shop.id);
    if (!state) throw new ShopError('De afhaallijst van ' + shop.name + ' ontbreekt.');
    const { orders, extra } = shopPlanForDate(state, date);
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
    return { id: shop.id, name: shop.name.replace(/^Strik /, ''), extra, ordered, pickups:openPickupWindows(orders),
      opening: wholeShopCrates(date) ? beignetStock(state,date) : undefined };
  });
  for (const plan of book.plans) {
    productIds.add(plan.product);
    for (const start of Object.keys(plan.later)) starts.add(start);
  }
  for (const entry of book.handoffs) {
    if (entry.start !== EXTRA_RUN && entry.start !== DAY_RUN) starts.add(entry.start);
    productIds.add(entry.product);
  }
  const windows = Array.from(starts).sort().map(start => ({
    start, arrival: String(Number(start.slice(0, 2)) - 1).padStart(2, '0') + ':00',
  }));
  return { date, shops, windows, products: Array.from(productIds, id => ({ id, name: names.get(id) ?? id })) };
}
export type TripDemand = ReturnType<typeof tripDemand>;
export type TripShop = TripDemand['shops'][number];

export function tripDay(shop: TripShop, product: string, book: TripBook) {
  const reserved = Object.values(shop.ordered).reduce((sum, items) => sum + (items[product] ?? 0), 0);
  const planned = (shop.extra[product] ?? 0) + reserved;
  let sent = 0, added = 0, daily = 0;
  const bySlot = new Map<string, number>();
  for (const entry of book.handoffs) {
    if (entry.undone || entry.shop !== shop.id || entry.product !== product) continue;
    sent += entry.quantity;
    if (entry.start === EXTRA_RUN) added += entry.quantity;
    else if (entry.start === DAY_RUN) daily += entry.quantity;
    else bySlot.set(entry.start, (bySlot.get(entry.start) ?? 0) + entry.quantity);
  }
  const ready = book.ready?.[shop.id]?.[product];
  if (ready) {
    const sent = ready.pieces;
    return { planned, sent, retail:Math.max(0,sent-reserved), extra:Math.max(0,sent-planned),
      total:Math.max(sent,planned), remaining:Math.max(0,planned-sent) };
  }
  // Keep the reservation split of older timed entries. A day run can cover
  // any outstanding reservations, whereas extras are always for retail.
  let covered = daily;
  for (const [start, count] of bySlot) covered += Math.min(count, shop.ordered[start]?.[product] ?? 0);
  const retail = sent - Math.min(covered, reserved);
  // Older runs may already include extra pieces in their registered total.
  const extra = Math.max(added, sent - planned);
  return { planned, sent, retail, extra, total: planned + extra, remaining: planned + extra - sent };
}

// Fill later pickups from the same day's loose stock, never by increasing
// the shop total. An explicit split (including everything on trip one) wins.
export function looseStock(shop: TripShop, product: string, demand: TripDemand, book: TripBook) {
  const plan = book.plans.find(p => p.shop === shop.id && p.product === product);
  let unassigned = shop.extra[product] ?? 0;
  const counts: Counts = {};
  for (const { start } of demand.windows.slice(1)) {
    const orders = shop.ordered[start]?.[product] ?? 0;
    const size = piecesPerCrate(product);
    const topUp = wholeShopCrates(demand.date) && size ? Math.ceil(orders/size)*size-orders : fillToHalfCrate(product, orders);
    const qty = plan ? Math.min(unassigned, plan.later[start] ?? 0) : topUp <= unassigned ? topUp : 0;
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
    const cratesNeeded = capacity ? Math.ceil(remaining / capacity) : null;
    return { shop, ordered, loose, sent, sentCrates, legacyPieces, remaining, cratesNeeded, last: entries.at(-1), day: tripDay(shop, product, book) };
  });
}
const validId = (id: string) => typeof id === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);

function addRun(book: TripBook, demand: TripDemand, shop: TripShop, start: typeof DAY_RUN | typeof EXTRA_RUN, lines: ExtraLine[], by: string, at: string) {
  if (!Array.isArray(lines) || !lines.length || lines.length > demand.products.length)
    throw new ShopError('Vul voor minstens één soort een aantal in.');
  const products = new Set<string>(), ids = new Set<string>();
  const entries = lines.map(line => {
    if (!line || !validId(line.id) || ids.has(line.id) || products.has(line.product) || !demand.products.some(p => p.id === line.product))
      throw new ShopError('Controleer de producten van deze levering.');
    const { id, product, full, loose } = line;
    ids.add(id);
    products.add(product);
    const quantity = extraQuantity(product, full, loose);
    const load = tripLoad(product, quantity ?? 0);
    if (!quantity || !load) throw new ShopError('Vul een geldig aantal stuks in.');
    return { id, shop: shop.id, product, start, quantity, crates: load.crates, by, at };
  });
  const existing = book.handoffs.filter(e => ids.has(e.id));
  if (existing.length) {
    if (existing.length === entries.length && entries.every(e => existing.some(old =>
      old.id === e.id && old.start === start && old.shop === e.shop && old.product === e.product && old.quantity === e.quantity))) return book;
    throw new ShopError('Deze levering is al geregistreerd. Controleer het dagtotaal.');
  }
  return { ...book, revision: book.revision + 1, handoffs: [...book.handoffs, ...entries] };
}

export function applyTripChange(book: TripBook, demand: TripDemand, change: TripChange, by: string, at: string): TripBook {
  const shop = demand.shops.find(s => s.id === change?.shop);
  if (!shop) throw new ShopError('Kies een geldige winkel.');
  if (change.kind === 'ready') {
    const rows = Object.entries(change.amounts ?? {});
    if (!rows.length) throw new ShopError('Kies een product.');
    const ready = { ...book.ready?.[shop.id] };
    for (const [product,pieces] of rows) {
      if (!demand.products.some(p => p.id===product) || !piecesPerCrate(product) ||
        !Number.isSafeInteger(pieces) || pieces < 0 || pieces > 100000)
        throw new ShopError('Controleer de klaargezette stuks.');
      ready[product] = { pieces, by, at };
    }
    return { ...book, revision:book.revision+1, ready:{ ...book.ready, [shop.id]:ready } };
  }
  if (book.ready && Object.keys(book.ready).length)
    throw new ShopError('Open Ritten opnieuw om de actuele aantallen te wijzigen.');
  if (change.kind === 'extra' || change.kind === 'day') return addRun(book, demand, shop, change.kind, change.lines, by, at);
  if (!demand.products.some(p => p.id === change.product)) throw new ShopError('Kies een geldige winkel en een product.');
  const next = { ...book, revision: book.revision + 1 };
  if (change.kind === 'dispatch' || change.kind === 'edit') {
    const existing = book.handoffs.find(e => e.id === change.id);
    if (change.kind === 'edit' && (existing?.start === EXTRA_RUN || existing?.start === DAY_RUN)) {
      if (change.start !== existing.start) throw new ShopError('Deze levering staat los van de tijdvakken.');
    } else if (!demand.windows.some(w => w.start === change.start)) throw new ShopError('Kies een geldig tijdvak.');
    const capacity = piecesPerCrate(change.product);
    if (!capacity) throw new ShopError('Voor dit product is geen kratinhoud ingesteld.');
    if (change.crates === undefined && change.pieces === undefined) throw new ShopError('Vernieuw Winkelritten om stuks te registreren.');
    // Older clients may send the physical crate count. Keep it when only correcting a shop or time.
    const sameLoad = existing && existing.product === change.product && existing.quantity === change.pieces;
    const crates = change.crates === undefined
      ? (sameLoad ? existing?.crates : undefined) ?? tripLoad(change.product, change.pieces ?? 0)?.crates
      : change.crates;
    if (crates === undefined || !Number.isSafeInteger(crates) || crates < 1 || crates > Math.floor(100000 / capacity))
      throw new ShopError('Vul een geldig aantal hele kratten in.');
    const quantity = change.pieces === undefined ? crates * capacity : change.pieces;
    if (!Number.isSafeInteger(quantity) || quantity < crates || quantity > crates * capacity)
      throw new ShopError('Controleer het werkelijke aantal stuks in de kratten.');
    if (!validId(change.id)) throw new ShopError('Open de rit opnieuw.');
    const { id, product, start } = change;
    const fields = { id, shop: shop.id, product, start, crates, quantity };
    if (change.kind === 'edit' && (!existing || existing.undone)) throw new ShopError('Deze rit is niet meer actief.');
    if (existing) {
      if (existing.shop === shop.id && existing.product === change.product && existing.start === change.start && existing.crates === crates && existing.quantity === quantity) return book;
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
  plans.push({ shop: shop.id, product: change.product, later });
  return { ...next, plans };
}
