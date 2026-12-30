import { PRODUCTS } from './business/rounds';
import { beignetStock, inventory, localDate, pickupDates, ShopError, shopPlanForDate, storeForDate, wholeShopCrates, type StoreState } from './model';
import type { ShopDelivery } from './shopDelivery.server';

type Count = { delivered: number; returned: number; short: number };
type Result = Count & { ordered: number; base: number; opening?: number; planned?: number };
type Adjustment = { base: number; applied: number; extraSold?: number; weather?: boolean };
export type CountInput = Partial<Record<string, Count | null>>;
export type ShopFeedback = {
  opening?: Record<string, number | null>;
  days: Record<string, Record<string, Result>>;
  adjustments: Record<string, Record<string, Adjustment>>;
};

// One-off assumption for New Year's Eve, based on the shop team's weather outlook.
export const EVE_2026 = { countDate:'2026-12-30', target:'2026-12-31', weight:0.6, weather:0.03 } as const;
const limitRate = (rate: number) => Math.max(-0.15, Math.min(0.15, rate));

function balance(row: Result) {
  // Returns first absorb stock above the loose forecast, including crate rounding.
  const surplus = Math.max(0, row.delivered - row.ordered + (row.opening ?? 0) - row.base);
  return row.short - Math.max(0, row.returned - surplus);
}

// Keep a single result per shop, date and product. Blank is unknown, 0 is a real count.
export function shopTrend(feedback: ShopFeedback, product: string, target?: string) {
  let base = 0, difference = 0, days = 0;
  const eve = target === EVE_2026.target;
  for (const [date, day] of Object.entries(feedback.days)) {
    if (eve && date >= EVE_2026.countDate) continue;
    const row = day[product];
    if (!row) continue;
    base += row.base;
    difference += balance(row);
    days++;
  }
  const history = limitRate(base ? difference / base : difference > 0 ? 0.15 : 0);
  const latest = eve ? feedback.days[EVE_2026.countDate]?.[product] : undefined;
  if (!latest) return { days, base, difference, rate:history };

  // The plan already includes all orders and the fill to whole crates, net of
  // yesterday's beignets. Only pieces beyond that load can be a new delivery.
  const planned = latest.planned ?? latest.delivered;
  const extraSold = Math.max(0, latest.delivered - planned - latest.returned);
  const change = balance(latest) + extraSold;
  const expected = Math.max(1, latest.base, planned - latest.ordered + (latest.opening ?? 0));
  const daily = limitRate(change / expected);
  const weight = days ? EVE_2026.weight : 1;
  const weather = latest.short > 0 || (extraSold > 0 && latest.returned === 0);
  const rate = limitRate(history * (1 - weight) + daily * weight + (weather ? EVE_2026.weather : 0));
  return { days:days + 1, base:base + latest.base, difference:difference + change, rate, extraSold, weather };
}

export function openForecastDates(year: number, now: Date) {
  // Tomorrow's list closes when the evening mail starts, in Amsterdam time.
  return pickupDates(year).filter(date => now.getTime() < Date.parse(date+'T21:00:00+01:00') - 86400000);
}

export function countRows(state: StoreState, date: string) {
  const plan = shopPlanForDate(state,date);
  const rows = inventory(plan, []);
  const extra = storeForDate(state,date).extra;
  return PRODUCTS.map(({id,name}) => {
    const row = rows.find(r => r.id === id);
    const ordered = row?.ordered ?? 0;
    const earlier = state.feedback?.adjustments[date]?.[id];
    // A previous reduction can itself cause a new half-crate top-up.
    // Never use those top-up pieces as evidence for another reduction.
    const base = earlier && earlier.applied === extra[id] ? Math.min(earlier.base,earlier.applied) : extra[id];
    const opening = id === 'appelbeignet' ? beignetStock(state,date) ?? 0 : 0;
    return { id, name, ordered, base, opening, planned: ordered + (plan.extra[id] ?? 0), saved: state.feedback?.days[date]?.[id] };
  });
}

// A shared shop/ice iPad needs only the current day's totals, never customer data or forecasts.
export function shopCountSheet(state: StoreState, date: string, delivery: ShopDelivery) {
  const rows = countRows(state, date).map(({ id, name, planned, opening, saved }) => ({
    id, name, ...(opening ? { opening } : {}),
    delivered: delivery[id]?.pieces ?? saved?.delivered ?? planned,
    source: delivery[id] ? delivery[id].source : saved ? 'Telling' : 'Planning',
    returned: saved?.returned ?? null,
    short: saved?.short ?? null,
  }));
  return { store: state.store, date, revision: state.revision, rows };
}

export function projectCounts(state: StoreState, date: string, input: CountInput, delivery: ShopDelivery, now: Date) {
  if (!pickupDates(state.year).includes(date) || date > localDate(now))
    throw new ShopError('Kies vandaag of een eerdere leverdag.');
  if (!input || typeof input !== 'object' || Array.isArray(input) || !Object.keys(input).length ||
      Object.keys(input).some(id => !PRODUCTS.some(p => p.id === id)))
    throw new ShopError('Vul een telling in voor minimaal één soort.');
  const feedback: ShopFeedback = structuredClone(state.feedback ?? { days: {}, adjustments: {} });
  const day = feedback.days[date] ??= {};
  const next = { ...state, feedback, extra: {...state.extra}, extraByDate: {...state.extraByDate} };
  const dates = openForecastDates(state.year, now);
  const changes = [];
  for (const { id, name, ordered, base, opening, planned } of countRows(state, date)) {
    const count = input[id];
    if (count === undefined) continue;
    // A correction after the mail cutoff must not change an issued packing list.
    const tomorrow = pickupDates(state.year).find(d=>d>date);
    if (id === 'appelbeignet' && tomorrow && wholeShopCrates(tomorrow) && !dates.includes(tomorrow)) {
      (feedback.opening ??= {})[tomorrow] = beignetStock(state,tomorrow);
    }
    if (count === null) {
      delete day[id];
    } else {
      const {delivered, returned, short} = count;
      if (![delivered, returned, short].every(n => Number.isSafeInteger(n) && n >= 0 && n <= 100000))
        throw new ShopError('Vul bij ' + name + ' hele aantallen in van 0 tot 100.000.');
      if (delivery[id] && delivery[id].pieces !== delivered)
        throw new ShopError('De levering van ' + name + ' is gewijzigd. Controleer het meegegeven aantal.',409);
      if (delivered < ordered) throw new ShopError(name + ' heeft minder meegegeven stuks dan klantbestellingen. Controleer de levering.');
      const available = delivered - ordered + opening;
      if (returned > available) throw new ShopError(name + ' heeft maar ' + available + ' stuks voor losse verkoop.');
      // Remember the original rounded load when the count is made, even when
      // there is no loose forecast (e.g. beignets left from the previous day).
      const eve = date === EVE_2026.countDate;
      const reference = eve ? Math.min(delivered, planned) - ordered + opening : available;
      day[id] = { delivered, ordered, returned, short, base: base || reference,
        ...(opening ? { opening } : {}), ...(eve ? { planned } : {}) };
    }
    for (const target of dates) {
      const current = storeForDate(state,target).extra[id];
      const previous = feedback.adjustments[target]?.[id];
      // Respect an explicitly changed shop quantity after an earlier automatic adjustment.
      if (current === undefined || (previous && previous.applied !== current)) continue;
      const trend = shopTrend(feedback,id,target);
      const base = previous?.base ?? current;
      const limit = Math.floor(base * 15 / 100);
      const delta = Math.min(limit, Math.round(base * Math.abs(trend.rate)));
      const applied = Math.min(100000, base + Math.sign(trend.rate) * delta);
      (feedback.adjustments[target] ??= {})[id] = {base, applied,
        ...(trend.extraSold !== undefined ? {extraSold:trend.extraSold, weather:trend.weather} : {})};
      if (applied === current) continue;
      if (target.endsWith('-12-31')) next.extra[id] = applied;
      else next.extraByDate[target] = {...next.extraByDate[target], [id]: applied};
      changes.push({id, name, date:target, current, applied});
    }
  }
  return {next, changes, dates};
}

export function saveCounts(state: StoreState, date: string, input: CountInput, delivery: ShopDelivery,
  revision: number, action: string, at: string, actor: string) {
  if (state.actions.includes(action)) return state;
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(action)) throw new ShopError('Open de telling opnieuw.');
  if (revision !== state.revision) throw new ShopError('De winkel is intussen bijgewerkt. Controleer de aantallen en sla opnieuw op.',409);
  const {next, changes} = projectCounts(state,date,input,delivery,new Date(at));
  if (changes.some(c => c.date.endsWith('-12-31'))) next.extraUpdatedAt = at;
  const lines = PRODUCTS.filter(p => input[p.id] !== undefined).map(({id,name}) => {
    const row = next.feedback.days[date][id];
    return name + (row ? ' ' + row.returned + ' retour, ' + row.short + ' tekort' : ' telling gewist');
  });
  const event = {id:action, at, actor, kind:'telling', description:[date, ...lines, ...changes.map(c =>
    c.date + ' ' + c.name + ' ' + c.current + ' → ' + c.applied)].join(' · ')};
  return {...next, revision:state.revision+1, actions:[...state.actions,action], events:[...state.events,event]};
}
