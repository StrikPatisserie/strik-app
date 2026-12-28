import type { LogisticsReceipt, LogisticsRouteDraftRound, LogisticsRouteDraftStop } from "./logisticsTypes";

export type ShopKey = "heyendaalseweg" | "daalseweg" | "ziekerstraat" | "lent";

export const shopRouteMeta: Record<
  ShopKey,
  {
    label: string;
    shortLabel: string;
    address: string;
    point: { x: number; y: number };
  }
> = {
  heyendaalseweg: {
    label: "Winkel Heyendaalseweg",
    shortLabel: "Heyendaal",
    address: "Heyendaalseweg 217, Nijmegen",
    point: { x: 0.8, y: 2.5 },
  },
  daalseweg: {
    label: "Winkel Daalseweg",
    shortLabel: "Daalseweg",
    address: "Daalseweg 254, Nijmegen",
    point: { x: 0.9, y: 3.6 },
  },
  ziekerstraat: {
    label: "Winkel Ziekerstraat",
    shortLabel: "Ziekerstraat",
    address: "Ziekerstraat 124, Nijmegen",
    point: { x: -0.1, y: 3.3 },
  },
  lent: {
    label: "Winkel Lent",
    shortLabel: "Lent",
    address: "Oranje Marieplein 11, Lent",
    point: { x: 0.1, y: 5.7 },
  },
};

export function routeLoadLineForStops(stops: LogisticsRouteDraftStop[]) {
  const shopCount = stops.filter((stop) => stop.badges.includes("winkel")).length;
  const largeCount = stops.filter((stop) => stop.badges.includes("groot")).length;
  const iceTubs = stops.reduce((total, stop) => {
    const stopIceTubs = stop.badges.reduce((badgeTotal, badge) => {
      const match = badge.match(/^(\d+)\s+ijs$/i);

      return badgeTotal + (match ? Number(match[1]) : 0);
    }, 0);

    return total + stopIceTubs;
  }, 0);
  const detailParts = [
    `${stops.length} stops`,
    shopCount ? `${shopCount} winkel` : "",
    largeCount ? `${largeCount} groot` : "",
    iceTubs ? `${iceTubs} ijs / ${Math.ceil(iceTubs / 3)} tempex` : "",
  ].filter(Boolean);

  return detailParts.join(" · ");
}

const secondRounds = new Map<string, ShopKey[]>([
  ["bus-A-2", ["heyendaalseweg", "daalseweg"]],
  ["bus-B-2", ["ziekerstraat", "lent"]],
]);

export function isOliebollenShopDay(date: string) {
  return /^2026-12-(28|29|30|31)$/.test(date);
}

export function isGennepRouteDay(date: string) {
  return /^2026-12-(29|30|31)$/.test(date);
}

// The driver's app and printed routes already include the return to Malden.
// Reserve the round without creating a customer order or guessing a load.
export function gennepRoute(date: string, receipts: LogisticsReceipt[], definitive: boolean): LogisticsRouteDraftRound | null {
  if (!isGennepRouteDay(date)) return null;
  const candidates = receipts.filter(bon => /^(?:ah|albert\s*heijn)\s*gennep(?:\s+b\.?v\.?)?$/i.test(bon.customer.trim())
    && bon.fulfillment === "bezorgen" && !bon.tags.some(t => ["winkel","intern","afhalen"].includes(t)));
  const bon = candidates.find(b => b.oliebollenRound === 1)
    ?? candidates.find(b => b.oliebollenLoad && !b.oliebollenRound)
    ?? candidates.find(b => !b.oliebollenLoad && (b.lines.some(line => /oliebol|appel\s*beignet/i.test(line.description)
      || /^(?:9040[0125]|90900[234]|909201)$/.test(String(line.catalogArticleNumber || line.articleNumber)))
      || /oliebol|appel\s*beignet/i.test([b.originalNotes, b.customerNote].join(" "))));
  const address = (bon?.alternativeAddress || bon?.deliveryAddress || bon?.address || "Wilhelminaplein 4, 6591 GX Gennep")
    .replace(/\bWilheminaplein\b/i, "Wilhelminaplein");
  const planned = definitive || bon?.oliebollenRound === 1;
  const load = planned && bon?.oliebollenLoad;
  const time = planned && bon?.time && /\d{1,2}:\d{2}/.test(bon.time) ? bon.time : "";
  const stop: LogisticsRouteDraftStop = {
    id: "C-gennep-" + date, sourceId: bon ? "receipt:" + bon.id : "gennep:" + date,
    label: "AH Gennep", learningLabel: "AH Gennep", learningTarget: address,
    learningKind: bon ? "receipt" : "check",
    detail: [time,address,load || "Oliebollen · Aantallen volgen"].filter(Boolean).join(" · "),
    badges: load ? ["oliebollen"] : ["oliebollen","aantallen volgen"],
  };
  return {
    id: "bus-C-1", title: "Ronde 1", vehicle: "Bus C", departure: "vertrek 08:00",
    badge: "1 stop", tone: "border-[#a27a8e] bg-white", stops: [stop],
    reason: "Naar AH Gennep en terug naar de bakkerij in Malden.",
    load: "Oliebollen",
  };
}

export function isOliebollenShopStop(stop: { id: string }) {
  return /^shop-[a-z]+-oliebollen(?:-|$)/.test(stop.id);
}

// A repeat is a separate manual visit. It must survive reconciliation independently
// of the daily default, even if the default is moved or explicitly removed.
export function oliebollenShopStop(key: ShopKey, repeatId?: string): LogisticsRouteDraftStop {
  const { shortLabel, address } = shopRouteMeta[key];
  const label = `Oliebollen · ${shortLabel}`;
  const source = `shop:${key}:oliebollen`;
  return {
    id: `shop-${key}-oliebollen` + (repeatId ? "-" + repeatId : ""),
    sourceId: repeatId ? `manual:${source}:${repeatId}` : source,
    learningKey: source,
    learningLabel: label,
    learningTarget: address,
    learningKind: "shop",
    label,
    detail: address,
    badges: ["winkel", "oliebollen"],
  };
}

export function withOliebollenShopStops(
  date: string,
  routes: LogisticsRouteDraftRound[],
  excludedSourceIds: string[] = []
) {
  if (!isOliebollenShopDay(date)) return routes;
  const assigned = new Set([...excludedSourceIds, ...routes.flatMap(route => route.stops.map(stop => stop.sourceId))]);
  return routes.map(route => {
    const shops = secondRounds.get(route.id);
    if (!shops) return route;
    const stops = [...route.stops];
    for (const key of shops) {
      const delivery = oliebollenShopStop(key);
      if (assigned.has(delivery.sourceId)) continue;
      // Keep adjacent visits to the same address together without reordering existing stops.
      const index = stops.findIndex(stop => stop.sourceId === "shop:" + key || stop.sourceId.startsWith("shop:" + key + ":"));
      stops.splice(index < 0 ? stops.length : index, 0, delivery);
      assigned.add(delivery.sourceId);
    }
    if (stops.length === route.stops.length) return route;
    return {
      ...route, stops, road: undefined,
      badge: `${stops.length} stops${route.badge?.endsWith(" · strak") ? " · strak" : ""}`,
      load: routeLoadLineForStops(stops),
    };
  });
}
