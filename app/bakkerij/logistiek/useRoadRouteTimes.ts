"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { cleanRoad, roadLegMinutes, roadStopAddress, DEPOT_ID, type AddressLocation, type RoadRoute } from "./roadRouting";

type Stop = { id: string; label: string; detail: string; learningTarget?: string; location?: AddressLocation };
type Round = { id: string; stops: Stop[]; road?: RoadRoute };

export function roadRouteKey(route: Round) {
  return JSON.stringify(route.stops.map(stop => [stop.id, roadStopAddress(stop), stop.location || null])
    .sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
}

export function useRoadRouteTimes<T extends Round>(routes: T[], enabled: boolean) {
  const [calculated, setCalculated] = useState<Record<string, RoadRoute>>({});
  const [message, setMessage] = useState("");
  const cache = useRef(new Map<string, RoadRoute>());
  const snapshot = useRef(routes);
  const signature = JSON.stringify(routes.map(roadRouteKey));
  useEffect(() => { snapshot.current = routes; }, [routes]);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const current = snapshot.current;
    let timer: ReturnType<typeof setTimeout>;
    let wake: (() => void) | undefined;
    const pause = (ms: number) => new Promise<void>(resolve => {
      wake = resolve;
      timer = setTimeout(resolve, ms);
    });

    async function calculate() {
      const missing = new Map<string,string>();
      async function calculateRound(route: T) {
        const key = roadRouteKey(route);
        const cached = cache.current.get(key);
        const saved = cached || route.road;
        const locations = route.stops.map(stop => ({
          id: stop.id, address: roadStopAddress(stop), location: stop.location,
        }));
        // A saved matrix also needs the legs between stops and the trip home.
        const points = [{id: DEPOT_ID, location: undefined}, ...locations];
        if (saved && points.every((from, i) => {
          const to = points[(i + 1) % points.length];
          return roadLegMinutes(saved, from.id, to.id, from.location || cached?.locations[from.id],
            to.location || cached?.locations[to.id]) !== null;
        })) return true;

        setMessage("Rijtijden berekenen…");
        const response = await fetch("/api/bakkerij-logistiek/route-times", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ stops: locations }), signal: controller.signal,
        });
        if (!response.ok) return false;
        const data = await response.json();
        if (controller.signal.aborted) return true;
        const unresolved = new Set<string>(data.unresolved || []);
        for (const stop of route.stops) {
          if (unresolved.has(stop.id)) missing.set(stop.id, stop.label);
          else missing.delete(stop.id);
        }
        const road = cleanRoad(data.road);
        if (road) {
          if (cache.current.size >= 40 && !cache.current.has(key)) cache.current.clear();
          cache.current.set(key, road);
          setCalculated(Object.fromEntries(cache.current));
        }
        return !data.retry;
      }

      const largeRound = current.some(route => route.stops.length > 40);
      let pending = current.filter(route => route.stops.length > 0 && route.stops.length <= 40);
      for (let attempt = 0; attempt < 2 && pending.length; attempt++) {
        const failed: T[] = [];
        for (const route of pending) {
          try {
            if (!await calculateRound(route)) failed.push(route);
          } catch {
            failed.push(route);
          }
          if (controller.signal.aborted) return;
          if (route !== pending[pending.length - 1]) await pause(1100);
          if (controller.signal.aborted) return;
        }
        pending = failed;
        if (pending.length && !attempt) await pause(3000);
        if (controller.signal.aborted) return;
      }
      const labels = [...new Set(missing.values())];
      const message = labels.length
        ? `Afleveradres controleren · ${labels.slice(0, 2).join(", ")}${labels.length > 2 ? ` (+${labels.length-2})` : ""}`
        : pending.length || largeRound ? "Rijtijden deels geschat" : "";
      setMessage(message);
    }
    void calculate();
    return () => { controller.abort(); clearTimeout(timer); wake?.(); };
  }, [signature, enabled]);

  const enriched = useMemo(() => routes.map(route => {
    const road = calculated[roadRouteKey(route)];
    return road ? { ...route, road, stops: route.stops.map(stop => ({ ...stop, location: road.locations[stop.id] || stop.location })) } as T : route;
  }), [routes, calculated]);
  return {
    message,
    routes: enriched,
  };
}
