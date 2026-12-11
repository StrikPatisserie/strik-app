import "server-only";
import { businessRouteReceipts } from "./businessRouteReceipts";

export async function readBusinessRouteReceipts(date: string) {
  const base = process.env.WORDPRESS_SINTERKLAAS_API_BASE || "https://strik-patisserie.nl/wp-json/strik/v1";
  const url = new URL(`${base}/sinterklaas-b2b-orders`);
  url.searchParams.set("year", date.slice(0,4));
  url.searchParams.set("key", process.env.WORDPRESS_SINTERKLAAS_API_KEY || process.env.WORDPRESS_STRIK_API_KEY || "schoonmaak-ijs-strik");
  try {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw Error("B2B unavailable");
    const data = await response.json();
    if (!Array.isArray(data.orders)) throw Error("Invalid B2B response");
    // Older backends must not silently look like an empty delivery day.
    if (data.orders.some((order: Record<string, unknown>) => typeof order.invoiceViaApp !== "boolean")) throw Error("Missing invoice projection");
    return { ...businessRouteReceipts(data.orders, date), available: true };
  } catch {
    return { available: false, receipts: [], pickupNotes: [], valueExclusions: [], warnings: ["B2B-bezorgingen konden niet worden opgehaald. Controleer de B2B-lijst vóór vertrek en probeer opnieuw."] };
  }
}
