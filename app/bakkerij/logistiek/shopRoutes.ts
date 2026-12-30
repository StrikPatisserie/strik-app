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

// Keep route identifiers stable when displaying the vehicles hired for this day.
const newYearVehicles = new Map([
  ["Bus A", { name: "Elektrische bus", capacity: "75 kratten" }],
  ["Bus B", { name: "Oscar bus", capacity: "voorlopig ±100 kratten" }],
  ["Bus C", { name: "Caddy", capacity: "24 kratten" }],
  ["Bus D", { name: "Oude Strik bus", capacity: "48 brood + 8 gebak" }],
]);

export function newYearVehicleName(date: string, vehicle: string) {
  return date === "2026-12-31" ? newYearVehicles.get(vehicle)?.name ?? vehicle : vehicle;
}

export function newYearVehicleLabel(date: string, vehicle: string) {
  const info = date === "2026-12-31" && newYearVehicles.get(vehicle);
  return info ? `${info.name} · ${info.capacity}` : "";
}

// The extra vehicle is reserved for this day. Existing drafts and stop positions
// stay intact; the empty round gives the planner a fourth independent vehicle.
export function withNewYearExtraVehicle(date: string, routes: LogisticsRouteDraftRound[]) {
  if (date !== "2026-12-31" || routes.some(route => route.vehicle === "Bus D")) return routes;
  return [...routes, {
    id: "bus-D-1", title: "Ronde 1", vehicle: "Bus D", departure: "vertrek 05:30",
    badge: "0 stops", tone: "border-[#a27a8e] bg-white", stops: [],
    reason: "Extra voertuig voor Oudjaarsdag: oude Strik bus, 48 broodkratten en 8 gebakskratten.",
    load: "48 broodkratten + 8 gebakskratten",
  }];
}

// Reserve only the first oliebollen delivery. Other receipts at the same
// address and later rounds have their own delivery windows.
function ahOliebollenStop(branch: "gennep" | "malden", date: string, receipts: LogisticsReceipt[], definitive: boolean): LogisticsRouteDraftStop {
  const label = branch === "gennep" ? "AH Gennep" : "AH Malden";
  const fallback = branch === "gennep" ? "Wilhelminaplein 4, 6591 GX Gennep" : "Winkelcentrum 19, 6581 BV Malden";
  const candidates = receipts.filter(bon => /^(?:ah|albert\s*heijn)\s*(gennep|malden)(?:\s+b\.?v\.?)?$/i.exec(bon.customer.trim())?.[1].toLowerCase() === branch
    && (!bon.oliebollenRound || bon.oliebollenRound === 1)
    && bon.fulfillment === "bezorgen" && !bon.tags.some(t => ["winkel","intern","afhalen"].includes(t)));
  const bon = candidates.find(b => b.oliebollenRound === 1)
    ?? candidates.find(b => b.oliebollenLoad && !b.oliebollenRound)
    ?? candidates.find(b => !b.oliebollenLoad && (b.lines.some(line => /oliebol|appel\s*beignet/i.test(line.description)
      || /^(?:9040[0125]|90900[234]|909201)$/.test(String(line.catalogArticleNumber || line.articleNumber)))
      || /oliebol|appel\s*beignet/i.test([b.originalNotes, b.customerNote].join(" "))));
  const address = (bon?.alternativeAddress || bon?.deliveryAddress || bon?.address || fallback)
    .replace(/\bWilheminaplein\b/i, "Wilhelminaplein");
  const planned = definitive || bon?.oliebollenRound === 1;
  const load = planned && bon?.oliebollenLoad;
  const time = planned && bon?.time && /\d{1,2}:\d{2}/.test(bon.time) ? bon.time : "";
  return {
    id: "C-" + branch + "-" + date, sourceId: bon ? "receipt:" + bon.id : branch + ":" + date,
    label, learningLabel: label, learningTarget: address,
    learningKind: bon ? "receipt" : "check",
    detail: [time,address,load || "Oliebollen · Aantallen volgen"].filter(Boolean).join(" · "),
    badges: load ? ["oliebollen"] : ["oliebollen","aantallen volgen"],
  };
}

// The driver's app and printed routes include the return to the bakery.
export function oliebollenRouteC(date: string, receipts: LogisticsReceipt[], definitive: boolean): LogisticsRouteDraftRound | null {
  if (!isGennepRouteDay(date)) return null;
  const stops = [
    ahOliebollenStop("gennep", date, receipts, definitive),
    ahOliebollenStop("malden", date, receipts, definitive),
    oliebollenShopStop("heyendaalseweg"),
    oliebollenShopStop("daalseweg"),
    oliebollenShopStop("ziekerstraat"),
    oliebollenShopStop("lent"),
  ];
  return {
    id: "bus-C-1", title: "Ronde 1", vehicle: "Bus C", departure: "vertrek 08:00",
    badge: stops.length + " stops", tone: "border-[#a27a8e] bg-white", stops,
    reason: "Eerst AH Gennep en AH Malden, daarna de eerste ronde oliebollen voor de vier winkels.",
    load: "Oliebollen",
  };
}

// The same AH stop can start as a reservation, then reference an app
// forecast, and finally a matching receipt. Never match a regular pastry
// order or an extra delivery just because its address is the same.
function sourceAliases(stop: LogisticsRouteDraftStop) {
  const ah = /^C-(gennep|malden)-(\d{4}-\d\d-\d\d)$/.exec(stop.id);
  if (!ah) return [stop.sourceId];
  const [, branch, date] = ah;
  return [stop.sourceId, branch + ":" + date, "receipt:olie-" + date + "-ah%20" + branch + "-1"];
}

export function routeCExclusions(bus: LogisticsRouteDraftRound, excludedSourceIds: string[]) {
  const excluded = new Set(excludedSourceIds);
  for (const stop of bus.stops) {
    if (sourceAliases(stop).some(id => excluded.has(id))) excluded.add(stop.sourceId);
  }
  return excluded;
}

// A draft may predate Bus C, or have the original Gennep-only reservation.
// Move the six defaults once. From then on keep manual positions and refresh
// AH loads by stop id, even when a reservation becomes a new Bake-it receipt.
export function withOliebollenRouteC(
  routes: LogisticsRouteDraftRound[], bus: LogisticsRouteDraftRound, excludedSourceIds: string[] = []
) {
  const excluded = routeCExclusions(bus, excludedSourceIds);
  const saved = routes.find(route => route.id === bus.id);
  const byId = new Map(bus.stops.map(stop => [stop.id, stop]));
  const prior = new Map(routes.flatMap(route => route.stops).map(stop => [stop.sourceId, stop]));
  const sources = new Set(bus.stops.flatMap(sourceAliases));
  const malden = bus.stops[1];
  const migrate = !saved || (!routes.some(route => route.stops.some(s => s.id === malden.id)) && !excluded.has(malden.sourceId));
  const defaults = bus.stops.filter(stop => !excluded.has(stop.sourceId)).map(stop => {
    const old = prior.get(stop.sourceId);
    if (!old || stop.learningTarget !== old.learningTarget) return stop;
    return { ...stop, location: old.location, serviceMinutes: old.serviceMinutes };
  });
  const updated = routes.map(route => {
    const stops = route.stops.flatMap(stop => {
      const current = byId.get(stop.id);
      if (migrate && current) return [];
      if (!current && sources.has(stop.sourceId)) return [];
      if (!current || isOliebollenShopStop(current)) return [stop];
      if (excluded.has(current.sourceId) || excluded.has(stop.sourceId)) return [];
      return [{ ...current, serviceMinutes: stop.serviceMinutes,
        location: stop.learningTarget === current.learningTarget ? stop.location : undefined }];
    });
    const moving = migrate && route.id === bus.id;
    if (moving) stops.unshift(...defaults);
    if (stops.length === route.stops.length && stops.every((s, i) => s === route.stops[i])) return route;
    const sameRoad = stops.length === route.stops.length && stops.every((s, i) =>
      s.id === route.stops[i].id && s.learningTarget === route.stops[i].learningTarget);
    return {
      ...route, stops, road: sameRoad ? route.road : undefined,
      reason: moving ? bus.reason : route.reason,
      badge: stops.length + (stops.length === 1 ? " stop" : " stops"),
      load: route.id === bus.id ? bus.load : routeLoadLineForStops(stops),
    };
  });
  if (!saved) updated.push({ ...bus, stops: defaults, badge: defaults.length + " stops" });
  return updated;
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
  if (!isOliebollenShopDay(date) || isGennepRouteDay(date)) return routes;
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
