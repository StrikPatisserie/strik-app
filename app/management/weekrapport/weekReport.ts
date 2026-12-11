import { addDays, mondayOf } from "../../productie/planning";
import { amsterdamCalendar } from "../../productie/weeklyArchive";
import { revenueShops, type RevenueDayRecord, type RevenueShop } from "../revenueData";
import { isInternalShopCustomer } from "../../bakkerij/logistiek/receiptDelivery";
import type { LogisticsBatch, LogisticsReceiptLine, LogisticsReceiptOverride } from "../../bakkerij/logistiek/logisticsTypes";
import { matchStrikArticle } from "../../lib/strikArticles";
import { dispatchDaysFromBatches } from "../../productie/inventory";

export function lastReportMonday(now: Date) {
  const { date, hour } = amsterdamCalendar(now);
  const monday = mondayOf(date);
  return date === addDays(monday, 6) && hour >= 20 ? monday : addDays(monday, -7);
}

export function reportDays(start: string) {
  return Array.from({ length: 7 }, (_, index) => addDays(start, index));
}

function weekAmount(rows: Map<string, RevenueDayRecord>, shop: RevenueShop, dates: string[]) {
  let cents = 0;
  let received = 0;
  const missing: string[] = [];
  for (const date of dates) {
    const row = rows.get(shop + date);
    if (row && Number.isFinite(row.amount)) {
      cents += Math.round(row.amount * 100);
      received++;
    } else if (shop !== "Daalseweg" || new Date(date).getUTCDay() !== 0) {
      missing.push(date);
    }
  }
  return { amount: received ? cents / 100 : null, missing };
}

export function reportRevenue(start: string, records: RevenueDayRecord[], history: RevenueDayRecord[]) {
  const byDay = new Map<string, RevenueDayRecord>();
  // Archive is comparison-only. A later correction in the live till data takes precedence.
  const current = new Map<string, RevenueDayRecord>();
  for (const record of history) byDay.set(record.shop + record.date, record);
  for (const record of records) {
    // The cashbook can store an empty zero row solely to carry a separate ice till count.
    if (!record.amount && !record.shopClosed && !record.note?.trim()) continue;
    const key = record.shop + record.date;
    const existing = current.get(key);
    if (existing && (existing.updatedAt || existing.importedAt || "") > (record.updatedAt || record.importedAt || "")) continue;
    current.set(key, record);
    byDay.set(key, record);
  }
  const dates = reportDays(start);
  const previousDates = reportDays(addDays(start, -364));
  return revenueShops.map(shop => {
    const week = weekAmount(current, shop, dates);
    const previous = weekAmount(byDay, shop, previousDates);
    return { shop, ...week, previous: previous.missing.length ? null : previous.amount };
  });
}

// In older PDF imports a page's product list can appear twice, first without
// printed article numbers and then with them. Pair the copies one-to-one and
// keep legitimate repeat purchases within the numbered list.
function productLines(lines: LogisticsReceiptLine[]) {
  const signature = (line: LogisticsReceiptLine) =>
    JSON.stringify([line.description.trim().toLowerCase(), line.quantity.trim(), line.unitPrice ?? null]);
  const numbered = new Map<string, number>();
  for (const line of lines) {
    if (line.articleNumber) {
      const key = signature(line);
      numbered.set(key, (numbered.get(key) || 0) + 1);
    }
  }
  const mirrored = new Set(lines.filter(line => !line.articleNumber && numbered.has(signature(line))).map(signature));
  return lines.filter(line => {
    if (line.articleNumber || mirrored.size < 2) return true;
    const key = signature(line);
    const copies = numbered.get(key) || 0;
    if (!copies) return true;
    numbered.set(key, copies - 1);
    return false;
  });
}

const excludedGroups = new Set(["Diversen toeslagen", "Bezorgkosten", "Verkoop kadobonnen",
  "Coupon codes", "Winkel benodigdheden divers", "Horeca Benodigdheden", "Productie Bakkerij", "Proeverij"]);
export function reportProducts(start: string, batches: LogisticsBatch[], overrides: LogisticsReceiptOverride[]) {
  const removed = new Set(overrides.filter(row => row.removed).map(row => row.id));
  const end = addDays(start, 6);
  const shops = batches.filter(batch => batch.status === "definitief" && batch.date >= start && batch.date <= end)
    .map(batch => ({ ...batch, receipts: batch.receipts.filter(r => isInternalShopCustomer(r.customer) &&
      !removed.has(batch.date + ":" + (r.receiptNumber || r.id))).map(receipt => ({ ...receipt, lines: productLines(receipt.lines) })) }));
  // Older receipts can have an item name and price, but no printed article number.
  // Match their names to this week's numbered lines before grouping the remainder by name.
  const numbersByName = new Map<string, Set<string>>();
  const nameKey = (line: LogisticsReceiptLine) => line.description.trim().toLocaleUpperCase("nl").replace(/\s+/g, " ");
  for (const batch of shops) for (const receipt of batch.receipts) for (const line of receipt.lines) {
    const number = line.catalogArticleNumber || line.articleNumber;
    if (!number) continue;
    const name = nameKey(line);
    const numbers = numbersByName.get(name) || new Set<string>();
    numbers.add(number);
    numbersByName.set(name, numbers);
  }
  for (const batch of shops) for (const receipt of batch.receipts) {
    receipt.lines = receipt.lines.map(line => {
      if (line.catalogArticleNumber || line.articleNumber || !line.unitPrice || !nameKey(line)) return line;
      const name = nameKey(line);
      const numbers = numbersByName.get(name);
      const code = numbers?.size === 1 ? [...numbers][0] : matchStrikArticle(undefined, name)?.article.newNumber;
      return { ...line, catalogArticleNumber: code || "NAAM:" + encodeURIComponent(name) };
    });
  }
  const days = dispatchDaysFromBatches(shops);
  const totals = new Map<string, { article: string; name: string; quantity: number }>();
  for (const day of days) {
    for (const line of day.lines) {
      const item = matchStrikArticle(line.article, line.description)?.article;
      if (item && excludedGroups.has(item.groupName)) continue;
      if (/\b(bezorgkosten|emballage|statiegeld|toeslag|korting|stickers?|draagtassen?)\b/i.test(line.description)) continue;
      const name = line.description.trim() || item?.name;
      if (!name) continue;
      const code = item?.newNumber || line.article;
      const previous = totals.get(code);
      totals.set(code, { article: code, name, quantity: (previous?.quantity || 0) + line.quantity });
    }
  }
  return {
    days: days.length,
    top: [...totals.values()].filter(row => row.quantity > 0)
      .sort((a, b) => b.quantity - a.quantity || a.name.localeCompare(b.name, "nl") || a.article.localeCompare(b.article)).slice(0, 10),
  };
}

export type WeekReport = {
  revision: number;
  start: string;
  updated: string;
  shops: ReturnType<typeof reportRevenue>;
  products: ReturnType<typeof reportProducts>;
};
