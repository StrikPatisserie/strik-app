import { dispatchRows, packing } from './business/dispatch';
import { PRODUCTS, ZERO, sumAmounts, supplyLabels, type Amounts, type Round } from './business/rounds';
import { shopDistribution } from './shopDistribution';
import { piecesPerCrate, type Product, type StoreState } from './model';

export const COLUMNS = [
  { id: 'rozijnen', title: 'MET', detail: 'rozijnen' },
  { id: 'naturel', title: 'ZONDER', detail: 'naturel' },
  { id: 'appelbeignet', title: 'BEIGNET', detail: 'appel' },
] as const;
export type CrateRow = {
  name: string;
  detail: string;
  amounts: Amounts;
  crates: Amounts;
  reserved?: Amounts;
  stock?: Amounts;
  extras: string[];
};
export const crateCount = (n: number) => n === 1 ? '1 krat' : n + ' kratten';
export const totalCrates = (row: CrateRow) => crateCount(COLUMNS.reduce((n, p) => n + row.crates[p.id], 0));
// A half-full crate takes one physical crate on the van. Show the fill level
// separately, without changing either the transport count or manual corrections.
export function stockLabel(id: keyof Amounts, pieces: number) {
  if (!pieces) return '–';
  const { full, rest } = packing(id, pieces);
  const label = pieces + ' st.';
  if (!rest) return label + ' · ' + crateCount(full);
  return rest * 2 === piecesPerCrate(id) ? label + ' · ' + (full || '') + '½ krat' : label;
}
function cratesFor(amounts: Amounts) {
  const crates = { ...ZERO };
  for (const { id } of COLUMNS) crates[id] = packing(id, amounts[id]).crates;
  return crates;
}

// One source for the email, attachment and day logistics printout.
// Pack reserved orders separately before adding up crates, even for the same store.
export function crateOverview(states: StoreState[], products: Product[], date: string, rounds: Round[]) {
  const rows: CrateRow[] = dispatchRows(rounds, date).map(d => ({
    name: d.company,
    detail: ['Ronde ' + d.round, d.before && 'vóór ' + d.before, !d.confirmed && 'prognose', !d.address && 'adres ontbreekt'].filter(Boolean).join(' · '),
    amounts: d.amounts, crates: cratesFor(d.amounts), extras: supplyLabels(d.supplies),
  }));
  for (const store of shopDistribution(states, products, date).stores) {
    const ordered = { ...ZERO }, extra = { ...ZERO };
    for (const line of store.lines) {
      const product = PRODUCTS.find(p => p.id === line.id);
      if (product) { ordered[product.id] = line.ordered; extra[product.id] = line.extra; }
      else if (line.ordered || line.extra) throw new Error('Controleer de kratinhoud van ' + line.id);
    }
    rows.push({
      name: store.name.replace(/^Strik /, ''), detail: '', extras: [],
      amounts: sumAmounts([ordered, extra]),
      crates: sumAmounts([cratesFor(ordered), cratesFor(extra)]),
      reserved: COLUMNS.some(p => ordered[p.id]) ? ordered : undefined,
      stock: COLUMNS.some(p => extra[p.id]) ? extra : undefined,
    });
  }
  const total: CrateRow = {
    name: 'Dagtotaal', detail: '', extras: [],
    amounts: sumAmounts(rows.map(r => r.amounts)),
    crates: sumAmounts(rows.map(r => r.crates)),
  };
  return { rows, total };
}
