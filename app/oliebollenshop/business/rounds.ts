import { validYear } from '../model';

export const PRODUCTS = [
  { id: 'naturel', name: 'Naturel' },
  { id: 'rozijnen', name: 'Met rozijnen' },
  { id: 'appelbeignet', name: 'Appelbeignets' },
] as const;
export type Amounts = Record<typeof PRODUCTS[number]['id'], number>;
export const ZERO: Amounts = { naturel: 0, rozijnen: 0, appelbeignet: 0 };
export type Plan = { deliveryAddress?: string; before?: string; company: string; date: string; round: number; amounts: Amounts };
type Receipt = { amounts: Amounts; recipient: string; at: string; by: string; remainderKey?: string };
export type Round = Omit<Plan, 'amounts'> & {
  key: string; forecast: Amounts | null; confirmed: Amounts | null; receipt: Receipt | null;
  previousReceipts: Receipt[];
};
export type Book = { revision: number; rounds: Round[] };
export const emptyBook = (): Book => ({ revision: 0, rounds: [] });
export const bookKey = (year: number) => 'oliebollen:b2b:' + validYear(year);
export type Change =
  | { kind: 'forecast' | 'confirmed'; rows: Plan[] }
  | { kind: 'deliver'; key: string; amounts: Amounts; recipient: string; carryRemainder?: boolean }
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
    ...(row.before !== undefined && {before}), ...(row.deliveryAddress !== undefined && {deliveryAddress}) };

}
export function roundKey(row: Omit<Plan,'amounts'>) {
  return JSON.stringify([row.company.normalize('NFC').toLocaleLowerCase('nl-NL'), row.date, row.round]);
}
export const planned = (r: Round) => r.confirmed ?? r.forecast ?? ZERO;
export const effective = (r: Round) => r.receipt?.amounts ?? planned(r);
export function sumAmounts(values: Amounts[]) {
  const result = { ...ZERO };
  for (const value of values) for (const { id } of PRODUCTS) result[id] += value[id];
  return result;
}
function remainderOf(round: Round, delivered: Amounts): Amounts {
  const result = { ...ZERO };
  for (const { id } of PRODUCTS) result[id] = Math.max(0, planned(round)[id] - delivered[id]);
  return result;
}
const same = (a: Amounts | null,b: Amounts) => a && PRODUCTS.every(({id}) => a[id] === b[id]);

export function changeBook(book: Book, year: number, change: Change, actor: string, at: string): Book {
  const records = new Map(book.rounds.map(r => [r.key, r]));
  const companyNames = new Map(book.rounds.map(r => [r.company.normalize('NFC').toLocaleLowerCase('nl-NL'), r.company]));
  let modified = false;
  if (change?.kind === 'forecast' || change?.kind === 'confirmed') {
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
      if (existing && same(existing[change.kind], row.amounts) && existing.before === before && existing.deliveryAddress === deliveryAddress) continue;
      if (existing?.receipt) throw new InputError(row.company + ', ronde ' + row.round + ' op ' + row.date + ' is al afgevinkt.');
      const companyId = row.company.normalize('NFC').toLocaleLowerCase('nl-NL');
      const company = companyNames.get(companyId) ?? row.company;
      companyNames.set(companyId, company);
      const round = existing ?? { key, company, date: row.date, round: row.round, forecast: null, confirmed: null, receipt: null, previousReceipts: [] };
      records.set(key, { ...round, deliveryAddress, before, [change.kind]: row.amounts });
      modified = true;
    }
  } else if (change?.kind === 'deliver' || change?.kind === 'reopen') {
    const round = records.get(change.key);
    if (!round) throw new InputError('Deze bezorgronde bestaat niet.');
    if (change.kind === 'deliver') {
      if (round.receipt) throw new InputError('Deze levering is al afgevinkt.');
      const receipt: Receipt = { amounts: validateAmounts(change.amounts), recipient: cleanText(change.recipient, 'de naam van de ontvanger'), at, by: actor };
      if (change.carryRemainder) {
        const remainder = remainderOf(round, receipt.amounts);
        if (PRODUCTS.some(({id}) => remainder[id] > 0)) {
          const number = Math.max(...book.rounds.filter(r=>r.company===round.company && r.date===round.date).map(r=>r.round)) + 1;
          const row = normalizePlan({ company: round.company, date: round.date, round: number, amounts: remainder }, year);
          const key = roundKey(row);
          records.set(key, { key, company: row.company, deliveryAddress: round.deliveryAddress, date: row.date, round: number, confirmed: round.confirmed ? remainder : null,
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
        if (!intact || follow.receipt || follow.previousReceipts.length)
          throw new InputError('De vervolgronde is intussen gewijzigd. De bestaande leveringen zijn behouden.');
        records.delete(follow.key);
      }
      records.set(round.key, { ...round, receipt: null, previousReceipts: [...round.previousReceipts, round.receipt] });
    }
    modified = true;
  } else throw new InputError('Onbekende actie.');
  return modified ? { revision: book.revision + 1, rounds: Array.from(records.values()) } : book;
}
