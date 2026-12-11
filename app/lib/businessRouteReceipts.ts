import type { LogisticsReceipt } from "../bakkerij/logistiek/logisticsTypes";
import { businessDeliveriesForWeek } from "./businessOrderDeliveries";
import { cakeDailyTable, plannedCakePickup } from "../productie/specialCakePlanning";
import { businessValueExclusions } from "./businessReceiptValue";

/** A delivery projection only: invoice addresses, amounts and email never reach logistics. */
export function businessRouteReceipts(raw: unknown[], date: string) {
  const receipts: LogisticsReceipt[] = [], warnings: string[] = [];
  const pickupNotes: string[] = [];
  const deliveries = businessDeliveriesForWeek(raw, date, { includePickup: true }).orders;
  for (const order of deliveries) {
    if (!order.onSelectedDay) continue;
    const source = raw.find(value => value && typeof value === "object" && (value as Record<string, unknown>).id === order.id) as Record<string, unknown>;
    const text = typeof source.orderText === "string" ? source.orderText : "";
    if (/^afhalen/i.test(order.deliveryMethod)) {
      const pickup = plannedCakePickup(String(source.importantNotes || ""), date);
      if (pickup) {
        try {
          const day = cakeDailyTable(text, date.slice(0, 4))?.find(row => row.date === date);
          if (!day?.total) throw Error("Afhaalaantallen ontbreken");
          const sizes = day.sizes.map(s => `${s.quantity} × ${s.size}`).join(", ");
          const receipt = pickup.bakeIt ? "Gebruik de Bake-it-bon." : "Afhalen zonder Bake-it-bon.";
          pickupNotes.push(`${order.company} · ${pickup.round} · ${day.total} ${day.total === 1 ? "taart" : "taarten"} (${sizes}). ${order.deliveryMethod}. ${receipt}`);
        } catch {
          warnings.push(`${order.company}: controleer de afhaalaantallen in de taartplanning.`);
        }
      }
      continue;
    }
    if (!order.invoiceViaApp || order.status !== "akkoord") continue;
    if (/afhal|afhaal|ophal|gehaald|haalt|halen/i.test(order.deliveryMethod)) continue;
    if (!/bezorg|lever|brengen|deliver|transport/i.test(order.deliveryMethod) || !order.address.trim()) {
      warnings.push(`${order.company}: bezorgwijze of adres nog invullen in B2B.`); continue;
    }
    let lines: LogisticsReceipt["lines"] = [{ quantity: "1", description: order.summary }];
    if (order.windowType !== "date" || order.start !== order.end) {
      try {
        const table = cakeDailyTable(text, order.start.slice(0,4));
        if (!table || table.some(day => day.date < order.start || day.date > order.end)) throw Error("Missing daily schedule");
        const day = table.find(day => day.date === date);
        if (!day?.total) continue;
        lines = day.sizes.map(size => ({ quantity: String(size.quantity), description: `Taart ${size.size}` }));
      } catch {
        warnings.push(`${order.company}: eerst de exacte leverdagen en dagaantallen bevestigen in B2B.`); continue;
      }
    }
    const deadline = `${order.address}\n${text}`.match(/uiterlijk\s+(?:om\s+)?([01]?\d|2[0-3])[:.]([0-5]\d)/i);
    const time = deadline ? `uiterlijk ${deadline[1].padStart(2,"0")}:${deadline[2]}` : "";
    receipts.push({ id: `b2b-${order.id}`, receiptNumber: `B2B ${order.id}`, businessOrderId: order.id,
      customer: order.company, time, address: order.address, deliveryAddress: order.address,
      fulfillment: "bezorgen", route: "", tags: ["bezorgen", "B2B"],
      note: order.packaging, customerNote: order.packaging,
      internalNote: "Factuur via Strik-app · geen Bake-it-bon nodig", lines });
  }
  return { receipts, pickupNotes, warnings, valueExclusions: businessValueExclusions(raw, date) };
}

const normalized = (value: string) => value.toLocaleLowerCase("nl-NL").replace(/\b(?:b\.?v\.?|n\.?v\.?)\b/g, "").replace(/[^\p{L}\p{N}]/gu, "");
function addressKey(receipt: LogisticsReceipt) {
  const address = receipt.deliveryAddress || receipt.address;
  const postcode = address.match(/\b(\d{4})\s*([a-z]{2})\b/i);
  const street = address.split(/\b\d{4}\s*[a-z]{2}\b/i)[0];
  const number = street.match(/\b\d+[a-z]?\b/i);
  return postcode && number ? `${postcode[1]}${postcode[2].toLowerCase()}:${number[0].toLowerCase()}` : normalized(address);
}
/** Prefer an existing bon only when it clearly represents the same delivery.
 * Several B2B orders for one company/address cannot be collapsed into one bon. */
export function mergeBusinessRouteReceipts<T extends LogisticsReceipt>(existing: T[], business: T[]): T[] {
  const sameDelivery = (a: T, b: T) => normalized(a.customer).length >= 5 && normalized(a.customer) === normalized(b.customer)
    && Boolean(addressKey(a)) && addressKey(a) === addressKey(b) && a.fulfillment === "bezorgen";
  return [...existing, ...business.filter(order => !existing.some(receipt =>
    receipt.businessOrderId === order.businessOrderId || receipt.receiptNumber === order.receiptNumber ||
    (sameDelivery(receipt, order) && business.filter(other => sameDelivery(other, order)).length === 1)
  ))];
}
