import { piecesPerCrate, validYear } from '../model';

export const PRODUCTS = [
  { id: 'naturel', name: 'Naturel' },
  { id: 'rozijnen', name: 'Met rozijnen' },
  { id: 'appelbeignet', name: 'Appelbeignets' },
] as const;
export type Amounts = Record<typeof PRODUCTS[number]['id'], number>;
export const ZERO: Amounts = { naturel: 0, rozijnen: 0, appelbeignet: 0 };
// Article numbers 90407–90409. Quantities are packages, never pieces or crates.
export const SUPPLIES = [
  { id: 'bags', name: 'Oliebolzakken', unit: 'doos', plural: 'dozen', size: '1.000 stuks', article: '90407' },
  { id: 'sugar', name: 'Losse poedersuiker', unit: 'zak', plural: 'zakken', size: '25 kg', article: '90409' },
  { id: 'sticks', name: 'Poedersuikerzakjes', unit: 'doos', plural: 'dozen', size: '500 × 10 g', article: '90408' },
] as const;
export type Supplies = Record<typeof SUPPLIES[number]['id'], number>;
export const NO_SUPPLIES: Supplies = { bags: 0, sugar: 0, sticks: 0 };
export function supplyLabels(input: Supplies = NO_SUPPLIES) {
  return SUPPLIES.filter(p => input[p.id] > 0).map(p =>
    [input[p.id], input[p.id] === 1 ? p.unit : p.plural, p.name.toLowerCase()].join(' '));
}
export type Plan = { supplies?: Supplies; deliveryAddress?: string; before?: string; company: string; date: string; round: number; amounts: Amounts };
type Receipt = { supplies?: Supplies; amounts: Amounts; recipient: string; at: string; by: string; remainderKey?: string };
export type Round = Omit<Plan, 'amounts' | 'supplies'> & {
  additional?: boolean;
  prepared?: { amounts: Amounts; supplies: Supplies; at: string; by: string };
  forecastSupplies?: Supplies; confirmedSupplies?: Supplies;
  key: string; forecast: Amounts | null; confirmed: Amounts | null; receipt: Receipt | null;
  previousReceipts: Receipt[];
};
export type Book = { revision: number; rounds: Round[] };
export const emptyBook = (): Book => ({ revision: 0, rounds: [] });
export const bookKey = (year: number) => 'oliebollen:b2b:' + validYear(year);
export type Change =
  | { kind: 'prepare' | 'additional'; key: string; amounts: Amounts; supplies: Supplies }
  | { kind: 'forecast' | 'confirmed'; rows: Plan[] }
  | { kind: 'deliver'; key: string; supplies?: Supplies; amounts: Amounts; recipient: string; carryRemainder?: boolean }
  | { kind: 'split'; key: string; amounts: Amounts }
  | { kind: 'reopen'; key: string };

export class InputError extends Error {}
function cleanText(value: string, label: string) {
  const clean = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!clean || clean.length > 100) throw new InputError('Vul ' + label + ' in (maximaal 100 tekens).');
  return clean;
}
function validateAmounts(input: Amounts) {
  const amounts = { ...ZERO };
  for (const { id, name } of PRODUCTS) {
    const n = input?.[id];
    if (!Number.isSafeInteger(n) || n < 0 || n > 100000) throw new InputError('Vul voor ' + name + ' een heel aantal van 0 tot 100.000 in.');
    amounts[id] = n;
  }
  return amounts;
}
function validateSupplies(input: Supplies) {
  const result = { ...NO_SUPPLIES };
  for (const { id, name } of SUPPLIES) {
    const n = input?.[id];
    if (!Number.isSafeInteger(n) || n < 0 || n > 100000) throw new InputError('Vul voor ' + name + ' een heel aantal van 0 tot 100.000 in.');
    result[id] = n;
  }
  return result;
}
export function normalizePlan(row: Plan, year: number): Plan {
  const company = cleanText(row?.company, 'een bedrijfsnaam of vestiging');
  if (typeof row.date !== 'string' || row.date.slice(0, 4) !== String(validYear(year)) || !/^\d{4}-12-(?:0[1-9]|[12]\d|3[01])$/.test(row.date))
    throw new InputError('Kies een leverdatum in december ' + year + '.');
  if (!Number.isSafeInteger(row.round) || row.round < 1 || row.round > 99) throw new InputError('Kies een ronde van 1 tot 99.');
  const before = row.before?.trim();
  if (before && !/^([01]\d|2[0-3]):[0-5]\d$/.test(before)) throw new InputError('Vul een geldige uiterste bezorgtijd in.');
  const deliveryAddress = row.deliveryAddress?.trim();
  if (deliveryAddress && deliveryAddress.length > 180) throw new InputError('Gebruik maximaal 180 tekens voor het adres.');
  return { company, date: row.date, round: row.round, amounts: validateAmounts(row.amounts),
    ...(row.supplies !== undefined && { supplies: validateSupplies(row.supplies) }),
    ...(row.before !== undefined && {before}), ...(row.deliveryAddress !== undefined && {deliveryAddress}) };

}
export function roundKey(row: Omit<Plan,'amounts'>) {
  return JSON.stringify([row.company.normalize('NFC').toLocaleLowerCase('nl-NL'), row.date, row.round]);
}
export function isGennep(company = '') {
  return /^(?:ah|albert\s*heijn)\s*gennep$/i.test(company.trim());
}

// Keep the request intact for matching the Bake-it bon. Only the load is
// rounded, per product and per trip. Never reinterpret a signed receipt.
export function deliveryAmounts(company: string, amounts: Amounts): Amounts {
  if (!isGennep(company)) return amounts;
  const load = { ...ZERO };
  for (const { id } of PRODUCTS) {
    const size = piecesPerCrate(id);
    if (!size) throw new InputError('Onbekende kratinhoud voor ' + id);
    load[id] = Math.ceil((amounts[id] ?? 0) / size) * size;
  }
  return load;
}
export const requested = (r: Round) => r.confirmed ?? r.forecast ?? ZERO;
export const planned = (r: Round) => deliveryAmounts(r.company, requested(r));
export const plannedSupplies = (r: Round) => (r.confirmed ? r.confirmedSupplies : r.forecastSupplies) ?? NO_SUPPLIES;
export const hasLoad = (r: Round) => {
  const load=pendingLoad(r);
  return PRODUCTS.some(p => load.amounts[p.id] > 0) || SUPPLIES.some(p => load.supplies[p.id] > 0);
};
const sameSupplies = (a = NO_SUPPLIES, b = NO_SUPPLIES) => SUPPLIES.every(({id}) => a[id] === b[id]);
// Partial preparation never reduces demand. Keep additions visible until delivery.
export function pendingLoad(r: Round) {
  const amounts = {...planned(r)}, supplies = {...plannedSupplies(r)};
  if (!r.receipt && r.prepared) {
    for (const {id} of PRODUCTS) amounts[id] = Math.max(amounts[id],r.prepared.amounts[id]);
    for (const {id} of SUPPLIES) supplies[id] = Math.max(supplies[id],r.prepared.supplies[id]);
  }
  return {amounts,supplies};
}
export const effective = (r: Round) => r.receipt?.amounts ?? pendingLoad(r).amounts;
export function sumAmounts(values: Amounts[]) {
  const result = { ...ZERO };
  for (const value of values) for (const { id } of PRODUCTS) result[id] += value[id];
  return result;
}
function remainingSupplies(round: Round, delivered = NO_SUPPLIES) {
  const result = { ...NO_SUPPLIES };
  for (const { id } of SUPPLIES) result[id] = Math.max(0, plannedSupplies(round)[id] - delivered[id]);
  return result;
}
function remainderOf(round: Round, delivered: Amounts): Amounts {
  const result = { ...ZERO };
  const load = planned(round);
  for (const { id } of PRODUCTS) result[id] = Math.max(0, load[id] - delivered[id]);
  return result;
}
const same = (a: Amounts | null,b: Amounts) => a && PRODUCTS.every(({id}) => a[id] === b[id]);

export function canSplitRound(round: Round) {
  return !round.receipt && !round.prepared && !round.previousReceipts.length &&
    !!(round.confirmed ?? round.forecast) && PRODUCTS.some(({id}) => requested(round)[id] > 0);
}

// The input is the load retained in the original round. Whole crate boundaries
// let Gennep's exact request and its rounded load both survive the split.
export function splitRoundAmounts(round: Round, input: Amounts) {
  if (!canSplitRound(round)) throw new InputError('Alleen een open ronde die nog niet is klaargezet of geleverd kan worden opgesplitst.');
  const amounts = validateAmounts(input);
  if (!same(amounts,deliveryAmounts(round.company,amounts))) throw new InputError('Gebruik voor AH Gennep hele kratten.');
  const target = planned(round), source = requested(round);
  const retained = {...ZERO}, remainder = {...ZERO};
  for (const {id} of PRODUCTS) {
    if (amounts[id] > target[id]) throw new InputError('In de bestaande ronde kan niet meer blijven dan het huidige aantal.');
    retained[id] = Math.min(amounts[id],source[id]);
    remainder[id] = source[id] - retained[id];
  }
  if (!PRODUCTS.some(({id}) => retained[id] > 0) || !PRODUCTS.some(({id}) => remainder[id] > 0))
    throw new InputError('Verdeel de producten over twee rondes met allebei een positief aantal.');
  return {retained,remainder};
}

export function changeBook(book: Book, year: number, change: Change, actor: string, at: string): Book {
  const records = new Map(book.rounds.map(r => [r.key, r]));
  const companyNames = new Map(book.rounds.map(r => [r.company.normalize('NFC').toLocaleLowerCase('nl-NL'), r.company]));
  let modified = false;
  if (change?.kind === 'split') {
    const round = records.get(change.key);
    if (!round) throw new InputError('Deze ronde bestaat niet meer.');
    const {retained,remainder} = splitRoundAmounts(round,change.amounts);
    const companyId = round.company.normalize('NFC').toLocaleLowerCase('nl-NL');
    const number = Math.max(...book.rounds.filter(r=>r.date===round.date &&
      r.company.normalize('NFC').toLocaleLowerCase('nl-NL')===companyId).map(r=>r.round)) + 1;
    const row = normalizePlan({company:round.company,date:round.date,round:number,amounts:remainder,
      deliveryAddress:round.deliveryAddress,before:round.before},year);
    const key = roundKey(row);
    if (records.has(key)) throw new InputError('Deze ronde bestaat al. Controleer de nieuwe aantallen.');
    const field = round.confirmed ? 'confirmed' : 'forecast';
    // Keep an older forecast and all packaging on the original round. The new
    // round receives only its share of the active source, without a receipt.
    records.set(round.key,{...round,[field]:retained});
    records.set(key,{key,company:row.company,date:row.date,round:number,deliveryAddress:row.deliveryAddress,before:row.before,
      ...(round.additional && {additional:true}),forecast:null,confirmed:null,[field]:remainder,
      [round.confirmed ? 'confirmedSupplies' : 'forecastSupplies']:{...NO_SUPPLIES},receipt:null,previousReceipts:[]});
    modified = true;
  } else if (change?.kind === 'prepare' || change?.kind === 'additional') {
    const round = records.get(change.key);
    if (!round) throw new InputError('Deze ronde bestaat niet meer.');
    const amounts = validateAmounts(change.amounts), supplies = validateSupplies(change.supplies);
    if (!same(amounts,deliveryAmounts(round.company,amounts))) throw new InputError('Gebruik voor AH Gennep hele kratten.');
    const prepared = { amounts, supplies, at, by:actor };
    if (change.kind === 'additional') {
      const related = book.rounds.filter(r=>r.date===round.date && r.company.toLowerCase()===round.company.toLowerCase());
      const number = Math.max(...related.map(r=>r.round))+1;
      if (!round.receipt || round.round !== number-1 || related.some(r=>!r.receipt))
        throw new InputError('Er is al een ronde open. Controleer de laatste aantallen.');
      if (same(amounts,ZERO) && sameSupplies(supplies)) throw new InputError('Vul de bijbestelling in.');
      const row = normalizePlan({ company:round.company, date:round.date, round:number,
        deliveryAddress:round.deliveryAddress, amounts, supplies },year);
      const key = roundKey(row);
      if (records.has(key)) throw new InputError('Deze ronde bestaat al.');
      records.set(key,{ key, company:row.company, date:row.date, round:number, deliveryAddress:row.deliveryAddress,
        forecast:null, confirmed:amounts, confirmedSupplies:supplies, prepared, additional:true, receipt:null, previousReceipts:[] });
    } else {
      if (round.receipt) throw new InputError('Al geleverd. Gebruik een nieuwe ronde.');
      if (round.prepared && same(round.prepared.amounts,amounts) && sameSupplies(round.prepared.supplies,supplies)) return book;
      records.set(round.key, { ...round, prepared });
    }
    modified = true;
  } else if (change?.kind === 'forecast' || change?.kind === 'confirmed') {
    if (!Array.isArray(change.rows) || !change.rows.length || change.rows.length > 1000) throw new InputError('Voer 1 tot 1.000 leverrondes tegelijk in.');
    const seen = new Set<string>();
    for (const raw of change.rows) {
      const row = normalizePlan(raw, year);
      const key = roundKey(row);
      if (seen.has(key)) throw new InputError('Dubbele regel voor ' + row.company + ' op ' + row.date + ', ronde ' + row.round + '.');
      seen.add(key);
      const existing = records.get(key);
      const deliveryAddress = row.deliveryAddress ?? existing?.deliveryAddress;
      const before = row.before ?? existing?.before;
      const field = change.kind === 'confirmed' ? 'confirmedSupplies' : 'forecastSupplies';
      // Older spreadsheets have no packaging columns. Preserve the previous entry in that case.
      const supplies = row.supplies ?? existing?.[field] ??
        (change.kind === 'confirmed' && existing && !existing.confirmed ? existing.forecastSupplies : undefined);
      if (existing && same(existing[change.kind], row.amounts) && sameSupplies(existing[field], supplies) && existing.before === before && existing.deliveryAddress === deliveryAddress) continue;
      if (existing?.receipt) throw new InputError(row.company + ', ronde ' + row.round + ' op ' + row.date + ' is al afgevinkt.');
      const companyId = row.company.normalize('NFC').toLocaleLowerCase('nl-NL');
      const company = companyNames.get(companyId) ?? row.company;
      companyNames.set(companyId, company);
      const earlier = book.rounds.filter(r=>r.company===company && r.date===row.date);
      const additional = change.kind==='confirmed' && earlier.length>0 && earlier.every(r=>r.receipt && r.round<row.round);
      const round = existing ?? { key, company, date: row.date, round: row.round, ...(additional && {additional:true}), forecast: null, confirmed: null, receipt: null, previousReceipts: [] };
      records.set(key, { ...round, deliveryAddress, before, [change.kind]: row.amounts, [field]: supplies });
      modified = true;
    }
  } else if (change?.kind === 'deliver' || change?.kind === 'reopen') {
    const round = records.get(change.key);
    if (!round) throw new InputError('Deze bezorgronde bestaat niet.');
    if (change.kind === 'deliver') {
      if (round.receipt) throw new InputError('Deze levering is al afgevinkt.');
      if (round.prepared) {
        const amounts=validateAmounts(change.amounts);
        if (!same(amounts,deliveryAmounts(round.company,amounts))) throw new InputError('Gebruik voor AH Gennep hele kratten.');
        if (same(amounts,ZERO) && sameSupplies(change.supplies)) throw new InputError('Vul de werkelijke levering in.');
      }
      if (change.supplies === undefined && !sameSupplies(plannedSupplies(round))) {
        throw new InputError('Ververs de pagina en controleer ook de oliebolzakken en poedersuiker.');
      }
      const supplies = validateSupplies(change.supplies === undefined ? NO_SUPPLIES : change.supplies);
      const receipt: Receipt = { supplies, amounts: validateAmounts(change.amounts), recipient: cleanText(change.recipient, 'de naam van de ontvanger'), at, by: actor };
      if (change.carryRemainder) {
        const remainder = remainderOf(round, receipt.amounts);
        const rest = remainingSupplies(round, supplies);
        if (PRODUCTS.some(({id}) => remainder[id] > 0) || !sameSupplies(rest)) {
          const number = Math.max(...book.rounds.filter(r=>r.company.toLowerCase()===round.company.toLowerCase() && r.date===round.date).map(r=>r.round)) + 1;
          const row = normalizePlan({ company: round.company, date: round.date, round: number, amounts: remainder }, year);
          const key = roundKey(row);
          records.set(key, { key, company: row.company, deliveryAddress: round.deliveryAddress, date: row.date, round: number, confirmed: round.confirmed ? remainder : null,
            ...(round.confirmed ? { confirmedSupplies: rest } : { forecastSupplies: rest }),
            forecast: round.confirmed ? null : remainder, receipt: null, previousReceipts: [] });
          receipt.remainderKey = key;
        }
      }
      records.set(round.key, { ...round, receipt });
    } else {
      if (!round.receipt) throw new InputError('Deze ronde staat al open.');
      if (round.receipt.remainderKey) {
        const follow = records.get(round.receipt.remainderKey);
        const expected = remainderOf(round, round.receipt.amounts);
        const intact = follow && (round.confirmed
          ? follow.forecast === null && same(follow.confirmed, expected)
          : follow.confirmed === null && same(follow.forecast, expected));
        if (!intact || !sameSupplies(plannedSupplies(follow), remainingSupplies(round, round.receipt.supplies))
          || follow.receipt || follow.prepared || follow.previousReceipts.length)
          throw new InputError('De vervolgronde is intussen gewijzigd. De bestaande leveringen zijn behouden.');
        records.delete(follow.key);
      }
      records.set(round.key, { ...round, receipt: null, previousReceipts: [...round.previousReceipts, round.receipt] });
    }
    modified = true;
  } else throw new InputError('Onbekende actie.');
  return modified ? { revision: book.revision + 1, rounds: Array.from(records.values()) } : book;
}
