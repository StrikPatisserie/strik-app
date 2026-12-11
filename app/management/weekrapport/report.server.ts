import "server-only";
import { getLogisticsBatchForDate, readLogisticsReceiptOverridesState } from "../../lib/bakeryLogisticsStorage";
import { readOperational, saveOperational } from "../../productie/operationalStore.server";
import { ProductionStoreError } from "../../productie/documents.server";
import { getRevenueComparisonHistory } from "../revenueHistoryServer";
import { getStoredRevenueData } from "../revenueServer";
import { lastReportMonday, reportDays, reportProducts, reportRevenue, type WeekReport } from "./weekReport";

export async function latestWeekReport(now = new Date(), refresh = false): Promise<WeekReport> {
  const start = lastReportMonday(now);
  const key = "management_weekrapport_" + start;
  const old = await readOperational<WeekReport | null>(key, null);
  if (old && !refresh) return old;
  const [revenue, history, batches, corrections] = await Promise.all([
    getStoredRevenueData(), getRevenueComparisonHistory(true),
    Promise.all(reportDays(start).map(getLogisticsBatchForDate)), readLogisticsReceiptOverridesState(true),
  ]);
  if (revenue.storage.status !== "wordpress") throw Error("De dagafsluitingen zijn tijdelijk niet bereikbaar.");
  const shops = reportRevenue(start, revenue.data.dailyRecords || [], history);
  const products = reportProducts(start, batches.filter(batch => batch !== null), corrections.overrides);
  if (old && JSON.stringify([shops, products]) === JSON.stringify([old.shops, old.products])) return old;
  const previous = old?.revision || 0;
  const report: WeekReport = { start, revision: previous + 1, updated: now.toISOString(), shops, products };
  try {
    await saveOperational(key, previous, report, null);
  } catch (error) {
    if (!(error instanceof ProductionStoreError) || error.status !== 409) throw error;
    const concurrent = await readOperational<WeekReport | null>(key, null);
    if (!concurrent) throw error;
    return concurrent;
  }
  return report;
}
