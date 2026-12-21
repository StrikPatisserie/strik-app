import { addDays } from "../../../productie/planning";
import { CAMPAIGN_START, type RemainingNeed } from "./campaignNeed";
import type { SalesProduct } from "./forecast";
import { salesArticleCodes } from "./salesArticles";
import type { StockRow } from "./productionOverview";
import type { HolidayCount } from "./sharedSettings";

export function countProductKey(product: SalesProduct) {
  return JSON.stringify([product.name, salesArticleCodes(product).sort(), product.unitsPerSale ?? 1, product.quantityLabel || "stuks"]);
}

/** Use the same gap for the count dialog and the saved row. A missing
 * receipt match can only support a week estimate, never a season total. */
export function afterCount(need: RemainingNeed, balance: number | null) {
  const gap = (remaining: number | null | undefined) => remaining == null || balance === null
    ? null : Math.max(0, Math.ceil(remaining - balance));
  const weekToMake = gap(need.christmas?.remaining);
  const weekOnly = need.remaining === null && weekToMake !== null;
  return { toMake: weekOnly ? weekToMake : gap(need.remaining), weekToMake, weekOnly };
}

/** Stock and remaining demand must refer to the same end of day. A later
 * delivery reduces both, so it must never reduce the production gap twice. */
export function bakeryBalance(product: SalesProduct, forecast: number | null, today: string,
  ledger: StockRow | null, direct: HolidayCount | undefined, demandAt: (through: string) => RemainingNeed) {
  const local = direct?.productKey === countProductKey(product) && direct.date <= today ? direct : null;
  const linked = ledger?.count;
  const useLedger = !!linked && (!local || linked.date >= local.date);
  const count = useLedger ? linked : local;
  const through = [addDays(today, -1), count?.date || "", useLedger ? ledger!.through : ""].sort().at(-1)!;
  const need = demandAt(through);
  let balance: number | null = null;
  let provisional = !!need.provisional;
  let note = "Eerst voorraad tellen";
  if (count) {
    note = "Controleer de bonnen sinds de telling";
    if (useLedger && ledger!.checkpoint) note = "Tel de voorraad na de laatste uitlevering";
    else if (count.date === through) balance = count.quantity;
    else if (useLedger && count.date < addDays(CAMPAIGN_START, -1)) {
      if (ledger!.through === through && (ledger!.known || ledger!.link?.article === product.cashCode)) {
        balance = ledger!.balance;
        provisional ||= !ledger!.known;
      }
    } else {
      const atCount = demandAt(count.date);
      if (atCount.issued !== null && need.issued !== null) {
        const movement = useLedger ? ledger!.made - ledger!.used : 0;
        balance = Math.round((count.quantity + movement - (need.issued - atCount.issued)) * 1e6) / 1e6;
        provisional ||= !!atCount.provisional;
      }
    }
    if (balance !== null && balance < 0) { balance = null; note = "Voorraad opnieuw tellen"; }
  }
  const result = afterCount(need, (forecast !== null || need.christmas) && (need.remaining !== null || count?.date === through) ? balance : null);
  const countedQuantity = useLedger ? linked.stockUse?.countedQuantity ?? linked.quantity : local?.quantity ?? null;
  return { need, count, countedQuantity, balance, ...result, provisional, note: need.remaining === null ? need.note : note, through };
}
