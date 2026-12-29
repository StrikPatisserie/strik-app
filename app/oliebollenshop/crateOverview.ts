import { dispatchRows, packing } from './business/dispatch';
import type { BonOrder } from './business/bon';
import { PRODUCTS, ZERO, sumAmounts, supplyLabels, type Amounts, type Round } from './business/rounds';
import { shopDistribution } from './shopDistribution';
import { shopCrateLabel, type Product, type StoreState } from './model';

export const COLUMNS = [
  { id: 'rozijnen', title: 'MET', detail: 'rozijnen' },
  { id: 'naturel', title: 'ZONDER', detail: 'naturel' },
  { id: 'appelbeignet', title: 'BEIGNET', detail: 'appel' },
] as const;
export type CrateRow = {
  kind: 'customer' | 'shop' | 'total';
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
// Show the fill level per shop and product. For transport a half-full crate
// still occupies one crate, as do partial crates for business orders.
export function crateRowLabel(row: CrateRow, id: keyof Amounts) {
  return row.stock || row.reserved ? shopCrateLabel(id, row.amounts[id]) : crateCount(row.crates[id]);
}
export const stockLabel = (pieces: number) => pieces ? pieces + ' st.' : '–';
function cratesFor(amounts: Amounts) {
  const crates = { ...ZERO };
  for (const { id } of COLUMNS) crates[id] = packing(id, amounts[id]).crates;
  return crates;
}

// One source for the email, attachment and day logistics printout.
export function crateOverview(states: StoreState[], products: Product[], date: string, rounds: Round[], bonOrders: BonOrder[] = []) {
  const rows: CrateRow[] = dispatchRows(rounds, date).map(d => ({
    kind: 'customer', name: d.company,
    detail: ['Ronde ' + d.round, d.before && 'vóór ' + d.before, !d.confirmed && 'prognose', !d.address && 'adres ontbreekt'].filter(Boolean).join(' · '),
    amounts: d.amounts, crates: cratesFor(d.amounts), extras: supplyLabels(d.supplies),
  }));
  for (const bon of bonOrders) {
    rows.push({ kind: 'customer', name: bon.company, detail: bon.detail,
      amounts: bon.amounts, crates: cratesFor(bon.amounts), extras: supplyLabels(bon.supplies) });
  }
  for (const store of shopDistribution(states, products, date).stores) {
    const ordered = { ...ZERO }, extra = { ...ZERO };
    for (const line of store.lines) {
      const product = PRODUCTS.find(p => p.id === line.id);
      if (product) { ordered[product.id] = line.ordered; extra[product.id] = line.extra; }
      else if (line.ordered || line.extra) throw new Error('Controleer de kratinhoud van ' + line.id);
    }
    const amounts = sumAmounts([ordered, extra]);
    rows.push({
      kind: 'shop', name: store.name.replace(/^Strik /, ''), detail: store.note ?? '', extras: [],
      amounts, crates: cratesFor(amounts),
      reserved: COLUMNS.some(p => ordered[p.id]) ? ordered : undefined,
      stock: COLUMNS.some(p => extra[p.id]) ? extra : undefined,
    });
  }
  const total: CrateRow = {
    kind: 'total', name: 'Dagtotaal', detail: '', extras: [],
    amounts: sumAmounts(rows.map(r => r.amounts)),
    crates: sumAmounts(rows.map(r => r.crates)),
  };
  return { rows, total };
}
