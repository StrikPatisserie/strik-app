import { normalizeStoreLetterDelivery } from "./letters/storeLetterDelivery";
import type {
  B2BLetterLine,
  ChocolateLetterChocolate,
  ChocolateLetterOrder,
  ChocolateLetterSize,
  ChocolateLetterStyle,
  SinterklaasB2BOrder,
  SinterklaasListResponse,
} from "./types";
import { B2B_LETTER_EXCEPTIONS, B2B_SPUIT_LETTERS, B2B_VORM_LETTERS } from "./b2bLetterLines";

type OrderKind = "letter" | "b2b";

const ENDPOINTS: Record<OrderKind, string> = {
  letter: "/api/sinterklaas-letter-orders",
  b2b: "/api/sinterklaas-b2b-orders",
};
const LETTER_SPECIAL_REQUESTS = ["glutenvrij", "notenvrij", "vegan", "lactosevrij"] as const;

function currentYear() {
  return String(new Date().getFullYear());
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function textFrom(value: unknown) {
  return typeof value === "string" ? value : "";
}

function boolFrom(value: unknown) {
  return Boolean(value);
}

function numberFrom(value: unknown) {
  const numberValue = Number(value);
  return Number.isFinite(numberValue) ? Math.max(0, Math.round(numberValue)) : 0;
}

export function normalizeLetterOrder(value: unknown): ChocolateLetterOrder | null {
  if (!isRecord(value)) return null;

  const id = textFrom(value.id);
  const customerName = textFrom(value.customerName);
  const rawLines = Array.isArray(value.lines) ? value.lines : [];

  if (!id || !customerName) return null;

  const lines = rawLines.flatMap((line, index) => {
    if (!isRecord(line)) return [];

    const letter = textFrom(line.letter).toUpperCase();
    const quantity = numberFrom(line.quantity);
    if (!letter || quantity < 1) return [];
    const chocolate: ChocolateLetterChocolate =
      line.chocolate === "puur" ||
      line.chocolate === "wit" ||
      line.chocolate === "vegan-puur"
        ? line.chocolate
        : "melk";
    const size: ChocolateLetterSize = line.size === "klein" ? "klein" : "groot";
    const style: ChocolateLetterStyle = line.style === "vorm" ? "vorm" : "spuit";

    return [
      {
        id: textFrom(line.id) || `line-${index + 1}`,
        letter,
        chocolate,
        size,
        style,
        quantity,
        logo: boolFrom(line.logo),
        notes: textFrom(line.notes),
        specialRequests: LETTER_SPECIAL_REQUESTS.filter((request) => Array.isArray(line.specialRequests) && line.specialRequests.includes(request)),
      },
    ];
  });

  const totalCents = numberFrom(value.totalCents);
  const storedPaidAmountCents = numberFrom(value.paidAmountCents);
  const paidAmountCents = storedPaidAmountCents > 0
    ? storedPaidAmountCents
    : boolFrom(value.paid)
      ? totalCents
      : 0;

  return {
    id,
    year: textFrom(value.year) || currentYear(),
    code: textFrom(value.code) || id,
    customerName,
    customerEmail: textFrom(value.customerEmail),
    phone: textFrom(value.phone),
    shop: textFrom(value.shop),
    pickupDate: textFrom(value.pickupDate),
    pickupLocation: textFrom(value.pickupLocation),
    delivery: normalizeStoreLetterDelivery(value.delivery),
    source: value.source === "online" ? "online" : "winkel",
    sourceKey: textFrom(value.sourceKey),
    sourceImportedAt: textFrom(value.sourceImportedAt),
    sourceBatch: textFrom(value.sourceBatch),
    status:
      value.status === "in-productie" ||
      value.status === "klaar" ||
      value.status === "opgehaald" ||
      value.status === "geannuleerd"
        ? value.status
        : "besteld",
    notes: textFrom(value.notes),
    lines,
    sendCustomerEmail: boolFrom(value.sendCustomerEmail),
    giftWrap: boolFrom(value.giftWrap),
    paid: totalCents > 0 && paidAmountCents >= totalCents,
    paidAmountCents,
    paidAt: textFrom(value.paidAt),
    totalCents,
    productionChecklistReady: boolFrom(value.productionChecklistReady),
    productionDone: boolFrom(value.productionDone),
    productionDoneAt: textFrom(value.productionDoneAt),
    productionDoneBy: textFrom(value.productionDoneBy),
    pickedUp: boolFrom(value.pickedUp),
    pickedUpAt: textFrom(value.pickedUpAt),
    bakeryEmailSentAt: textFrom(value.bakeryEmailSentAt),
    bakeryEmailError: textFrom(value.bakeryEmailError),
    customerConfirmationSentAt: textFrom(value.customerConfirmationSentAt),
    customerConfirmationError: textFrom(value.customerConfirmationError),
    customerReminderSentForDate: textFrom(value.customerReminderSentForDate),
    customerReminderError: textFrom(value.customerReminderError),
    createdBy: isRecord(value.createdBy) && textFrom(value.createdBy.id) ? {id: textFrom(value.createdBy.id), name: textFrom(value.createdBy.name)} : null,
    audit: Array.isArray(value.audit) ? value.audit.flatMap(entry => {
      if (!isRecord(entry) || !isRecord(entry.actor) || !textFrom(entry.actor.id) || !textFrom(entry.at) || !["created", "updated"].includes(textFrom(entry.action))) return [];
      return [{actor: {id: textFrom(entry.actor.id), name: textFrom(entry.actor.name)}, at: textFrom(entry.at), action: entry.action === "created" ? "created" as const : "updated" as const, changes: Array.isArray(entry.changes) ? entry.changes.flatMap(change => isRecord(change) && textFrom(change.field) ? [{field: textFrom(change.field), before: change.before, after: change.after}] : []) : []}];
    }) : [],
    createdAt: textFrom(value.createdAt),
    updatedAt: textFrom(value.updatedAt),
  };
}

export function normalizeB2BOrder(value: unknown): SinterklaasB2BOrder | null {
  if (!isRecord(value)) return null;

  const id = textFrom(value.id);
  const customerName = textFrom(value.customerName);
  const orderText = textFrom(value.orderText);
  const sourceSheetValue = textFrom(value.sourceSheet);
  const deliveryFallback = decodeDeliveryWindowFallback(sourceSheetValue);
  const deliveryWindowType =
    value.deliveryWindowType === "range" ||
    value.deliveryWindowType === "week"
      ? value.deliveryWindowType
      : deliveryFallback?.deliveryWindowType || "date";

  if (!id || !customerName || (!orderText && value.status !== "aanvraag" && value.status !== "offerte" && value.status !== "afgewezen")) return null;

  const letterLines: B2BLetterLine[] = (Array.isArray(value.letterLines) ? value.letterLines : []).flatMap((rawLine, index) => {
    if (!isRecord(rawLine)) return [];
    const letter = textFrom(rawLine.letter).toUpperCase();
    const style = rawLine.style === "vorm" ? "vorm" : "spuit";
    if (!(style === "vorm" ? B2B_VORM_LETTERS : B2B_SPUIT_LETTERS).includes(letter)) return [];
    const quantity = numberFrom(rawLine.quantity);
    if (quantity < 1) return [];
    return [{
      id: textFrom(rawLine.id) || `b2b-line-${index}`,
      withLogo: typeof rawLine.withLogo === "boolean" ? rawLine.withLogo : undefined,
      letter,
      chocolate: rawLine.chocolate === "puur" || rawLine.chocolate === "wit" ? rawLine.chocolate : "melk",
      style,
      size: style === "vorm" ? "groot" : rawLine.size === "klein" ? "klein" : "groot",
      quantity,
      ...(textFrom(rawLine.decoration).trim() ? { decoration: textFrom(rawLine.decoration).replace(/\s+/g, " ").trim().slice(0, 240) } : {}),
      exceptions: B2B_LETTER_EXCEPTIONS.filter(({ id }) => Array.isArray(rawLine.exceptions) && rawLine.exceptions.includes(id)).map(({ id }) => id),
    }];
  });

  return {
    id,
    year: textFrom(value.year) || currentYear(),
    season:
      value.season === "kerst" || value.season === "sint-kerst"
        ? value.season
        : "sint",
    customerName,
    contactName: textFrom(value.contactName),
    customerEmail: textFrom(value.customerEmail),
    phone: textFrom(value.phone),
    deliveryWindowType,
    deliveryDate: textFrom(value.deliveryDate),
    sourceDeliveryDate: textFrom(value.sourceDeliveryDate),
    deliveryDateEnd:
      textFrom(value.deliveryDateEnd) || deliveryFallback?.deliveryDateEnd || "",
    deliveryWeek:
      textFrom(value.deliveryWeek) || deliveryFallback?.deliveryWeek || "",
    productionDate: textFrom(value.productionDate),
    department:
      value.department === "bakkerij" || value.department === "beide"
        ? value.department
        : "chocolade",
    orderText,
    letterOrderText: textFrom(value.letterOrderText),
    letterLines,
    logo: textFrom(value.logo),
    packaging: textFrom(value.packaging),
    importantNotes: textFrom(value.importantNotes),
    priceAgreement: textFrom(value.priceAgreement),
    totalExVat: textFrom(value.totalExVat),
    deliveryMethod: textFrom(value.deliveryMethod),
    deliveryAddress: textFrom(value.deliveryAddress),
    invoiceInfo: textFrom(value.invoiceInfo),
    source: value.source === "excel" ? "excel" : "handmatig",
    sourceSheet: deliveryFallback?.sourceSheet || sourceSheetValue,
    status:
      value.status === "aanvraag" || value.status === "offerte" || value.status === "afgewezen"
        ? value.status
        : "akkoord",
    entered: boolFrom(value.entered),
    paidInStore: boolFrom(value.paidInStore),
    fromWebshop: boolFrom(value.fromWebshop),
    invoiceViaApp: typeof value.invoiceViaApp === "boolean" ? value.invoiceViaApp : undefined,
    appInvoiceState: value.appInvoiceState === "draft" || value.appInvoiceState === "paused" ||
      value.appInvoiceState === "scheduled" || value.appInvoiceState === "issued" ||
      value.appInvoiceState === "sending" || value.appInvoiceState === "failed" ||
      value.appInvoiceState === "sent" ? value.appInvoiceState : undefined,
    paymentMethod: value.paymentMethod === "store" ? "store" : "invoice",
    productionScheduled: boolFrom(value.productionScheduled),
    logoPrintComplete: typeof value.logoPrintComplete==="boolean"?value.logoPrintComplete:null,
    logoAttachmentCount: typeof value.logoAttachmentCount==="number"&&Number.isInteger(value.logoAttachmentCount)&&value.logoAttachmentCount>=0 ? value.logoAttachmentCount : null,
    logoChecked: boolFrom(value.logoChecked),
    packagingChecked: boolFrom(value.packagingChecked),
    textChecked: boolFrom(value.textChecked),
    textInstructions: textFrom(value.textInstructions),
    productionChecklistReady: boolFrom(value.productionChecklistReady),
    productionDone: boolFrom(value.productionDone),
    letterProductionDone: value.letterProductionDone === undefined
      ? boolFrom(value.productionDone)
      : boolFrom(value.letterProductionDone),
    packed: boolFrom(value.packed),
    delivered: boolFrom(value.delivered),
    cancelled: boolFrom(value.cancelled),
    productionDoneAt: textFrom(value.productionDoneAt),
    packedAt: textFrom(value.packedAt),
    deliveredAt: textFrom(value.deliveredAt),
    reminderEmailedAt: textFrom(value.reminderEmailedAt),
    reminderEmailError: textFrom(value.reminderEmailError),
    confirmationEmailedAt: textFrom(value.confirmationEmailedAt),
    confirmationEmailError: textFrom(value.confirmationEmailError),
    ...(isRecord(value.quotationMail) ? { quotationMail: {
      version: textFrom(value.quotationMail.version),
      ...(isRecord(value.quotationMail.customer) ? { customer: {
        version: textFrom(value.quotationMail.customer.version), email: textFrom(value.quotationMail.customer.email),
        state: textFrom(value.quotationMail.customer.state), sentAt: textFrom(value.quotationMail.customer.sentAt), error: textFrom(value.quotationMail.customer.error),
      } } : {}),
    } } : {}),
    ...(isRecord(value.confirmationMail) ? { confirmationMail: {
      version: textFrom(value.confirmationMail.version),
      backupVersion: textFrom(value.confirmationMail.backupVersion),
      ...Object.fromEntries((["customer", "backup"] as const).flatMap(audience => {
        const receipt = (value.confirmationMail as Record<string, unknown>)[audience];
        return isRecord(receipt) ? [[audience, {
          version: textFrom(receipt.version), email: textFrom(receipt.email),
          state: textFrom(receipt.state), sentAt: textFrom(receipt.sentAt), error: textFrom(receipt.error),
        }]] : [];
      })),
    } } : {}),
    ...(isRecord(value.folderQuote) ? { folderQuote: { reference: textFrom(value.folderQuote.reference), receivedAt: textFrom(value.folderQuote.receivedAt), mailSentAt: textFrom(value.folderQuote.mailSentAt), mailState: textFrom(value.folderQuote.mailState), quoteText: textFrom(value.folderQuote.quoteText) } } : {}),
    createdAt: textFrom(value.createdAt),
    updatedAt: textFrom(value.updatedAt),
  };
}

const DELIVERY_WINDOW_MARKER = "__STRIK_LEVERPERIODE__";

// Keep ranges working with the currently installed WordPress snippet too.
// Once the snippet accepts the structured fields, this marker remains a harmless fallback.
function decodeDeliveryWindowFallback(value: string) {
  const markerIndex = value.lastIndexOf(DELIVERY_WINDOW_MARKER);
  if (markerIndex < 0) return null;

  const encoded = value.slice(markerIndex + DELIVERY_WINDOW_MARKER.length);
  const [deliveryWindowType, deliveryDateEnd = "", deliveryWeek = ""] =
    encoded.split("|");
  if (deliveryWindowType !== "range" && deliveryWindowType !== "week") {
    return null;
  }

  return {
    sourceSheet: value.slice(0, markerIndex).trimEnd(),
    deliveryWindowType,
    deliveryDateEnd,
    deliveryWeek,
  } as const;
}

function withDeliveryWindowFallback<T extends Partial<SinterklaasB2BOrder>>(
  order: T
) {
  if (!("deliveryWindowType" in order) && !("sourceSheet" in order)) {
    return order;
  }

  const sourceSheet = (order.sourceSheet || "")
    .split(DELIVERY_WINDOW_MARKER)[0]
    .trimEnd();
  if (
    order.deliveryWindowType !== "range" &&
    order.deliveryWindowType !== "week"
  ) {
    return { ...order, sourceSheet };
  }

  return {
    ...order,
    // Older WordPress versions require date mode for confirmed orders.
    // Keep the actual window in the existing lossless marker; the start/end
    // dates remain available to confirmation emails and production planning.
    ...(order.status === "akkoord" ? { deliveryWindowType: "date" as const } : {}),
    sourceSheet: `${sourceSheet}${DELIVERY_WINDOW_MARKER}${order.deliveryWindowType}|${order.deliveryDateEnd || ""}|${order.deliveryWeek || ""}`,
  };
}

function getErrorMessage(data: unknown, fallback: string) {
  if (isRecord(data) && typeof data.message === "string") {
    return data.message;
  }

  return fallback;
}

async function requestJson<T>(
  url: string,
  options: RequestInit,
  fallbackMessage: string
) {
  const response = await fetch(url, options);
  const data = (await response.json().catch(() => null)) as unknown;

  if (!response.ok) {
    throw new Error(getErrorMessage(data, fallbackMessage));
  }

  return data as T;
}

async function fetchOrders<T>(
  kind: OrderKind,
  year: string,
  normalize: (value: unknown) => T | null,
  search = ""
) {
  const url = new URL(ENDPOINTS[kind], window.location.origin);
  url.searchParams.set("year", year);
  if (search.trim()) url.searchParams.set("search", search.trim());

  const data = await requestJson<SinterklaasListResponse<unknown>>(
    url.toString(),
    { cache: "no-store" },
    "Sinterklaas bestellingen ophalen is mislukt."
  );

  return Array.isArray(data.orders)
    ? data.orders.flatMap((item) => {
        const order = normalize(item);
        return order ? [order] : [];
      })
    : [];
}

export function fetchLetterOrders(year: string, search = "") {
  return fetchOrders("letter", year, normalizeLetterOrder, search);
}

export function fetchB2BOrders(year: string, search = "") {
  return fetchOrders("b2b", year, normalizeB2BOrder, search);
}

export async function saveLetterOrder(
  order: Partial<ChocolateLetterOrder> & {
    customerName: string;
    lines: ChocolateLetterOrder["lines"];
  }
) {
  const data = await requestJson<unknown>(
    ENDPOINTS.letter,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(order),
    },
    "Chocoladeletter bestelling opslaan is mislukt."
  );
  const normalized = normalizeLetterOrder(data);
  if (!normalized) throw new Error("WordPress gaf geen geldige bestelling terug.");

  return normalized;
}

export async function updateLetterOrder(
  id: string,
  patch: Partial<ChocolateLetterOrder>
) {
  const url = new URL(ENDPOINTS.letter, window.location.origin);
  url.searchParams.set("id", id);
  const data = await requestJson<unknown>(
    url.toString(),
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    },
    "Chocoladeletter bestelling bijwerken is mislukt."
  );
  const normalized = normalizeLetterOrder(data);
  if (!normalized) throw new Error("WordPress gaf geen geldige bestelling terug.");

  return normalized;
}

export async function deleteLetterOrder(id: string) {
  const url = new URL(ENDPOINTS.letter, window.location.origin);
  url.searchParams.set("id", id);

  const data = await requestJson<unknown>(
    url.toString(),
    { method: "DELETE" },
    "Chocoladeletter bestelling verwijderen is mislukt."
  );

  if (isRecord(data) && data.deleted === false) {
    throw new Error("Chocoladeletter bestelling niet gevonden.");
  }

  return true;
}

export async function saveB2BOrder(
  order: Partial<SinterklaasB2BOrder> & {
    customerName: string;
    orderText: string;
  }
) {
  const data = await requestJson<unknown>(
    ENDPOINTS.b2b,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(withDeliveryWindowFallback(order)),
    },
    "B2B-bestelling opslaan is mislukt."
  );
  const normalized = normalizeB2BOrder(data);
  if (!normalized) throw new Error("WordPress gaf geen geldige B2B-bestelling terug.");

  return normalized;
}

export async function updateB2BOrder(id: string, patch: Partial<SinterklaasB2BOrder>) {
  const url = new URL(ENDPOINTS.b2b, window.location.origin);
  url.searchParams.set("id", id);
  const data = await requestJson<unknown>(
    url.toString(),
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(withDeliveryWindowFallback({ id, ...patch })),
    },
    "B2B-bestelling bijwerken is mislukt."
  );
  const normalized = normalizeB2BOrder(data);
  if (!normalized) throw new Error("WordPress gaf geen geldige B2B-bestelling terug.");

  return normalized;
}

export async function retryB2BConfirmation(id: string) {
  const url = new URL(ENDPOINTS.b2b, window.location.origin);
  url.searchParams.set("id", id);
  const data = await requestJson<unknown>(
    url.toString(),
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, resendConfirmation: true }),
    },
    "Bevestigingsmail opnieuw versturen is mislukt."
  );
  const normalized = normalizeB2BOrder(data);
  if (!normalized) throw new Error("WordPress gaf geen geldige B2B-bestelling terug.");
  return normalized;
}

export async function previewB2BCustomerConfirmation(id: string) {
  const data = await requestJson<unknown>(ENDPOINTS.b2b, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, previewCustomerConfirmation: true }),
  }, "Het mailvoorbeeld kon niet worden geladen.");
  if (!isRecord(data) || typeof data.html !== "string") throw new Error("Het mailvoorbeeld is nog niet beschikbaar.");
  const order = normalizeB2BOrder(data.order);
  if (!order?.confirmationMail?.version) throw new Error("De mailfunctie is nog niet beschikbaar. Vernieuw de pagina en probeer opnieuw.");
  return { order, html: data.html };
}

export async function sendB2BCustomerConfirmation(id: string, confirmationVersion: string) {
  const data = await requestJson<unknown>(ENDPOINTS.b2b, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, sendCustomerConfirmation: true, confirmationVersion }),
  }, "De bevestiging kon nog niet worden verstuurd. Probeer opnieuw; dezelfde versie wordt niet dubbel verstuurd.");
  const order = normalizeB2BOrder(data);
  if (!order) throw new Error("WordPress gaf geen geldige bestelling terug.");
  return order;
}

export async function previewB2BCustomerQuotation(id: string) {
  const data = await requestJson<unknown>(ENDPOINTS.b2b, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, previewCustomerQuotation: true }),
  }, "Het offertevoorbeeld kon niet worden geladen.");
  if (!isRecord(data) || typeof data.html !== "string") throw new Error("De offertemail is nog niet beschikbaar. De WordPress-mailfunctie moet eerst worden bijgewerkt.");
  const order = normalizeB2BOrder(data.order);
  if (!order?.quotationMail?.version) throw new Error("Het offertevoorbeeld bevat geen geldige mailversie. Vernieuw de gegevens.");
  return { order, html: data.html, subject: textFrom(data.subject) };
}

export async function sendB2BCustomerQuotation(id: string, quotationVersion: string) {
  const data = await requestJson<unknown>(ENDPOINTS.b2b, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id, sendCustomerQuotation: true, quotationVersion }),
  }, "Versturen is nog niet bevestigd. Haal de mailstatus opnieuw op voordat je het nogmaals probeert.");
  const order = normalizeB2BOrder(data);
  if (!order?.quotationMail?.version) throw new Error("WordPress gaf geen geldige offerte-mailstatus terug. Haal de gegevens opnieuw op.");
  return order;
}

export async function deleteB2BOrder(id: string, reason: string, reasonNote: string) {
  const url = new URL(ENDPOINTS.b2b, window.location.origin);
  url.searchParams.set("id", id);

  const data = await requestJson<unknown>(
    url.toString(),
    {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, reason, reasonNote }),
    },
    "B2B-bestelling verwijderen is mislukt."
  );

  if (isRecord(data) && data.deleted === false) {
    throw new Error("B2B-bestelling niet gevonden.");
  }

  return true;
}
