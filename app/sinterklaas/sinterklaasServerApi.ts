import {checkSeasonMutation} from "@/app/feestdagen/server";
import "server-only";

import { NextResponse } from "next/server";
import { canAccessHolidayOrders, canAccessHolidayNewsletter, canAccessSinterklaas } from "../lib/auth/access";
import { getCurrentProfile } from "../lib/auth/session";
import { canViewStoreLetterOrder, getLetterStoreScope, letterOrderShop, letterShopName } from "./letterStoreAccess";
import { randomUUID } from "node:crypto";
import { normalizeB2BOrder, normalizeLetterOrder } from "./sinterklaasApi";

const WORDPRESS_SINTERKLAAS_API_BASE =
  process.env.WORDPRESS_SINTERKLAAS_API_BASE ||
  "https://strik-patisserie.nl/wp-json/strik/v1";
const SINTERKLAAS_API_KEY =
  process.env.WORDPRESS_SINTERKLAAS_API_KEY ||
  process.env.WORDPRESS_STRIK_API_KEY ||
  "schoonmaak-ijs-strik";

function jsonError(message: string, status = 400) {
  return NextResponse.json({ message }, { status });
}

function getWordPressUrl(endpoint: string, requestUrl: string) {
  const sourceUrl = new URL(requestUrl);
  const url = new URL(`${WORDPRESS_SINTERKLAAS_API_BASE}/${endpoint}`);
  url.searchParams.set("key", SINTERKLAAS_API_KEY);

  for (const [key, value] of sourceUrl.searchParams.entries()) {
    if (key !== "key") url.searchParams.set(key, value);
  }

  return url;
}

async function readWordPressResponse(response: Response) {
  const text = await response.text();
  const contentType = response.headers.get("content-type") || "";

  if (contentType.includes("application/json") && text) {
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  }

  return text ? { message: text.slice(0, 400) } : null;
}

function getWordPressErrorMessage(endpoint: string, status: number) {
  if (status === 403) {
    return "Geen toegang vanuit WordPress. Controleer de Sinterklaas API sleutel.";
  }

  if (status === 404) {
    return `WordPress route ${endpoint} is nog niet beschikbaar. Activeer de Sinterklaas snippet.`;
  }

  if (status >= 500) {
    return "WordPress Sinterklaas-opslag geeft een serverfout.";
  }

  return "WordPress Sinterklaas-opslag is tijdelijk niet bereikbaar.";
}

function createWordPressErrorResponse(endpoint: string, status: number) {
  return NextResponse.json(
    {
      message: getWordPressErrorMessage(endpoint, status),
      wordpressStatus: status,
    },
    { status: status === 403 ? 403 : 502 }
  );
}

export async function getAuthorizedSinterklaasProfile(endpoint: string) {
  const profile = await getCurrentProfile();
  if (endpoint === "sinterklaas-mailing") return canAccessHolidayNewsletter(profile) ? profile : null;
  if (endpoint === "sinterklaas-b2b-orders") return canAccessHolidayOrders(profile) ? profile : null;
  return canAccessSinterklaas(profile) ? profile : null;
}

// Called only behind the production-page access check. Production must include
// every shop; the ordinary store-order proxy intentionally applies shop scope.
export async function loadProductionWordPressOrders(season: string) {
  async function read(endpoint: string) {
    const url = getWordPressUrl(endpoint, `https://app.strik-patisserie.nl/?year=${encodeURIComponent(season)}`);
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(15000) });
    const data = await readWordPressResponse(response);
    if (!response.ok || !data || typeof data !== "object" || !("orders" in data) || !Array.isArray(data.orders)) {
      throw new Error("Niet alle bestellingen konden worden opgehaald. De productielijst is niet vastgezet.");
    }
    return data.orders;
  }
  const [letters, b2b] = await Promise.all([read("sinterklaas-letter-orders"), read("sinterklaas-b2b-orders")]);
  return {
    letters: letters.flatMap(value => { const order = normalizeLetterOrder(value); return order ? [order] : []; }),
    b2b: b2b.flatMap(value => { const order = normalizeB2BOrder(value); return order ? [order] : []; }),
  };
}

export async function proxySinterklaasGet(request: Request, endpoint: string) {
  const profile = await getAuthorizedSinterklaasProfile(endpoint);
  if (!profile) {
    return jsonError("Geen toegang tot Sinterklaas.", 403);
  }

  try {
    const response = await fetch(getWordPressUrl(endpoint, request.url), {
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
    });
    const data = await readWordPressResponse(response);

    if (!response.ok) {
      return createWordPressErrorResponse(endpoint, response.status);
    }

    if (endpoint === "sinterklaas-letter-orders") {
      const scope = getLetterStoreScope(profile);
      if (scope !== null) {
        if (!data || typeof data !== "object" || !("orders" in data) || !Array.isArray(data.orders)) {
          return jsonError("Winkelbestellingen konden niet worden gecontroleerd.", 502);
        }
        const orders = data.orders.filter((order) => order && typeof order === "object" && canViewStoreLetterOrder(scope, order));
        return NextResponse.json({ orders, total: orders.length, generatedAt: "generatedAt" in data ? data.generatedAt : undefined });
      }
    }
    return NextResponse.json(data || { orders: [] });
  } catch {
    return NextResponse.json(
      { message: "Kan geen verbinding maken met WordPress Sinterklaas-opslag." },
      { status: 502 }
    );
  }
}

export async function proxySinterklaasMutation(
  request: Request,
  endpoint: string,
  method: "POST" | "PATCH" | "DELETE"
) {
  const profile = await getAuthorizedSinterklaasProfile(endpoint);
  if (!profile) {
    return jsonError("Geen toegang tot Sinterklaas.", 403);
  }

  let body = "";
  let mutationRequestUrl = request.url;

  try {
    body = await request.text();
  } catch {
    return jsonError("Sinterklaas bestelling kon niet gelezen worden.");
  }

  try {
    if (endpoint === "sinterklaas-letter-orders") {
      const scope = getLetterStoreScope(profile);
      if (scope !== null) {
        if (!scope.length) return jsonError("Aan dit winkelaccount is nog geen winkel gekoppeld. Vraag beheer om dit in te stellen.", 403);
        let params: Record<string, unknown>;
        try { params = body ? JSON.parse(body) : {}; }
        catch { return jsonError("Geen geldige bestelling ontvangen."); }
        if (!params || typeof params !== "object" || Array.isArray(params)) return jsonError("Geen geldige bestelling ontvangen.");
        const queryIds = new URL(request.url).searchParams.getAll("id");
        if (queryIds.length > 1) return jsonError("Controleer het ordernummer.");
        const queryId = queryIds[0] || "";
        const bodyId = params.id ?? "";
        if (typeof bodyId !== "string" || (queryId && bodyId && queryId.toLowerCase() !== bodyId.toLowerCase())) return jsonError("Controleer het ordernummer.");
        const id = bodyId || queryId;
        if (id && !/^[a-z0-9_-]{1,120}$/i.test(id)) return jsonError("Controleer het ordernummer.");
        if (method !== "POST" && !id) return jsonError("Ordernummer ontbreekt.");

        // Check ownership against all stored orders, independent of any year,
        // search or shop filter supplied by the browser. POST is an upsert too.
        const lookupUrl = new URL(request.url);
        lookupUrl.search = "";
        const lookup = await fetch(getWordPressUrl(endpoint, lookupUrl.toString()), { cache: "no-store", headers: { Accept: "application/json" } });
        if (!lookup.ok) return createWordPressErrorResponse(endpoint, lookup.status);
        const stored = await readWordPressResponse(lookup);
        if (!stored || typeof stored !== "object" || !("orders" in stored) || !Array.isArray(stored.orders)) return jsonError("De bestelling kon niet worden gecontroleerd. Probeer opnieuw.", 502);
        const existing = id ? stored.orders.find((order) => order && typeof order === "object" && typeof order.id === "string" && order.id.toLowerCase() === id.toLowerCase()) : undefined;
        if ((existing && !canViewStoreLetterOrder(scope, existing)) || (!existing && method !== "POST")) return jsonError("Deze bestelling is niet beschikbaar voor deze winkel.", 403);
        const targetUrl = new URL(request.url);
        targetUrl.search = "";
        if (id) targetUrl.searchParams.set("id", id);
        mutationRequestUrl = targetUrl.toString();
        if (method !== "DELETE") {
          const destination = letterOrderShop({ ...(existing || {}), ...params });
          if (!destination) return jsonError("Kies een geldige afhaalwinkel.");
          params.source = "winkel";
          params.id = existing?.id || id || `winkel-${randomUUID()}`;
          params.shop = letterShopName(destination);
          params.pickupLocation = params.shop;
          body = JSON.stringify(params);
        } else {
          body = "";
        }
      }
    }
    if (endpoint === "sinterklaas-letter-orders" && method !== "DELETE") {
      let params: Record<string, unknown>;
      try { params = JSON.parse(body); } catch { return jsonError("Geen geldige bestelling ontvangen."); }
      if (!params || typeof params !== "object" || Array.isArray(params)) return jsonError("Geen geldige bestelling ontvangen.");
      if (params.delivery) {
        const capabilityUrl = new URL(request.url); capabilityUrl.search = "";
        const capabilityResponse = await fetch(getWordPressUrl(endpoint, capabilityUrl.toString()), { cache: "no-store", signal: AbortSignal.timeout(15000) });
        const capability = await readWordPressResponse(capabilityResponse);
        if (!capabilityResponse.ok || !capability || typeof capability !== "object" || !("features" in capability) || !capability.features || typeof capability.features !== "object" || !("storeLetterDelivery" in capability.features) || capability.features.storeLetterDelivery !== true) {
          return jsonError("Bezorgen is nog niet beschikbaar in de bestelopslag. De bestelling is niet opgeslagen; probeer later opnieuw.", 503);
        }
      }
      // Identity always comes from the authenticated server session, never browser input.
      delete params.createdBy; delete params.updatedBy; delete params.audit;
      params._actor = { id: profile.id, name: profile.full_name?.trim() || profile.email };
      body = JSON.stringify(params);
    }
    // Also gate old tabs and bookmarked routes during opening/closing.
    let lifecycleParams: Record<string, unknown>;
    try { lifecycleParams=body?JSON.parse(body):{}; } catch { return jsonError("Controleer de invoer."); }
    if(!lifecycleParams || typeof lifecycleParams!=="object" || Array.isArray(lifecycleParams))return jsonError("Controleer de invoer.");
    if(endpoint==="sinterklaas-mailing"){
      const q=new URL(request.url).searchParams;
      const campaign=lifecycleParams.campaign && typeof lifecycleParams.campaign==="object" ? lifecycleParams.campaign as Record<string,unknown>:lifecycleParams;
      try{await checkSeasonMutation(endpoint,{year:q.get("year"),selection:q.get("season"),...campaign});}catch(e){return jsonError((e as Error).message,409);}
    }else{
      const id=lifecycleParams.id||new URL(request.url).searchParams.get("id");let existing:Record<string,unknown>|undefined;
      if(id){const u=new URL(request.url);u.search="";const r=await fetch(getWordPressUrl(endpoint,u.toString()),{cache:"no-store",signal:AbortSignal.timeout(15000)});const d=await readWordPressResponse(r);if(!r.ok||!d||typeof d!=="object"||!("orders" in d)||!Array.isArray(d.orders))return jsonError("Het seizoen van de bestelling kon niet worden gecontroleerd.",503);existing=d.orders.find(o=>o&&String(o.id).toLowerCase()===String(id).toLowerCase());}
      try{await checkSeasonMutation(endpoint,lifecycleParams,existing);}catch(e){return jsonError((e as Error).message,409);}
    }
    const response = await fetch(getWordPressUrl(endpoint, mutationRequestUrl), {
      method,
      headers: {
        Accept: "application/json",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body } : {}),
    });
    const data = await readWordPressResponse(response);

    if (!response.ok) {
      if (data && typeof data === "object" && "message" in data && typeof data.message === "string") {
        return NextResponse.json({ message: data.message }, { status: response.status });
      }
      return createWordPressErrorResponse(endpoint, response.status);
    }

    return NextResponse.json(data || { ok: true }, { status: response.status });
  } catch {
    return NextResponse.json(
      { message: "Kan geen verbinding maken met WordPress Sinterklaas-opslag." },
      { status: 502 }
    );
  }
}

/** Operational B2B access for the guarded Productie adapter. Never return this
 * full source to a production client; project it to production fields first. */
export async function loadProductionB2BOrders(year:string){
 const response=await fetch(getWordPressUrl("sinterklaas-b2b-orders",`https://app.strik-patisserie.nl/?year=${encodeURIComponent(year)}`),{cache:"no-store",signal:AbortSignal.timeout(15000)});
 const data=await readWordPressResponse(response);
 if(!response.ok || !data || typeof data!=="object" || !("orders" in data) || !Array.isArray(data.orders))throw Error("De B2B-bestellingen konden niet volledig worden opgehaald.");
 return data.orders.flatMap(value=>{const order=normalizeB2BOrder(value);return order?[order]:[];});
}
export async function saveProductionB2BProgress(id:string,field:"productionDone"|"letterProductionDone",done:boolean){
 const patch={id,[field]:done,...(field==="productionDone"?{productionDoneAt:done?new Date().toISOString():""}:{})};
 const url=getWordPressUrl("sinterklaas-b2b-orders",`https://app.strik-patisserie.nl/?id=${encodeURIComponent(id)}`);
 const response=await fetch(url,{method:"PATCH",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify(patch),signal:AbortSignal.timeout(15000)});
 const raw=await readWordPressResponse(response),order=normalizeB2BOrder(raw);
 if(!response.ok || !order)throw Error("De voortgang is niet bevestigd door de B2B-opslag. Ververs de lijst voordat je opnieuw probeert.");
 if(order[field]!==done)throw Error("De B2B-opslag bevestigde een andere voortgang. Ververs de bestelling.");
 return order;
}

// Server-only invoice transport. Callers must check management access or CRON_SECRET.
export async function callBusinessInvoice(input: Record<string, unknown>) {
  const url = getWordPressUrl("business-invoices", "https://app.strik-patisserie.nl/");
  const response = await fetch(url, { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input), signal: AbortSignal.timeout(45000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.message || "De factuur kon niet worden verwerkt.");
  return data;
}
