import { customerKey } from './bon';
import { changeBook, hasLoad, isGennep, plannedSupplies, type Book, type Change, type Round, type Supplies } from './rounds';

const gennepBranch = (company: string) => isGennep(company) || isGennep(customerKey(company));

// These are hints, never quantities. They must not be added to orders or receipts.
export function sugarPreference(company: string) {
  if (gennepBranch(company)) return { id: 'sticks', label: 'poedersuikerzakjes' } as const;
  if (/^ah\s*(malden|boxmeer)$/.test(customerKey(company))) return { id: 'sugar', label: 'losse poedersuiker in grote zakken' } as const;
  return null;
}

function firstPlanned(rounds: Round[]) {
  return rounds.filter(hasLoad).sort((a,b)=>a.date.localeCompare(b.date) || a.round-b.round)[0];
}

// Check the full year, even when the desk is filtered by day. A plan or a
// prepared load is not proof of delivery. The first actual check-off wins.
export function gennepSupplyQuestion(book: Book, year: number, change: Change): string | null {
  if (year < 2027 || change.kind === 'reopen' || change.kind === 'additional' || change.kind === 'split') return null;
  const gennep = (r: Round) => r.date.startsWith(year+'-') && gennepBranch(r.company);
  const rounds = book.rounds.filter(gennep);
  if (rounds.some(r=>r.receipt)) return null;

  let supplies: Supplies;
  let action: string;
  if ('rows' in change) {
    // Preview the same merge used for manual entries and multi-day imports.
    const updated = changeBook(book,year,change,'','');
    const first = firstPlanned(updated.rounds.filter(gennep));
    if (!first || rounds.includes(first) || (change.kind==='forecast' && first.confirmed)) return null;
    supplies = plannedSupplies(first);
    action = 'wilt opslaan';
  } else {
    const round = rounds.find(r=>r.key===change.key);
    if (!round) return null;
    supplies = change.supplies ?? plannedSupplies(round);
    if (change.kind === 'prepare') {
      // Do not interrupt every single crate change during partial preparation.
      if (firstPlanned(rounds)?.key!==round.key || round.prepared) return null;
      const ordered = plannedSupplies(round);
      supplies = {...supplies, bags:ordered.bags || supplies.bags, sticks:ordered.sticks || supplies.sticks};
      action = 'wilt klaarzetten';
    } else {
      action = 'als geleverd wilt afvinken';
    }
  }
  const missing = [!supplies.sticks && 'poedersuikerzakjes', !supplies.bags && 'oliebolzakken'].filter(Boolean);
  if (!missing.length) return null;
  return 'AH Gennep wil bij de eerste levering van '+year+' poedersuikerzakjes en oliebolzakken.\n\n'+
    'Weet je zeker dat je deze ronde zonder '+missing.join(' en ')+' '+action+'?';
}
