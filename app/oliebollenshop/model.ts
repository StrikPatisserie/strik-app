import { LETTERSHOP_SHOPS } from '../lettershop/shops';
import type { ShopFeedback } from './shopForecast';

const SHOP_NAMES: Record<string, string> = { ziekerstraat: 'Ziekerstraat', heyendaal: 'Heyendaal', daalseweg: 'Daalseweg', lent: 'Lent' };
export const SHOPS = LETTERSHOP_SHOPS.map(shop => ({ ...shop, name: `Strik ${SHOP_NAMES[shop.id]}` }));
export const SLOTS = [
  { id: '08-10', label: 'Tussen 08:00 en 10:00' }, { id: '10-12', label: 'Tussen 10:00 en 12:00' },
  { id: 'after12', label: 'Vanaf 12:00 tot 16:30' },
  { id: '12-14', label: 'Tussen 12:00 en 14:00' }, { id: 'after14', label: 'Tussen 14:00 en 16:30' },
] as const;
export const PREVIOUS_EARLY_AFTERNOON_SLOTS: readonly string[] = ['12-14', 'after14'];
export const PREFERRED_PICKUP_SLOT = 'after14';
export const PICKUP_COMMITMENT_VERSION = 'pickup-and-payment-v1';
export const PICKUP_COMMITMENT_TEXT = 'Ik haal deze bestelling op de gekozen afhaaldag op en betaal in de winkel. Kan ik niet komen, dan annuleer ik via de bevestigingsmail.';
export type Product = { id: string; name: string; priceCents: number | null; active: boolean };
export type ShopConfig = {
  revision: number; year: number; enabled: boolean; cutoff: string; pickupHours: string;
  promotion: 'mixed' | 'per-product' | ''; products: Product[];
};
export type OrderLine = { productId: string; name: string; quantity: number; paidQuantity: number; freeQuantity: number; priceCents: number };
export type Order = {
  id: string; requestKey: string; fingerprint: string; number: string; revision: number;
  name: string; phone: string; email: string; lines: OrderLine[]; totalCents: number;
  status: 'open' | 'collected' | 'cancelled'; source: 'online' | 'winkel';
  // The pickup was cancelled after the goods had already gone to the shop.
  soldInStoreAt?: string;
  payByInvoice?: boolean;
  invoiceCheckStatus?: 'pending' | 'sent' | 'failed' | 'uncertain';
  createdAt: string; updatedAt: string; collectedAt: string | null; pickupDate?: string; pickupHours: string; slot: string;
  mailId: string; mailStatus: 'pending' | 'sent' | 'failed' | 'uncertain' | 'none';
  pickupCommitment?: { version: string; acceptedAt: string };
  largeOrderMailStatus?: 'sent' | 'failed' | 'uncertain'; largeOrderMailSentAt?: string | null; largeOrderMailAttempts?: number;
  movedTo?: string; detailsVersion?: number; lastEditId?: string; changeMailStatus?: 'none' | 'pending' | 'sent' | 'failed' | 'uncertain';
  reminderStatus?: 'sent' | 'failed' | 'uncertain'; reminderSentAt?: string | null; reminderAttempts?: number;
  eveningReminder?: { status: 'sent' | 'failed' | 'uncertain'; sentAt: string | null; attempts: number };
};
export type StockEvent = { id: string; at: string; actor: string; kind: string; description: string };
export type StoreState = {
  revision: number; year: number; store: string; sequence: number;
  feedback?: ShopFeedback;
  extra: Record<string, number>; extraByDate?: Record<string, Record<string, number>>; extraUpdatedAt: string | null;
  orders: Order[]; events: StockEvent[]; actions: string[];
};
export type OrderInput = { pickupDate?: string; name: string; phone: string; email: string; quantities: Record<string, number>; bonusProductId: string; slot: string; payByInvoice?: boolean };
export type Command =
  | { kind: 'invoice'; orderId: string; orderRevision: number; payByInvoice: boolean }
  | { kind: 'collect' | 'reopen' | 'cancel' | 'delete'; orderId: string; orderRevision: number }
  | { kind: 'extra'; pickupDate?: string; quantities: Record<string, number>; revision: number };
export class ShopError extends Error { constructor(message: string, public status = 400) { super(message); } }
export function yearNow() { return Number(new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date()).slice(0, 4)); }
export function localDate(now = new Date()) { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(now); }
export function pickupDates(year: number) {
  return (year === 2026 ? [28, 29, 30, 31] : [31]).map(day => `${year}-12-${day}`);
}
export function pickupDateOf(order: { pickupDate?: string }, year: number) {
  return order.pickupDate === undefined ? `${year}-12-31` : order.pickupDate;
}
export function isNewYearsEve(date: string) {
  return date.endsWith('-12-31');
}
export function pickupDateLabel(date: string, withYear = true) {
  const label = new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: withYear ? 'numeric' : undefined, timeZone: 'Europe/Amsterdam' }).format(new Date(date + 'T12:00:00+01:00'));
  return isNewYearsEve(date) ? `${label} · Oudjaarsdag` : label;
}
export function slotsForDate(date: string, retainedSlots: readonly string[] = []) {
  if (!date) return [];
  if (isNewYearsEve(date)) return SLOTS.filter(slot => slot.id !== 'after12');
  return SLOTS.filter(slot => slot.id === '10-12' || slot.id === 'after12' ||
    (PREVIOUS_EARLY_AFTERNOON_SLOTS.includes(slot.id) && retainedSlots.includes(slot.id)));
}
export function beforePickupCutoff(date: string, now = new Date()) {
  // All pickup dates are in December, when Amsterdam is UTC+1.
  return now.getTime() < Date.parse(date + 'T20:00:00+01:00') - 86400000;
}
export function storeForDate(state: StoreState, date: string): StoreState {
  return { ...state, orders: state.orders.filter(order => pickupDateOf(order, state.year) === date),
    extra: date === `${state.year}-12-31` ? state.extra : state.extraByDate?.[date] || {} };
}
export function validYear(year: number) { if (!Number.isSafeInteger(year) || year < 2026 || year > 2099) throw new ShopError('Kies een geldig jaar.'); return year; }
export function validStore(store: string) { if (!SHOPS.some(s => s.id === store)) throw new ShopError('Kies een winkel.'); return store; }
export function money(cents: number) { return (cents / 100).toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' }); }
export function emptyConfig(year: number): ShopConfig {
  return { revision: 0, year: validYear(year), enabled: false, cutoff: `${year}-12-30T20:00:00+01:00`, pickupHours: '08:00–10:00, 10:00–12:00, 12:00–14:00 of 14:00–16:30', promotion: 'mixed', products: [
    { id: 'naturel', name: 'Oliebollen naturel', priceCents: year === 2026 ? 150 : null, active: true },
    { id: 'rozijnen', name: 'Oliebollen met rozijnen', priceCents: year === 2026 ? 150 : null, active: true },
    { id: 'appelbeignet', name: 'Appelbeignets', priceCents: year === 2026 ? 285 : null, active: true },
  ] };
}
export function emptyStore(year: number, store: string): StoreState {
  return { revision: 0, year: validYear(year), store: validStore(store), sequence: 0, extra: {}, extraUpdatedAt: null, orders: [], events: [], actions: [] };
}
export function configurationProblems(config: ShopConfig): string[] {
  const problems: string[] = [];
  if (!config.promotion) problems.push('Bevestig of de 10 + 1-actie ook voor gemengde oliebollen geldt.');
  if (!config.pickupHours.trim()) problems.push('Vul de afhaaltijden voor 31 december in.');
  if (!config.cutoff || !Number.isFinite(Date.parse(config.cutoff)) || config.cutoff.slice(0, 4) !== String(config.year) || localDate(new Date(config.cutoff)) > `${config.year}-12-31`) problems.push('Vul een geldige uiterste besteltijd in.');
  if (!config.products.some(p => p.active)) problems.push('Zet minimaal één product aan.');
  if (config.products.some(p => p.active && (p.priceCents === null || !Number.isSafeInteger(p.priceCents) || p.priceCents <= 0))) problems.push('Vul de verkoopprijzen in.');
  return problems;
}
export function takingOrders(config: ShopConfig, now = new Date()) {
  return config.enabled && configurationProblems(config).length === 0 && now.getTime() < Date.parse(config.cutoff) && localDate(now) <= `${config.year}-12-31`;
}
export function normalizeConfig(raw: unknown, year: number): ShopConfig {
  if (!raw || typeof raw !== 'object') throw new ShopError('Controleer de instellingen.');
  const r = raw as ShopConfig;
  if (!Array.isArray(r.products) || r.products.length < 1 || r.products.length > 12) throw new ShopError('Kies 1 tot 12 producten.');
  const products = r.products.map(p => {
    if (!p || typeof p.id !== 'string' || !/^[a-z][a-z0-9-]{1,39}$/.test(p.id) || typeof p.name !== 'string' || !p.name.trim() || p.name.length > 100 || typeof p.active !== 'boolean') throw new ShopError('Controleer de producten.');
    if (p.priceCents !== null && (!Number.isSafeInteger(p.priceCents) || p.priceCents <= 0 || p.priceCents > 100000)) throw new ShopError('Vul geldige prijzen in.');
    return { id: p.id, name: p.name.trim(), priceCents: p.priceCents, active: p.active };
  });
  if (new Set(products.map(p => p.id)).size !== products.length) throw new ShopError('Een product staat dubbel in de lijst.');
  if (typeof r.pickupHours !== 'string' || r.pickupHours.length > 160 || typeof r.cutoff !== 'string' || r.cutoff.length > 40 || !['', 'mixed', 'per-product'].includes(r.promotion)) throw new ShopError('Controleer de afhaalgegevens.');
  const result = { ...emptyConfig(year), products, enabled: r.enabled === true, cutoff: r.cutoff, pickupHours: r.pickupHours.trim(), promotion: r.promotion };
  if (result.enabled && configurationProblems(result).length) throw new ShopError(configurationProblems(result).join(' '));
  return result;
}
export function normalizeInput(raw: unknown, config: ShopConfig, requireEmail: boolean, retainedSlots: readonly string[] = []): OrderInput {
  if (!raw || typeof raw !== 'object') throw new ShopError('Controleer de bestelling.');
  const r = raw as OrderInput;
  if (typeof r.name !== 'string' || r.name.trim().length < 2 || r.name.length > 120) throw new ShopError('Vul je naam in.');
  if (typeof r.phone !== 'string' || r.phone.length > 40 || !/^[+\d\s().-]+$/.test(r.phone) || r.phone.replace(/\D/g, '').length < 8) throw new ShopError('Vul een geldig telefoonnummer in.');
  if (typeof r.email !== 'string' || r.email.length > 254 || ((requireEmail || r.email) && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(r.email))) throw new ShopError('Vul een geldig e-mailadres in.');
  const pickupDate = pickupDateOf(r, config.year);
  if (!pickupDates(config.year).includes(pickupDate)) throw new ShopError('Kies een geldige afhaaldag.');
  if (!slotsForDate(pickupDate, retainedSlots).some(s => s.id === r.slot)) throw new ShopError('Kies een afhaaltijdvak.');
  const quantities = normalizeQuantities(r.quantities, config.products.filter(p => p.active), false);
  if (Object.values(quantities).reduce((a, b) => a + b, 0) > 999) throw new ShopError('Neem voor meer dan 999 stuks contact op met de winkel.');
  for (const id of Object.keys(quantities)) if (config.products.find(p => p.id === id)?.priceCents === null) throw new ShopError('De prijs van dit product is nog niet ingesteld.');
  const bonusProductId = typeof r.bonusProductId === 'string' ? r.bonusProductId : '';
  if (bonusProductId && (!['naturel', 'rozijnen'].includes(bonusProductId) || !config.products.some(p => p.id === bonusProductId && p.active))) throw new ShopError('Kies een geldige soort voor de gratis oliebol.');
  return { name: r.name.trim(), phone: r.phone.trim(), email: r.email.trim().toLowerCase(), quantities, bonusProductId, slot: r.slot, pickupDate };
}
function normalizeQuantities(raw: unknown, products: Product[], allowZero: boolean): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ShopError('Vul aantallen in.');
  const result: Record<string, number> = {};
  for (const [id, n] of Object.entries(raw)) {
    if (!products.some(p => p.id === id) || !Number.isSafeInteger(n) || n < 0 || n > 100000) throw new ShopError('Vul geldige hele aantallen in.');
    if (allowZero || n > 0) result[id] = n;
  }
  if (!Object.keys(result).length) throw new ShopError('Vul minimaal één aantal in.');
  return result;
}
export function pricedLines(input: Pick<OrderInput, 'quantities' | 'bonusProductId'>, config: ShopConfig): OrderLine[] {
  const lines = Object.entries(input.quantities).filter(([, n]) => n > 0).map(([id, quantity]) => {
    const product = config.products.find(p => p.id === id && p.active);
    if (!product || product.priceCents === null) throw new ShopError('Een gekozen product is niet beschikbaar.');
    return { productId: id, quantity, paidQuantity: quantity, freeQuantity: 0, name: product.name, priceCents: product.priceCents };
  });
  const eligible = lines.filter(l => ['naturel', 'rozijnen'].includes(l.productId));
  if (config.promotion === 'mixed') {
    const free = Math.floor(eligible.reduce((sum, l) => sum + l.paidQuantity, 0) / 10);
    if (free) {
      const bonusId = input.bonusProductId || eligible[0].productId;
      const product = config.products.find(p => p.id === bonusId && p.active);
      if (!product || !['naturel', 'rozijnen'].includes(bonusId) || product.priceCents === null) throw new ShopError('Kies een soort voor de gratis oliebollen.');
      let line = lines.find(l => l.productId === bonusId);
      if (!line) { line = { productId: bonusId, quantity: 0, paidQuantity: 0, freeQuantity: 0, name: product.name, priceCents: product.priceCents }; lines.push(line); }
      line.quantity += free; line.freeQuantity = free;
    }
  } else if (config.promotion === 'per-product') {
    eligible.forEach(l => { l.freeQuantity = Math.floor(l.paidQuantity / 10); l.quantity += l.freeQuantity; });
  }
  return lines;
}
const crateCapacities = new Map<string, number>([
  ['naturel', 60],
  ['rozijnen', 60],
  ['appelbeignet', 90],
]);

export function piecesPerCrate(productId: string) {
  return crateCapacities.get(productId) ?? null;
}

export function fillToHalfCrate(productId: string, pieces: number) {
  const capacity = piecesPerCrate(productId);
  if (!capacity) return 0;
  const half = capacity / 2;
  return Math.ceil(pieces / half) * half - pieces;
}

// The packing lists up to and including 29 December have already been used.
export const wholeShopCrates = (date: string) => date >= '2026-12-30';

export function beignetStock(state: StoreState, date: string) {
  const days = pickupDates(state.year);
  const previous = days[days.indexOf(date)-1];
  if (!previous) return 0;
  const frozen = state.feedback?.opening?.[date];
  return frozen !== undefined ? frozen : state.feedback?.days[previous]?.appelbeignet?.returned ?? null;
}

export function stockNote(stock: number | null) {
  return stock === null ? 'Beignets gisteren nog niet geteld' : stock + ' beignets van gisteren in de winkel';
}

// Keep the original sales forecast. Only loose sales use yesterday's stock.
export function shopPlanForDate(state: StoreState, date: string): StoreState {
  const day = storeForDate(state, date);
  const extra = { ...day.extra };
  if (wholeShopCrates(date) && extra.appelbeignet !== undefined) {
    extra.appelbeignet = Math.max(0, extra.appelbeignet - (beignetStock(state, date) ?? 0));
  }
  const ordered = new Map<string, number>();
  for (const order of day.orders) {
    if (order.movedTo) continue;
    if (order.status === 'cancelled') {
      // Reassign these pieces to retail before rounding, keeping the original forecast intact.
      if (order.soldInStoreAt) for (const { productId, quantity } of order.lines) {
        extra[productId] = (extra[productId] ?? 0) + quantity;
      }
      continue;
    }
    for (const { productId, quantity } of order.lines) {
      ordered.set(productId, (ordered.get(productId) ?? 0) + quantity);
    }
  }
  const whole = wholeShopCrates(date);
  const ids = whole ? new Set([...Object.keys(extra), ...ordered.keys()]) : Object.keys(day.extra);
  for (const id of ids) {
    const forecast = extra[id] ?? 0;
    const reserved = ordered.get(id) ?? 0;
    const size = piecesPerCrate(id);
    extra[id] = whole && size ? Math.ceil((reserved + forecast) / size) * size - reserved
      : forecast + fillToHalfCrate(id, reserved + forecast);
  }
  return { ...day, extra };
}

export function shopCrateLabel(productId: string, pieces: number) {
  const capacity = piecesPerCrate(productId);
  if (!capacity) return null;
  const full = Math.floor(pieces / capacity);
  const rest = pieces % capacity;
  if (rest === capacity / 2) return (full || '') + '½ krat';
  const count = Math.ceil(pieces / capacity);
  return count === 1 ? '1 krat' : count + ' kratten';
}

export function estimatedReservedCrates(productId: string, reservedPieces: number) {
  const capacity = piecesPerCrate(productId);
  if (!capacity) return null;
  if (reservedPieces === 0) return 0;
  if (reservedPieces <= capacity) return 1;

  const fullCrates = Math.floor(reservedPieces / capacity);
  const remaining = reservedPieces % capacity;
  // Per 60 oliebollen: 0–5 extra bij het hele krat, 6–39 een half erbij, vanaf 40 een heel.
  if (remaining <= capacity / 12) return fullCrates;
  if (remaining < capacity * 2 / 3) return fullCrates + 0.5;
  return fullCrates + 1;
}

export function inventory(state: StoreState, products: Product[]) {
  const names = new Map(products.map(p => [p.id, p.name]));
  state.orders.forEach(o => o.lines.forEach(l => { if (!names.has(l.productId)) names.set(l.productId, l.name); }));
  return [...names].map(([id, name]) => {
    let reserved = 0, ordered = 0, collected = 0, free = 0;
    for (const order of state.orders) if (!order.movedTo && order.status !== 'cancelled') for (const line of order.lines) if (line.productId === id) {
      ordered += line.quantity; free += line.freeQuantity;
      if (order.status === 'open') reserved += line.quantity; else collected += line.quantity;
    }
    const extra = state.extra[id] ?? 0;
    return { id, name, reserved, ordered, collected, free, extra, total: ordered + extra };
  });
}
function changed(state: StoreState, actionId: string, at: string, actor: string, kind: string, description: string): StoreState {
  if (!/^[0-9a-f-]{36}$/i.test(actionId)) throw new ShopError('Ongeldige actie. Open de pagina opnieuw.');
  return { ...state, revision: state.revision + 1, actions: [...state.actions, actionId], events: [...state.events, { id: actionId, at, actor, kind, description }] };
}
export function addOrder(state: StoreState, input: OrderInput, config: ShopConfig, meta: { id: string; fingerprint: string; mailId: string; source: Order['source']; at: string; actor: string; pickupCommitment?: Order['pickupCommitment'] }): StoreState {
  const existing = state.orders.find(o => o.requestKey === meta.id);
  if (existing) { if (existing.fingerprint !== meta.fingerprint) throw new ShopError('Deze verzendpoging hoort bij andere gegevens. Open een nieuwe bestelling.', 409); return state; }
  if (state.actions.includes(meta.id)) throw new ShopError('Deze bestelling is verwijderd. Open een nieuwe bestelling.', 409);
  const lines = pricedLines(input, config);
  const seq = state.sequence + 1;
  const number = `OB${String(state.year).slice(-2)}-${SHOPS.findIndex(s => s.id === state.store) + 1}-${String(seq).padStart(4, '0')}`;
  const order: Order = { id: meta.id, requestKey: meta.id, fingerprint: meta.fingerprint, number, revision: 1, name: input.name, email: input.email, phone: input.phone, lines, totalCents: lines.reduce((s, l) => s + l.paidQuantity * l.priceCents, 0), status: 'open', source: meta.source, createdAt: meta.at, updatedAt: meta.at, collectedAt: null, pickupHours: SLOTS.find(s => s.id === input.slot)!.label, slot: input.slot, pickupDate: pickupDateOf(input, state.year), mailId: meta.mailId, mailStatus: input.email ? 'pending' : 'none' };
  if (meta.source === 'winkel' && input.payByInvoice === true) order.payByInvoice = true;
  const next = changed(state, meta.id, meta.at, meta.actor, 'order', `${number} · ${input.name}${order.payByInvoice ? ' · op factuur' : ''}`);
  if (meta.pickupCommitment) order.pickupCommitment = meta.pickupCommitment;
  return { ...next, sequence: seq, orders: [...state.orders, order] };
}
export function applyCommand(state: StoreState, command: Command, config: ShopConfig, id: string, at: string, actor: string): StoreState {
  if (state.actions.includes(id)) return state;
  const next = structuredClone(state);
  if (command.kind === 'collect' || command.kind === 'reopen' || command.kind === 'cancel' || command.kind === 'delete' || command.kind === 'invoice') {
    const order = next.orders.find(o => o.id === command.orderId);
    if (!order) throw new ShopError('Bestelling niet gevonden.', 404);
    if (order.revision !== command.orderRevision) throw new ShopError('Deze bestelling is intussen gewijzigd. De lijst is vernieuwd; controleer de status.', 409);
    if (command.kind === 'invoice') {
      if (typeof command.payByInvoice !== 'boolean') throw new ShopError('Kies een geldige betaalwijze.');
      if (order.status !== 'open' || order.movedTo) throw new ShopError('Alleen bij een open bestelling kun je de betaalwijze wijzigen.', 409);
      if (!!order.payByInvoice === command.payByInvoice) return state;
      order.payByInvoice = command.payByInvoice;
      order.revision++; order.updatedAt = at;
      order.detailsVersion = (order.detailsVersion || 0) + 1;
      return changed(next, id, at, actor, 'invoice', `${order.number} · ${order.name} · ${order.payByInvoice ? 'op factuur' : 'betalen bij afhalen'}`);
    }
    if (command.kind === 'delete') {
      if (order.status !== 'cancelled' || order.movedTo || order.soldInStoreAt) throw new ShopError('Alleen een geannuleerde bestelling zonder winkelverkoop kan definitief worden verwijderd.', 409);
      next.orders = next.orders.filter(o => o.id !== order.id);
      if (!next.actions.includes(order.requestKey)) next.actions.push(order.requestKey);
      return changed(next, id, at, actor, 'delete', `${order.number} definitief verwijderd`);
    }
    if (command.kind === 'collect') {
      if (order.status !== 'open') throw new ShopError('Deze bestelling staat niet meer open.', 409);
      if (localDate(new Date(at)) !== pickupDateOf(order, state.year)) throw new ShopError(`Afvinken kan op de afhaaldag, ${pickupDateLabel(pickupDateOf(order, state.year))}.`);
      order.status = 'collected'; order.collectedAt = at;
      if (order.payByInvoice && !order.invoiceCheckStatus) order.invoiceCheckStatus = 'pending';
    } else if (command.kind === 'reopen') {
      if (order.status !== 'collected') throw new ShopError('Alleen een afgehaalde bestelling kan worden teruggezet.');
      order.status = 'open'; order.collectedAt = null;
      if (order.invoiceCheckStatus === 'pending' || order.invoiceCheckStatus === 'failed') delete order.invoiceCheckStatus;
    } else {
      if (order.status !== 'open') throw new ShopError('Alleen een open bestelling kan worden geannuleerd.');
      order.status = 'cancelled';
    }
    order.revision++; order.updatedAt = at;
    return changed(next, id, at, actor, command.kind, `${order.number} · ${order.name}${order.payByInvoice ? ' · op factuur' : ''}`);
  }
  if (command.kind !== 'extra') throw new ShopError('Ongeldige actie.');
  if (command.revision !== state.revision) throw new ShopError('De lijst is intussen gewijzigd. Controleer de vernieuwde aantallen en probeer opnieuw.', 409);
  const quantities = normalizeQuantities(command.quantities, config.products, true);
  const date = pickupDateOf(command, state.year);
  if (!pickupDates(state.year).includes(date)) throw new ShopError('Kies een geldige afhaaldag.');
  if (date === `${state.year}-12-31`) { next.extra = { ...next.extra, ...quantities }; next.extraUpdatedAt = at; }
  else next.extraByDate = { ...next.extraByDate, [date]: { ...next.extraByDate?.[date], ...quantities } };
  return changed(next, id, at, actor, 'extra', Object.entries(quantities).map(([p, n]) => `${n} × ${config.products.find(x => x.id === p)?.name}`).join(', '));
}

export function matchesOrder(order: Order, term: string) {
  const normalize = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const query = normalize(term.trim());
  const phone = (s: string) => s.replace(/\D/g, '').replace(/^(?:0031|31)(?=[1-9]\d{8}$)/, '0');
  const digits = phone(term);
  const text = normalize([order.name, order.number, order.email].join(' '));
  return !query || query.split(/\s+/).every(word => text.includes(word)) || digits.length >= 5 && phone(order.phone).includes(digits);
}
