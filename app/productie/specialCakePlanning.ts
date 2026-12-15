import type { SinterklaasB2BOrder } from "../sinterklaas/types";
import { addDays, weekNumber } from "./planning";

export type CakeColour = "yellow" | "orange" | "green" | "purple";
export type SpecialCakeDay = {
  id: string; customer: string; colour: CakeColour; date: string;
  sizes: { size: string; quantity: number }[]; total: number;
  provisional: boolean; done: boolean; handoff: string; location: string; notes: string[];
};
export type CakeNotice = { id: string; customer: string; colour: CakeColour; message: string };
export type SpecialCakeWeek = { days: SpecialCakeDay[]; notices: CakeNotice[] };

function family(order: SinterklaasB2BOrder): { customer: string; colour: CakeColour } | null {
  if (/\bccc\s+projects\b/i.test(order.customerName)) return { customer: "CCC", colour: "yellow" };
  if (/\bb2works\b/i.test(order.customerName)) return { customer: "B2Works", colour: "orange" };
  if (/\bmilien\b/i.test(order.contactName) && /\bsint\s*anna\b/i.test(order.customerName)) return { customer: "Milien Phan", colour: "green" };
  if (/\bvan\s+eldik\b/i.test(order.customerName) && /\bmarsepeintaart(?:en)?\b/i.test(order.orderText)) return { customer: "Van Eldik", colour: "purple" };
  return null;
}

/** Read the explicit daily table only, never the later per-customer list or last year's comparison.
 * Reject the entire table if a row or column total disagrees: a partial production plan is unsafe. */
export function cakeDailyTable(text: string, year: string) {
  const lines = text.split(/\r?\n/).map(line => line.trim());
  const start = lines.findIndex(line => /^Volgorde aantallen:/i.test(line));
  if (start < 0) return null;
  const header = lines[start].split(":")[1].split("=")[0].trim().split(/\s*\/\s*/);
  if (!/^20\d{2}$/.test(year) || !header.length || header.some(size => !/^\d+(?:[–-]\d+)?p$/.test(size))) throw Error("Taartmaten controleren");
  const sizes = header.map(size => size.replace("-", "–"));
  if (new Set(sizes).size !== sizes.length) throw Error("Dubbele taartmaat");
  const result: { date: string; sizes: { size: string; quantity: number }[]; total: number }[] = [];
  const columnTotals = sizes.map(() => 0);
  let confirmed = false;
  for (const line of lines.slice(start + 1)) {
    if (!line) continue;
    const total = line.match(/^Totaal:\s*([\d\s/]+)\s*=\s*(\d+)\s+taarten\b/i);
    if (total) {
      const expected = total[1].trim().split(/\s*\/\s*/).map(Number);
      if (expected.length !== sizes.length || expected.some((n, i) => n !== columnTotals[i]) || Number(total[2]) !== result.reduce((sum, day) => sum + day.total, 0)) throw Error("Taarttotalen komen niet overeen");
      confirmed = true;
      break;
    }
    const row = line.match(/^(?:(Ma|Di|Wo|Do|Vr|Za|Zo)\s+)?(\d{2})-(\d{2}):\s*([\d\s/]+)\s*=\s*(\d+)\s+taarten\b/i);
    if (!row) throw Error("Dagverdeling controleren");
    const date = `${year}-${row[3]}-${row[2]}`;
    const parsedDate = new Date(`${date}T12:00:00Z`);
    if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date || result.some(day => day.date === date)) throw Error("Leverdatum controleren");
    if (row[1] && ["zo", "ma", "di", "wo", "do", "vr", "za"][parsedDate.getUTCDay()] !== row[1].toLowerCase()) throw Error("Weekdag controleren");
    const amounts = row[4].trim().split(/\s*\/\s*/).map(Number);
    if (amounts.length !== sizes.length || amounts.some(n => !Number.isSafeInteger(n) || n < 0) || amounts.reduce((sum, n) => sum + n, 0) !== Number(row[5])) throw Error("Dagaantallen controleren");
    amounts.forEach((amount, i) => { columnTotals[i] += amount; });
    result.push({ date, sizes: sizes.flatMap((size, i) => amounts[i] ? [{ size, quantity: amounts[i] }] : []), total: Number(row[5]) });
  }
  if (!confirmed || !result.length) throw Error("Dagverdeling is niet compleet");
  return result;
}

/** The bakery can confirm individual pickup days while a commercial quote stays open. */
export function plannedCakePickup(notes: string, date: string) {
  const localDate = date.split("-").reverse().join("-");
  const prefix = `Afhaalplanning ${localDate}: `;
  for (const line of notes.split(/\r?\n/)) {
    if (!line.startsWith(prefix)) continue;
    const match = line.slice(prefix.length).match(/^([^|\n]{1,80}) \| (met|zonder) Bake-it-bon\.$/);
    if (match) return { round: match[1].trim(), bakeIt: match[2] === "met" };
  }
  return null;
}

function relevant(order: SinterklaasB2BOrder, week: string, end: string) {
  if (order.deliveryDate) return order.deliveryDate <= end && (order.deliveryDateEnd || order.deliveryDate) >= week;
  // An undated period is an attention item, never a made-up daily quantity.
  const period = order.orderText.match(/LEVERING[^\n]*\n([\s\S]*?)(?:\n\n[A-Z][A-Z ]+\n|$)/)?.[1] || order.deliveryAddress;
  const weeks = [...period.matchAll(/\bweek\s*(\d{1,2})\b/gi)].map(match => Number(match[1]));
  return week.slice(0, 4) === order.year && (!weeks.length || weeks.includes(weekNumber(week)));
}

function operationalDetails(order: SinterklaasB2BOrder, date: string) {
  const text = `${order.deliveryAddress}\n${order.importantNotes}\n${order.orderText}`;
  const generalText = text.replace(/^Afhalen \d{2}-\d{2}:.*$/gim, "");
  const time = generalText.match(/uiterlijk\s+(?:om\s+)?(\d{1,2}[:.]\d{2})/i)?.[1]?.replace(".", ":");
  const pickup = /^afhalen/i.test(order.deliveryMethod);
  const day = `${date.slice(8, 10)}-${date.slice(5, 7)}`;
  // An explicit pickup exception applies only to its own day, never the whole order.
  const pickupTime = text.match(new RegExp(`^Afhalen ${day}:\\s*(vanaf|uiterlijk)\\s+([01]?\\d|2[0-3]):([0-5]\\d)\\.?\\s*$`, "im"));
  const handoff = pickup && pickupTime ? `Afhalen ${pickupTime[1].toLowerCase()} ${pickupTime[2].padStart(2, "0")}:${pickupTime[3]}` : time ? `${pickup ? "Afhalen" : "Leveren"} uiterlijk ${time}` : pickup && /vroeg/i.test(text) ? "Vroeg afhalen · Malden" : `${pickup ? "Afhalen" : "Leveren"} · tijd afstemmen`;
  const notes: string[] = [];
  if (new RegExp(`^Matenvoorstel ${day}: akkoord CCC nodig\\.?$`, "im").test(text)) notes.push("Matenvoorstel · akkoord CCC nodig");
  // Explicit operational facts only: no whole free-text order, prices, contact or invoice fields.
  if (/oranje\s+marsepein/i.test(text)) notes.push("Oranje marsepein");
  if (/kersen-bitterkoekjes/i.test(text)) notes.push("Kersen-bitterkoekjesvulling");
  if (/rechthoekige?\s+(?:eetbare\s+)?print/i.test(text)) notes.push("Rechthoekige print");
  if (/beide logo.s.*volledig/i.test(text)) notes.push("Beide logo’s volledig zichtbaar houden");
  if (/individueel verpak/i.test(text)) notes.push("Elke taart apart verpakken");
  if (/vestigingslabel/i.test(text)) notes.push("Vestigingslabel en kaartje per taart");
  if (/vulling\/afwerking.*ontbreken/i.test(text)) notes.push("Vulling, afwerking en logo/tekst nog afstemmen");
  if (/25p.*capaciteit|capaciteit.*25p/i.test(text)) notes.push("Capaciteit voor bijzondere formaten controleren");
  if (/\bchipolata(?:vulling)?\b/i.test(order.orderText)) notes.push("Chipolatavulling");
  if (/\bbordeauxrode marsepein\b/i.test(order.orderText)) notes.push("Bordeauxrode marsepein");
  if (/\beigen logo op elke taart\b/i.test(order.orderText)) notes.push("Eigen logo op elke taart");
  if (/standaard groene XMAS-uitvoering/i.test(order.orderText)) notes.push("Groene XMAS-marsepein · eventuele andere kleur nog afstemmen");
  if (/voorlopig zonder logo/i.test(order.logo)) notes.push("Voorlopig zonder logo · eventuele print nog afstemmen");
  return { handoff, location: pickup ? order.deliveryMethod : order.deliveryAddress.split(/\r?\n/).slice(0, 3).join(" · "), notes };
}

function pendingMessage(order: SinterklaasB2BOrder) {
  const product = order.orderText.match(/Circa\s+(\d+)\s+[^.\n]*vlaaien[^.\n]*(\d{2}[–-]\d{2})\s+personen/i);
  const periods = [...new Set([...order.orderText.matchAll(/\bweek\s*(\d{1,2})\b/gi)].map(match => match[1]))];
  const label = periods.length ? `Week ${periods.join(" / ")}` : "Leverperiode nog afstemmen";
  const amount = product ? `Circa ${product[1]} vlaaien (${product[2]}p). ` : "";
  return `${label}${/geen levering op vrijdag/i.test(order.orderText) ? " · geen vrijdag" : ""}. ${amount}Dagverdeling en adressen nog bevestigen; niet in de dagtotalen.`;
}

export function specialCakeWeek(orders: SinterklaasB2BOrder[], week: string): SpecialCakeWeek {
  const end = addDays(week, 6), result: SpecialCakeWeek = { days: [], notices: [] };
  for (const order of orders) {
    const group = family(order);
    if (!group || order.cancelled || order.status === "afgewezen") continue;
    try {
      const table = cakeDailyTable(order.orderText, order.year);
      if (!table) {
        if (relevant(order, week, end)) result.notices.push({ id: order.id, ...group, message: pendingMessage(order) });
        continue;
      }
      if (/geen levering op vrijdag/i.test(order.orderText) && table.some(day => new Date(`${day.date}T12:00:00Z`).getUTCDay() === 5)) throw Error("Vrijdag uitgesloten");
      for (const day of table) if (day.date >= week && day.date <= end && day.total > 0) result.days.push({ id: `${order.id}:${day.date}`, ...group, ...day, ...operationalDetails(order, day.date), provisional: order.status !== "akkoord" && !(/^afhalen/i.test(order.deliveryMethod) && plannedCakePickup(order.importantNotes || "", day.date)), done: order.productionDone, });
    } catch {
      if (relevant(order, week, end)) result.notices.push({ id: order.id, ...group, message: "Dagverdeling controleren in B2B · aantallen of data zijn niet eenduidig. Niet in de dagtotalen." });
    }
  }
  result.days.sort((a, b) => a.date.localeCompare(b.date) || a.customer.localeCompare(b.customer));
  return result;
}
