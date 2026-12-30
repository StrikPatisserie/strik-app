"use client";

import { mergeDispatch } from "../../oliebollenshop/business/dispatch";
import type { DispatchState } from "./OliebollenDistribution";
import { OliebollenNote } from "./SupplyNotice";
import { mergeBusinessRouteReceipts } from "../../lib/businessRouteReceipts";
import { isBusinessReceiptForValue, type BusinessValueExclusion } from "../../lib/businessReceiptValue";
import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {isMaartenskliniekCustomer,maartenskliniekLocation,oliebollenLoadFromDetail,splitOliebollenSupplies,roadLegMinutes,roadStopAddress,renameRoadPoint,routeFingerprint,DEPOT_ID,NEW_STOP_ID,type AddressLocation,type RoadRoute,type SmartStopInsertion} from "./roadRouting";
import { useRoadRouteTimes } from "./useRoadRouteTimes";
const AddRouteStopDialog=dynamic(()=>import("./AddRouteStopDialog"));
import { createRouteSaveQueue } from "./routeSaveQueue";
import { isOliebollenShopDay, isOliebollenShopStop, newYearVehicleLabel, newYearVehicleName, oliebollenRouteC, oliebollenShopStop, routeCExclusions, routeLoadLineForStops, shopRouteMeta, withNewYearExtraVehicle, withOliebollenRouteC, withOliebollenShopStops, type ShopKey } from "./shopRoutes";
import { buildRouteHistoryModel, deliveryWindow, routeStopDeliveryTime, isPackagingOnlyRound, type RouteHistoryModel } from "./routeHistory";
import { sinterklaasAcquisitionEndDate } from "./sinterklaasAcquisitionCampaign";
import { StrikPageHeader, StrikShell, strikIcons } from "../../StrikUI";
import ProductionIcon from "../../productie/ProductionIcon";
import { getRoutePrintBlockedReason, openRoutePrintWindow } from "./routePrintWindow";
import { routePrintPaginationScript } from "./routePrintPagination";
import { photoPrintEditorScript } from "./photoPrintEditor";
import { photoPrintStudioStyles } from "./photoPrintStudioStyles";
import { isInternalShopCustomer, normalizeReceiptDelivery } from "./receiptDelivery";
import DagstartNaslag, {type Naslag} from "./DagstartNaslag";
const DagstartDriverNotes = dynamic(() => import("../../bezorgers/DagstartDriverNotes"));
const BusinessDeliveries = dynamic(() => import("./BusinessDeliveries"));
const OliebollenDistribution = dynamic(() => import("./OliebollenDistribution"));
import styles from "./Dagstart.module.css";
import { BusDriverPicker, DriverAssignments } from "./BusDriverPicker";
import { hasIncompleteWebshopPhotos, webshopPhotoDuplicateKey } from "./webshopPhotoIdentity";
import { PhotoPrintChoiceModal } from "./PhotoPrintChoiceModal";
import { usePhotoPrintHistory } from "./usePhotoPrintHistory";
import { buildPhotoPrintGroups, selectPhotoPrintItems, type PhotoPrintGroup, type PhotoPrintMode, type PhotoPrintSelection } from "./photoPrintTracking";
import {
  AREND_PRINT_SESSION_KEY,
  AREND_PRINT_SQUARES_PER_SHEET,
  type ArendPrintSessionBreakdown,
  type ArendPrintSession,
} from "./arendPrintSession";
import {
  applySpecialSchoolDeliverySplit,
  isSpecialSchoolChildReceipt,
  isSpecialSchoolSourceReceipt,
  specialSchoolDeliveryCakeCount,
  specialSchoolDeliveryDate,
  specialSchoolDeliveryRouteId,
  specialSchoolDeliveryRouteIndex,
  specialSchoolDeliveryStops,
  specialSchoolDeliveryVehicle,
  specialSchoolDeliveryVehicleForReceipt,
  specialSchoolDeliveryVehicleRouteIndex,
} from "./specialSchoolDelivery";
import {
  applySpecialProCollegeDeliverySplit,
  isSpecialProCollegeChildReceipt,
  isSpecialProCollegeSourceReceipt,
  specialProCollegeDeliveryDate,
  specialProCollegeDeliveryPieceCount,
  specialProCollegeDeliveryStops,
  specialProCollegeRoundForReceipt,
  specialProCollegeRouteIndex,
  specialProCollegeVehicleForReceipt,
} from "./specialProCollegeDelivery";
import type {
  LogisticsAcquisitionCampaign,
  LogisticsAcquisitionStop,
  LogisticsBatch,
  LogisticsBatchStatus,
  LogisticsDayFeedback,
  LogisticsDayOperations,
  LogisticsFixedCustomer,
  LogisticsFulfillment,
  LogisticsLoadPressure,
  LogisticsPreparationProduct,
  LogisticsReceipt,
  LogisticsReceiptLine,
  LogisticsReceiptOverride,
  LogisticsRouteDraft,
  LogisticsRouteLearning,
  LogisticsWebshopImage,
} from "./logisticsTypes";

type DashboardTab = "routes" | "bonnen" | "leren";
type BatchStatus = LogisticsBatchStatus;
type ManualUploadStatus = Extract<BatchStatus, "prognose" | "definitief">;
type BatchLoadState = "idle" | "loading" | "ready" | "error";
type RouteSaveState = "idle" | "saving" | "saved" | "error";
type OrdersFilter =
  | "all"
  | "delivery"
  | "pickup-heyendaalseweg"
  | "pickup-daalseweg"
  | "pickup-ziekerstraat"
  | "pickup-lent";

type FileSnapshot = {
  name: string;
  size: number;
  status: BatchStatus;
};

type DateState = {
  today: string;
  tomorrow: string;
  selectedDate: string;
  hour: number;
  minute: number;
};

type DayPlan = {
  date: string;
  title: string;
  status: BatchStatus;
  sourceLabel: string;
  batchLabel: string;
  orderCount: number;
  orderValue: number;
  /** Displayed bon value excludes B2B; operational load keeps the full value. */
  bonValue?: number;
  orderPressure: string;
  iceTubs: number;
  tempexBoxes: number;
  criticalWindows: number;
  earlyOrderCount?: number;
  criticalDetail: string;
  isFuture: boolean;
};

type DayStat = {
  kind: "value" | "receipts" | "ice" | "pastry" | "petitFours" | "cake";
  label: string;
  earlyCount?: number;
  value: string;
  alert?: boolean;
};

type BakeryProductionTotals = {
  assortedPastry: number;
  petitFours: number;
  marzipanAndCreamCakes: number;
};

type RouteRound = {
  road?:RoadRoute;
  id: string;
  title: string;
  vehicle: string;
  departure: string;
  badge: string;
  tone: string;
  stops: RouteStop[];
  reason: string;
  load: string;
};

type RouteGroup = {
  vehicle: string;
  routes: RouteRound[];
};

type RouteStop = {
  location?:AddressLocation;
  serviceMinutes?:number;
  id: string;
  sourceId: string;
  learningKey?: string;
  learningLabel?: string;
  learningTarget?: string;
  learningKind?: "shop" | "receipt" | "ice" | "check";
  label: string;
  detail: string;
  badges: string[];
};

type RouteStopTiming = {
  roadBased?:boolean;
  arrivalMinute: number;
  departureMinute: number;
  travelMinutes: number;
  serviceMinutes: number;
  combinedWithPrevious: boolean;
};

type RouteTiming = {
  departureMinute: number;
  returnMinute: number;
  stops: RouteStopTiming[];
};

type RouteDragState = {
  sourceRouteId: string;
  stopId: string;
};

type RouteDropIndicator = {
  routeId: string;
  stopId?: string;
  position: "before" | "after" | "end";
};

type RouteStopMove = RouteDragState & {
  targetRouteId: string;
  targetStopId?: string;
  position: "before" | "after" | "end";
};

type DeletedRouteStopSnapshot = {
  stopLabel: string;
  routeRounds: RouteRound[];
  excludedSourceIds: string[];
};

type RouteStopDeleteChoice = {
  receiptId: string;
  routeId: string;
  routeTitle: string;
  stopId: string;
  stopLabel: string;
};

type BusId = "A" | "B";
type PlannedBusId = BusId | "C" | "D";
type NijmegenRouteZone = "city-red" | "outside-blue" | "flex-yellow";
type ReceiptTone =
  | "neutral"
  | "delivery"
  | "heyendaalseweg"
  | "daalseweg"
  | "ziekerstraat"
  | "lent";

type DayLoadProfile = {
  pressure: LogisticsLoadPressure;
  deliveryReceipts: number;
  deliveryStops: number;
  largeReceipts: number;
  pastryUnits: number;
  criticalReceipts: number;
};

type ReceiptLine = LogisticsReceiptLine;
type ReceiptSummary = LogisticsReceipt;
type DayFeedbackSummary = LogisticsDayFeedback;
type ReceiptOverrideSummary = LogisticsReceiptOverride;
type WebshopImageSummary = LogisticsWebshopImage;
type RouteDraftSummary = LogisticsRouteDraft;
type RouteLearningSummary = LogisticsRouteLearning;
type FixedCustomerSummary = LogisticsFixedCustomer;
type PreparationProductSummary = LogisticsPreparationProduct;
type AcquisitionCampaignSummary = LogisticsAcquisitionCampaign;
type AcquisitionRouteCluster = LogisticsAcquisitionStop["routeCluster"];
type AcquisitionSuggestion = {
  stop: LogisticsAcquisitionStop;
  routeId: string;
  routeTitle: string;
  vehicle: string;
  afterStopId: string;
  nearbyLabel: string;
  exactMatch: boolean;
};
type OperationsDraft = Required<
  Pick<LogisticsDayOperations, "teamStartTime" | "teamEndTime" | "teamMembers">
> & {
  busDepartures: Record<BusId, string>;
};

type LogisticsAdvice = {
  teamStartTime: string;
  teamSize: number;
  reason: string;
};

type MarzipanPrintShape = "square" | "round";

type PhotoProductPlan = {
  product: string;
  shape: MarzipanPrintShape;
  sizeCm: number;
  minimumSizeCm: number;
  copies: number;
  needsCheck: boolean;
};

type MarzipanPrintItem = {
  id: string;
  imageId: string;
  imageImportedAt: string;
  photoUrl: string;
  customerName: string;
  customerLastName: string;
  product: string;
  receiptNumber: string;
  orderNumber: string;
  shape: MarzipanPrintShape;
  sizeCm: number;
  minimumSizeCm: number;
  copyNumber: number;
  copyTotal: number;
  confidence: string;
  needsCheck: boolean;
  printKey: string;
  legacyPrintKey?: string;
};

type WrittenTextPrintItem = {
  id: string;
  customerName: string;
  customerLastName: string;
  receiptNumber: string;
  product: string;
  quantity: string;
  text: string;
  sourceLabel: string;
  needsCheck: boolean;
};

type ArendNumberPrintOrder = {
  id: string;
  receiptNumber: string;
  customerName: string;
  lineDescription: string;
  sheetQuantity: number;
  defaultSquareCount: number;
  inferredNumber: string;
};

type ArendNumberPrintItem = {
  id: string;
  number: string;
  displayNumber: string;
  copyNumber: number;
  sourceLabel: string;
};

type ArendNumberPrintParseResult = {
  error?: string;
  items: ArendNumberPrintItem[];
  orderedCount: number;
  printBreakdown: ArendPrintSessionBreakdown[];
  printCapacity: number;
  requestedCount: number;
  requestedBreakdown: ArendPrintSessionBreakdown[];
  reserveCount: number;
};

const AREND_ORDERED_SQUARES_PER_SHEET = 50;
const legacyProCollegeFullDeleteDate = "2026-10-06";

type PreparationCategory = "bakkerij" | "logistiek";

type PreparationRule = {
  category: PreparationCategory;
  code: string;
  label: string;
  articleNumber?: string;
  subcode?: string;
  textPatterns?: RegExp[];
};

type PreparationSource = {
  kind: "besteld" | "winkel";
  receiptNumber: string;
  customerName: string;
  quantity: number;
};

type PreparationItem = {
  id: string;
  category: PreparationCategory;
  rule: PreparationRule;
  articleNumber: string;
  subcode: string;
  description: string;
  quantity: number;
  sources: PreparationSource[];
};

type WeddingCakeReceiptReference = {
  search: string;
  code: string;
  href: string;
};

type ReceiptOverrideDraft = {
  time: string;
  fulfillment: LogisticsFulfillment | "";
  deliveryAddress: string;
  alternativeAddress: string;
  pickupLocation: string;
  routeNote: string;
};

const MAX_MANUAL_PHOTO_UPLOAD_BYTES = 1_250_000;

type ReceiptSeed = Omit<
  ReceiptSummary,
  "receiptNumber" | "deliveryAddress" | "customerNote" | "internalNote" | "lines"
> & {
  receiptNumber?: string;
  deliveryAddress?: string;
  alternativeAddress?: string;
  customerNote?: string;
  internalNote?: string;
};

const routeDepot = {
  name: "Strik Patisserie",
  address: "Ambachtsweg 4, 6581 AX Malden",
};

type RoutePoint = {
  x: number;
  y: number;
};

const depotRoutePoint: RoutePoint = { x: 0, y: 0 };

const busRouteMeta: Record<
  BusId,
  {
    title: string;
    capacity: number;
    description: string;
    tone: string;
  }
> = {
  A: {
    title: "Bus A",
    capacity: 1.3,
    description: "Renault Master elektrisch · grootste bus",
    tone: "border-[#d6e5d8] bg-[#f6faf4]",
  },
  B: {
    title: "Bus B",
    capacity: 1,
    description: "Renault Trafic",
    tone: "border-[#eadb8b] bg-[#fff8d8]",
  },
};

const saturdayRouteShopPlan: Record<
  BusId,
  {
    firstShopKeys: ShopKey[];
    secondShopKeys: ShopKey[];
    firstShopLabel: string;
    secondShopLabel: string;
  }
> = {
  A: {
    firstShopKeys: ["heyendaalseweg", "daalseweg"],
    secondShopKeys: [],
    firstShopLabel: "Heyendaal + Daalseweg",
    secondShopLabel: "klantleveringen",
  },
  B: {
    firstShopKeys: ["lent", "ziekerstraat"],
    secondShopKeys: [],
    firstShopLabel: "Lent + Ziekerstraat",
    secondShopLabel: "resterende stops",
  },
};

const tabs: { id: DashboardTab; label: string }[] = [
  { id: "routes", label: "Routes" },
  { id: "bonnen", label: "Bonnen" },
];

const weddingCakeArticleNumbers = new Set(["25400", "25401", "25402", "25403"]);

const ordersFilters: {
  id: OrdersFilter;
  label: string;
  location?: string;
  fulfillment?: LogisticsFulfillment;
}[] = [
  { id: "all", label: "Alles" },
  { id: "delivery", label: "Bezorgen", fulfillment: "bezorgen" },
  { id: "pickup-heyendaalseweg", label: "Heyendaalseweg", location: "Heyendaalseweg" },
  { id: "pickup-daalseweg", label: "Daalseweg", location: "Daalseweg" },
  { id: "pickup-ziekerstraat", label: "Ziekerstraat", location: "Ziekerstraat" },
  { id: "pickup-lent", label: "Lent", location: "Lent" },
];

const preparationCategories: Record<
  PreparationCategory,
  { label: string; shortLabel: string; emptyLabel: string }
> = {
  bakkerij: {
    label: "Voorbereiden bakkerij",
    shortLabel: "Bakkerij",
    emptyLabel: "Geen bakkerij-voorbereiding gevonden voor deze dag.",
  },
  logistiek: {
    label: "Verdeellijst logistiek",
    shortLabel: "Logistiek",
    emptyLabel: "Geen logistieke producten gevonden voor deze dag.",
  },
};

function preparationRulesFor(
  category: PreparationCategory,
  products: PreparationProductSummary[]
) {
  const managedRules = products
    .filter((product) => product.category === category)
    .map((product) => {
    const [articleNumber, subcode] = product.articleNumber.split(".", 2);

    return {
      category,
      code: product.articleNumber,
      label: product.articleName,
      articleNumber,
      subcode: subcode || undefined,
    };
  });

  return managedRules;
}

const pressureOptions: {
  value: LogisticsLoadPressure | "";
  label: string;
}[] = [
  { value: "", label: "Auto" },
  { value: "laag", label: "Rustig" },
  { value: "middel", label: "Middel" },
  { value: "hoog", label: "Hoog" },
];

function pressureLabelFor(pressure: LogisticsLoadPressure | "") {
  if (pressure === "laag") return "rustig";
  if (pressure === "middel") return "middel";
  if (pressure === "hoog") return "hoog";

  return "auto";
}

function toInputDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function dateFromInputDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return new Date(Number.NaN);

  return new Date(year, month - 1, day);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function nextLogisticsDateFor(date: Date) {
  const weekday = date.getDay();
  if (weekday === 6) return addDays(date, 2);
  if (weekday === 0) return addDays(date, 1);

  return addDays(date, 1);
}

function emptyOperationsDraft(): OperationsDraft {
  return {
    busDepartures: { A: "", B: "" },
    teamStartTime: "",
    teamEndTime: "",
    teamMembers: [{ id: "persoon-1", name: "" }],
  };
}

function operationsDraftFromFeedback(
  operations?: LogisticsDayOperations
): OperationsDraft {
  const members = operations?.teamMembers?.length
    ? operations.teamMembers
    : emptyOperationsDraft().teamMembers;

  return {
    busDepartures: {
      A: operations?.busDepartures?.A || "",
      B: operations?.busDepartures?.B || "",
    },
    teamStartTime: operations?.teamStartTime || "",
    teamEndTime: operations?.teamEndTime || "",
    teamMembers: members.map((member, index) => ({
      id: member.id || `persoon-${index + 1}`,
      name: member.name,
    })),
  };
}

function operationsDraftToPayload(
  draft: OperationsDraft
): LogisticsDayOperations | undefined {
  const teamMembers = draft.teamMembers
    .map((member, index) => ({
      id: member.id || `persoon-${index + 1}`,
      name: member.name.trim(),
    }))
    .filter((member) => member.name);
  const operations: LogisticsDayOperations = {
    busDepartures: {
      ...(draft.busDepartures.A ? { A: draft.busDepartures.A } : {}),
      ...(draft.busDepartures.B ? { B: draft.busDepartures.B } : {}),
    },
    ...(draft.teamStartTime ? { teamStartTime: draft.teamStartTime } : {}),
    ...(draft.teamEndTime ? { teamEndTime: draft.teamEndTime } : {}),
    ...(teamMembers.length ? { teamMembers } : {}),
  };

  if (
    !operations.busDepartures?.A &&
    !operations.busDepartures?.B &&
    !operations.teamStartTime &&
    !operations.teamEndTime &&
    !operations.teamMembers?.length
  ) {
    return undefined;
  }

  return operations;
}

const DEFINITIVE_BATCH_START_MINUTE_OF_DAY = 20 * 60 + 30;
const TOMORROW_PROGNOSE_START_MINUTE_OF_DAY = 11 * 60 + 15;
const SATURDAY_MONDAY_PROGNOSE_START_MINUTE_OF_DAY = 7 * 60 + 15;

function minuteOfDay(hour: number, minute: number) {
  return hour * 60 + minute;
}

function createDateState(): DateState {
  const now = new Date();
  const today = toInputDate(now);
  const nextLogisticsDate = toInputDate(nextLogisticsDateFor(now));

  return {
    today,
    tomorrow: nextLogisticsDate,
    selectedDate: today,
    hour: now.getHours(),
    minute: now.getMinutes(),
  };
}

function syncDateState(current: DateState): DateState {
  const next = createDateState();
  let selectedDate = current.selectedDate;

  if (current.today !== next.today && current.selectedDate === current.today) {
    selectedDate = next.today;
  }

  if (
    current.today === next.today &&
    current.tomorrow === next.tomorrow &&
    current.hour === next.hour &&
    current.minute === next.minute &&
    current.selectedDate === selectedDate
  ) {
    return current;
  }

  return {
    ...next,
    selectedDate,
  };
}

function formatDateLabel(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;

  return new Intl.DateTimeFormat("nl-NL", {
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(year, month - 1, day));
}

function formatWeekdayDateLabel(value: string) {
  const date = dateFromInputDate(value);
  if (!Number.isFinite(date.getTime())) return value;

  return new Intl.DateTimeFormat("nl-NL", {
    weekday: "long",
  }).format(date);
}

function nextLogisticsDateLabel(dateState: DateState) {
  if (isNextLogisticsDateCalendarTomorrow(dateState)) return "Morgen";

  const weekday = formatWeekdayDateLabel(dateState.tomorrow);
  return weekday.charAt(0).toUpperCase() + weekday.slice(1);
}

function isNextLogisticsDateCalendarTomorrow(dateState: DateState) {
  const todayDate = dateFromInputDate(dateState.today);
  const calendarTomorrow = Number.isFinite(todayDate.getTime())
    ? toInputDate(addDays(todayDate, 1))
    : "";

  return dateState.tomorrow === calendarTomorrow;
}

function tomorrowPrognoseGate(dateState: DateState) {
  if (dateState.selectedDate !== dateState.tomorrow) return null;

  const weekday = dayOfWeekForDate(dateState.today);
  if (weekday === 0) return null;

  const saturday = weekday === 6;
  const releaseMinute = saturday
    ? SATURDAY_MONDAY_PROGNOSE_START_MINUTE_OF_DAY
    : TOMORROW_PROGNOSE_START_MINUTE_OF_DAY;

  if (minuteOfDay(dateState.hour, dateState.minute) >= releaseMinute) return null;

  return saturday
    ? "De voorlopige prognose voor maandag is zaterdag vanaf 07:15 beschikbaar."
    : "De contantbonmails komen vanaf 11:10 binnen. De voorlopige prognose voor morgen wordt rond 11:15 verwacht, zodra de bonnen zijn ingelezen.";
}

function futurePlanGateMessage(dateState: DateState, hasBatch: boolean, draft?: RouteDraftSummary | null) {
  if (dateState.selectedDate <= dateState.today || hasBatch) return null;
  const excluded = new Set(draft?.excludedSourceIds || []);
  if (draft?.date === dateState.selectedDate && draft.routes.some(route =>
    route.stops.some(stop => stop.sourceId.startsWith("manual:") && !excluded.has(stop.sourceId))
  )) return null;

  if (dateState.selectedDate === dateState.tomorrow) {
    return tomorrowPrognoseGate(dateState) ||
      "Voor deze datum is nog geen prognose ingeladen. Probeer het straks opnieuw.";
  }

  return "Voor deze toekomstige datum is nog geen prognose ingeladen. De planning verschijnt zodra de bonnen binnen zijn.";
}

function WaitingPlanBackdrop() {
  return <div aria-hidden="true" className="pointer-events-none select-none space-y-3 opacity-30 blur-[1px]">
    <div className="flex flex-wrap items-center justify-between gap-3 border border-[#e8e4de] bg-[#faf8f5] p-3">
      <div className="space-y-2"><div className="h-3 w-28 rounded bg-[#8d968b]" /><div className="h-5 w-44 rounded bg-[#8d968b]" /></div>
      <div className="flex gap-2"><div className="h-9 w-20 rounded bg-white" /><div className="h-9 w-20 rounded bg-white" /><div className="h-9 w-20 rounded bg-white" /></div>
    </div>
    <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">{Array.from({ length: 5 }, (_, index) => <div key={index} className="h-20 border border-[#e8e4de] bg-white p-3"><div className="h-2 w-16 rounded bg-[#b5c2b3]" /><div className="mt-4 h-5 w-24 max-w-full rounded bg-[#8d968b]" /></div>)}</div>
    <div className="grid gap-3 lg:grid-cols-2">{[0, 1].map((column) => <div key={column} className="min-h-72 border border-[#e8e4de] bg-white p-4"><div className="h-5 w-36 rounded bg-[#8d968b]" />{[0, 1, 2, 3].map((row) => <div key={row} className="mt-4 flex items-center gap-3 border-b border-[#e8e4de] pb-3"><div className="h-8 w-8 rounded-full bg-[#b5c2b3]" /><div className="h-3 flex-1 rounded bg-[#d5ded3]" /><div className="h-3 w-12 rounded bg-[#d5ded3]" /></div>)}</div>)}</div>
  </div>;
}

function planTitleForDate(dateState: DateState) {
  if (dateState.selectedDate === dateState.today) return "Vandaag";
  if (dateState.selectedDate === dateState.tomorrow) {
    return nextLogisticsDateLabel(dateState);
  }

  return formatDateLabel(dateState.selectedDate);
}

function dayOfWeekForDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return 1;

  return new Date(year, month - 1, day).getDay();
}

function isoWeekNumber(date: Date) {
  const target = new Date(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())
  );
  const dayNumber = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNumber);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));

  return Math.ceil(((target.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

function formatReceiptDateLabel(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;

  const date = new Date(year, month - 1, day);
  const dateLabel = new Intl.DateTimeFormat("nl-NL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);

  return `Week ${isoWeekNumber(date)} ${dateLabel}`;
}

function formatCurrency(value: number) {
  return `EUR ${Math.round(value).toLocaleString("nl-NL")}`;
}

function formatCompactCurrency(value: number) {
  return `€ ${Math.round(value).toLocaleString("nl-NL")}`;
}

function formatCompactNumber(value: number) {
  return Math.round(value).toLocaleString("nl-NL");
}

function formatReceiptMoney(value: number) {
  return `€ ${value.toLocaleString("nl-NL", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateTimeLabel(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return value;

  return new Intl.DateTimeFormat("nl-NL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function getUploadTime() {
  return new Intl.DateTimeFormat("nl-NL", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}

function tomorrowStatus(hour: number, minute: number): BatchStatus {
  if (
    minuteOfDay(hour, minute) >= DEFINITIVE_BATCH_START_MINUTE_OF_DAY
  ) {
    return "definitief";
  }

  return "prognose";
}

function defaultManualUploadStatus(
  dateState: DateState,
  importedBatch: LogisticsBatch | null
): ManualUploadStatus {
  if (
    importedBatch?.status === "prognose" ||
    importedBatch?.status === "definitief"
  ) {
    return importedBatch.status;
  }

  if (dateState.selectedDate === dateState.tomorrow) {
    if (!isNextLogisticsDateCalendarTomorrow(dateState)) return "prognose";

    return tomorrowStatus(dateState.hour, dateState.minute) === "definitief"
      ? "definitief"
      : "prognose";
  }

  return dateState.selectedDate > dateState.today ? "prognose" : "definitief";
}

function receiptOverrideId(date: string, receipt: ReceiptSummary) {
  return `${date}:${receipt.receiptNumber || receipt.id}`;
}

function emptyReceiptOverrideDraft(): ReceiptOverrideDraft {
  return {
    time: "",
    fulfillment: "",
    deliveryAddress: "",
    alternativeAddress: "",
    pickupLocation: "",
    routeNote: "",
  };
}

function draftForReceiptOverride(
  override: ReceiptOverrideSummary | null | undefined
): ReceiptOverrideDraft {
  if (!override) return emptyReceiptOverrideDraft();

  return {
    time: override.time,
    fulfillment: override.fulfillment,
    deliveryAddress: override.deliveryAddress,
    alternativeAddress: override.alternativeAddress,
    pickupLocation: override.pickupLocation,
    routeNote: override.routeNote,
  };
}

function overrideHasValue(override: ReceiptOverrideDraft) {
  return Boolean(
    override.time ||
      override.fulfillment ||
      override.deliveryAddress ||
      override.alternativeAddress ||
      override.pickupLocation ||
      override.routeNote
  );
}

function applyReceiptOverrides(
  receipts: ReceiptSummary[],
  overrides: ReceiptOverrideSummary[],
  date: string
): ReceiptSummary[] {
  const byId = new Map(overrides.map((override) => [override.id, override]));

  return receipts.flatMap((receipt) => {
    const override = byId.get(receiptOverrideId(date, receipt));
    if (!override) return [receipt];
    if (override.removed) return [];

    const nextTags = receipt.tags.includes("aangepast")
      ? receipt.tags
      : [...receipt.tags, "aangepast"];
    const nextInternalNote = override.routeNote
      ? `Regie: ${override.routeNote}`
      : receipt.internalNote;

    return [
      {
        ...receipt,
        time: override.time || receipt.time,
        fulfillment: override.fulfillment || receipt.fulfillment,
        deliveryWarning: override.fulfillment ? undefined : receipt.deliveryWarning,
        deliveryAddress: override.deliveryAddress || receipt.deliveryAddress,
        alternativeAddress:
          override.alternativeAddress || receipt.alternativeAddress,
        pickupLocation: override.pickupLocation || receipt.pickupLocation,
        tags: nextTags,
        note: override.routeNote || receipt.note,
        customerNote: receipt.customerNote,
        internalNote: nextInternalNote,
      },
    ];
  });
}

function applyLegacyProCollegeFullDeletion(
  receipts: ReceiptSummary[],
  date: string,
  excludedSourceIds: string[]
) {
  if (date !== legacyProCollegeFullDeleteDate) return receipts;

  const excludedReceiptIds = new Set(
    excludedSourceIds
      .filter((sourceId) => sourceId.startsWith("receipt:"))
      .map((sourceId) => sourceId.slice("receipt:".length))
  );
  if (excludedReceiptIds.size === 0) return receipts;

  return receipts.filter(
    (receipt) =>
      !(
        excludedReceiptIds.has(receipt.id) &&
        normalizeMatchText(receipt.customer).includes("pro college")
      )
  );
}

function fixedCustomerNumbersForReceipt(receipt: ReceiptSummary) {
  const values = [
    receipt.receiptNumber,
    /^\d{2,}$/.test(receipt.id) ? receipt.id : "",
  ]
    .flatMap((value) => String(value || "").match(/\d{2,}/g) || [])
    .map((value) => value.trim())
    .filter(Boolean);

  return Array.from(new Set(values));
}

function fieldLooksMissing(value: string | undefined) {
  const clean = String(value || "").trim();

  return (
    !clean ||
    /^adres controleren$/i.test(clean) ||
    /^alternatief adres/i.test(clean)
  );
}

function fixedCustomerMatchesByText(
  receipt: ReceiptSummary,
  fixedCustomer: FixedCustomerSummary
) {
  if (isMaartenskliniekCustomer(fixedCustomer.customerName, fixedCustomer.customerNumbers)) {
    return isMaartenskliniekCustomer(receipt.customer, fixedCustomerNumbersForReceipt(receipt));
  }
  const receiptCustomer = normalizeMatchText(receipt.customer);
  const receiptAddress = normalizeMatchText(
    [receipt.address, receipt.deliveryAddress, receipt.alternativeAddress || ""].join(
      " "
    )
  );
  const fixedName = normalizeMatchText(fixedCustomer.customerName);
  const fixedAddress = normalizeMatchText(fixedCustomer.address);
  if (receiptCustomer.length < 3 || fixedName.length < 5) return false;
  // A town shared with a different customer (e.g. Koffiehuis Gennep)
  // cannot determine the delivery window for an Albert Heijn branch.
  const ahName = (name: string) => name.replace(/^albert\s*heijn\b/, "ah");
  if (/^ah (gennep|malden)$/.test(ahName(receiptCustomer))) return ahName(receiptCustomer) === ahName(fixedName);

  const nameWords = significantWords(fixedCustomer.customerName);
  const addressWords = significantWords(fixedCustomer.address);
  const nameMatch =
    receiptCustomer.includes(fixedName) ||
    fixedName.includes(receiptCustomer) ||
    nameWords.some((word) => hasNormalizedWord(receiptCustomer, word));
  const addressMatch =
    !fixedAddress ||
    receiptAddress.includes(fixedAddress) ||
    addressWords.some((word) => hasNormalizedWord(receiptAddress, word));

  return Boolean(nameMatch && addressMatch);
}

function fixedCustomerForReceipt(
  receipt: ReceiptSummary,
  fixedCustomers: FixedCustomerSummary[]
) {
  if (!fixedCustomers.length) return null;

  const receiptNumbers = new Set(fixedCustomerNumbersForReceipt(receipt));
  const numberMatch = fixedCustomers.find((fixedCustomer) =>
    fixedCustomer.customerNumbers.some((number) => receiptNumbers.has(number))
  );
  if (numberMatch) return numberMatch;

  return (
    fixedCustomers.find((fixedCustomer) =>
      fixedCustomerMatchesByText(receipt, fixedCustomer)
    ) || null
  );
}

function appendRouteNote(base: string, addition: string) {
  const cleanBase = String(base || "").trim();
  const cleanAddition = addition.replace(/\s+/g, " ").trim();
  if (!cleanAddition) return cleanBase;
  if (!cleanBase) return cleanAddition;
  if (/^geen aparte/i.test(cleanBase)) return cleanAddition;

  const normalizedBase = normalizeMatchText(cleanBase);
  const normalizedAddition = normalizeMatchText(cleanAddition);
  if (
    normalizedAddition &&
    normalizedBase.includes(normalizedAddition.slice(0, 80))
  ) {
    return cleanBase;
  }

  return `${cleanBase} · ${cleanAddition}`;
}

function applyFixedCustomerDefaults(
  receipts: ReceiptSummary[],
  fixedCustomers: FixedCustomerSummary[]
): ReceiptSummary[] {
  return receipts.map((source) => {
    const clinicDelivery = isMaartenskliniekCustomer(source.customer, fixedCustomerNumbersForReceipt(source)) &&
      receiptFulfillment(source) !== "afhalen";
    const receipt = clinicDelivery
      ? { ...source, deliveryAddress: maartenskliniekLocation.label, alternativeAddress: undefined }
      : source;
    const fixedCustomer = fixedCustomerForReceipt(receipt, fixedCustomers);
    if (!fixedCustomer) return receipt;

    const bonTime = receiptBonOperationalTime(receipt);
    const hasBonTime = Boolean(bonTime);
    const fixedDeliveryNote =
      !hasBonTime && fixedCustomer.deliveryWindow
        ? `Richttijd klant ${fixedCustomer.deliveryWindow}`
        : "";
    const fixedRouteNote = fixedCustomer.routeNote
      ? `Vaste route: ${fixedCustomer.routeNote}`
      : "";
    const fixedNotes = [fixedDeliveryNote, fixedRouteNote].filter(Boolean);
    const tags = receipt.tags.includes("vaste klant")
      ? receipt.tags
      : [...receipt.tags, "vaste klant"];

    return {
      ...receipt,
      time:
        hasBonTime || !fixedCustomer.deliveryWindow
          ? bonTime || receipt.time
          : `Richttijd ${fixedCustomer.deliveryWindow}`,
      address: fieldLooksMissing(receipt.address)
        ? fixedCustomer.address || receipt.address
        : receipt.address,
      deliveryAddress: fieldLooksMissing(receipt.deliveryAddress)
        ? fixedCustomer.address || receipt.deliveryAddress
        : receipt.deliveryAddress,
      tags,
      internalNote: fixedNotes.reduce(
        (note, fixedNote) => appendRouteNote(note, fixedNote),
        receipt.internalNote
      ),
    };
  });
}

function buildDayPlan(
  dateState: DateState,
  fileSnapshot: FileSnapshot | null,
  importedBatch: LogisticsBatch | null
): DayPlan {
  const { selectedDate, today, tomorrow, hour, minute } = dateState;
  const isToday = selectedDate === today;
  const isTomorrow = selectedDate === tomorrow;
  const shouldUseTomorrowStatus =
    isTomorrow && isNextLogisticsDateCalendarTomorrow(dateState);
  const status = fileSnapshot
    ? fileSnapshot.status
    : importedBatch
      ? importedBatch.status
      : isToday
        ? "definitief"
        : isTomorrow
          ? shouldUseTomorrowStatus
            ? tomorrowStatus(hour, minute)
            : "prognose"
          : "historie";

  const isFuture = selectedDate > today;
  const importedIceTubs = importedBatch
    ? calculateIceTubTotal(importedBatch.receipts)
    : null;
  const iceTubs = importedIceTubs !== null
    ? importedIceTubs
    : 0;
  const orderValue = importedBatch
    ? importedBatch.orderValue
    : 0;
  const orderPressure = importedBatch
    ? importedBatch.orderPressure
    : orderValue >= 3500
      ? "hoog"
      : orderValue >= 2000
        ? "middel"
        : "laag";

  return {
    date: selectedDate,
    title: planTitleForDate(dateState),
    status,
    sourceLabel: sourceLabelFor(status),
    batchLabel:
      status === "prognose" && dayOfWeekForDate(selectedDate) === 1
        ? "Prognose zaterdag 07:00"
        : batchLabelFor(status),
    orderCount: importedBatch ? importedBatch.orderCount : 0,
    orderValue,
    orderPressure,
    iceTubs,
    tempexBoxes: Math.ceil(iceTubs / 3),
    criticalWindows: importedBatch ? importedBatch.criticalWindows : 0,
    criticalDetail: importedBatch
      ? importedBatch.status === "prognose"
        ? "voorbereiden"
        : "uit batch"
      : isTomorrow
        ? "voorbereiden"
        : "voor 10:00",
    isFuture,
  };
}

function dayPlanWithReceiptTotals(
  plan: DayPlan,
  receipts: ReceiptSummary[],
  businessOrders: BusinessValueExclusion[] = []
): DayPlan {
  const orderValue = receipts
    .filter(
      (receipt) =>
        !receipt.tags.includes("intern") && !receipt.tags.includes("ijs")
    )
    .reduce((total, receipt) => total + (receipt.value || 0), 0);
  const bonValue = receipts
    .filter(receipt => !receipt.tags.includes("intern") && !receipt.tags.includes("ijs")
      && !isBusinessReceiptForValue(receipt, businessOrders))
    .reduce((total, receipt) => total + (receipt.value || 0), 0);
  const orderCount = receipts.length;
  const iceTubs = calculateIceTubTotal(receipts);
  const orderPressure =
    orderValue >= 3500 || orderCount >= 35
      ? "hoog"
      : orderValue >= 2000 || orderCount >= 18
        ? "middel"
        : "laag";

  return {
    ...plan,
    orderCount,
    orderValue,
    bonValue,
    orderPressure,
    iceTubs,
    tempexBoxes: Math.ceil(iceTubs / 3),
    criticalWindows: receipts.filter(isCriticalReceipt).length,
    earlyOrderCount: receipts.filter(isEarlyPackingReceipt).length,
  };
}

function sourceLabelFor(status: BatchStatus) {
  if (status === "prognose") return "prognose ingelezen";
  if (status === "definitief") return "bonnen ingelezen";
  if (status === "handmatig") return "handmatig geladen";
  if (status === "historie") return "dagarchief";
  return "wacht op 10:00";
}

function batchLabelFor(status: BatchStatus) {
  if (status === "prognose") return "Prognose";
  if (status === "definitief") return "Definitief 20:00";
  if (status === "handmatig") return "Upload";
  if (status === "historie") return "Archief";
  return "Nog niet";
}

function batchWarningFor(loadState: BatchLoadState, status: BatchStatus | undefined, definitiveExpected: boolean, importError: string) {
  if (importError) return importError;
  if (loadState === "error") return "Bonnen ophalen is niet gelukt.";
  if (loadState !== "ready") return "";
  if (definitiveExpected && status !== "definitief") return "Definitieve bonnen ontbreken.";
  return !status || status === "wacht" ? "Nog geen bonnen ingeladen." : "";
}

function buildStats(
  plan: DayPlan,
  productionTotals: BakeryProductionTotals,
  showIceTotals: boolean
): DayStat[] {
  const weekday = dayOfWeekForDate(plan.date);
  const showPressureSignals = weekday >= 1 && weekday <= 5;

  return [
    {
      kind: "value",
      label: "Bonwaarde",
      value: formatCompactCurrency(plan.bonValue ?? plan.orderValue),
      alert: showPressureSignals && (plan.bonValue ?? plan.orderValue) >= 2500,
    },
    {
      kind: "receipts",
      label: "Pakbonnen",
      value: String(plan.orderCount),
      earlyCount: plan.earlyOrderCount || 0,
      alert: showPressureSignals && plan.orderCount > 35,
    },
    ...(showIceTotals ? [{ kind: "ice" as const, label: "IJs/tempex", value: `${plan.iceTubs} / ${plan.tempexBoxes}` }] : []),
    {
      kind: "pastry",
      label: "Gesorteerd gebak",
      value: formatCompactNumber(productionTotals.assortedPastry),
      alert: showPressureSignals && productionTotals.assortedPastry > 100,
    },
    {
      kind: "petitFours",
      label: "Petit fours",
      value: formatCompactNumber(productionTotals.petitFours),
      alert: showPressureSignals && productionTotals.petitFours > 100,
    },
    {
      kind: "cake",
      label: "Feesttaarten",
      value: formatCompactNumber(productionTotals.marzipanAndCreamCakes),
      alert: showPressureSignals && productionTotals.marzipanAndCreamCakes > 5,
    },
  ];
}

function DayTotalIcon({ kind }: { kind: DayStat["kind"] }) {
  if (kind === "value") return null; // The formatted amount already includes €.
  if (kind === "ice") return <ProductionIcon name="icecream" size={20} />;
  if (kind === "pastry" || kind === "cake") return <ProductionIcon name={kind} size={20} />;
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      {kind === "receipts" ? (
        <path d="M5 3l2 1.5L9.5 3 12 4.5 14.5 3 17 4.5 19 3v18l-2-1.5-2.5 1.5-2.5-1.5L9.5 21 7 19.5 5 21V3Zm3.5 5.5h7m-7 4h7m-7 4h4" />
      ) : (
        <><path d="m3 9 9-4 9 4-9 4-9-4Zm0 0v8l9 4 9-4V9m-9 4v8M3 13l9 4 9-4" /><circle cx="12" cy="5" r="2" fill="currentColor" /></>
      )}
    </svg>
  );
}

function receiptFulfillment(receipt: ReceiptSummary): LogisticsFulfillment {
  if (receipt.fulfillment) return receipt.fulfillment;
  if (receipt.tags.includes("afhalen") || /wordt gehaald|afhalen/i.test(receipt.internalNote)) {
    return "afhalen";
  }
  if (receipt.tags.includes("bezorgen") || /bezorgen|bezorging/i.test(receipt.internalNote)) {
    return "bezorgen";
  }

  return "onbekend";
}

function pickupLocationFor(receipt: ReceiptSummary) {
  if (receipt.pickupLocation) return receipt.pickupLocation;

  const haystack = [
    receipt.deliveryAddress,
    receipt.alternativeAddress || "",
    receipt.customerNote,
    receipt.internalNote,
    receipt.tags.join(" "),
  ]
    .join(" ")
    .toLowerCase();

  if (haystack.includes("heyendaalseweg")) return "Heyendaalseweg";
  if (haystack.includes("daalseweg")) return "Daalseweg";
  if (haystack.includes("ziekerstraat")) return "Ziekerstraat";
  if (haystack.includes("lent")) return "Lent";

  return "";
}

function receiptMatchesFilter(receipt: ReceiptSummary, filter: OrdersFilter) {
  if (filter === "all") return true;

  const fulfillment = receiptFulfillment(receipt);
  if (filter === "delivery") return fulfillment === "bezorgen";

  const option = ordersFilters.find((item) => item.id === filter);
  return fulfillment === "afhalen" && pickupLocationFor(receipt) === option?.location;
}

function receiptFilterCount(receipts: ReceiptSummary[], filter: OrdersFilter) {
  return receipts.filter((receipt) => receiptMatchesFilter(receipt, filter)).length;
}

function receiptTargetLine(receipt: ReceiptSummary) {
  const fulfillment = receiptFulfillment(receipt);
  if (fulfillment === "afhalen") {
    return pickupLocationFor(receipt) || receipt.deliveryAddress || "Afhaalplek controleren";
  }

  return receipt.alternativeAddress || receipt.deliveryAddress || receipt.address;
}

function pickupAbbreviationForKey(key: string) {
  if (key === "heyendaalseweg") return "H";
  if (key === "daalseweg") return "D";
  if (key === "ziekerstraat") return "Z";
  if (key === "lent") return "L";

  return "";
}

function receiptToneFor(receipt: ReceiptSummary): ReceiptTone {
  if (receiptFulfillment(receipt) === "bezorgen") return "delivery";

  const shopKey = shopKeyForText(pickupLocationFor(receipt)) || shopKeyForReceipt(receipt);
  if (
    shopKey === "heyendaalseweg" ||
    shopKey === "daalseweg" ||
    shopKey === "ziekerstraat" ||
    shopKey === "lent"
  ) {
    return shopKey;
  }

  return "neutral";
}

function receiptToneBadgeClasses(tone: ReceiptTone) {
  if (tone === "lent") return "border-[#8fbc8c] bg-[#eef8ed] text-[#285631]";
  if (tone === "heyendaalseweg") {
    return "border-[#e5cf68] bg-[#fff7cf] text-[#685711]";
  }
  if (tone === "ziekerstraat") {
    return "border-[#eeaaa3] bg-[#fff0ef] text-[#82352f]";
  }
  if (tone === "daalseweg") {
    return "border-[#8dbde9] bg-[#eef7ff] text-[#1b517c]";
  }
  if (tone === "delivery") {
    return "border-[#c8c3bb] bg-[#f2f1ee] text-[#4f4a44]";
  }

  return "border-[#1a1815] bg-[#1a1815] text-white";
}

function receiptAccentClasses(tone: ReceiptTone) {
  if (tone === "lent") return "border-l-[#8fbc8c] bg-[#fbfffb]";
  if (tone === "heyendaalseweg") return "border-l-[#e5cf68] bg-[#fffdf5]";
  if (tone === "ziekerstraat") return "border-l-[#eeaaa3] bg-[#fffafa]";
  if (tone === "daalseweg") return "border-l-[#8dbde9] bg-[#fbfdff]";
  if (tone === "delivery") return "border-l-[#c8c3bb] bg-[#fbfaf8]";

  return "border-l-[#1a1815]";
}

function receiptLocationBadge(receipt: ReceiptSummary) {
  if (receiptFulfillment(receipt) === "bezorgen") return "BEZ";

  const shopKey = shopKeyForText(pickupLocationFor(receipt)) || shopKeyForReceipt(receipt);
  return pickupAbbreviationForKey(shopKey) || "CHK";
}

function receiptBusForRoutes(
  receipt: ReceiptSummary,
  routeRounds: RouteRound[],
  date: string
): PlannedBusId | "" {
  if (
    isSpecialSchoolSourceReceipt(receipt) ||
    isSpecialProCollegeSourceReceipt(receipt)
  ) {
    return "";
  }

  const sourceIds = new Set([
    `receipt:${receipt.id}`,
    `ice:${receipt.id}`,
  ]);
  const assignedRoute = routeRounds.find((route) =>
    route.stops.some((stop) => sourceIds.has(stop.sourceId))
  );
  const assignedBus = assignedRoute
    ? plannedBusId(assignedRoute.vehicle)
    : "";
  if (assignedBus) return assignedBus;

  const shopKey = shopKeyForReceipt(receipt);
  if (date === "2026-12-31") {
    // On the four-vehicle day the usual shop-to-bus defaults do not apply.
    const shopRoute = shopKey && routeRounds.find(route =>
      route.stops.some(stop => stop.sourceId === `shop:${shopKey}`)
    );
    return shopRoute ? plannedBusId(shopRoute.vehicle) : "";
  }
  if (shopKey) return busForShopKey(shopKey);

  return busIdFromVehicleName(receipt.route || "") || preferredBusForReceipt(receipt);
}

function timeLooksLikePhotoTimestamp(receipt: ReceiptSummary, time: string) {
  if (!/^\d{1,2}:\d{2}$/.test(time)) return false;

  const dotted = time.replace(":", ".");
  const haystack = [
    receipt.id,
    receipt.receiptNumber,
    receipt.customer,
    receipt.note,
    receipt.customerNote,
    receipt.internalNote,
    receipt.lines
      .map((line) => `${line.description} ${line.note || ""}`)
      .join(" "),
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return /\.(?:jpe?g|png|webp)\b/i.test(haystack) && haystack.includes(dotted);
}

function hasValidClockTimes(value: string) {
  const matches = [...value.matchAll(/\b(\d{1,2}):(\d{2})\b/g)];
  if (!matches.length) return false;

  return matches.every((match) => {
    const hour = Number(match[1]);
    const minute = Number(match[2]);

    return (
      Number.isInteger(hour) &&
      Number.isInteger(minute) &&
      hour >= 0 &&
      hour <= 23 &&
      minute >= 0 &&
      minute <= 59
    );
  });
}

function normalizeReceiptClockTime(value: string) {
  const match = value.trim().match(/^(\d{1,2})[:.](\d{2})$/);
  if (!match) return "";

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return "";
  }

  return `${String(hour).padStart(2, "0")}:${match[2]}`;
}

function extractOperationalTimeFromFreeText(value: string) {
  const text = value.replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return "";

  const range = text.match(
    /\b(?:tussen|van)\s+(\d{1,2}[:.]\d{2})\s*(?:uur)?\s*(?:en|tot|-)\s*(\d{1,2}[:.]\d{2})\s*(?:uur)?\b/i
  );
  if (range) {
    const start = normalizeReceiptClockTime(range[1]);
    const end = normalizeReceiptClockTime(range[2]);

    return start && end ? `${start}-${end}` : "";
  }

  const earliest = text.match(/\b(?:vanaf|niet\s+v[oó]or)\s+(\d{1,2}[:.]\d{2})\s*(?:uur)?\b/i);
  if (earliest) {
    const time = normalizeReceiptClockTime(earliest[1]);
    return time ? `vanaf ${time}` : "";
  }

  const preferred = text.match(
    /\b(?:graag\s+)?(?:v[oó]or|uiterlijk|om|vanaf|bezorgen|bezorging|leveren|levering|tijd|bezorgtijd)\b[^.?!;\n]{0,80}?(\d{1,2}[:.]\d{2})\s*(?:uur)?\b/i
  );
  if (preferred) return normalizeReceiptClockTime(preferred[1]);

  const deliveryAfterTime = text.match(
    /\b(\d{1,2}[:.]\d{2})\s*(?:uur)?\s+(?:bezorgen|leveren|brengen|klaar)\b/i
  );
  if (deliveryAfterTime) return normalizeReceiptClockTime(deliveryAfterTime[1]);

  return "";
}

function receiptOperationalTime(receipt: ReceiptSummary) {
  const time = receipt.time.trim();
  if (!time || /^geen tijd$/i.test(time)) return "";
  if (timeLooksLikePhotoTimestamp(receipt, time)) return "";
  if (!hasValidClockTimes(time)) return "";

  return time;
}

function receiptNoteOperationalTime(receipt: ReceiptSummary) {
  const source = [
    receipt.customerNote,
    receipt.note,
    receipt.lines.map((line) => line.note || "").join(" "),
  ]
    .filter(Boolean)
    .join(" ");

  if (!/\b(?:graag|bezorg|lever|v[oó]or|om|vanaf|tijd|uur)\b/i.test(source)) {
    return "";
  }

  const time = extractOperationalTimeFromFreeText(source);
  if (!time || timeLooksLikePhotoTimestamp(receipt, time)) return "";

  return time;
}

function receiptBonOperationalTime(receipt: ReceiptSummary) {
  // A customer-profile guideline is not an appointment on the order itself.
  const time = receiptOperationalTime(receipt);
  return receiptNoteOperationalTime(receipt) || (/^richttijd\b/i.test(time) ? "" : time);
}

function receiptListTimeLabel(receipt: ReceiptSummary) {
  const time = receiptBonOperationalTime(receipt) || receiptOperationalTime(receipt);
  if (!time) return "";
  if (/^richttijd\b/i.test(time)) return time;

  const matches = [...time.matchAll(/\b(\d{1,2}):(\d{2})\b/g)];
  if (matches.length >= 2) {
    const first = matches[0];
    const last = matches.at(-1);

    return last
      ? `${first[1].padStart(2, "0")}:${first[2]}-${last[1].padStart(2, "0")}:${last[2]}`
      : time;
  }

  return time;
}

function normalizeMatchText(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function significantWords(value: string) {
  return normalizeMatchText(value)
    .split(" ")
    .filter(
      (word) =>
        word.length >= 4 &&
        !/^\d+$/.test(word) &&
        !["strik", "patisserie"].includes(word)
    );
}

function hasNormalizedWord(text: string, word: string) {
  const escapedWord = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  return new RegExp(`(?:^| )${escapedWord}(?: |$)`).test(text);
}

function imageProductWords(image: WebshopImageSummary) {
  const genericWords = new Set([
    "afbeelding",
    "bestand",
    "bestelling",
    "foto",
    "image",
    "photo",
    "plaatje",
    "png",
    "jpeg",
    "jpg",
    "webp",
    "whatsapp",
    "webshop",
  ]);
  const words = [
    ...significantWords(image.fileName.replace(/\.[^.]+$/, "")),
    ...significantWords(image.productSummary || ""),
    ...significantWords(image.subject),
  ];

  return Array.from(new Set(words.filter((word) => !genericWords.has(word))));
}

function receiptPhotoMatchText(receipt: ReceiptSummary) {
  return normalizeMatchText(
    [
      receipt.id,
      receipt.receiptNumber,
      receipt.customer,
      receipt.note,
      receipt.customerNote,
      receipt.internalNote,
      receipt.lines
        .map((line) => `${line.description} ${line.note || ""}`)
        .join(" "),
    ]
      .filter(Boolean)
      .join(" ")
  );
}

function receiptProductMatchText(receipt: ReceiptSummary) {
  return normalizeMatchText(
    receipt.lines
      .map((line) => `${line.quantity} ${line.description} ${line.note || ""}`)
      .join(" ")
  );
}

function imageFileBaseMatchText(image: WebshopImageSummary) {
  return normalizeMatchText(image.fileName.replace(/\.[^.]+$/, ""));
}

function isStoreReceiptCustomer(receipt: ReceiptSummary) {
  return ["daalseweg", "heyendaalseweg", "lent", "ziekerstraat"].includes(
    normalizeMatchText(receipt.customer)
  );
}

function customerMatchesReceipt(
  image: WebshopImageSummary,
  receipt: ReceiptSummary,
  haystack: string
) {
  if (isStoreReceiptCustomer(receipt)) return false;

  const imageCustomerName =
    image.customerName || image.matchedReceiptCustomer || "";
  const imageName = normalizeMatchText(imageCustomerName);
  const receiptName = normalizeMatchText(receipt.customer);
  const imageLastName = normalizeMatchText(
    customerLastNameFor(imageCustomerName)
  );
  const receiptLastName = normalizeMatchText(customerLastNameFor(receipt.customer));

  if (!imageName || !receiptName) return false;

  if (imageLastName.length >= 4 && hasNormalizedWord(haystack, imageLastName)) {
    return true;
  }

  if (
    receiptLastName.length >= 4 &&
    hasNormalizedWord(imageName, receiptLastName)
  ) {
    return true;
  }

  const imageNameWords = significantWords(imageCustomerName);
  return (
    imageNameWords.length > 0 &&
    imageNameWords.every((word) => hasNormalizedWord(receiptName, word))
  );
}

function isBeterVoorLogoImage(image: WebshopImageSummary) {
  const text = normalizeMatchText(
    [image.fileName, image.productSummary || "", image.subject]
      .filter(Boolean)
      .join(" ")
  );

  return (
    text.includes("beter voor logo") ||
    (hasNormalizedWord(text, "beter") &&
      hasNormalizedWord(text, "voor") &&
      hasNormalizedWord(text, "logo"))
  );
}

function isArendBeterVoorPetitFourReceipt(receipt: ReceiptSummary) {
  if (!isGasterijDeArendReceipt(receipt)) return false;

  return receipt.lines.some(
    (line) =>
      isPetitFourLine(line) &&
      isPhotoSignalLine(line) &&
      Math.round(numericQuantity(line.quantity)) === 100
  );
}

function imageMatchesReceipt(
  image: WebshopImageSummary,
  receipt: ReceiptSummary
) {
  if (image.matchedReceiptId || image.matchedReceiptNumber) {
    const directMatch = Boolean(
      (image.matchedReceiptId && image.matchedReceiptId === receipt.id) ||
        (image.matchedReceiptNumber &&
          image.matchedReceiptNumber === receipt.receiptNumber)
    );
    if (directMatch) return true;

    // Een handmatig gekoppelde foto kan nog het bon-ID uit de prognose hebben,
    // terwijl de definitieve import voor dezelfde klant een nieuw ID gebruikt.
    // Laat zo'n foto daarom ook nog op klantnaam en product proberen te koppelen.
    if (!isManualUploadedWebshopImage(image)) return false;
  }

  if (
    image.deliveryDate === "2026-10-06" &&
    isBeterVoorLogoImage(image) &&
    isArendBeterVoorPetitFourReceipt(receipt)
  ) {
    return true;
  }

  const haystack = receiptPhotoMatchText(receipt);
  const orderNumber = normalizeMatchText(image.orderNumber);
  if (orderNumber && hasNormalizedWord(haystack, orderNumber)) {
    return true;
  }

  const fileBase = imageFileBaseMatchText(image);
  // Bake-it sometimes puts a filename's leading date in the quantity column.
  const fileName = normalizeMatchText(image.fileName);
  if (fileBase.length >= 10 && (haystack.includes(fileBase) || receipt.lines.some(
    line => normalizeMatchText(`${line.quantity} ${line.description}`) === fileName
  ))) {
    return true;
  }

  const hasCustomerMatch = customerMatchesReceipt(image, receipt, haystack);
  if (!hasCustomerMatch) return false;

  const receiptProductText = receiptProductMatchText(receipt);
  const productWords = imageProductWords(image);
  const productOverlap = productWords.filter((word) =>
    hasNormalizedWord(receiptProductText, word)
  ).length;

  return (
    productWords.length === 0 ||
    productOverlap > 0 ||
    image.confidence === "hoog"
  );
}

function webshopImageDuplicateKey(image: WebshopImageSummary) {
  return webshopPhotoDuplicateKey(image);
}

function uniqueWebshopImages(images: WebshopImageSummary[]) {
  const seen = new Set<string>();

  return images.filter((image) => {
    const key = webshopImageDuplicateKey(image) || image.id;
    if (seen.has(key)) return false;

    seen.add(key);
    return true;
  });
}

function imageMatchesForReceipt(
  receipt: ReceiptSummary,
  webshopImages: WebshopImageSummary[]
) {
  return uniqueWebshopImages(
    webshopImages.filter((image) => imageMatchesReceipt(image, receipt))
  );
}

function imageHasReceiptMatch(
  image: WebshopImageSummary,
  receipts: ReceiptSummary[]
) {
  return receipts.some((receipt) => imageMatchesReceipt(image, receipt));
}

function receiptSearchText(receipt: ReceiptSummary) {
  return [
    receipt.customer,
    receipt.address,
    receipt.deliveryAddress,
    receipt.alternativeAddress || "",
    receipt.customerNote,
    receipt.internalNote,
    receipt.note,
    receipt.tags.join(" "),
    receipt.lines.map((line) => `${line.quantity} ${line.description}`).join(" "),
  ]
    .join(" ")
    .toLowerCase();
}

function receiptRouteIdentityText(receipt: ReceiptSummary) {
  return normalizeMatchText(
    [
      receipt.customer,
      receipt.address,
      receipt.deliveryAddress,
      receipt.alternativeAddress || "",
      receipt.pickupLocation || "",
    ].join(" ")
  );
}

function numericQuantity(value: string) {
  if (isArticleSubcodeQuantity(value)) return 0;

  const parsed = Number.parseFloat(value.replace(",", ".").replace(/[^\d.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : 0;
}

function isArticleSubcodeQuantity(value: string) {
  return /^(?:\d{3,9}|[A-Z]{1,4}\d{3,9})[.,][A-Z0-9]{1,8}$/i.test(
    value.trim()
  );
}

function shouldDropReceiptLine(line: ReceiptLine) {
  return isArticleSubcodeQuantity(line.quantity);
}

function deliveryCostDescriptionFrom(value: string) {
  const description = cleanReceiptLineDescription(value);
  const match = description.match(/\bbezorgkosten\b.*$/i);
  if (!match) return "";

  return match[0]
    .replace(/^bezorgkosten\b/i, "Bezorgkosten")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeKnownReceiptLine(line: ReceiptLine): ReceiptLine {
  const deliveryCostDescription = deliveryCostDescriptionFrom(line.description);
  if (!deliveryCostDescription) return line;

  return {
    ...line,
    articleNumber: line.articleNumber || "990010",
    description: deliveryCostDescription,
  };
}

function normalizedLineDescription(value: string) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function hasArendMarzipanLogoSignal(value: string) {
  return /\blogo\s+op\s+marsepein\b/i.test(value.trim());
}

function isStandaloneMarzipanLogoProduct(value: string) {
  return hasArendMarzipanLogoSignal(value);
}

function isProductOptionLine(line: ReceiptLine) {
  const description = normalizedLineDescription(line.description);
  if (isStandaloneMarzipanLogoProduct(description)) return false;

  return /^(?:ja,\s*)?(?:kleur\b|foto\s*\/\s*logo\b|foto\b|logo\b|geschreven\s+tekst\b|tekst\s+op\s+(?:taart|gebak|cake|product)\b|tekst\b|vulling\b|voorsnijden\b)/.test(description);
}

function productOptionKind(value: string) {
  const description = normalizedLineDescription(value);

  if (/^kleur\b/.test(description)) return "kleur";
  if (/^(?:foto\s*\/\s*logo|foto|logo)\b/.test(description)) return "foto";
  if (
    /^(?:geschreven\s+tekst|tekst\s+op\s+(?:taart|gebak|cake|product)|tekst)\b/.test(
      description
    )
  ) {
    return "tekst";
  }
  if (/^vulling\b/.test(description)) return "vulling";
  if (/^voorsnijden\b/.test(description)) return "voorsnijden";

  return "overig";
}

function normalizedProductOptionDescription(value: string) {
  return normalizedLineDescription(value)
    .replace(/^ja,\s*/, "")
    .replace(/\s+\d+(?:[.,]\d+)?$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

function productOptionQuantityScore(quantity: string) {
  const value = numericQuantity(quantity);

  if (!Number.isFinite(value) || value <= 0) return 0;
  if (/[,.]\d/.test(quantity) && value > 1) return 0;
  if (value >= 1 && value <= 300) return 2;

  return 1;
}

function normalizeProductOptionQuantity(line: ReceiptLine, fallbackQuantity: string) {
  const kind = productOptionKind(line.description);

  if (kind === "tekst" || kind === "vulling" || kind === "voorsnijden") {
    return fallbackQuantity || "1";
  }
  if (/[,.]\d/.test(line.quantity) && numericQuantity(line.quantity) > 1) {
    return fallbackQuantity || "1";
  }

  return line.quantity;
}

function cleanProductOptionCandidate(value: string) {
  let clean = value.replace(/\s+/g, " ").trim();
  if (!clean) return "";

  const optionIndex = clean.search(
    /\b(?:kleur\s+petit\s*fours?|foto\s*\/\s*logo|foto|logo|geschreven\s+tekst|tekst\s+op\s+(?:taart|gebak|cake|product)|tekst|vulling|voorsnijden)\s*:?/i
  );

  if (optionIndex > 0) {
    const prefix = clean.slice(0, optionIndex).trim();
    const suffix = clean.slice(optionIndex).trim();
    const prefixLooksLikePriceNoise =
      /^(?:€?\s*\d+[.,]\d{2,3}\s*)+$/.test(prefix);
    const prefixLooksLikeShortNoise =
      /^\d{1,2}$/.test(prefix) && /\s+\d+(?:[.,]\d+)?\s*$/.test(suffix);

    if (prefixLooksLikePriceNoise || prefixLooksLikeShortNoise) {
      clean = suffix;
    }
  }

  return clean;
}

function isPriceOnlyReceiptDescription(value: string) {
  const description = normalizedLineDescription(value).replace(/^eur\s+/, "€ ");

  return /^€?\s*[\d.,:]*\s*€?$/.test(description) && /[€\d]/.test(description);
}

function parseReceiptMoneyText(value: string) {
  const clean = value
    .replace(/(\d):(\d{2})(?!\d)/g, "$1,$2")
    .replace(/[^\d,.-]/g, "")
    .trim();
  if (!clean) return undefined;

  const normalized = clean.includes(",")
    ? clean.replace(/\./g, "").replace(",", ".")
    : clean;
  const number = Number.parseFloat(normalized);

  return Number.isFinite(number) ? number : undefined;
}

function cleanReceiptLineDescription(value: string) {
  return cleanProductOptionCandidate(value)
    .replace(
      /\s+€\s*[\d.,:]+(?:\s+€\s*[\d.,:]+|\s+\d+(?:[.,]\d+)?)*.*$/i,
      ""
    )
    .replace(/trial mode\s*[–-]\s*click here for more information/gi, "")
    .replace(/\btrial mode\b\s*[–-]?/gi, "")
    .replace(/click here for more information/gi, "")
    .replace(/^€\s*$/g, "")
    .replace(/\s+(?:€\s*)?[\d.,:]+\s*$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const customerInstructionCuePattern =
  /\b(?:het\s+liefst|graag|s\.?v\.?p\.?|t\.?\s*a\.?\s*v\.?|tav|ter\s+attentie\s+van|opstelling|cr[eè]me\s+stippen|creme\s+stippen|bellen|contact|ceremoniemeester|afdeling|hoofdingang|receptie|ingang|route|voor\s+\d{1,2}[:.]\d{2}\s+(?:leveren|bezorgen|brengen|klaar))\b/i;
const productResidueRemarkPattern =
  /\b(?:gesorteerd|glutenvrij|schuim|taart|tartelette|gebak|bombe|slofje|slof|hazelino|hazelnootbol|bossche\s+bol|tompouce|appel\s+royale|lente\s+parel|steventje|nougatine|pistache|passievol|cheese\s+punt|cremetaart|slagroom|vulling|kleur|bezorgkosten|betaalverzoek|mailen)\b/i;

function isProductResidueDisplayNote(value: string) {
  const clean = value.replace(/\s+/g, " ").trim();
  if (!clean || customerInstructionCuePattern.test(clean)) return false;

  return (
    productResidueRemarkPattern.test(clean) &&
    (/^\d+(?:[.,]\d+)?\s+/.test(clean) ||
      /\s+\d+(?:[.,]\d+)?\.?$/.test(clean) ||
      /(?:^|\s)€\s*[\d.,:]+/.test(clean) ||
      /\b(?:excl\.?\s*btw|btw|totaalprijs|factuurkorting)\b/i.test(clean))
  );
}

function trimDisplayNoteToCustomerInstruction(value: string) {
  const clean = value.replace(/\s+/g, " ").trim();
  const instructionMatch = clean.match(customerInstructionCuePattern);
  if (!instructionMatch || instructionMatch.index === undefined) return clean;
  if (instructionMatch.index <= 0) return clean;

  const prefix = clean.slice(0, instructionMatch.index).trim();
  if (
    isProductResidueDisplayNote(prefix) ||
    productResidueRemarkPattern.test(prefix) ||
    /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i.test(prefix) ||
    /\b(?:btw|totaalprijs|factuurkorting|bezorgkosten)\b/i.test(prefix) ||
    /(?:^|\s)€\s*[\d.,:]+/.test(prefix)
  ) {
    return clean.slice(instructionMatch.index).trim();
  }

  return clean;
}

function stripEmbeddedDisplayDeliveryNoise(value: string) {
  return value
    .replace(
      /\b(?:bezorgen|bezorging|afleveren|aflevering|leveren|levering)\s*[:;]\s*(?=\bt\.?\s*a\.?\s*v\.?\b|\btav\b|\bter\s+attentie\s+van\b)/gi,
      " "
    )
    .replace(
      /\b(?:bezorging|bezorgen|levering|leveren)\s+(?!tussen\b|voor\b|om\b|vanaf\b|kosten\b).*?(?=\bvoor\s+\d{1,2}[:.]\d{2}\s+(?:leveren|bezorgen|brengen)\b)/gi,
      " "
    )
    .replace(
      /\b(?:bezorgen|bezorging|afleveren|aflevering|leveren|levering)\s+(?:tussen|voor|om|vanaf)\s+\d{1,2}[:.]\d{2}(?:\s+(?:en|tot|-)\s+\d{1,2}[:.]\d{2})?.*$/i,
      " "
    )
    .replace(
      /\s+\d+(?:[.,]\s*)?cr[eè]me\s+stippen\s*\([^)]*\)\s+\d+(?=\s*\bvoor\s+\d{1,2}[:.]\d{2}\b)/gi,
      " "
    )
    .replace(
      /\s+cr[eè]me\s+stippen\s*\([^)]*\)\s+\d+(?=\s*\bvoor\s+\d{1,2}[:.]\d{2}\b)/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
}

function textOptionContinuationFromNote(value: string, quantity: string) {
  const clean = value
    .replace(/trial mode\s*[–-]\s*click here for more information/gi, "")
    .replace(/\btrial mode\b\s*[–-]?/gi, "")
    .replace(/click here for more information/gi, "")
    .replace(/(?:€\s*)?[\d.,:]+\s*€/g, " ")
    .replace(/€\s*[\d.,:]+/g, " ")
    .replace(/&euro;\s*[\d.,:]+/g, " ")
    .replace(/\b(?:niet\s+)?betaald\s*!+/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const quantityText = quantity.replace(/[^\d]/g, "");
  const explicit = clean.match(/\b(\d{1,2}\s+jaar!?)\b/i);
  if (explicit) return explicit[1];
  if (quantityText && quantityText !== "1" && /\bjaar!?/i.test(clean)) {
    return `${quantityText} jaar!`;
  }

  return "";
}

function receiptTextContinuationSource(receipt: ReceiptSummary) {
  return [
    receipt.customerNote,
    receipt.note,
    receipt.internalNote,
    ...receipt.lines.map((line) =>
      [line.quantity, line.description, line.note || ""].filter(Boolean).join(" ")
    ),
  ]
    .filter(Boolean)
    .join(" ");
}

function repairTextOptionContinuations(lines: ReceiptLine[], receipt: ReceiptSummary) {
  const sourceText = receiptTextContinuationSource(receipt);

  lines.forEach((line) => {
    if (
      productOptionKind(line.description) !== "tekst" ||
      /\bjaar\b/i.test(line.description)
    ) {
      return;
    }

    const continuation = textOptionContinuationFromNote(sourceText, line.quantity);
    if (continuation) {
      line.description = `${line.description} ${continuation}`;
    }

    line.quantity = "1";
  });
}

function receiptLineIdentity(line: ReceiptLine) {
  return `${line.quantity}|${normalizedLineDescription(line.description)}`;
}

function pushUniqueReceiptLine(target: ReceiptLine[], incomingLine: ReceiptLine) {
  const line = normalizeKnownReceiptLine(incomingLine);
  if (shouldDropReceiptLine(line)) return;

  if (isProductOptionLine(line)) {
    const optionKey = normalizedProductOptionDescription(line.description);
    const existingOption = target.find(
      (item) =>
        isProductOptionLine(item) &&
        normalizedProductOptionDescription(item.description) === optionKey
    );

    if (existingOption) {
      const existingScore = productOptionQuantityScore(existingOption.quantity);
      const lineScore = productOptionQuantityScore(line.quantity);

      if (lineScore > existingScore) {
        existingOption.quantity = line.quantity;
      }
      if (
        line.description.length > existingOption.description.length &&
        !existingOption.description
          .toLowerCase()
          .includes(line.description.toLowerCase())
      ) {
        existingOption.description = line.description;
      }
      if (existingOption.unitPrice === undefined && line.unitPrice !== undefined) {
        existingOption.unitPrice = line.unitPrice;
      }

      return;
    }
  }

  const identity = receiptLineIdentity(line);
  const exists = target.some((item) => {
    const itemIdentity = receiptLineIdentity(item);
    const itemDescription = normalizedLineDescription(item.description);
    const lineDescription = normalizedLineDescription(line.description);

    return (
      itemIdentity === identity ||
      (item.quantity === line.quantity &&
        (itemDescription.includes(lineDescription) ||
          lineDescription.includes(itemDescription)))
    );
  });

  if (!exists) target.push(line);
}

function recoveredReceiptLinesFromNote(value: string) {
  const lines: ReceiptLine[] = [];
  const patterns = [
    /\b(?:(\d+(?:[.,]\d+)?)\s+)?((?:strik's\s+)?(?:marsepeintaart|slagroomtaart|cremetaart)[^€]{4,180})\s+€\s*([\d.,:]+)/gi,
    /\b(?:(\d+(?:[.,]\d+)?)\s+)?((?:petit\s+four)[^€]{4,180})\s+€\s*([\d.,:]+)/gi,
    /\b(?:(\d+(?:[.,]\d+)?)\s+)?((?:kleur\s+petit\s*fours?|foto\s*\/\s*logo|foto|logo|geschreven\s+tekst|tekst\s+op\s+(?:taart|gebak|cake|product)|tekst|vulling|voorsnijden)\s*:?\s*[^€]{1,180})\s+€\s*([\d.,:]+)/gi,
    /(?:€\s*[\d.,:]+\s+)+((?:kleur\s+petit\s*fours?|foto\s*\/\s*logo|foto|logo|geschreven\s+tekst|tekst\s+op\s+(?:taart|gebak|cake|product)|tekst|vulling|voorsnijden)\s*:?\s*.+?)\s+(\d+(?:[.,]\d+)?)\b/gi,
  ];

  patterns.slice(0, 3).forEach((pattern) => {
    for (const match of value.matchAll(pattern)) {
      const description = cleanReceiptLineDescription(match[2] || "");
      if (!description || isPriceOnlyReceiptDescription(description)) continue;

      pushUniqueReceiptLine(lines, {
        quantity: (match[1] || "1").replace(".", ","),
        description,
        ...(parseReceiptMoneyText(match[3] || "") !== undefined
          ? { unitPrice: parseReceiptMoneyText(match[3] || "") }
          : {}),
      });
    }
  });
  for (const match of value.matchAll(patterns[3])) {
    const description = cleanReceiptLineDescription(match[1] || "");
    if (!description || isPriceOnlyReceiptDescription(description)) continue;

    pushUniqueReceiptLine(lines, {
      quantity: (match[2] || "1").replace(".", ","),
      description,
    });
  }

  return lines;
}

function normalizeImportedReceiptLines(receipt: ReceiptSummary) {
  const lines: ReceiptLine[] = [];
  let fallbackQuantity = "1";
  const sourceText = receiptTextContinuationSource(receipt);

  receipt.lines.forEach((line) => {
    const description = cleanReceiptLineDescription(line.description);
    const note = line.note ? cleanReceiptLineDescription(line.note) : "";

    if (
      isPriceOnlyReceiptDescription(line.description) ||
      isPriceOnlyReceiptDescription(description) ||
      (!description && note && isProductOptionLine({ quantity: line.quantity, description: note }))
    ) {
      if (note && isProductOptionLine({ quantity: line.quantity, description: note })) {
        const optionLine: ReceiptLine = {
          quantity: line.quantity,
          description: note,
          ...(line.unitPrice !== undefined ? { unitPrice: line.unitPrice } : {}),
        };

        optionLine.quantity = normalizeProductOptionQuantity(optionLine, fallbackQuantity);
        pushUniqueReceiptLine(lines, optionLine);
      }
      return;
    }

    if (!description) return;

    const normalizedLine: ReceiptLine = {
      ...line,
      description,
      ...(note && note !== description ? { note } : { note: undefined }),
    };

    if (shouldDropReceiptLine(normalizedLine)) return;

    if (isProductOptionLine(normalizedLine)) {
      const kind = productOptionKind(normalizedLine.description);
      if (
        kind === "tekst" &&
        /^[\d.,]+$/.test(normalizedLine.quantity) &&
        !/\bjaar\b/i.test(normalizedLine.description)
      ) {
        const continuation = textOptionContinuationFromNote(
          sourceText,
          normalizedLine.quantity
        );

        if (continuation) {
          normalizedLine.description = `${normalizedLine.description} ${continuation}`;
        }
      }
      normalizedLine.quantity = normalizeProductOptionQuantity(
        normalizedLine,
        fallbackQuantity
      );
    } else {
      fallbackQuantity = normalizedLine.quantity || fallbackQuantity;
    }

    pushUniqueReceiptLine(lines, normalizedLine);
  });

  repairTextOptionContinuations(lines, receipt);

  return lines;
}

function normalizeImportedReceipt(receipt: ReceiptSummary): ReceiptSummary {
  if (receipt.originalNotes !== undefined) return normalizeReceiptDelivery(receipt);
  const lines = normalizeImportedReceiptLines(receipt);
  const customerNote = cleanReceiptDisplayNote(receipt.customerNote || "", lines);

  return normalizeReceiptDelivery({
    ...receipt,
    customerNote: customerNote || "Geen aparte opmerking.",
    lines,
  });
}

function isAssortedPastryLine(line: ReceiptLine) {
  if (isProductOptionLine(line)) return false;

  const description = normalizedLineDescription(line.description);

  return /\bgesorteerd\b.*\bgebak\b/.test(description);
}

function isPetitFourLine(line: ReceiptLine) {
  if (isProductOptionLine(line)) return false;

  const description = normalizedLineDescription(line.description);

  return /\bpetit\s*-?\s*fours?\b/.test(description);
}

function isPetitGateauLine(line: ReceiptLine) {
  if (isProductOptionLine(line)) return false;

  const articleNumber = String(
    line.catalogArticleNumber || line.articleNumber || ""
  ).trim();
  const description = normalizedLineDescription(line.description);

  return (
    /^509\.61[1-4]\b/.test(articleNumber) ||
    /\bpetit\s*-?\s*gateau(?:x)?\b/.test(description)
  );
}

function isWeddingCakeLine(line: ReceiptLine) {
  const hasWeddingCakeArticleNumber = [
    line.articleNumber,
    line.catalogArticleNumber,
  ].some((value) => {
    const articleNumber = String(value || "")
      .trim()
      .match(/^\d+/)?.[0];

    return Boolean(articleNumber && weddingCakeArticleNumbers.has(articleNumber));
  });
  if (hasWeddingCakeArticleNumber) return true;

  const description = normalizedLineDescription(line.description);

  return /^bruidstaart\b/.test(description) && /\bpp\b/.test(description);
}

function isWeddingCakeReceipt(receipt: ReceiptSummary) {
  return receipt.lines.some(isWeddingCakeLine);
}

function lineSearchDescription(line: ReceiptLine) {
  return normalizedLineDescription(
    [line.description, line.note || ""].filter(Boolean).join(" ")
  );
}

function hasLargeCakeSize(text: string) {
  const size = cakeServingSizeForText(text);
  if (!size) return false;

  return size.min >= 10;
}

function cakeServingSizeForText(text: string) {
  const rangeMatch = text.match(
    /\b(\d{1,2})\s*(?:-|\/|tot|a|t\/m)\s*(\d{1,2})\s*(?:p|pers\.?|personen|persoons)\b/
  );
  if (rangeMatch) {
    return {
      min: Number(rangeMatch[1]),
      max: Number(rangeMatch[2]),
    };
  }

  const sizeMatch = text.match(/\b(\d{1,2})\s*(?:p|pers\.?|personen|persoons)\b/);
  if (!sizeMatch) return null;

  const size = Number(sizeMatch[1]);
  return {
    min: size,
    max: size,
  };
}

function isMarzipanOrCreamCakeDescription(description: string) {
  return (
    (/\bmarsepein/.test(description) && /taart(?:en)?\b/.test(description)) ||
    (/\bslagroom/.test(description) && /taart(?:en)?\b/.test(description)) ||
    /\bcremetaart\b/.test(description) ||
    (/\bcreme\b/.test(description) && /taart(?:en)?\b/.test(description))
  );
}

function isMarzipanOrCreamCakeProductLine(line: ReceiptLine) {
  if (isProductOptionLine(line)) return false;

  return isMarzipanOrCreamCakeDescription(lineSearchDescription(line));
}

function isMarzipanOrCreamCakeLine(line: ReceiptLine) {
  if (!isMarzipanOrCreamCakeProductLine(line)) return false;

  return hasLargeCakeSize(lineSearchDescription(line));
}

function roundPhotoSizePlanForCakeText(text: string) {
  const size = cakeServingSizeForText(text);
  if (!size) {
    return {
      sizeCm: 12,
      minimumSizeCm: 6,
    };
  }

  if (size.max <= 8) {
    return {
      sizeCm: 8,
      minimumSizeCm: 8,
    };
  }

  return {
    sizeCm: 12,
    minimumSizeCm: 6,
  };
}

function isLikelyCakePhotoLine(line: ReceiptLine) {
  if (isProductOptionLine(line)) return false;

  const description = lineSearchDescription(line);

  if (isMarzipanOrCreamCakeProductLine(line)) return true;
  if (isPetitFourLine(line) || isAssortedPastryLine(line)) return false;
  if (/\b(cupcake|cakepop|macaron|soes|slof|vlaai|gebak)\b/.test(description)) {
    return false;
  }

  return /\b(foto\s*taart|fototaart|plaatjes\s*taart|plaatjestaart|marsepein|slagroom|taart(?:en)?|kindertaart)\b/.test(
    description
  );
}

function escapeHtml(value: string) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttribute(value: string) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}

function escapeHtmlLines(value: string) {
  return escapeHtml(value).replace(/\n/g, "<br />");
}

function cleanProductLabel(value: string) {
  return value.replace(/\s+/g, " ").trim() || "Product controleren";
}

function customerLastNameFor(value: string) {
  const clean = value
    .replace(/\b(fam\.?|familie|dhr\.?|mevr\.?|mevrouw|meneer)\b/gi, "")
    .replace(/[|,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "Klant";

  const parts = clean.split(" ").filter(Boolean);
  const last = parts.at(-1) || clean;
  const before = parts.at(-2)?.toLowerCase() || "";
  const beforeSecond = parts.at(-3)?.toLowerCase() || "";
  const particles = ["de", "den", "der", "van", "vd", "ter", "ten", "te"];

  if (
    parts.length >= 3 &&
    beforeSecond === "van" &&
    ["de", "den", "der"].includes(before)
  ) {
    return parts.slice(-3).join(" ");
  }
  if (particles.includes(before)) return parts.slice(-2).join(" ");

  return last;
}

function printCopiesForLine(line: ReceiptLine) {
  const quantity = numericQuantity(line.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) return 1;

  return Math.min(240, Math.max(1, Math.round(quantity)));
}

function isPhotoSignalLine(line: ReceiptLine) {
  return /foto|photo|afbeeld|print|logo|plaatje|opdruk/i.test(
    lineSearchDescription(line)
  );
}

function isReceiptProductLineForPhoto(line: ReceiptLine) {
  if (isProductOptionLine(line)) return false;
  if (shouldDropReceiptLine(line)) return false;
  if (isPriceOnlyReceiptDescription(line.description)) return false;

  const description = normalizedLineDescription(line.description);
  if (/^bezorgkosten\b/.test(description)) return false;

  return true;
}

function nearbyProductLineForPhoto(
  lines: ReceiptLine[],
  index: number,
  currentProduct: ReceiptLine | null
) {
  if (currentProduct) return currentProduct;

  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    if (isReceiptProductLineForPhoto(lines[cursor])) return lines[cursor];
  }
  for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
    if (isReceiptProductLineForPhoto(lines[cursor])) return lines[cursor];
  }

  return null;
}

function addPhotoProductPlan(input: {
  plans: PhotoProductPlan[];
  seen: Set<ReceiptLine>;
  line: ReceiptLine;
  forceRound?: boolean;
  needsCheck?: boolean;
}) {
  const description = lineSearchDescription(input.line);
  const product = cleanProductLabel(input.line.description);
  const copies = printCopiesForLine(input.line);
  const isSmallSquarePhotoProduct =
    isPetitFourLine(input.line) || isPetitGateauLine(input.line);
  const isRoundProduct =
    input.forceRound ||
    isMarzipanOrCreamCakeProductLine(input.line) ||
    Boolean(cakeServingSizeForText(description));
  if (!isSmallSquarePhotoProduct && !isRoundProduct) return;

  const shape: MarzipanPrintShape = isSmallSquarePhotoProduct
    ? "square"
    : "round";
  const cakeSizePlan = roundPhotoSizePlanForCakeText(description);
  const squareSizeCm = isPetitGateauLine(input.line) ? 3.78 : 3.5;
  const plan: PhotoProductPlan =
    shape === "square"
      ? {
          product,
          shape,
          sizeCm: squareSizeCm,
          minimumSizeCm: squareSizeCm,
          copies,
          needsCheck: Boolean(input.needsCheck),
        }
      : {
          product,
          shape,
          sizeCm: cakeSizePlan.sizeCm,
          minimumSizeCm: cakeSizePlan.minimumSizeCm,
          copies,
          needsCheck: Boolean(input.needsCheck),
        };
  // A second identical product row is still a second cake. Only avoid reading
  // the same source row twice through its product and photo-option signals.
  if (input.seen.has(input.line)) return;
  input.seen.add(input.line);
  input.plans.push(plan);
}

function photoProductPlansForReceipt(
  receipt: ReceiptSummary,
  options: { requirePhotoSignal?: boolean } = {}
): PhotoProductPlan[] {
  const plans: PhotoProductPlan[] = [];
  const seen = new Set<ReceiptLine>();
  let currentProduct: ReceiptLine | null = null;

  receipt.lines.forEach((line, index) => {
    const description = lineSearchDescription(line);
    const hasPhotoSignal = isPhotoSignalLine(line);
    if (isReceiptProductLineForPhoto(line)) currentProduct = line;

    if (hasPhotoSignal) {
      const productLine = nearbyProductLineForPhoto(
        receipt.lines,
        index,
        currentProduct
      );
      if (productLine && productLine !== line) {
        addPhotoProductPlan({
          plans,
          seen,
          line: productLine,
          forceRound: Boolean(cakeServingSizeForText(lineSearchDescription(productLine))),
        });
      }
    }

    if (
      (!options.requirePhotoSignal || hasPhotoSignal) &&
      (isPetitFourLine(line) ||
        isPetitGateauLine(line) ||
        (hasPhotoSignal && /\bpetit\s*-?\s*fours?\b/.test(description)))
    ) {
      addPhotoProductPlan({
        plans,
        seen,
        line,
      });
      return;
    }

    if (
      (!options.requirePhotoSignal || hasPhotoSignal) &&
      (isMarzipanOrCreamCakeProductLine(line) ||
        (hasPhotoSignal &&
          /taart|marsepein|slagroom/.test(description)))
    ) {
      addPhotoProductPlan({
        plans,
        seen,
        line,
        needsCheck: !isMarzipanOrCreamCakeProductLine(line),
      });
    }
  });

  return plans;
}

function inferredPhotoProductPlansForReceipt(
  receipt: ReceiptSummary
): PhotoProductPlan[] {
  const plans: PhotoProductPlan[] = [];

  receipt.lines.forEach((line) => {
    if (!isLikelyCakePhotoLine(line)) return;

    const description = lineSearchDescription(line);
    const isCertainCakeLine = isMarzipanOrCreamCakeProductLine(line);
    const cakeSizePlan = roundPhotoSizePlanForCakeText(description);

    plans.push({
      product: cleanProductLabel(line.description),
      shape: "round",
      sizeCm: cakeSizePlan.sizeCm,
      minimumSizeCm: cakeSizePlan.minimumSizeCm,
      copies: printCopiesForLine(line),
      needsCheck: !isCertainCakeLine && !cakeServingSizeForText(description),
    });
  });

  return plans.slice(0, 4);
}

function fallbackPhotoProductPlan(needsCheck = true): PhotoProductPlan {
  return {
    product: needsCheck ? "Foto controleren" : "Marsepeinfoto",
    shape: "round",
    sizeCm: 12,
    minimumSizeCm: 6,
    copies: 1,
    needsCheck,
  };
}

function photoProductSummaryForReceipt(receipt: ReceiptSummary) {
  const strictPlans = photoProductPlansForReceipt(receipt, {
    requirePhotoSignal: true,
  });
  const plans =
    strictPlans.length > 0 ? strictPlans : inferredPhotoProductPlansForReceipt(receipt);

  return plans
    .map((plan) => `${plan.copies}x ${plan.product}`)
    .join(" · ")
    .slice(0, 500);
}

function receiptNeedsManualPhotoUpload(receipt: ReceiptSummary) {
  return (
    photoProductPlansForReceipt(receipt, { requirePhotoSignal: true }).length > 0
  );
}

function isManualUploadedWebshopImage(image: WebshopImageSummary) {
  return (
    image.messageId.startsWith("manual-mail-photo:") ||
    image.id.startsWith("manual-mail-photo-")
  );
}

function imageElementForFile(file: File) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Foto kon niet worden gelezen."));
    };
    image.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number
) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Foto kon niet worden voorbereid."));
      },
      type,
      quality
    );
  });
}

async function prepareManualPhotoUploadFile(file: File) {
  if (!file.type.startsWith("image/")) {
    throw new Error("Kies een JPG, PNG of WEBP foto.");
  }

  const acceptedType = ["image/jpeg", "image/png", "image/webp"].includes(
    file.type.toLowerCase()
  );
  if (acceptedType && file.size <= MAX_MANUAL_PHOTO_UPLOAD_BYTES) return file;

  const image = await imageElementForFile(file);
  const maxSide = 1600;
  const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Foto kon niet worden voorbereid.");

  canvas.width = width;
  canvas.height = height;
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.drawImage(image, 0, 0, width, height);

  const baseName = file.name.replace(/\.[^.]+$/, "") || "mailfoto";
  let smallestBlob = await canvasToBlob(canvas, "image/jpeg", 0.88);

  for (const quality of [0.78, 0.68]) {
    if (smallestBlob.size <= MAX_MANUAL_PHOTO_UPLOAD_BYTES) break;
    smallestBlob = await canvasToBlob(canvas, "image/jpeg", quality);
  }

  if (smallestBlob.size > MAX_MANUAL_PHOTO_UPLOAD_BYTES) {
    throw new Error("Foto is te groot. Maak hem iets kleiner en probeer opnieuw.");
  }

  return new File([smallestBlob], `${baseName}.jpg`, {
    type: "image/jpeg",
  });
}

function distributedCopyCount(
  copies: number,
  imageIndex: number,
  imageCount: number
) {
  if (imageCount <= 1) return copies;
  if (copies <= 0) return 0;

  const base = Math.floor(copies / imageCount);
  const remainder = copies % imageCount;

  return Math.max(0, base + (imageIndex < remainder ? 1 : 0));
}

function marzipanPhotoPrintKeyFor(input: {
  imageId: string;
  planIndex: number;
  copyNumber: number;
  version?: string;
}) {
  return [
    ...(input.version ? [input.version] : []),
    input.imageId,
    input.planIndex,
    input.copyNumber,
  ].join(":");
}

function marzipanPhotoPrintVersionForImage(image: WebshopImageSummary) {
  if (image.deliveryDate === specialProCollegeDeliveryDate) {
    return "print-reset-2026-10-05-v4";
  }

  return "";
}

const specialProCollegeLogoReserveCopies = 10;

function isProCollegeLogoPrintItem(item: MarzipanPrintItem) {
  return (
    item.shape === "square" &&
    normalizeMatchText(item.customerName).includes("pro college")
  );
}

function isSpecialProCollegeLogoPrintItem(item: MarzipanPrintItem) {
  return (
    isProCollegeLogoPrintItem(item) &&
    item.printKey.startsWith("print-reset-2026-10-05-v4:")
  );
}

function addSpecialProCollegeLogoReserveCopies(items: MarzipanPrintItem[]) {
  const proCollegeItems = items.filter(isSpecialProCollegeLogoPrintItem);
  const template = proCollegeItems[0];
  if (!template) return;

  const copyTotal =
    proCollegeItems.length + specialProCollegeLogoReserveCopies;
  proCollegeItems.forEach((item) => {
    item.copyTotal = copyTotal;
  });

  for (
    let reserveCopy = 1;
    reserveCopy <= specialProCollegeLogoReserveCopies;
    reserveCopy += 1
  ) {
    const copyNumber = proCollegeItems.length + reserveCopy;
    items.push({
      ...template,
      id: `${template.id}-reserve-${reserveCopy}`,
      copyNumber,
      copyTotal,
      printKey: `${template.printKey}:reserve-v1:${reserveCopy}`,
      legacyPrintKey: template.legacyPrintKey ? `${template.legacyPrintKey}:reserve-v1:${reserveCopy}` : undefined,
    });
  }
}

function imageImportedAtForPrint(image: WebshopImageSummary) {
  return image.importedAt || image.receivedAt || "";
}

function pushMarzipanPrintCopies(input: {
  items: MarzipanPrintItem[];
  image: WebshopImageSummary;
  plan: PhotoProductPlan;
  receipt?: ReceiptSummary;
  copyTotal: number;
  planIndex: number;
  needsCheck?: boolean;
}) {
  const copyTotal = Math.max(0, Math.round(input.copyTotal));
  if (copyTotal <= 0) return;

  const customerName =
    input.image.customerName || input.receipt?.customer || "Klant controleren";
  const receiptNumber = input.receipt?.receiptNumber || input.receipt?.id || "";
  const imageImportedAt = imageImportedAtForPrint(input.image);
  // Existing square print registrations use 3.5 for both pastry types.
  const historySize = input.plan.shape === "square" ? 3.5 : input.plan.sizeCm;

  for (let copy = 1; copy <= copyTotal; copy += 1) {
    const legacyPrintKey = marzipanPhotoPrintKeyFor({
      imageId: input.image.id,
      planIndex: input.planIndex,
      copyNumber: copy,
      version: marzipanPhotoPrintVersionForImage(input.image),
    });

    input.items.push({
      id: [
        receiptNumber || "zonder-bon",
        input.image.id,
        input.planIndex,
        copy,
      ].join("-"),
      imageId: input.image.id,
      imageImportedAt,
      photoUrl: input.image.photoUrl,
      customerName,
      customerLastName: customerLastNameFor(customerName),
      product: input.plan.product,
      receiptNumber,
      orderNumber: input.image.orderNumber,
      shape: input.plan.shape,
      sizeCm: input.plan.sizeCm,
      minimumSizeCm: input.plan.minimumSizeCm,
      copyNumber: copy,
      copyTotal,
      confidence: input.image.confidence,
      needsCheck: input.needsCheck || input.plan.needsCheck,
      legacyPrintKey,
      printKey: `${marzipanPhotoPrintVersionForImage(input.image)}:photo-v2:${JSON.stringify([input.image.id, receiptNumber, input.plan.product, input.plan.shape, historySize, copy])}`,
    });
  }
}

function photoPlanFromOrderLine(image: WebshopImageSummary) {
  if (image.productQuantity == null || !image.productSummary) return;
  const plans: PhotoProductPlan[] = [];
  addPhotoProductPlan({
    plans, seen: new Set(),
    line: { description: image.productSummary, quantity: String(image.productQuantity) },
  });
  return plans[0];
}

function addMarzipanPrintItemsForReceipt(input: {
  items: MarzipanPrintItem[];
  receipt: ReceiptSummary;
  images: WebshopImageSummary[];
  inferredMatch?: boolean;
}) {
  const strictProductPlans = photoProductPlansForReceipt(input.receipt, {
    requirePhotoSignal: true,
  });
  const productPlans =
    strictProductPlans.length > 0
      ? strictProductPlans
      : inferredPhotoProductPlansForReceipt(input.receipt);

  if (input.images.length === 1 && input.images[0].productQuantity == null && productPlans.length > 1) {
    productPlans.forEach((plan, planIndex) => {
      pushMarzipanPrintCopies({
        items: input.items,
        image: input.images[0],
        plan,
        receipt: input.receipt,
        copyTotal: plan.copies,
        planIndex,
        needsCheck: input.inferredMatch,
      });
    });
    return;
  }

  input.images.forEach((image, imageIndex) => {
    const sourcePlan = photoPlanFromOrderLine(image);
    const plan = sourcePlan || productPlans[Math.min(imageIndex, productPlans.length - 1)] || fallbackPhotoProductPlan();
    const copyTotal = image.productQuantity != null
      ? sourcePlan?.copies ?? image.productQuantity
      : productPlans.length === 1 ? distributedCopyCount(plan.copies, imageIndex, input.images.length) : plan.copies;

    pushMarzipanPrintCopies({
      items: input.items,
      image,
      plan,
      receipt: input.receipt,
      copyTotal,
      planIndex: imageIndex,
      needsCheck: input.inferredMatch || (image.productQuantity != null && !sourcePlan),
    });
  });
}

function douglasDefaultLogoForReceipt(
  receipt: ReceiptSummary
): WebshopImageSummary | null {
  const text = normalizeMatchText(receiptSearchText(receipt));
  const isDouglas = /\b60716\b/.test(text) || /\bparfumerie\s+douglas\b/.test(text);
  const hasLogoCake =
    /marsepein\s*-?\s*taart/.test(text) &&
    /foto|photo|afbeeld|print|logo|plaatje|opdruk/.test(text);

  if (!isDouglas || !hasLogoCake) return null;

  return {
    id: `vaste-klantfoto-douglas-60716-${receipt.id}`,
    messageId: "vaste-klantfoto:douglas-60716",
    orderNumber: receipt.receiptNumber,
    deliveryDate: "",
    customerName: receipt.customer || "Parfumerie Douglas",
    photoUrl: "/klantlogos/douglas-60716.jpg",
    sourceUrl: "",
    fileName: "douglas-60716.jpg",
    productSummary: "Vaste afbeelding voor marsepeintaart met logo",
    matchedReceiptId: receipt.id,
    matchedReceiptNumber: receipt.receiptNumber,
    matchedReceiptCustomer: receipt.customer,
    matchedAt: "vast klantprofiel",
    matchSource: "auto",
    subject: "Vaste klantafbeelding Parfumerie Douglas",
    from: "",
    receivedAt: "",
    importedAt: "",
    confidence: "hoog",
    notes: ["Vaste klantafbeelding voor debiteur 60716."],
  };
}

function buildMarzipanPrintItems(
  receipts: ReceiptSummary[],
  webshopImages: WebshopImageSummary[]
) {
  const items: MarzipanPrintItem[] = [];
  const blockedImages = webshopImages.filter(hasIncompleteWebshopPhotos);
  const eligibleImages = webshopImages.filter(image => !blockedImages.some(blocked => blocked.deliveryDate === image.deliveryDate && (blocked.id === image.id || (blocked.messageId && blocked.messageId === image.messageId) || (blocked.orderNumber && blocked.orderNumber === image.orderNumber))));
  const claimedImageIds = new Set<string>();

  receipts.forEach((receipt) => {
    let matchedImages = imageMatchesForReceipt(receipt, eligibleImages).filter(
      (image) => !claimedImageIds.has(image.id)
    );
    const douglasDefaultLogo = douglasDefaultLogoForReceipt(receipt);
    const manuallyMatchedImages = matchedImages.filter(
      (image) => image.matchSource === "manual"
    );
    if (douglasDefaultLogo && manuallyMatchedImages.length === 0) {
      matchedImages = [douglasDefaultLogo];
    }
    if (matchedImages.length === 0) return;

    addMarzipanPrintItemsForReceipt({
      items,
      receipt,
      images: matchedImages,
    });
    matchedImages.forEach((image) => claimedImageIds.add(image.id));
  });

  const unclaimedImages = eligibleImages.filter(
    (image) => !claimedImageIds.has(image.id)
  );

  unclaimedImages.forEach((image, imageIndex) => {
    const plan = photoPlanFromOrderLine(image) || fallbackPhotoProductPlan();
    pushMarzipanPrintCopies({
      items,
      image,
      plan,
      copyTotal: plan.copies,
      planIndex: imageIndex,
    });
  });

  addSpecialProCollegeLogoReserveCopies(items);

  return items;
}

function cleanWrittenTextSource(value: string) {
  return value
    .replace(/trial mode\s*[–-]\s*click here for more information/gi, "")
    .replace(/\btrial mode\b\s*[–-]?/gi, "")
    .replace(/click here for more information/gi, "")
    .replace(/(?:€\s*)?[\d.,:]+\s*€/g, " ")
    .replace(/€\s*[\d.,:]+/g, " ")
    .replace(/&euro;\s*[\d.,:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function writtenTextSignalMatch(value: string) {
  return cleanWrittenTextSource(value).match(
    /(?:^|[\s'"“”‘’])((?:geschreven\s+tekst|tekst\s+op\s+(?:taart|gebak|cake|product)|tekst)\b)/i
  );
}

function writtenTextValueFromSource(value: string) {
  const clean = cleanWrittenTextSource(value);
  const match = writtenTextSignalMatch(clean);
  if (!match || match.index === undefined) return null;

  const labelStart = match.index + match[0].indexOf(match[1]);
  const afterLabel = clean.slice(labelStart + match[1].length);
  const text = afterLabel
    .replace(/^\s*[,;:.-]\s*/, "")
    .replace(/^ja\b\s*[,;:.-]?\s*/i, "")
    .replace(
      /\s+(?:kleur\s+petit\s*fours?|foto\s*\/\s*logo|foto|logo|vulling|voorsnijden|bezorgkosten)\b.*$/i,
      ""
    )
    .replace(/\s+/g, " ")
    .trim();
  const needsCheck = !text || /^(?:ja|nee|nvt|n\.v\.t\.|-)?$/i.test(text);

  return {
    text: needsCheck ? "Tekst controleren" : text,
    needsCheck,
  };
}

function isWrittenTextSignalLine(value: string) {
  return Boolean(writtenTextSignalMatch(value));
}

function isReceiptProductLineForWrittenText(line: ReceiptLine) {
  if (isProductOptionLine(line)) return false;
  if (shouldDropReceiptLine(line)) return false;
  if (isPriceOnlyReceiptDescription(line.description)) return false;

  const description = normalizedLineDescription(line.description);
  if (/^bezorgkosten\b/.test(description)) return false;

  return true;
}

function writtenTextProductLabel(line: ReceiptLine | null | undefined) {
  if (!line) return "Product controleren";

  return (
    cleanProductLabel(line.description)
      .replace(
        /\b(?:geschreven\s+tekst|tekst\s+op\s+(?:taart|gebak|cake|product)|tekst)\b.*$/i,
        ""
      )
      .replace(/\s+/g, " ")
      .trim() || "Product controleren"
  );
}

function nearbyProductLineForWrittenText(
  lines: ReceiptLine[],
  index: number,
  currentProduct: ReceiptLine | null
) {
  if (currentProduct) return currentProduct;

  for (let cursor = index - 1; cursor >= 0; cursor -= 1) {
    if (isReceiptProductLineForWrittenText(lines[cursor])) return lines[cursor];
  }
  for (let cursor = index + 1; cursor < lines.length; cursor += 1) {
    if (isReceiptProductLineForWrittenText(lines[cursor])) return lines[cursor];
  }

  return null;
}

function pushWrittenTextPrintItem(input: {
  items: WrittenTextPrintItem[];
  seen: Set<string>;
  receipt: ReceiptSummary;
  productLine: ReceiptLine | null;
  sourceIndex: number;
  text: string;
  needsCheck: boolean;
}) {
  const product = writtenTextProductLabel(input.productLine);
  const quantity = input.productLine?.quantity || "1";
  const receiptNumber = input.receipt.receiptNumber || input.receipt.id || "";
  const sourceLabel = [
    receiptNumber ? `bon ${receiptNumber}` : "",
    receiptListTimeLabel(input.receipt),
  ]
    .filter(Boolean)
    .join(" · ");
  const key = normalizeMatchText(
    [
      input.receipt.id,
      receiptNumber,
      input.receipt.customer,
      product,
      input.text,
    ].join(" ")
  );

  if (input.seen.has(key)) return;
  input.seen.add(key);

  input.items.push({
    id: `${input.receipt.id || receiptNumber || "bon"}-tekst-${input.sourceIndex}`,
    customerName: input.receipt.customer || "Klant controleren",
    customerLastName: customerLastNameFor(input.receipt.customer),
    receiptNumber,
    product,
    quantity,
    text: input.text,
    sourceLabel,
    needsCheck: input.needsCheck,
  });
}

function buildWrittenTextPrintItems(receipts: ReceiptSummary[]) {
  const items: WrittenTextPrintItem[] = [];
  const seen = new Set<string>();

  receipts.forEach((receipt) => {
    const lines = receipt.lines
      .map(normalizeKnownReceiptLine)
      .filter((line) => !shouldDropReceiptLine(line));
    let currentProduct: ReceiptLine | null = null;

    lines.forEach((line, index) => {
      const lineIsTextOption =
        isProductOptionLine(line) || isWrittenTextSignalLine(line.description);
      if (!lineIsTextOption && isReceiptProductLineForWrittenText(line)) {
        currentProduct = line;
      }

      const productLine = lineIsTextOption
        ? nearbyProductLineForWrittenText(lines, index, currentProduct)
        : line;
      const sources = [line.description, line.note || ""].filter(Boolean);

      sources.forEach((source, sourceIndex) => {
        const textResult = writtenTextValueFromSource(source);
        if (!textResult) return;

        pushWrittenTextPrintItem({
          items,
          seen,
          receipt,
          productLine,
          sourceIndex: index * 10 + sourceIndex,
          text: textResult.text,
          needsCheck: textResult.needsCheck,
        });
      });
    });

    const fallbackProduct =
      lines.find(isMarzipanOrCreamCakeLine) ||
      lines.find(isPetitFourLine) ||
      lines.find(isReceiptProductLineForWrittenText) ||
      null;
    [receipt.customerNote, receipt.internalNote, receipt.note]
      .filter(Boolean)
      .forEach((source, sourceIndex) => {
        const textResult = writtenTextValueFromSource(source);
        if (!textResult) return;

        pushWrittenTextPrintItem({
          items,
          seen,
          receipt,
          productLine: fallbackProduct,
          sourceIndex: 1000 + sourceIndex,
          text: textResult.text,
          needsCheck: true,
        });
      });
  });

  return items;
}

function isGasterijDeArendReceipt(receipt: ReceiptSummary) {
  const text = normalizeMatchText(
    [
      receipt.receiptNumber,
      receipt.customer,
      receipt.address,
      receipt.deliveryAddress,
      receipt.alternativeAddress || "",
    ].join(" ")
  );

  return /\b61771\b/.test(text) || /\bgasterij de arend\b/.test(text);
}

function isArendMarzipanLogoLine(line: ReceiptLine) {
  return hasArendMarzipanLogoSignal(
    [line.description, line.note || ""].filter(Boolean).join(" ")
  );
}

function arendNumberFromText(value: string) {
  const text = normalizeMatchText(value);
  const explicit = text.match(/\bcijfer\s+(\d{1,3})\b/);
  if (explicit) return explicit[1];

  const loose = text.match(/\b(?:nummer|getal)\s+(\d{1,3})\b/);
  if (loose) return loose[1];

  return "";
}

function arendMarzipanSheetQuantityFor(
  line: ReceiptLine,
  receipt: ReceiptSummary
) {
  const parsedQuantity = Math.max(1, Math.round(numericQuantity(line.quantity) || 1));
  const sources = [
    line.description,
    line.note || "",
    receipt.note,
    receipt.customerNote,
    receipt.internalNote,
  ];
  const recoveredQuantity = sources
    .map((source) =>
      source.match(/(?:^|\s)(\d{1,3})\s+logo\s+op\s+marsepein\b/i)
    )
    .map((match) => Number(match?.[1] || 0))
    .find((quantity) => Number.isFinite(quantity) && quantity > 0);

  return Math.max(parsedQuantity, recoveredQuantity || 0);
}

function arendMarzipanSheetQuantityFromSource(value: string) {
  const match = value.match(/(?:^|\s)(\d{1,3})\s+logo\s+op\s+marsepein\b/i);
  const quantity = Number(match?.[1] || 0);

  return Number.isFinite(quantity) && quantity > 0 ? quantity : 1;
}

function arendFallbackNumberPrintOrder(
  receipt: ReceiptSummary,
  receiptNumber: string
): ArendNumberPrintOrder | null {
  const source = [receipt.note, receipt.customerNote, receipt.internalNote]
    .filter(Boolean)
    .find((value) => hasArendMarzipanLogoSignal(value));
  if (!source) return null;

  const sheetQuantity = arendMarzipanSheetQuantityFromSource(source);

  return {
    id: `${receipt.id || receiptNumber || "arend"}-note`,
    receiptNumber,
    customerName: receipt.customer || "Gasterij de Arend",
    lineDescription: "Logo op Marsepein",
    sheetQuantity,
    defaultSquareCount: sheetQuantity * 50,
    inferredNumber: arendNumberFromText(source),
  };
}

function buildArendNumberPrintOrders(receipts: ReceiptSummary[]) {
  const orders: ArendNumberPrintOrder[] = [];

  receipts.forEach((receipt) => {
    if (!isGasterijDeArendReceipt(receipt)) return;

    const receiptNumber = receipt.receiptNumber || receipt.id || "";
    const receiptOrders: ArendNumberPrintOrder[] = [];

    receipt.lines
      .map(normalizeKnownReceiptLine)
      .filter((line) => !shouldDropReceiptLine(line))
      .forEach((line, lineIndex) => {
        if (!isArendMarzipanLogoLine(line)) return;

        const sheetQuantity = arendMarzipanSheetQuantityFor(line, receipt);
        receiptOrders.push({
          id: `${receipt.id || receiptNumber || "arend"}-${lineIndex}`,
          receiptNumber,
          customerName: receipt.customer || "Gasterij de Arend",
          lineDescription: cleanProductLabel(line.description),
          sheetQuantity,
          defaultSquareCount: sheetQuantity * 50,
          inferredNumber: arendNumberFromText(
            [line.description, line.note || "", receipt.note, receipt.customerNote]
              .filter(Boolean)
              .join(" ")
          ),
        });
      });

    if (receiptOrders.length === 0) {
      const fallbackOrder = arendFallbackNumberPrintOrder(receipt, receiptNumber);
      if (fallbackOrder) receiptOrders.push(fallbackOrder);
    }

    orders.push(...receiptOrders);
  });

  return orders;
}

function normalizeArendNumber(value: string) {
  const clean = value.replace(/[^\d]/g, "").slice(0, 3);
  if (!clean) return "";

  return String(Math.min(100, Number(clean)));
}

function arendPrintNumberFor(value: string) {
  return normalizeArendNumber(value).replace(/0/g, "O");
}

function summarizeArendNumbers(numbers: string[]) {
  const countByNumber = new Map<string, number>();
  const order: string[] = [];

  numbers.forEach((number) => {
    if (!countByNumber.has(number)) order.push(number);
    countByNumber.set(number, (countByNumber.get(number) || 0) + 1);
  });

  return order.map((number) => ({
    count: countByNumber.get(number) || 0,
    displayNumber: arendPrintNumberFor(number),
    number,
  }));
}

function arendOrderedSquareCountFor(orders: ArendNumberPrintOrder[]) {
  const sheetCount = orders.reduce((sum, order) => sum + order.sheetQuantity, 0);

  return Math.max(
    AREND_ORDERED_SQUARES_PER_SHEET,
    sheetCount * AREND_ORDERED_SQUARES_PER_SHEET
  );
}

function arendPrintCapacityFor(orders: ArendNumberPrintOrder[]) {
  const sheetCount = orders.reduce((sum, order) => sum + order.sheetQuantity, 0);

  return Math.max(
    AREND_PRINT_SQUARES_PER_SHEET,
    sheetCount * AREND_PRINT_SQUARES_PER_SHEET
  );
}

function parseArendNumberPrintItems(
  input: string,
  orders: ArendNumberPrintOrder[]
): ArendNumberPrintParseResult {
  const sourceLabel =
    orders
      .map((order) =>
        [order.receiptNumber ? `bon ${order.receiptNumber}` : "", order.customerName]
          .filter(Boolean)
          .join(" · ")
      )
      .filter(Boolean)
      .join(" | ") || "Gasterij de Arend";
  const orderedCount = arendOrderedSquareCountFor(orders);
  const printCapacity = arendPrintCapacityFor(orders);
  const chunks = input
    .split(/(?:[,\n;]+|\s+en\s+)/i)
    .map((chunk) => chunk.trim())
    .filter(Boolean);
  const parsed: { count: number; number: string }[] = [];

  if (chunks.length === 0) {
    return {
      error: "Geen cijfers ingevuld. Gebruik bijvoorbeeld 40x20, 10x50.",
      items: [],
      orderedCount,
      printBreakdown: [],
      printCapacity,
      requestedCount: 0,
      requestedBreakdown: [],
      reserveCount: 0,
    };
  }

  chunks.forEach((chunk) => {
    const repeated = chunk.match(/^(\d{1,3})\s*(?:x|×|\*)\s*(\d{1,3})$/i);
    if (repeated) {
      const count = Math.max(1, Number(repeated[1]));
      const number = normalizeArendNumber(repeated[2]);
      if (number) parsed.push({ count, number });
      return;
    }

    const number = normalizeArendNumber(chunk);
    if (number) {
      parsed.push({
        count: chunks.length === 1 ? orderedCount : 1,
        number,
      });
    }
  });

  const requestedNumbers = parsed.flatMap((entry) =>
    Array.from({ length: entry.count }, () => entry.number)
  );
  const requestedCount = requestedNumbers.length;

  if (requestedCount === 0) {
    return {
      error: "Geen geldige cijfers gevonden. Gebruik bijvoorbeeld 40x20, 10x50.",
      items: [],
      orderedCount,
      printBreakdown: [],
      printCapacity,
      requestedCount,
      requestedBreakdown: [],
      reserveCount: 0,
    };
  }

  if (requestedCount > orderedCount) {
    return {
      error: `Let op, meer dan ${orderedCount}: je hebt ${requestedCount} vakjes ingevuld. Links van de x is het aantal, rechts is het cijfer. Voorbeeld: 10x8 = 10 vakjes met cijfer 8.`,
      items: [],
      orderedCount,
      printBreakdown: [],
      printCapacity,
      requestedCount,
      requestedBreakdown: summarizeArendNumbers(requestedNumbers),
      reserveCount: 0,
    };
  }

  const fallbackNumbers =
    requestedNumbers.length > 0
      ? requestedNumbers
      : orders
          .flatMap((order) =>
            Array.from({ length: order.defaultSquareCount }, () => order.inferredNumber)
          )
          .filter(Boolean);
  const reserveNumbers =
    fallbackNumbers.length > 0
      ? Array.from(
          { length: printCapacity - requestedCount },
          (_, index) => fallbackNumbers[index % fallbackNumbers.length]
        )
      : [];
  const numbers = [...requestedNumbers, ...reserveNumbers];

  return {
    items: numbers.slice(0, printCapacity).map((number, index) => ({
      id: `arend-${index}-${number}`,
      number,
      displayNumber: arendPrintNumberFor(number),
      copyNumber: index + 1,
      sourceLabel,
    })),
    orderedCount,
    printBreakdown: summarizeArendNumbers(numbers.slice(0, printCapacity)),
    printCapacity,
    requestedCount,
    requestedBreakdown: summarizeArendNumbers(requestedNumbers),
    reserveCount: Math.max(0, printCapacity - requestedCount),
  };
}

function formatPrintCm(value: number) {
  return Number.isInteger(value)
    ? String(value)
    : String(Number(value.toFixed(1))).replace(".", ",");
}

function formatCssCm(value: number) {
  return `${Number(value.toFixed(2))}cm`;
}

function diagonalRoundLayoutFor(
  roundItems: MarzipanPrintItem[],
  printSizeCmById: Map<string, number>
) {
  if (roundItems.length !== 2) return null;

  const [first, second] = roundItems;
  const firstSize = printSizeCmById.get(first.id) || first.sizeCm;
  const secondSize = printSizeCmById.get(second.id) || second.sizeCm;
  const pageWidth = 20;
  if (firstSize + secondSize <= pageWidth) return null;

  const secondLeft = Math.max(0, pageWidth - secondSize);
  const centerDistanceX = Math.abs(
    secondLeft + secondSize / 2 - firstSize / 2
  );
  const requiredCenterDistance = (firstSize + secondSize) / 2;
  const secondTop =
    Math.sqrt(
      Math.max(
        0,
        requiredCenterDistance * requiredCenterDistance -
          centerDistanceX * centerDistanceX
      )
    ) +
    firstSize / 2 -
    secondSize / 2 +
    0.3;
  const labelHeight = 1.9;
  const height = Math.max(
    firstSize + labelHeight,
    secondTop + secondSize + labelHeight
  );
  // A4 minus the repeated 10 mm top and 8 mm bottom printer margins.
  if (height > 27.9) return null;

  return {
    className: "diagonal",
    sectionStyle: `height:${formatCssCm(height)}`,
    itemStyleById: new Map<string, string>([
      [first.id, "left:0;top:0;"],
      [
        second.id,
        `left:${formatCssCm(secondLeft)};top:${formatCssCm(secondTop)};`,
      ],
    ]),
  };
}

function marzipanPrintSizeLabel(
  item: MarzipanPrintItem,
  printSizeCm = item.sizeCm
) {
  if (isProCollegeLogoPrintItem(item)) return "3,5 × 1,4 cm";
  if (item.shape === "square") return `${formatPrintCm(printSizeCm)} × ${formatPrintCm(printSizeCm)} cm`;
  if (item.photoUrl.includes("douglas-60716")) {
    return `${formatPrintCm(printSizeCm)} cm rechthoekig`;
  }

  return `${formatPrintCm(printSizeCm)} cm rond`;
}

function createMarzipanPhotoPrintHtml(input: {
  items: MarzipanPrintItem[];
  plan: DayPlan;
}) {
  const title = `Marsepeinfoto's ${formatDateLabel(input.plan.date)}`;
  const squareGroups: {
    key: string;
    labelItem: MarzipanPrintItem;
    items: MarzipanPrintItem[];
  }[] = [];
  const squareGroupByKey = new Map<string, (typeof squareGroups)[number]>();
  const roundItems: MarzipanPrintItem[] = [];

  const labelKeyFor = (item: MarzipanPrintItem) =>
    [
      item.receiptNumber,
      item.orderNumber,
      item.customerLastName,
      item.product,
      item.shape,
      item.photoUrl,
    ].join("|");

  input.items.forEach((item) => {
    if (item.shape !== "square") {
      roundItems.push(item);
      return;
    }

    const labelKey = labelKeyFor(item);
    const existingGroup = squareGroupByKey.get(labelKey);
    if (existingGroup) {
      existingGroup.items.push(item);
      return;
    }

    const group = { key: labelKey, labelItem: item, items: [item] };
    squareGroupByKey.set(labelKey, group);
    squareGroups.push(group);
  });

  const sourceLabelFor = (item: MarzipanPrintItem) =>
    [
      item.receiptNumber ? `bon ${item.receiptNumber}` : "",
      item.orderNumber ? `order ${item.orderNumber}` : "",
      item.needsCheck ? "check" : "",
    ]
      .filter(Boolean)
      .join(" · ");

  // The cake determines the physical size. A busier day requires more sheets,
  // never smaller photos; partial prints and reprints must keep the same size.
  const roundPrintSizeCmById = new Map(
    roundItems.map((item) => [item.id, item.sizeCm])
  );
  const diagonalRoundLayout = diagonalRoundLayoutFor(
    roundItems,
    roundPrintSizeCmById
  );

  const printItemHtmlFor = (item: MarzipanPrintItem, includeLabel = false) => {
    const copyLabel = item.copyTotal > 1 ? ` · ${item.copyTotal}x totaal` : "";
    const sourceLabel = sourceLabelFor(item);
    const printSizeCm =
      item.shape === "round"
        ? roundPrintSizeCmById.get(item.id) || item.sizeCm
        : item.sizeCm;
    const layoutStyle =
      item.shape === "round"
        ? diagonalRoundLayout?.itemStyleById.get(item.id) || ""
        : "";
    const preserveRectangle = item.photoUrl.includes("douglas-60716");
    const proCollegeLogo = isProCollegeLogoPrintItem(item);

    return `
      <article class="print-item ${item.shape} ${preserveRectangle ? "keep-rectangular" : ""} ${proCollegeLogo ? "pro-college-logo" : ""} ${includeLabel ? "" : "no-label"} ${item.needsCheck ? "needs-check" : ""}" data-photo-fit="cover" data-photo-fit-key="${escapeAttribute(labelKeyFor(item))}" style="--item-size:${printSizeCm}cm;${layoutStyle}">
        <div class="photo-frame">
          <img src="${escapeAttribute(item.photoUrl)}" alt="${escapeAttribute(item.customerName)}" onload="fitMarzipanPhoto(this); marzipanImageStateChanged()" onerror="this.parentElement.classList.add('photo-load-error'); marzipanImageStateChanged()">
          <span class="photo-error">Foto niet beschikbaar bij de webshop. Open de bronmail en voeg de originele foto opnieuw toe.</span>
        </div>
        ${
          includeLabel
            ? `<div class="label">
                <strong>${escapeHtml(item.customerLastName)}</strong>
                <span>${escapeHtml(item.product)}</span>
                <small>${escapeHtml(marzipanPrintSizeLabel(item, printSizeCm))}${escapeHtml(copyLabel)}</small>
                ${sourceLabel ? `<small>${escapeHtml(sourceLabel)}</small>` : ""}
                <small class="background-note">Achtergrond aangevuld met egale kleur · controleer de uitsnede</small>
              </div>`
            : ""
        }
        ${item.shape === "round" && !preserveRectangle ? `<div class="photo-fit-control">
          <div class="editor-heading"><h2>Foto passend maken</h2><span>${escapeHtml(marzipanPrintSizeLabel(item, printSizeCm))}</span></div>
          <label>Uitsnede
            <select data-control="mode" onchange="setMarzipanPhotoFit(this)"><option value="cover">Origineel rond uitsnijden</option><option value="extend">Uitbreiden en achtergrond aanvullen</option></select>
          </label>
          <p class="crop-warning">Houd gezichten en tekst binnen de cirkel. Met de schuifjes maak je de foto passend.</p>
          <div class="fill-controls">
            <p><strong>Achtergrond aangevuld.</strong> De ruimte rond de originele foto krijgt een egale kleur. Controleer of de overgang mooi aansluit.</p>
            <label>Achtergrondkleur <input type="color" data-control="color" value="#ffffff" oninput="adjustMarzipanPhoto(this)"></label>
            <button type="button" data-control="suggest" onclick="suggestMarzipanColor(this)">Kleur uit foto</button>
            <small class="color-status" role="status"></small>
          </div>
          <label>Inzoomen <output data-control="zoom-value">100%</output><input data-control="zoom" type="range" min="100" max="200" value="100" oninput="adjustMarzipanPhoto(this)"></label>
          <label>← Naar links of rechts →<input data-control="x" type="range" min="-100" max="100" value="0" oninput="adjustMarzipanPhoto(this)"></label>
          <label>↑ Omhoog of omlaag ↓<input data-control="y" type="range" min="-100" max="100" value="0" oninput="adjustMarzipanPhoto(this)"></label>
          <button type="button" onclick="resetMarzipanPhoto(this)">Uitsnede herstellen</button>
        </div>` : ""}
      </article>
    `;
  };

  const squareHtml = squareGroups
    .map((group) => {
      const proCollegeLogoGroup = isProCollegeLogoPrintItem(group.labelItem);
      const petitFour = !proCollegeLogoGroup && group.labelItem.sizeCm === 3.5;
      const wholeLogo = petitFour && /\blogo\b/i.test(group.labelItem.product);
      const includesProCollegeReserve = group.items.some(
        isSpecialProCollegeLogoPrintItem
      );
      return `
        <section class="square-group ${proCollegeLogoGroup ? "rectangular-logo-group" : petitFour ? "petit-four-group" : ""} ${wholeLogo ? "whole-image" : ""}" style="--square-size:${formatCssCm(group.labelItem.sizeCm)}">
          <div class="square-group-label">
            <strong>${escapeHtml(group.labelItem.customerLastName)}</strong>
            <span>${escapeHtml(group.labelItem.product)} · ${group.items.length} stuks · ${escapeHtml(marzipanPrintSizeLabel(group.labelItem))}${includesProCollegeReserve ? ` · inclusief ${specialProCollegeLogoReserveCopies} reserve` : ""}</span>
            ${petitFour ? `<label class="square-fit-control"><input type="checkbox" ${wholeLogo ? "checked" : ""} onchange="this.closest('.square-group').classList.toggle('whole-image', this.checked); marzipanPrintChanged()"> Hele afbeelding tonen</label>` : ""}
          </div>
          <div class="square-grid">
            ${group.items.map((item) => printItemHtmlFor(item)).join("")}
          </div>
        </section>
      `;
    })
    .join("");
  const roundHtml =
    roundItems.length > 0
      ? `<section class="round-grid ${diagonalRoundLayout?.className || ""} ${diagonalRoundLayout && squareGroups.length > 0 ? "new-print-page" : ""}" style="${diagonalRoundLayout?.sectionStyle || ""}">
          ${roundItems.map((item) => printItemHtmlFor(item, true)).join("")}
        </section>`
      : "";
  const itemHtml = `${squareHtml}${roundHtml}`;
  const printSizeSummary = [
    input.items.some(isProCollegeLogoPrintItem)
      ? "Pro College-logo max. 3,5 cm breed"
      : "",
    ...new Set(squareGroups.filter(group => !isProCollegeLogoPrintItem(group.labelItem))
      .map(group => marzipanPrintSizeLabel(group.labelItem))),
    roundItems.length > 0
      ? `taart ${[...new Set(roundItems.map(item => item.sizeCm))].sort((a, b) => a - b).map(formatPrintCm).join(" / ")} cm rond`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");

  return `<!doctype html>
<html lang="nl">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escapeHtml(title)}</title>
    <style>
      @page { margin: 10mm 5mm 8mm; size: A4 portrait; }
      * { box-sizing: border-box; }
      body {
        background: #fff;
        color: #000;
        font-family: Arial, Helvetica, sans-serif;
        margin: 0;
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
      }
      .screen-actions {
        align-items: center;
        border-bottom: 1px solid #ddd;
        display: flex;
        gap: 8px;
        justify-content: space-between;
        padding: 10px 12px;
      }
      .screen-actions h1 {
        font-size: 15px;
        margin: 0;
      }
      .screen-actions .scale-note {
        font-size: 12px;
        margin: 4px 0 0;
      }
      .screen-actions button {
        background: #111;
        border: 0;
        color: #fff;
        cursor: pointer;
        font-size: 12px;
        font-weight: 800;
        padding: 8px 12px;
      }
      .screen-actions button:disabled { cursor: default; opacity: 0.5; }
      .screen-actions .action-buttons {
        flex-wrap: wrap;
        align-items: center;
        display: flex;
        gap: 8px;
      }
      .print-registration-note {
        color: #666;
        font-size: 10px;
        font-weight: 700;
        max-width: 230px;
        text-align: right;
      }
      .print-registration-note.confirmed {
        color: #2d6b43;
      }
      .screen-actions .secondary {
        background: #fff;
        border: 1px solid #111;
        color: #111;
      }
      main {
        margin: 0 auto;
        max-width: 210mm;
        padding: 6mm 5mm 10mm;
        width: 100%;
      }
      .sheet-header {
        align-items: baseline;
        border-bottom: 1px solid #111;
        display: flex;
        justify-content: space-between;
        margin-bottom: 5mm;
        padding-bottom: 2mm;
      }
      .sheet-header h1 {
        font-size: 13px;
        margin: 0;
      }
      .sheet-header p {
        font-size: 9px;
        font-weight: 700;
        margin: 0;
      }
      .sheet {
        display: block;
      }
      .square-group {
        break-inside: avoid-page;
        margin-bottom: 1mm;
        page-break-inside: avoid;
      }
      .square-group-label {
        align-items: baseline;
        display: flex;
        font-size: 6px;
        gap: 1mm;
        height: 2.4mm;
        line-height: 1;
        margin: 0 0 0.4mm;
      }
      .square-group-label strong {
        font-size: 6.5px;
      }
      .square-group-label span {
        color: #444;
      }
      .square-grid {
        display: grid;
        gap: 0;
        grid-template-columns: repeat(5, var(--square-size));
        justify-content: start;
        width: max-content;
      }
      .rectangular-logo-group .square-grid {
        grid-template-columns: repeat(5, 35mm);
        width: 175mm;
      }
      .round-grid {
        align-items: flex-start;
        display: flex;
        flex-wrap: wrap;
        column-gap: 0;
        row-gap: 4mm;
        margin-top: 4mm;
      }
      .round-grid.diagonal {
        break-inside: avoid-page;
        display: block;
        page-break-inside: avoid;
        position: relative;
        width: 200mm;
      }
      .print-item {
        break-inside: avoid;
        page-break-inside: avoid;
        position: relative;
        width: var(--item-size);
      }
      .square {
        margin-bottom: 0;
        width: var(--square-size);
      }
      .photo-frame {
        background: #fff;
        border: 0.25mm dashed #888;
        height: var(--item-size);
        overflow: hidden;
        position: relative;
        width: var(--item-size);
      }
      .square .photo-frame {
        aspect-ratio: 1 / 1;
        background: #fff;
        border: 0;
        box-shadow:
          inset -0.25mm 0 0 #ddd,
          inset 0 -0.25mm 0 #ddd;
        height: var(--square-size);
        padding: 0;
        width: var(--square-size);
      }
      .rectangular-logo-group .square,
      .rectangular-logo-group .square .photo-frame {
        height: 14mm;
        width: 35mm;
      }
      .rectangular-logo-group .square .photo-frame img {
        object-fit: contain;
      }
      .round .photo-frame {
        border-radius: 999px;
      }
      .round.keep-rectangular .photo-frame {
        border-radius: 0;
      }
      .round.keep-rectangular .photo-frame img {
        object-fit: contain;
      }
      .round-grid.diagonal .round {
        position: absolute;
      }
      .photo-frame img {
        display: block;
        height: 100%;
        object-fit: cover;
        width: 100%;
      }
      .square .photo-frame img {
        object-fit: contain;
      }
      .petit-four-group:not(.whole-image) .photo-frame img {
        object-fit: cover;
      }
      .petit-four-group .photo-frame::after {
        content: "";
        position: absolute;
        inset: 0;
        outline: 0.15mm solid #bbb;
        outline-offset: -0.15mm;
        pointer-events: none;
      }
      .round:not(.keep-rectangular) .photo-frame img {
        position: absolute;
        left: var(--photo-left, 50%);
        top: var(--photo-top, 50%);
        transform: translate(-50%, -50%);
        width: var(--photo-width, 100%);
        height: var(--photo-height, 100%);
        object-fit: cover;
      }
      .photo-fit-control { display: block; margin: 8px 0 18px; padding: 12px; background: #f5f7f3; border: 1px solid #d6ded2; border-radius: 8px; font-size: 12px; }
      .photo-fit-control label { display: block; margin: 7px 0; font-weight: 700; }
      .photo-fit-control select { display: block; width: 100%; margin-top: 4px; padding: 8px; border: 1px solid #aaa; border-radius: 6px; background: white; }
      .photo-fit-control input[type="range"] { display: block; width: 100%; }
      .photo-fit-control input[type="color"] { vertical-align: middle; margin-left: 8px; }
      .photo-fit-control output { float: right; }
      .photo-fit-control button { padding: 6px 10px; background: white; border: 1px solid #9ba894; border-radius: 5px; cursor: pointer; }
      .photo-fit-control p { font-size: 12px; line-height: 1.4; }
      .color-status { display: block; margin-top: 6px; color: #6b4516; }
      .fill-controls, .label .background-note { display: none; }
      [data-photo-fit="extend"] .fill-controls, [data-photo-fit="extend"] .label .background-note { display: block; }
      [data-photo-fit="extend"] .crop-warning { display: none; }
      .label .background-note { font-weight: bold; }
      @media screen {
        .round-grid.diagonal { height: auto !important; display: flex; width: 100%; }
        .round-grid.diagonal .round { position: static; }
      }
      @media screen and (min-width: 1000px) {
        main { max-width: 1100px; }
        .round-grid .round { display: grid; grid-template-columns: var(--item-size) minmax(240px, 1fr); gap: 0 24px; width: 100%; margin-bottom: 24px; }
        .round .photo-frame { grid-column: 1; grid-row: 1; }
        .round .label { grid-column: 1; grid-row: 2; }
        .round .photo-fit-control { grid-column: 2; grid-row: 1 / span 2; margin-top: 0; }
      }
      .label {
        font-size: 7.5px;
        line-height: 1.18;
        margin-top: 1mm;
        overflow-wrap: anywhere;
        padding-right: 2mm;
      }
      .round-grid.diagonal .label {
        max-width: 76mm;
        padding-right: 0;
      }
      .label strong,
      .label span,
      .label small {
        display: block;
      }
      .label strong {
        font-size: 8.5px;
      }
      .label span {
        margin-top: 0.6mm;
      }
      .label small {
        color: #444;
        margin-top: 0.4mm;
      }
      .photo-error { display: none; }
      .photo-load-error { display:flex; align-items:center; justify-content:center; background:#fff4e8; }
      .photo-load-error img { display:none; }
      .photo-load-error .photo-error { display:block; max-width:75%; padding:12px; text-align:center; color:#922d1d; font-size:14px; line-height:1.5; }
      .needs-check .photo-frame {
        border-color: #111;
        border-style: solid;
      }
      @media print {
        html,
        body {
          height: auto;
          margin: 0;
          padding: 0;
          width: 200mm;
        }
        .screen-actions, .photo-fit-control, .square-fit-control { display: none; }
        main {
          max-width: none;
          margin: 0;
          padding: 0;
          width: 200mm;
        }
        .sheet-header {
          display: none;
        }
        .round-grid {
          margin-top: 0;
          row-gap: 1mm;
        }
        .round-grid.diagonal {
          break-inside: avoid-page !important;
          page-break-inside: avoid !important;
        }
        .round-grid.diagonal.new-print-page {
          break-before: page !important;
          page-break-before: always !important;
        }
      }
      ${photoPrintStudioStyles}
    </style>
    <script>
      ${photoPrintEditorScript}
      function marzipanImageStateChanged() {
        var images = Array.from(document.querySelectorAll("main img"));
        images.forEach(fitMarzipanPhoto);
        var status = document.getElementById("print-registration-note");
        var button = document.getElementById("print-sheet");
        if (!status || !button || !images.length) return;
        var broken = images.filter(function(image) { return image.complete && image.naturalWidth === 0; }).length;
        var loading = images.some(function(image) { return !image.complete; }) || document.querySelectorAll('[data-color-loading="true"]').length > 0;
        button.disabled = broken > 0 || loading;
        status.textContent = broken ? broken + " foto('s) niet geladen. Controleer de bronmail; dit vel kan zo niet worden afgedrukt." : loading ? "Foto’s en achtergrondkleur laden…" : "Foto’s geladen · bekijken telt niet als print";
      }
      if (document.addEventListener) document.addEventListener("DOMContentLoaded", marzipanImageStateChanged);
      function printMarzipanSheet() {
        var status = document.getElementById("print-registration-note");
        var images = Array.from(document.querySelectorAll("main img"));
        if (images.some(function (image) { return !image.complete || image.naturalWidth === 0; }) || document.querySelectorAll('[data-color-loading="true"]').length > 0) {
          status.textContent = "Wacht tot alle foto’s geladen zijn. Ontbreekt er een foto? Open het vel opnieuw.";
          return;
        }
        window.print();
        document.getElementById("confirm-print").disabled = false;
        status.textContent = "Controleer de afdruk en klik daarna op ‘Afdruk gelukt’.";
      }
      async function confirmMarzipanSheet() {
        var status = document.getElementById("print-registration-note");
        var button = document.getElementById("confirm-print");
        button.disabled = true;
        status.textContent = "Printstatus opslaan…";
        try {
          if (typeof window.confirmMarzipanPrint !== "function") throw new Error("Houd de dagstart open om de printstatus te bewaren.");
          await window.confirmMarzipanPrint();
          status.textContent = "✓ Geregistreerd als geprint";
          status.classList.add("confirmed");
          button.textContent = "✓ Afdruk geregistreerd";
        } catch (error) {
          status.textContent = error.message || "Opslaan niet gelukt. Probeer opnieuw.";
          button.disabled = false;
          button.textContent = "Opnieuw registreren";
        }
      }
    </script>
  </head>
  <body>
    <div class="screen-actions">
      <div>
        <h1>${escapeHtml(title)} · ${input.items.length} printstukken</h1>
        <p class="scale-note">Print op A4 met schaal 100% / ware grootte. Ieder vel heeft 10 mm bovenmarge. Extra foto's komen op extra vellen.</p>
        ${roundItems.some(item => !item.photoUrl.includes("douglas-60716")) ? `<p class="scale-note">Foto’s blijven standaard rond uitgesneden. Pas de uitsnede aan, of kies bewust ‘Uitbreiden en achtergrond aanvullen’. Aanvullen krijgt altijd een melding, ook onder de print. De taartmaat blijft gelijk; aanpassingen gelden voor dit printvel.</p>` : ""}
      </div>
      <div class="action-buttons">
        <span id="print-registration-note" class="print-registration-note">Bekijken telt niet als print</span>
        <button type="button" class="secondary" onclick="if (window.opener) window.close(); else window.history.back();">Terug</button>
        <button id="print-sheet" type="button" disabled onclick="printMarzipanSheet()">Afdrukken</button>
        <button id="confirm-print" type="button" disabled onclick="confirmMarzipanSheet()">Afdruk gelukt</button>
      </div>
    </div>
    <main>
      <div class="sheet-header">
        <h1>${escapeHtml(title)}</h1>
        <p>${input.items.length} printstukken${printSizeSummary ? ` · ${printSizeSummary}` : ""}</p>
      </div>
      <section class="sheet">
        ${itemHtml}
      </section>
    </main>
  </body>
</html>`;
}

function openMarzipanPhotoSheet(
  plan: DayPlan,
  items: MarzipanPrintItem[],
  onPrinted?: (items: MarzipanPrintItem[]) => Promise<void>
) {
  if (items.length === 0) {
    window.alert("Geen webshopfoto's gevonden voor deze dag.");
    return;
  }

  const printWindow = window.open("", "_blank", "width=1100,height=800");
  if (!printWindow) {
    window.alert(
      "Controlevenster kon niet geopend worden. Sta pop-ups voor deze app toe."
    );
    return;
  }

  printWindow.document.open();
  printWindow.document.write(createMarzipanPhotoPrintHtml({ items, plan }));
  printWindow.document.close();
  const trackedPrintWindow = printWindow as Window & {
    confirmMarzipanPrint?: () => Promise<void>;
  };
  let registration: Promise<void> | undefined;
  trackedPrintWindow.confirmMarzipanPrint = () => {
    if (!registration) registration = (onPrinted?.(items) || Promise.resolve()).catch(error => { registration = undefined; throw error; });
    return registration;
  };
  printWindow.focus();
}

function arendPromptDefaultFor(orders: ArendNumberPrintOrder[]) {
  const inferred = orders.find((order) => order.inferredNumber)?.inferredNumber || "";
  const total = arendOrderedSquareCountFor(orders);

  return inferred && total > 0 ? `${total}x${inferred}` : "";
}

function arendPromptLabelFor(orders: ArendNumberPrintOrder[]) {
  const orderLabel = orders
    .map((order) => `${order.sheetQuantity} sheet(s) = ${order.defaultSquareCount} vakjes`)
    .join(", ");

  return [
    "Welke cijfers moeten op de Arend-marsepeinsheet?",
    "Vul in als: aantal x cijfer.",
    "Voorbeeld: 10x8 = 10 vakjes met cijfer 8.",
    "Combineren kan zo: 40x10, 10x8.",
    orderLabel ? `Bon: ${orderLabel}.` : "",
    "Het totaal links van de x mag maximaal 50 per sheet zijn; de print maakt automatisch 4 reservevakjes.",
  ]
    .filter(Boolean)
    .join("\n");
}

function openArendPrintPreview(session: ArendPrintSession) {
  try {
    window.sessionStorage.setItem(
      AREND_PRINT_SESSION_KEY,
      JSON.stringify(session)
    );
  } catch (error) {
    console.error(error);
    window.alert("Arend-printdata kon niet klaargezet worden.");
    return;
  }

  window.location.assign("/bakkerij/logistiek/arend-print");
}

function openArendNumberSheet(plan: DayPlan, orders: ArendNumberPrintOrder[]) {
  if (orders.length === 0) {
    window.alert("Geen Arend-cijferprint gevonden voor deze dag.");
    return;
  }

  const answer = window.prompt(
    arendPromptLabelFor(orders),
    arendPromptDefaultFor(orders)
  );
  if (answer === null) {
    return;
  }

  const result = parseArendNumberPrintItems(answer, orders);
  if (result.error || result.items.length === 0) {
    window.alert(result.error || "Geen cijfers ingevuld. Gebruik bijvoorbeeld 40x20, 10x50.");
    return;
  }

  openArendPrintPreview({
    createdAt: new Date().toISOString(),
    date: plan.date,
    items: result.items.map((item) => ({
      displayNumber: item.displayNumber,
      id: item.id,
      number: item.number,
      sourceLabel: item.sourceLabel,
    })),
    orderedCount: result.orderedCount,
    printBreakdown: result.printBreakdown,
    requestedCount: result.requestedCount,
    requestedBreakdown: result.requestedBreakdown,
    reserveCount: result.reserveCount,
    title: `Arend cijfers ${formatDateLabel(plan.date)}`,
  });
}

function createWrittenTextPrintHtml(input: {
  items: WrittenTextPrintItem[];
  plan: DayPlan;
}) {
  const title = `Geschreven teksten ${formatDateLabel(input.plan.date)}`;
  const itemsHtml = input.items
    .map((item, index) => {
      const quantityLabel =
        item.quantity && item.quantity !== "1" ? `${item.quantity}x ` : "";

      return `
        <article class="text-item ${item.needsCheck ? "needs-check" : ""}">
          <div class="item-top">
            <span class="number">${index + 1}</span>
            <div>
              <strong>${escapeHtml(item.customerLastName)}</strong>
              <small>${escapeHtml(item.sourceLabel || item.customerName)}</small>
            </div>
          </div>
          <div class="written-text">${escapeHtml(item.text)}</div>
          <div class="product-line">
            <strong>${escapeHtml(`${quantityLabel}${item.product}`)}</strong>
            <span>${escapeHtml(item.customerName)}</span>
          </div>
        </article>
      `;
    })
    .join("");

  return `<!doctype html>
<html lang="nl">
  <head>
    <meta charset="utf-8">
    <title>${escapeHtml(title)}</title>
    <style>
      @page { margin: 10mm; size: A4 portrait; }
      * { box-sizing: border-box; }
      body {
        background: #fff;
        color: #111;
        font-family: Arial, Helvetica, sans-serif;
        margin: 0;
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
      }
      .screen-actions {
        align-items: center;
        border-bottom: 1px solid #ddd;
        display: flex;
        gap: 8px;
        justify-content: space-between;
        padding: 10px 12px;
      }
      .screen-actions h1 {
        font-size: 15px;
        margin: 0;
      }
      .screen-actions button {
        background: #111;
        border: 0;
        color: #fff;
        cursor: pointer;
        font-size: 12px;
        font-weight: 800;
        padding: 8px 12px;
      }
      .screen-actions .secondary {
        background: #fff;
        border: 1px solid #111;
        color: #111;
      }
      main {
        margin: 0 auto;
        max-width: 210mm;
        padding: 8mm 10mm;
        width: 100%;
      }
      .sheet-header {
        align-items: baseline;
        border-bottom: 1px solid #111;
        display: flex;
        justify-content: space-between;
        margin-bottom: 5mm;
        padding-bottom: 2mm;
      }
      .sheet-header h1 {
        font-size: 18px;
        margin: 0;
      }
      .sheet-header p {
        font-size: 10px;
        font-weight: 700;
        margin: 0;
      }
      .text-grid {
        display: grid;
        gap: 4mm;
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
      .text-item {
        border: 0.35mm solid #111;
        break-inside: avoid;
        min-height: 48mm;
        padding: 4mm;
        page-break-inside: avoid;
      }
      .text-item.needs-check {
        border-style: dashed;
      }
      .item-top {
        align-items: center;
        display: flex;
        gap: 3mm;
      }
      .number {
        align-items: center;
        background: #111;
        color: #fff;
        display: inline-flex;
        font-size: 12px;
        font-weight: 900;
        height: 8mm;
        justify-content: center;
        width: 8mm;
      }
      .item-top strong,
      .item-top small,
      .product-line strong,
      .product-line span {
        display: block;
      }
      .item-top strong {
        font-size: 13px;
      }
      .item-top small,
      .product-line span {
        color: #444;
        font-size: 9px;
        font-weight: 700;
        margin-top: 0.7mm;
      }
      .written-text {
        align-items: center;
        border-bottom: 0.25mm solid #ddd;
        border-top: 0.25mm solid #ddd;
        display: flex;
        font-size: 22px;
        font-weight: 900;
        line-height: 1.14;
        margin: 4mm 0;
        min-height: 18mm;
        overflow-wrap: anywhere;
        padding: 3mm 0;
      }
      .product-line strong {
        font-size: 12px;
        line-height: 1.2;
      }
      @media print {
        .screen-actions { display: none; }
        main {
          max-width: none;
          padding: 0;
        }
      }
    </style>
  </head>
  <body>
    <div class="screen-actions">
      <h1>${escapeHtml(title)} · ${input.items.length} tekst${input.items.length === 1 ? "" : "en"}</h1>
      <div>
        <button type="button" class="secondary" onclick="if (window.opener) window.close(); else window.history.back();">Terug</button>
        <button type="button" onclick="window.print()">Afdrukken</button>
      </div>
    </div>
    <main>
      <div class="sheet-header">
        <h1>${escapeHtml(title)}</h1>
        <p>${input.items.length} geschreven tekst${input.items.length === 1 ? "" : "en"}</p>
      </div>
      <section class="text-grid">
        ${itemsHtml}
      </section>
    </main>
  </body>
</html>`;
}

function openWrittenTextSheet(plan: DayPlan, items: WrittenTextPrintItem[]) {
  if (items.length === 0) {
    window.alert("Geen geschreven teksten gevonden voor deze dag.");
    return;
  }

  const printWindow = window.open("", "_blank", "width=1000,height=800");
  if (!printWindow) {
    window.alert("Tekstvenster kon niet geopend worden.");
    return;
  }

  printWindow.document.write(createWrittenTextPrintHtml({ items, plan }));
  printWindow.document.close();
  printWindow.focus();
}

function normalizePreparationCode(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function receiptLineArticleParts(
  line: ReceiptLine,
  rules: PreparationRule[]
) {
  const article = String(line.articleNumber || "").trim();
  const articleMatch = article.match(
    /^([A-Z]{0,4}\d{3,9})(?:[.,]([A-Z0-9]{1,8}))?$/i
  );
  const descriptionMatch = String(line.description || "")
    .trim()
    .match(/^([A-Z]{0,4}\d{3,9})(?:[.,]([A-Z0-9]{1,8}))?\s+/i);
  const noteSubcodeMatch = String(line.note || "").match(
    /\bsubcode\s*[:#-]?\s*([A-Z0-9]{1,8})\b/i
  );
  const articleNumber = normalizePreparationCode(
    articleMatch?.[1] || descriptionMatch?.[1] || article
  );
  const subcode = normalizePreparationCode(
    articleMatch?.[2] || descriptionMatch?.[2] || noteSubcodeMatch?.[1] || ""
  );
  const compactRule =
    articleNumber && !subcode
      ? rules.find(
          (rule) =>
            rule.articleNumber &&
            rule.subcode &&
            articleNumber ===
              normalizePreparationCode(`${rule.articleNumber}${rule.subcode}`)
        )
      : null;

  if (compactRule?.articleNumber && compactRule.subcode) {
    return {
      articleNumber: normalizePreparationCode(compactRule.articleNumber),
      subcode: normalizePreparationCode(compactRule.subcode),
    };
  }

  return { articleNumber, subcode };
}

function preparationLineText(line: ReceiptLine) {
  return normalizeMatchText(
    [line.articleNumber || "", line.description, line.note || ""]
      .filter(Boolean)
      .join(" ")
  );
}

function preparationRuleMatchesText(rule: PreparationRule, line: ReceiptLine) {
  if (!rule.textPatterns?.length) return false;

  const text = preparationLineText(line);

  return rule.textPatterns.some((pattern) => pattern.test(text));
}

function preparationRuleMatchesLine(
  rule: PreparationRule,
  line: ReceiptLine,
  rules: PreparationRule[]
) {
  const { articleNumber, subcode } = receiptLineArticleParts(line, rules);
  const catalogArticle = normalizePreparationCode(line.catalogArticleNumber || "");
  const ruleArticle = normalizePreparationCode(rule.articleNumber || "");
  const ruleSubcode = normalizePreparationCode(rule.subcode || "");
  const textMatched = preparationRuleMatchesText(rule, line);

  if (ruleArticle && ruleSubcode) {
    return (
      (articleNumber === ruleArticle && subcode === ruleSubcode) ||
      (catalogArticle === ruleArticle && subcode === ruleSubcode) ||
      articleNumber === `${ruleArticle}${ruleSubcode}` ||
      textMatched
    );
  }
  if (ruleArticle) return articleNumber === ruleArticle || catalogArticle === ruleArticle || textMatched;
  if (ruleSubcode) return subcode === ruleSubcode || textMatched;

  return textMatched;
}

function preparationItemKeyFor(
  rule: PreparationRule,
  line: ReceiptLine,
  rules: PreparationRule[]
) {
  const { articleNumber, subcode } = receiptLineArticleParts(line, rules);
  const description = cleanProductLabel(cleanReceiptLineDescription(line.description));
  const productKey =
    rule.articleNumber
      ? rule.code
      : rule.subcode && !rule.articleNumber
        ? `${articleNumber}|${subcode}|${normalizeMatchText(description)}`
        : `${rule.code}|${normalizeMatchText(description)}`;

  return `${rule.category}|${rule.code}|${productKey}`;
}

function buildPreparationItems(
  receipts: ReceiptSummary[],
  category: PreparationCategory,
  products: PreparationProductSummary[]
) {
  const rules = preparationRulesFor(category, products);
  const ruleIndex = new Map(rules.map((rule, index) => [rule.code, index]));
  const itemsByKey = new Map<string, PreparationItem>();

  receipts.forEach((receipt) => {
    const sourceKind = isShopReceipt(receipt) || isStoreReceiptCustomer(receipt)
      ? "winkel"
      : "besteld";
    const displayLines = receipt.lines
      .map(normalizeKnownReceiptLine)
      .filter((line) => !shouldDropReceiptLine(line));

    displayLines.forEach((line) => {
      if (isProductOptionLine(line)) return;

      const quantity = numericQuantity(line.quantity);
      if (quantity <= 0) return;

      rules.forEach((rule) => {
        if (!preparationRuleMatchesLine(rule, line, rules)) return;

        const key = preparationItemKeyFor(rule, line, rules);
        const { articleNumber, subcode } = receiptLineArticleParts(line, rules);
        const source: PreparationSource = {
          kind: sourceKind,
          receiptNumber: receipt.receiptNumber || receipt.id,
          customerName: receipt.customer || "Klant controleren",
          quantity,
        };
        const existing = itemsByKey.get(key);

        if (existing) {
          existing.quantity += quantity;
          existing.sources.push(source);
          return;
        }

        itemsByKey.set(key, {
          id: key,
          category,
          rule,
          articleNumber: line.catalogArticleNumber || articleNumber,
          subcode,
          description:
            rule.articleNumber
              ? rule.label
              : cleanProductLabel(cleanReceiptLineDescription(line.description)) ||
                rule.label,
          quantity,
          sources: [source],
        });
      });
    });
  });

  return Array.from(itemsByKey.values()).sort((first, second) => {
    const ruleCompare =
      (ruleIndex.get(first.rule.code) ?? 999) -
      (ruleIndex.get(second.rule.code) ?? 999);

    if (ruleCompare) return ruleCompare;

    return first.description.localeCompare(second.description, "nl-NL");
  });
}

function formatPreparationQuantity(value: number) {
  return value.toLocaleString("nl-NL", {
    maximumFractionDigits: Number.isInteger(value) ? 0 : 1,
    minimumFractionDigits: 0,
  });
}

function preparationCodeLabelFor(item: PreparationItem) {
  if (item.rule.articleNumber && item.rule.subcode) {
    return `${item.rule.articleNumber}.${item.rule.subcode}`;
  }

  const parts = [
    item.articleNumber,
    item.subcode ? `.${item.subcode}` : "",
  ].filter(Boolean);

  return parts.join("") || item.rule.code;
}

function preparationSourcesFor(item: PreparationItem) {
  const sourceByKey = new Map<string, PreparationSource>();

  item.sources.forEach((source) => {
    const key = `${source.kind}|${source.receiptNumber}|${source.customerName}`;
    const existing = sourceByKey.get(key);
    if (existing) {
      existing.quantity += source.quantity;
      return;
    }

    sourceByKey.set(key, { ...source });
  });

  return Array.from(sourceByKey.values()).sort((first, second) =>
    first.customerName.localeCompare(second.customerName, "nl-NL")
  );
}

function createPreparationPrintHtml(input: {
  category: PreparationCategory;
  items: PreparationItem[];
  plan: DayPlan;
}) {
  const category = preparationCategories[input.category];
  const title = `${category.label} ${formatDateLabel(input.plan.date)}`;
  const rowsHtml = input.items
    .map((item, index) => {
      const sources = preparationSourcesFor(item);
      const orderedSources = sources.filter((source) => source.kind === "besteld");
      const shopSources = sources.filter((source) => source.kind === "winkel");
      const orderedQuantity = orderedSources.reduce((total, source) => total + source.quantity, 0);
      const shopQuantity = shopSources.reduce((total, source) => total + source.quantity, 0);
      const sourceHtml = [
        { label: "Besteld", sources: orderedSources },
        { label: "Winkelbestellingen", sources: shopSources },
      ].filter((group) => group.sources.length > 0).map((group) => `
        <div class="source-group"><b>${group.label}</b>${group.sources.map((source) =>
          `<span>${escapeHtml(formatPreparationQuantity(source.quantity))}x ${escapeHtml(source.customerName)}${source.receiptNumber ? ` · bon ${escapeHtml(source.receiptNumber)}` : ""}</span>`
        ).join("")}</div>
      `).join("");

      return `
        <tr>
          <td class="check"><span></span></td>
          <td class="number">${index + 1}</td>
          <td>
            <strong>${escapeHtml(item.description)}</strong>
            <small>${escapeHtml(item.rule.label)} · ${escapeHtml(preparationCodeLabelFor(item))}</small>
          </td>
          <td class="split-quantity${orderedQuantity === 0 ? " empty" : ""}">${escapeHtml(formatPreparationQuantity(orderedQuantity))}</td>
          <td class="split-quantity${shopQuantity === 0 ? " empty" : ""}">${escapeHtml(formatPreparationQuantity(shopQuantity))}</td>
          <td class="quantity">${escapeHtml(formatPreparationQuantity(item.quantity))}</td>
          <td class="sources">${sourceHtml}</td>
        </tr>
      `;
    })
    .join("");

  return `<!doctype html>
<html lang="nl">
  <head>
    <meta charset="utf-8">
    <title>${escapeHtml(title)}</title>
    <style>
      @page { margin: 10mm; size: A4 portrait; }
      * { box-sizing: border-box; }
      body {
        background: #fff;
        color: #111;
        font-family: Arial, Helvetica, sans-serif;
        margin: 0;
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
      }
      .screen-actions {
        align-items: center;
        border-bottom: 1px solid #ddd;
        display: flex;
        gap: 8px;
        justify-content: space-between;
        padding: 10px 12px;
      }
      .screen-actions h1 {
        font-size: 15px;
        margin: 0;
      }
      .screen-actions button {
        background: #111;
        border: 0;
        color: #fff;
        cursor: pointer;
        font-size: 12px;
        font-weight: 800;
        padding: 8px 12px;
      }
      .screen-actions .secondary {
        background: #fff;
        border: 1px solid #111;
        color: #111;
      }
      main {
        margin: 0 auto;
        max-width: 210mm;
        padding: 8mm 10mm;
        width: 100%;
      }
      .sheet-header {
        align-items: baseline;
        border-bottom: 1px solid #111;
        display: flex;
        justify-content: space-between;
        margin-bottom: 5mm;
        padding-bottom: 2mm;
      }
      .sheet-header h1 {
        font-size: 18px;
        margin: 0;
      }
      .sheet-header p {
        font-size: 10px;
        font-weight: 700;
        margin: 0;
      }
      .sheet-legend {
        font-size: 8pt;
        line-height: 1.4;
        margin: -3mm 0 4mm;
      }
      table {
        border-collapse: collapse;
        font-size: 10pt;
        width: 100%;
      }
      th {
        border-bottom: 2px solid #111;
        font-size: 8pt;
        padding: 0 2mm 2mm;
        text-align: left;
        text-transform: uppercase;
      }
      td {
        border-bottom: 1px solid #ddd;
        padding: 2mm;
        vertical-align: top;
      }
      thead { display: table-header-group; }
      tr { break-inside: avoid; page-break-inside: avoid; }
      .check {
        width: 7mm;
      }
      .check span {
        border: 1.4px solid #111;
        display: block;
        height: 5mm;
        width: 5mm;
      }
      .number {
        color: #666;
        font-size: 8pt;
        font-weight: 800;
        width: 6mm;
      }
      .split-quantity {
        text-align: right;
        width: 23mm;
      }
      td.split-quantity {
        font-size: 12pt;
        font-weight: 700;
      }
      th.split-quantity {
        font-size: 7pt;
        line-height: 1.3;
      }
      .split-quantity.empty {
        color: #777;
      }
      .quantity {
        font-size: 15pt;
        font-weight: 900;
        text-align: right;
        width: 17mm;
        border-left: 1px solid #bbb;
        border-right: 1px solid #bbb;
      }
      th.quantity { font-size: 8pt; }
      strong {
        display: block;
        font-size: 11pt;
        line-height: 1.15;
      }
      small {
        color: #555;
        display: block;
        font-size: 8pt;
        font-weight: 700;
        margin-top: 1mm;
      }
      .sources {
        color: #333;
        font-size: 8pt;
        line-height: 1.28;
        width: 52mm;
        overflow-wrap: anywhere;
      }
      .sources span {
        display: block;
      }
      .source-group + .source-group { margin-top: 2mm; }
      .source-group b { display: block; color: #111; margin-bottom: .5mm; }
      @media print {
        .screen-actions { display: none; }
        main {
          max-width: none;
          padding: 0;
        }
      }
    </style>
  </head>
  <body>
    <div class="screen-actions">
      <h1>${escapeHtml(title)} · ${input.items.length} regel${input.items.length === 1 ? "" : "s"}</h1>
      <div>
        <button type="button" class="secondary" onclick="if (window.opener) window.close(); else window.history.back();">Terug</button>
        <button type="button" onclick="window.print()">Afdrukken</button>
      </div>
    </div>
    <main>
      <div class="sheet-header">
        <h1>${escapeHtml(title)}</h1>
        <p>${input.items.length} voorbereidregel${input.items.length === 1 ? "" : "s"}</p>
      </div>
      <p class="sheet-legend">Besteld = klantbonnen · Winkelbestellingen = voorraad voor de eigen winkels.</p>
      <table>
        <thead>
          <tr>
            <th></th>
            <th>#</th>
            <th>Product</th>
            <th class="split-quantity">Besteld</th>
            <th class="split-quantity">Winkel-<br>bestellingen</th>
            <th class="quantity">Totaal</th>
            <th>Bonnen</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </main>
  </body>
</html>`;
}

function openPreparationSheet(
  plan: DayPlan,
  receipts: ReceiptSummary[],
  category: PreparationCategory,
  products: PreparationProductSummary[]
) {
  const items = buildPreparationItems(receipts, category, products);
  if (items.length === 0) {
    window.alert(preparationCategories[category].emptyLabel);
    return;
  }

  const printWindow = window.open("", "_blank", "width=1000,height=800");
  if (!printWindow) {
    window.alert("Voorbereidingslijst kon niet geopend worden.");
    return;
  }

  printWindow.document.write(
    createPreparationPrintHtml({ category, items, plan })
  );
  printWindow.document.close();
  printWindow.focus();
}

function createBusRoutePrintHtml(input: {
  plan: DayPlan;
  routeGroup: RouteGroup;
  departureOverride?: string;
}) {
  const printableRoutes = input.routeGroup.routes.filter(
    (route) => route.stops.length > 0
  );
  const stopCount = printableRoutes.reduce(
    (total, route) => total + route.stops.length,
    0
  );
  const generatedAt = new Intl.DateTimeFormat("nl-NL", {
    timeZone: "Europe/Amsterdam", hour: "2-digit", minute: "2-digit",
  }).format(new Date());
  const letter = plannedBusId(input.routeGroup.vehicle) ||
    (input.routeGroup.vehicle === specialSchoolDeliveryVehicle ? "S" : "•");
  const letterBadge = newYearVehicleLabel(input.plan.date, input.routeGroup.vehicle)
    ? "" : `<span class="bus-letter">${escapeHtml(letter)}</span>`;
  const title = `${routeGroupDisplayTitle(input.routeGroup.vehicle, input.plan.date)} · ${formatDateLabel(
    input.plan.date
  )}`;
  const routeTimings = buildRouteGroupTimings(
    input.routeGroup.routes,
    input.departureOverride
  );
  // Render complete source rounds first. The standalone print document measures
  // actual address/stop heights before choosing page breaks (including on iPad).
  const printPages = printableRoutes.map(route => [route]);
  const routesHtml = printPages
    .map((pageRoutes, pageIndex) => {
      const nextPage = printPages[pageIndex + 1];
      const routeSectionsHtml = pageRoutes
        .map((route) => {
          const routeTiming = routeTimings.get(route.id);
          const previous = printableRoutes[pageIndex - 1];
          const departure = previous && /^na (?:ronde \d+|vorige ronde)$/i.test(route.departure)
            ? `na ${previous.title.toLowerCase()}`
            : route.departure;
          const rowsHtml = route.stops
            .map((stop, index) => {
              const detailParts = routePrintTimeParts(stop);
              const { text: load, supplies } = splitOliebollenSupplies(detailParts.load);
              const timeBadge = routePrintTimeBadgeHtml(stop);
              const isAcquisitionStop = stop.badges.includes("acquisitie");
              const stopTiming = routeTiming?.stops[index];
              const missesDeadline = routeStopMissesDeadline(stop, stopTiming);
              const planningLine = stopTiming
                ? `<p class="planned-time${missesDeadline ? " missed" : ""}"><b>${
                    missesDeadline ? "! TIJDCONFLICT · " : ""
                  }AANKOMST ±${formatClockMinute(
                    stopTiming.arrivalMinute
                  )}</b> · ${stopTiming.travelMinutes} min rijden${stopTiming.roadBased ? "" : " · schatting"} · ${
                    stopTiming.combinedWithPrevious
                      ? "zelfde winkelbezoek, tijd inbegrepen"
                      : `${stopTiming.serviceMinutes} min stop`
                  } · vertrek ±${formatClockMinute(stopTiming.departureMinute)}</p>`
                : "";

              return `
                <article class="stop-card${missesDeadline ? " missed-deadline" : ""}${isAcquisitionStop ? " acquisition" : ""}${isOliebollenShopStop(stop) ? " olie-shop" : ""}">
                  <div class="stop-number">${index + 1}</div>
                  <div class="stop-content">
                    <div class="stop-heading">
                      <strong>${escapeHtml(stop.label)}</strong>
                      ${timeBadge}
                    </div>
                    ${
                      isAcquisitionStop
                        ? '<span class="acquisition-label">BRIEVENBUSPAKKETJE · SINTERKLAASFOLDER</span>'
                        : ""
                    }
                    <p>${escapeHtml(detailParts.detail || "Adres controleren")}</p>
                    ${load ? `<p><b>${escapeHtml(load)}</b></p>` : ""}
                    ${supplies.length ? `<p class="supply-notice"><span aria-hidden="true">!</span> OOK MEEGEVEN · ${escapeHtml(supplies.join(" · "))}</p>` : ""}
                    ${isAcquisitionStop && /t\.a\.v\.\s*(.+)$/i.test(stop.detail)
                      ? `<p><b>Afgeven bij:</b> ${escapeHtml(stop.detail.match(/t\.a\.v\.\s*(.+)$/i)![1])}</p>`
                      : ""}
                    ${planningLine}
                    <div class="write-fields">
                      <span><b>Aankomst werkelijk</b></span>
                      <span class="note-line"><b>Opmerking</b></span>
                    </div>
                  </div>
                  <div class="stop-check"><span></span><small>GEREED</small></div>
                </article>
              `;
            })
            .join("");

          return `
            <section class="route-block">
              <div class="route-title">
                <div>
                  <h2>${escapeHtml(route.title)}</h2>
                  <p>${escapeHtml(departure)} · ${escapeHtml(route.badge)} · ${route.stops.length} stops${
                    routeTiming
                      ? ` · richtlijn ${formatClockMinute(
                          routeTiming.departureMinute
                        )}–${formatClockMinute(routeTiming.returnMinute)}`
                      : ""
                  }</p>
                </div>
                <strong>${escapeHtml(route.load)}</strong>
              </div>
              <div class="depot-line">
                <b>START EN EINDE</b> · ${escapeHtml(routeDepot.address)}
              </div>
              <div class="stops">${rowsHtml}</div>
            </section>
          `;
        })
        .join("");

      return `
        <section class="route-page" data-route-count="${pageRoutes.length}">
          <header class="sheet-header">
            <div class="bus-heading">
              ${letterBadge}
              <div>
                <h1>${escapeHtml(routeGroupDisplayTitle(input.routeGroup.vehicle, input.plan.date))}</h1>
                <p>${escapeHtml(formatDateLabel(input.plan.date))} · ${stopCount} stops totaal</p>
              </div>
            </div>
            <div class="driver-fields">
              <span>Chauffeur</span>
              <span>Vertrek</span>
              <span>Terug</span>
            </div>
          </header>

          <div class="route-sections">${routeSectionsHtml}</div>

          <section class="general-notes">
            <h2>Algemene opmerkingen</h2>
            <div></div>
            <div></div>
          </section>

          <footer class="page-footer">
            <span>Pagina ${pageIndex + 1} van ${printPages.length} · ${stopCount} stops · gemaakt ${generatedAt}</span>
            ${
              nextPage
                ? `<strong>Z.O.Z. — ${escapeHtml(nextPage[0]?.title || "VOLGENDE RONDE")}</strong>`
                : `<strong class="route-end">EINDE ROUTE</strong>`
            }
          </footer>
        </section>
      `;
    })
    .join("");

  return `<!doctype html>
<html lang="nl">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)} · ${stopCount} stops · ${generatedAt}</title>
    <style>
      @page { margin: 8mm; size: A4 portrait; }
      * { box-sizing: border-box; }
      html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; }
      body {
        background: #e9e9e9;
        color: #111;
        font-family: Arial, Helvetica, sans-serif;
        margin: 0;
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
      }
      .screen-actions {
        align-items: center;
        background: #fff;
        border-bottom: 1px solid #ddd;
        display: flex;
        gap: 8px;
        justify-content: space-between;
        padding: 10px 12px;
      }
      .print-status { font-size: 12px; margin: 4px 0 0; }
      .screen-actions button:disabled { opacity: .5; cursor: wait; }
      /* Leave room for AirPrint/printer margins and header/footer differences. */
      .page-height-guide { position: absolute; top: 0; left: 0; height: 260mm; width: 1px; visibility: hidden; pointer-events: none; }
      .print-error { display: none; }
      .screen-actions h1 {
        font-size: 15px;
        margin: 0;
      }
      .screen-actions .action-buttons {
        display: flex;
        gap: 8px;
      }
      .screen-actions button {
        background: #111;
        border: 0;
        color: #fff;
        cursor: pointer;
        font-size: 12px;
        font-weight: 800;
        padding: 8px 12px;
      }
      .screen-actions .secondary {
        background: #fff;
        border: 1px solid #111;
        color: #111;
      }
      .route-page {
        background: #fff;
        display: flow-root;
        margin: 8mm auto;
        padding: 0;
        width: 194mm;
      }
      .route-page + .route-page {
        margin-top: 8mm;
      }
      .sheet-header {
        align-items: center;
        border-bottom: 3px solid #111;
        display: flex;
        justify-content: space-between;
        margin-bottom: 2mm;
        padding-bottom: 2mm;
      }
      .bus-heading {
        align-items: center;
        display: flex;
        gap: 3mm;
      }
      .bus-letter {
        align-items: center;
        border: 2px solid #111;
        border-radius: 50%;
        display: flex;
        font-size: 17px;
        font-weight: 900;
        height: 9mm;
        justify-content: center;
        width: 9mm;
      }
      .sheet-header h1 {
        font-size: 20px;
        line-height: 1;
        margin: 0;
      }
      .sheet-header p {
        font-size: 11px;
        font-weight: 700;
        margin: 0.8mm 0 0;
      }
      .driver-fields {
        display: grid;
        gap: 1.2mm;
        min-width: 55mm;
      }
      .driver-fields span {
        border-bottom: 1px solid #111;
        display: block;
        font-size: 10px;
        font-weight: 700;
        height: 4.5mm;
        padding-top: 0.6mm;
      }
      .route-sections { display: flow-root; }
      .route-block + .route-block { margin-top: 1.5mm; }
      .route-block {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .route-title {
        align-items: center;
        background: #e8e8e8;
        border: 2px solid #111;
        border-radius: 3mm 3mm 0 0;
        display: flex;
        justify-content: space-between;
        padding: 1.5mm 2.5mm;
      }
      .route-title h2 {
        font-size: 16px;
        line-height: 1;
        margin: 0;
      }
      .route-title p,
      .route-title strong {
        font-size: 11px;
        margin: 0.6mm 0 0;
      }
      .route-title > strong {
        margin: 0;
        max-width: 48%;
        text-align: right;
      }
      .depot-line {
        border: 2px solid #111;
        border-top: 0;
        font-size: 10px;
        padding: 1.1mm 2.5mm;
      }
      .stops { display: block; margin-top: 1mm; }
      .stop-card + .stop-card { margin-top: .8mm; }
      .stop-card {
        border: 1.5px solid #111;
        border-left-width: 4px;
        border-radius: 2.5mm;
        display: table;
        table-layout: fixed;
        width: 100%;
        min-height: 12.5mm;
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .stop-card.missed-deadline {
        border-color: #a92f20;
      }
      .stop-card.olie-shop {
        border: 1.5px solid #132337;
        border-left-width: 6px;
      }
      .olie-shop .stop-number {
        background: #132337;
        color: white;
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
      }
      .stop-card.acquisition {
        background: #fff0d7;
        border: 3px solid #8c3f25;
        border-left-width: 8px;
      }
      .acquisition-label {
        background: #8c3f25;
        border-radius: 1mm;
        color: #fff;
        display: inline-block;
        font-size: 8px;
        font-weight: 900;
        letter-spacing: 0.08em;
        margin-top: 0.5mm;
        padding: 0.7mm 1.2mm;
      }
      .stop-card > div { display: table-cell; vertical-align: middle; }
      .stop-number {
        width: 10mm;
        text-align: center;
        border-right: 1px solid #aaa;
        font-size: 15px;
        font-weight: 900;
        justify-content: center;
      }
      .stop-content {
        min-width: 0;
        overflow-wrap: anywhere;
        padding: .8mm 2mm .6mm;
      }
      .stop-heading {
        align-items: flex-start;
        display: flex;
        gap: 2mm;
        justify-content: space-between;
      }
      .stop-heading strong {
        min-width: 0;
        overflow-wrap: anywhere;
        font-size: 14.5px;
        line-height: 1.05;
      }
      .stop-content p {
        font-size: 11.5px;
        font-weight: 700;
        line-height: 1.2;
        margin: 0.4mm 0 0;
      }
      .stop-content .supply-notice {
        background: #000;
        color: #fff;
        padding: 1.2mm 2mm;
        margin-top: 1mm;
        font-size: 13px;
        font-weight: 900;
        print-color-adjust: exact;
        -webkit-print-color-adjust: exact;
      }
      .supply-notice span {
        display: inline-block;
        text-align: center;
        width: 16px;
        line-height: 16px;
        border-radius: 50%;
        margin-right: 1mm;
        color: #000;
        background: #fff;
      }
      .stop-content .planned-time {
        color: #426145;
        font-size: 9.5px;
        margin-top: 0.5mm;
      }
      .stop-content .planned-time.missed {
        color: #a92f20;
      }
      .time-badge {
        max-width: 40%;
        overflow-wrap: anywhere;
        background: #111;
        border: 2px solid #111;
        border-radius: 2mm;
        color: #fff;
        flex: none;
        font-size: 12px;
        font-weight: 900;
        line-height: 1;
        padding: 0.9mm 1.5mm;
        white-space: normal;
        text-align: right;
      }
      .time-badge.urgent {
        background: #fff;
        border: 3px double #111;
        color: #111;
      }
      .write-fields {
        display: grid;
        font-size: 9px;
        gap: 3mm;
        grid-template-columns: 35mm minmax(0, 1fr);
        margin-top: 0.5mm;
      }
      .write-fields span {
        border-bottom: 1px solid #777;
        min-height: 2.2mm;
      }
      .write-fields b {
        background: #fff;
        padding-right: 1.5mm;
      }
      .stop-check { width: 17mm; border-left: 1px solid #aaa; text-align: center; }
      .stop-check span, .stop-check small { display: block; margin: 1mm auto; }
      .stop-check span {
        border: 2px solid #111;
        height: 7mm;
        width: 7mm;
      }
      .stop-check small {
        font-size: 7px;
        font-weight: 900;
      }
      .general-notes {
        border: 1.5px solid #111;
        border-radius: 2.5mm;
        margin-top: 1.2mm;
        padding: .8mm 2.5mm;
      }
      .general-notes h2 {
        font-size: 11px;
        margin: 0 0 0.5mm;
      }
      .general-notes div {
        border-bottom: 1px solid #888;
        height: 2.8mm;
      }
      .page-footer {
        align-items: flex-end;
        border-top: 3px solid #111;
        display: flex;
        justify-content: space-between;
        margin-top: 2mm;
        padding-top: 1mm;
      }
      .page-footer span {
        font-size: 11px;
        font-weight: 800;
      }
      .page-footer strong {
        font-size: 14px;
        font-weight: 900;
        letter-spacing: 0.04em;
        white-space: nowrap;
      }
      .page-footer .route-end {
        font-size: 13px;
      }
      @media print {
        html, body { background: #fff; height: auto; margin: 0; padding: 0; width: 194mm; }
        .screen-actions { display: none; }
        .route-page { display: flow-root; height: auto; min-height: 0; max-height: none; margin: 0; padding: 0; width: 194mm; break-after: page; page-break-after: always; }
        .route-page + .route-page { margin-top: 0; }
        .route-page:last-child { break-after: auto; page-break-after: auto; }
        .route-block, .stop-card, .general-notes, .page-footer { break-inside: avoid; page-break-inside: avoid; }
        body:not([data-route-ready="true"]):not([data-route-preparing="true"]) .route-pages { display: none; }
        body:not([data-route-ready="true"]):not([data-route-preparing="true"]) .print-error { display: block; font-size: 14px; font-weight: 700; }
      }
    </style>
  </head>
  <body>
    <div class="screen-actions">
      <div><h1>${escapeHtml(title)} · ${stopCount} stops · gemaakt ${generatedAt}</h1><p class="print-status" role="status">Route wordt over de pagina’s verdeeld…</p></div>
      <div class="action-buttons">
        <button type="button" class="secondary" onclick="if (window.opener) window.close(); else window.history.back();">Terug</button>
        <button type="button" data-route-print disabled onclick="window.printPreparedRoute()">${stopCount} stops afdrukken</button>
      </div>
    </div>
    <div class="page-height-guide" aria-hidden="true"></div>
    <p class="print-error">De route is nog niet volledig ingedeeld. Sluit deze afdruk en open de routeprint opnieuw vanuit de dagstart.</p>
    <main class="route-pages" data-stop-count="${stopCount}" data-generated-at="${generatedAt}">${routesHtml}</main>
    <script>${routePrintPaginationScript()}</script>
  </body>
</html>`;
}

function openBusRouteSheet(
  plan: DayPlan,
  routeGroup: RouteGroup,
  departureOverride = ""
) {
  if (!routeGroup.routes.some((route) => route.stops.length > 0)) {
    window.alert("Geen routes gevonden voor deze bus.");
    return;
  }

  // Capture precisely the rounds shown on screen, including unsaved additions,
  // business addresses and manual stop order. Do not regenerate a base route.
  const snapshot = JSON.parse(JSON.stringify({ plan, routeGroup, departureOverride })) as {
    plan: DayPlan; routeGroup: RouteGroup; departureOverride: string;
  };
  openRoutePrintWindow({
    html: createBusRoutePrintHtml(snapshot),
    expectedStopCount: snapshot.routeGroup.routes.reduce((total, route) => total + route.stops.length, 0),
  });
}

function createSpecialSchoolDeliveryPrintHtml(input: {
  plan: DayPlan;
  sourceReceipt: ReceiptSummary | null;
}) {
  const sourceNumber =
    input.sourceReceipt?.receiptNumber || input.sourceReceipt?.id || "wordt zondag gekoppeld";
  const rows = specialSchoolDeliveryStops
    .map(
      (stop, index) => `
        <tr>
          <td class="number">${index + 1}</td>
          <td>
            <strong>${escapeHtml(stop.name)}</strong>
            <span>${escapeHtml(stop.address)} · ${escapeHtml(stop.postalCity)}</span>
          </td>
          <td>${stop.cakes.map((cake) => escapeHtml(cake)).join(" · ")}</td>
          <td>${escapeHtml(stop.vehicle)}</td>
          <td class="card"><span></span> kaart</td>
          <td class="check"><span></span></td>
        </tr>`
    )
    .join("");

  return `<!doctype html>
<html lang="nl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>St Josephschool · 15 afleveradressen</title>
    <style>
      * { box-sizing: border-box; }
      body { background:#efefef; color:#111; font-family:Arial,Helvetica,sans-serif; margin:0; }
      .screen-actions { align-items:center; background:#fff; border-bottom:1px solid #ccc; display:flex; justify-content:space-between; padding:14px 18px; }
      .screen-actions h1 { font-size:18px; margin:0; }
      button { background:#111; border:0; border-radius:10px; color:#fff; cursor:pointer; font-size:14px; font-weight:800; padding:11px 18px; }
      button.secondary { background:#fff; border:1px solid #aaa; color:#111; margin-right:8px; }
      main { background:#fff; margin:18px auto; max-width:1120px; min-height:190mm; padding:10mm; }
      header { align-items:flex-end; border-bottom:3px solid #111; display:flex; justify-content:space-between; padding-bottom:4mm; }
      header h1 { font-size:20pt; line-height:1; margin:0; }
      header p { font-size:9pt; font-weight:700; margin:1.5mm 0 0; }
      .totals { text-align:right; }
      .totals strong { display:block; font-size:15pt; }
      .totals span { font-size:9pt; font-weight:800; }
      table { border-collapse:collapse; margin-top:4mm; table-layout:fixed; width:100%; }
      th { border-bottom:2px solid #111; font-size:8pt; padding:1.5mm; text-align:left; text-transform:uppercase; }
      td { border-bottom:1px solid #aaa; font-size:8.5pt; line-height:1.15; padding:1.35mm 1.5mm; vertical-align:middle; }
      td.number { font-size:10pt; font-weight:900; text-align:center; width:8mm; }
      td strong { display:block; font-size:9.5pt; line-height:1.1; }
      td span { display:block; font-size:8pt; margin-top:.5mm; }
      th:nth-child(1) { width:8mm; }
      th:nth-child(2) { width:66mm; }
      th:nth-child(4) { width:27mm; }
      th:nth-child(5) { width:25mm; }
      th:nth-child(6) { width:13mm; text-align:center; }
      td.card { font-size:8pt; font-weight:800; white-space:nowrap; }
      td.card span, td.check span { border:1.5px solid #111; display:inline-block; height:5mm; margin:0 1mm 0 0; vertical-align:middle; width:5mm; }
      td.check { text-align:center; }
      .note { border:1.5px solid #111; font-size:9pt; font-weight:800; margin-top:4mm; padding:2.5mm 3mm; }
      @media print {
        @page { margin:7mm; size:A4 landscape; }
        body { background:#fff; }
        .screen-actions { display:none; }
        main { margin:0; max-width:none; min-height:0; padding:0; }
      }
    </style>
  </head>
  <body>
    <div class="screen-actions">
      <h1>St Josephschool · 15 afleveradressen</h1>
      <div>
        <button type="button" class="secondary" onclick="if (window.opener) window.close(); else window.history.back();">Terug</button>
        <button type="button" onclick="window.print()">Afdrukken</button>
      </div>
    </div>
    <main>
      <header>
        <div>
          <h1>St Josephschool · schoolleveringen</h1>
          <p>${escapeHtml(formatReceiptDateLabel(input.plan.date))} · hoofd-bon ${escapeHtml(sourceNumber)}</p>
        </div>
        <div class="totals">
          <strong>15 adressen · ${specialSchoolDeliveryCakeCount()} taarten</strong>
          <span>Iedere levering heeft een kaart</span>
        </div>
      </header>
      <table>
        <thead><tr><th>#</th><th>School en adres</th><th>Taarten</th><th>Route</th><th>Kaart</th><th>Klaar</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="note">Let op: dit zijn logistieke deelbonnen. Omzet en productie blijven uitsluitend op de hoofd-bon St Josephschool staan.</p>
    </main>
  </body>
</html>`;
}

function openSpecialSchoolDeliverySheet(
  plan: DayPlan,
  sourceReceipt: ReceiptSummary | null
) {
  const printHtml = createSpecialSchoolDeliveryPrintHtml({ plan, sourceReceipt });
  const printUrl = URL.createObjectURL(
    new Blob([printHtml], { type: "text/html;charset=utf-8" })
  );
  const printWindow = window.open(printUrl, "_blank", "width=1100,height=800");
  if (!printWindow) {
    URL.revokeObjectURL(printUrl);
    window.alert("Overzicht kon niet geopend worden.");
    return;
  }

  printWindow.focus();
  window.setTimeout(() => URL.revokeObjectURL(printUrl), 60_000);
}

function createSpecialProCollegeDeliveryPrintHtml(input: {
  plan: DayPlan;
  sourceReceipt: ReceiptSummary | null;
}) {
  const sourceNumber =
    input.sourceReceipt?.receiptNumber ||
    input.sourceReceipt?.id ||
    "wordt aan Pro College gekoppeld";
  const rows = specialProCollegeDeliveryStops
    .map(
      (stop, index) => `
        <tr>
          <td class="number">${index + 1}</td>
          <td>
            <strong>${escapeHtml(stop.name)}</strong>
            <span>${escapeHtml(stop.address)} · ${escapeHtml(stop.postalCity)}</span>
          </td>
          <td class="quantity">${stop.quantity}</td>
          <td>${escapeHtml(stop.vehicle)}${stop.vehicle === "Bus B" ? ` · ronde ${stop.round}` : ""}</td>
          <td class="check"><span></span></td>
        </tr>`
    )
    .join("");

  return `<!doctype html>
<html lang="nl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Pro College · 4 afleveradressen</title>
    <style>
      * { box-sizing:border-box; }
      body { background:#efefef; color:#111; font-family:Arial,Helvetica,sans-serif; margin:0; }
      .screen-actions { align-items:center; background:#fff; border-bottom:1px solid #ccc; display:flex; justify-content:space-between; padding:14px 18px; }
      .screen-actions h1 { font-size:18px; margin:0; }
      button { background:#111; border:0; border-radius:10px; color:#fff; cursor:pointer; font-size:14px; font-weight:800; padding:11px 18px; }
      button.secondary { background:#fff; border:1px solid #aaa; color:#111; margin-right:8px; }
      main { background:#fff; margin:18px auto; max-width:820px; min-height:190mm; padding:12mm; }
      header { align-items:flex-end; border-bottom:3px solid #111; display:flex; justify-content:space-between; padding-bottom:5mm; }
      header h1 { font-size:22pt; line-height:1; margin:0; }
      header p { font-size:9pt; font-weight:700; margin:2mm 0 0; }
      .totals { text-align:right; }
      .totals strong { display:block; font-size:16pt; }
      .totals span { font-size:9pt; font-weight:800; }
      table { border-collapse:collapse; margin-top:6mm; table-layout:fixed; width:100%; }
      th { border-bottom:2px solid #111; font-size:8pt; padding:2mm; text-align:left; text-transform:uppercase; }
      td { border-bottom:1px solid #aaa; font-size:9pt; line-height:1.2; padding:3mm 2mm; vertical-align:middle; }
      td.number { font-size:11pt; font-weight:900; text-align:center; width:10mm; }
      td strong { display:block; font-size:11pt; }
      td span { display:block; font-size:8.5pt; margin-top:1mm; }
      th:nth-child(1) { width:10mm; }
      th:nth-child(3) { width:24mm; }
      th:nth-child(4) { width:38mm; }
      th:nth-child(5) { width:16mm; text-align:center; }
      td.quantity { font-size:13pt; font-weight:900; }
      td.check { text-align:center; }
      td.check span { border:1.5px solid #111; display:inline-block; height:6mm; width:6mm; }
      .note { border:1.5px solid #111; font-size:9pt; font-weight:800; margin-top:6mm; padding:3mm; }
      @media print {
        @page { margin:10mm; size:A4 portrait; }
        body { background:#fff; }
        .screen-actions { display:none; }
        main { margin:0; max-width:none; min-height:0; padding:0; }
      }
    </style>
  </head>
  <body>
    <div class="screen-actions">
      <h1>Pro College · 4 afleveradressen</h1>
      <div>
        <button type="button" class="secondary" onclick="if (window.opener) window.close(); else window.history.back();">Terug</button>
        <button type="button" onclick="window.print()">Afdrukken</button>
      </div>
    </div>
    <main>
      <header>
        <div>
          <h1>Pro College · deelleveringen</h1>
          <p>${escapeHtml(formatReceiptDateLabel(input.plan.date))} · hoofd-bon ${escapeHtml(sourceNumber)}</p>
        </div>
        <div class="totals">
          <strong>${specialProCollegeDeliveryPieceCount()} petit gateaux</strong>
          <span>verdeeld over 4 adressen</span>
        </div>
      </header>
      <table>
        <thead><tr><th>#</th><th>Locatie en adres</th><th>Aantal</th><th>Route</th><th>Klaar</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p class="note">De originele Pro College-bon blijft intact. Deze vier deelbonnen zijn alleen voor laden en afleveren en tellen niet opnieuw mee in omzet of productie.</p>
    </main>
  </body>
</html>`;
}

function openSpecialProCollegeDeliverySheet(
  plan: DayPlan,
  sourceReceipt: ReceiptSummary | null
) {
  const printHtml = createSpecialProCollegeDeliveryPrintHtml({
    plan,
    sourceReceipt,
  });
  const printUrl = URL.createObjectURL(
    new Blob([printHtml], { type: "text/html;charset=utf-8" })
  );
  const printWindow = window.open(printUrl, "_blank", "width=900,height=800");
  if (!printWindow) {
    URL.revokeObjectURL(printUrl);
    window.alert("Overzicht kon niet geopend worden.");
    return;
  }

  printWindow.focus();
  window.setTimeout(() => URL.revokeObjectURL(printUrl), 60_000);
}

function createReceiptPrintHtml(input: {
  notes: string[];
  receipt: ReceiptSummary;
  selectedPlan: DayPlan;
}) {
  const { notes, receipt, selectedPlan } = input;
  const receiptNumber = receipt.receiptNumber || receipt.id;
  const displayLines = receipt.lines
    .map(normalizeKnownReceiptLine)
    .filter((line) => !shouldDropReceiptLine(line));
  const title = `Contantbon ${receiptNumber}`;
  const rowsHtml = displayLines
    .map((line) => {
      const total = receiptLineTotal(line);
      const optionClass = isProductOptionLine(line) ? " option" : "";

      return `<tr class="${optionClass}">
        <td>${escapeHtml(line.quantity)}</td>
        <td>${escapeHtml(line.articleNumber || "")}</td>
        <td>
          <strong>${escapeHtml(line.description)}</strong>
          ${line.note ? `<small>${escapeHtmlLines(line.note)}</small>` : ""}
        </td>
        <td>${line.unitPrice !== undefined ? escapeHtml(formatReceiptMoney(line.unitPrice)) : ""}</td>
        <td>${total !== undefined ? escapeHtml(formatReceiptMoney(total)) : ""}</td>
      </tr>`;
    })
    .join("");
  const notesHtml = notes.length
    ? `<section class="notes">${notes.map((note) => `<p>${escapeHtmlLines(note)}</p>`).join("")}</section>`
    : "";
  const deliveryWarningHtml = receipt.deliveryWarning
    ? `<p class="delivery-warning"><strong>! Controleer bezorgadres</strong><br>${escapeHtml(receipt.deliveryWarning.replace(/^Controleer bezorgadres:\s*/i, ""))}</p>`
    : "";
  const target = fulfillmentTargetFor(receipt);

  return `<!doctype html>
<html lang="nl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <style>
      * { box-sizing: border-box; }
      body {
        background: #f4f1ec;
        color: #111;
        font-family: Arial, Helvetica, sans-serif;
        margin: 0;
      }
      .screen-actions {
        align-items: center;
        background: #171512;
        color: #fff;
        display: flex;
        gap: 12px;
        justify-content: space-between;
        padding: 12px 16px;
      }
      .screen-actions h1 {
        font-size: 16px;
        margin: 0;
      }
      .action-buttons {
        display: flex;
        gap: 8px;
      }
      button {
        background: #fff;
        border: 1px solid #fff;
        color: #171512;
        cursor: pointer;
        font: 800 12px Arial, Helvetica, sans-serif;
        padding: 8px 12px;
        text-transform: uppercase;
      }
      button.secondary {
        background: transparent;
        color: #fff;
      }
      main {
        margin: 0 auto;
        max-width: 210mm;
        min-height: 297mm;
        padding: 12mm;
      }
      .receipt {
        background: #fff;
        border: 1px solid #111;
        box-shadow: 0 12px 36px rgba(0,0,0,0.12);
        min-height: 270mm;
        padding: 10mm;
      }
      .top {
        border: 2px solid #111;
        border-bottom-width: 7px;
        display: grid;
        gap: 10mm;
        grid-template-columns: 1fr auto 1fr;
        padding: 4mm 6mm;
      }
      .top h1 {
        font-size: 28pt;
        line-height: 1;
        margin: 0;
        text-align: center;
      }
      .top p {
        font-size: 10pt;
        font-weight: 800;
        line-height: 1.15;
        margin: 0;
      }
      .top .right {
        text-align: right;
      }
      .meta {
        display: grid;
        gap: 8mm;
        grid-template-columns: minmax(0,1fr) auto;
        padding: 8mm 2mm 7mm;
      }
      .customer {
        font-size: 17pt;
        font-weight: 900;
        line-height: 1.1;
        margin: 0;
      }
      .address {
        font-size: 11pt;
        font-weight: 800;
        line-height: 1.3;
        margin: 2mm 0 0;
        white-space: pre-line;
      }
      .date {
        font-size: 14pt;
        font-weight: 900;
        margin: 0;
        text-align: right;
      }
      table {
        border-collapse: collapse;
        font-size: 11pt;
        width: 100%;
      }
      th {
        border-bottom: 2px solid #bdbdbd;
        font-weight: 400;
        padding: 0 2mm 2mm;
        text-align: left;
      }
      td {
        padding: 1.1mm 2mm;
        vertical-align: top;
      }
      td:first-child {
        font-weight: 900;
        text-align: right;
        width: 16mm;
      }
      td:nth-child(2) {
        color: #333;
        width: 24mm;
      }
      th:nth-child(4),
      th:nth-child(5),
      td:nth-child(4),
      td:nth-child(5) {
        text-align: right;
        white-space: nowrap;
        width: 28mm;
      }
      tr.option td,
      tr.option strong {
        font-style: italic;
        font-weight: 400;
      }
      small {
        color: #333;
        display: block;
        font-size: 9pt;
        font-weight: 400;
        line-height: 1.25;
        margin-top: 1mm;
      }
      .total {
        border-top: 2px solid #bdbdbd;
        display: grid;
        font-size: 15pt;
        font-weight: 400;
        gap: 16mm;
        grid-template-columns: minmax(0,1fr) auto;
        margin-left: auto;
        margin-top: 5mm;
        max-width: 82mm;
        padding-top: 4mm;
      }
      .total strong {
        font-weight: 900;
      }
      .notes {
        border-top: 1px solid #d0d0d0;
        margin-top: 8mm;
        padding: 5mm 10mm 0;
        text-align: center;
      }
      .notes p {
        color: #333;
        font-size: 11pt;
        font-style: italic;
        line-height: 1.35;
        margin: 0 0 1.5mm;
      }
      .fulfillment {
        background: #f2f1ee;
        border: 1px solid #bfbcb5;
        border-left: 4px solid #bfbcb5;
        margin-top: 12mm;
        padding: 7mm;
        text-align: center;
      }
      .delivery-warning {
        background: #fff4cd;
        border: 2px solid #bf8c2d;
        color: #704811;
        padding: 4mm;
        text-align: center;
      }
      .fulfillment h2 {
        font-size: 20pt;
        line-height: 1.1;
        margin: 0;
      }
      .fulfillment p {
        font-size: 22pt;
        font-weight: 900;
        line-height: 1.12;
        margin: 2mm 0 0;
      }
      @media print {
        @page { margin: 8mm; size: A4 portrait; }
        body { background: #fff; }
        .screen-actions { display: none; }
        main {
          max-width: none;
          min-height: auto;
          padding: 0;
        }
        .receipt {
          border: 0;
          box-shadow: none;
          min-height: auto;
          padding: 0;
        }
      }
    </style>
  </head>
  <body>
    <div class="screen-actions">
      <h1>${escapeHtml(title)} · ${escapeHtml(receipt.customer)}</h1>
      <div class="action-buttons">
        <button type="button" class="secondary" onclick="if (window.opener) window.close(); else window.history.back();">Terug</button>
        <button type="button" onclick="window.print()">Afdrukken</button>
      </div>
    </div>
    <main>
      <article class="receipt">
        <header class="top">
          <div>
            <p>Strik Patisserie BV</p>
            <p>Ambachtsweg 4</p>
            <p>6581 AX&nbsp;&nbsp; MALDEN</p>
          </div>
          <div>
            <h1>Contantbon</h1>
            <p style="text-align:center;margin-top:2mm;">BON ${escapeHtml(receiptNumber)}</p>
          </div>
          <div class="right">
            <p>info@strik-patisserie.nl</p>
            <p style="margin-top:7mm;">NL36RABO0167935798</p>
          </div>
        </header>
        <section class="meta">
          <div>
            <p class="customer">${escapeHtml(receiptNumber)} ${escapeHtml(receipt.customer)}</p>
            <p class="address">${escapeHtmlLines(
              receipt.alternativeAddress || receipt.deliveryAddress || receipt.address
            )}</p>
            ${
              receipt.address &&
              receipt.address !== (receipt.alternativeAddress || receipt.deliveryAddress || receipt.address)
                ? `<p class="address" style="color:#666;font-size:9pt;font-weight:400;">Origineel adres: ${escapeHtml(receipt.address)}</p>`
                : ""
            }
          </div>
          <p class="date">${escapeHtml(formatReceiptDateLabel(selectedPlan.date))}</p>
        </section>
        <table>
          <thead>
            <tr>
              <th>Aantal</th>
              <th>Artikel</th>
              <th>Artikelomschrijving</th>
              <th>Prijs incl.</th>
              <th>Totaal</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="total">
          <strong>Totaalprijs</strong>
          <span>${
            receipt.value
              ? escapeHtml(formatReceiptMoney(receipt.value))
              : isSpecialSchoolChildReceipt(receipt)
                ? "via hoofd-bon"
                : "intern"
          }</span>
        </div>
        ${notesHtml}
        ${deliveryWarningHtml}
        <section class="fulfillment">
          <h2>${escapeHtml(fulfillmentSentenceFor(receipt))}</h2>
          ${target ? `<p>${escapeHtmlLines(target)}</p>` : ""}
        </section>
      </article>
    </main>
  </body>
</html>`;
}

function openReceiptPrintSheet(receipt: ReceiptSummary, selectedPlan: DayPlan) {
  const printWindow = window.open("", "_blank", "width=900,height=850");
  if (!printWindow) {
    window.alert("Bonvenster kon niet geopend worden.");
    return;
  }

  const displayLines = receipt.lines
    .map(normalizeKnownReceiptLine)
    .filter((line) => !shouldDropReceiptLine(line));

  printWindow.document.write(
    createReceiptPrintHtml({
      notes: visibleReceiptNotes(receipt, displayLines),
      receipt,
      selectedPlan,
    })
  );
  printWindow.document.close();
  printWindow.focus();
}

function buildBakeryProductionTotals(
  receipts: ReceiptSummary[]
): BakeryProductionTotals {
  return receipts.reduce(
    (totals, receipt) => {
      if (isInternalReceiptSummary(receipt)) return totals;

      receipt.lines.forEach((line) => {
        const quantity = numericQuantity(line.quantity);

        if (isAssortedPastryLine(line)) {
          totals.assortedPastry += quantity;
        }
        if (isPetitFourLine(line)) {
          totals.petitFours += quantity;
        }
        if (!isWeddingCakeLine(line) && isMarzipanOrCreamCakeLine(line)) {
          totals.marzipanAndCreamCakes += quantity;
        }
      });

      return totals;
    },
    {
      assortedPastry: 0,
      petitFours: 0,
      marzipanAndCreamCakes: 0,
    }
  );
}

function isIceTubLineDescription(description: string) {
  const text = normalizedLineDescription(description);

  if (/\bijstaart\b|\bijs\s+taart\b|\bijsgebak\b/.test(text)) return false;

  return (
    /\bijssalon\b/.test(text) ||
    /\bschepijs\b/.test(text) ||
    /\broomijs\b/.test(text) ||
    /\bijs\s*(?:bak|bakken|5\s*l|5l|liter|ltr|smaak|smaken)\b/.test(text)
  );
}

function calculateIceTubTotal(receipts: ReceiptSummary[]) {
  return receipts.reduce(
    (total, receipt) => total + iceTubCountForReceipt(receipt),
    0
  );
}

function isInternalReceiptSummary(receipt: ReceiptSummary) {
  return receipt.tags.includes("intern") || receipt.tags.includes("winkel");
}

function isIceReceiptSummary(receipt: ReceiptSummary) {
  if (iceTubCountForReceipt(receipt) > 0) return true;

  const text = receiptSearchText(receipt);
  return (
    receipt.tags.includes("ijs") &&
    /\bijssalon\b|\bijsbon\b|\bijs\s*bestelling\b|\bijs\s+5\s*l\b/i.test(text)
  );
}

function isShopReceipt(receipt: ReceiptSummary) {
  return receipt.tags.includes("winkel") || isInternalShopCustomer(receipt.customer);
}

function shopKeyForText(value: string): ShopKey | "" {
  const text = value.toLowerCase();
  if (text.includes("heyendaalseweg") || text.includes("heyendaal")) {
    return "heyendaalseweg";
  }
  if (text.includes("daalseweg")) return "daalseweg";
  if (text.includes("ziekerstraat")) return "ziekerstraat";
  if (text.includes("lent")) return "lent";

  return "";
}

function shopKeyForReceipt(receipt: ReceiptSummary): ShopKey | "" {
  return shopKeyForText(
    [
      receipt.customer,
      receipt.address,
      receipt.deliveryAddress,
      receipt.alternativeAddress || "",
      receipt.pickupLocation || "",
      receipt.customerNote,
      receipt.internalNote,
    ].join(" ")
  );
}

function shopLabelForKey(key: string) {
  const meta = shopRouteMeta[key as ShopKey];
  if (meta) return meta.label;

  return "Winkel";
}

function routeDeadlineMinutes(receipt: ReceiptSummary) {
  return deliveryWindow(receiptOperationalTime(receipt)).latest ?? 9999;
}

function routeTimeLabel(receipt: ReceiptSummary) {
  const time = receiptOperationalTime(receipt);
  if (!time) return "tijd check";

  return time;
}

function hasExplicitEarlyInstruction(receipt: ReceiptSummary) {
  return /extra vroeg|voor winkelopening|voor opening|v[oó]or 8|v[oó]or 08|07:\d{2}/i.test(
    receiptSearchText(receipt)
  );
}

function isRouteDelivery(receipt: ReceiptSummary) {
  if (isInternalReceiptSummary(receipt) || isIceReceiptSummary(receipt)) return false;
  return receiptFulfillment(receipt) !== "afhalen";
}

function isEarlyException(receipt: ReceiptSummary) {
  return isRouteDelivery(receipt) && hasExplicitEarlyInstruction(receipt);
}

function receiptPastryUnits(receipt: ReceiptSummary) {
  return receipt.lines.reduce((total, line) => {
    if (!/gebak|petit|taart|vlaai|tompouce|soes|cake/i.test(line.description)) {
      return total;
    }

    return total + numericQuantity(line.quantity);
  }, 0);
}

function isLargeReceipt(receipt: ReceiptSummary) {
  return (
    receipt.tags.includes("groot") ||
    receiptPastryUnits(receipt) >= 30 ||
    receipt.lines.some((line) => numericQuantity(line.quantity) >= 30)
  );
}

function isEarlyPackingReceipt(receipt: ReceiptSummary) {
  return routeDeadlineMinutes(receipt) <= 600 || hasExplicitEarlyInstruction(receipt);
}

function isCriticalReceipt(receipt: ReceiptSummary) {
  return (
    isPriorityEarlyDelivery(receipt) ||
    (receipt.tags.includes("zorg") && !isFlexibleLateDelivery(receipt)) ||
    receipt.tags.some((tag) => tag.startsWith("levering ")) ||
    hasExplicitEarlyInstruction(receipt)
  );
}

function receiptStopBadges(receipt: ReceiptSummary) {
  const badges: string[] = [];
  const fulfillment = receiptFulfillment(receipt);
  const iceTubs = iceTubCountForReceipt(receipt);

  if (receipt.oliebollenLoad) badges.push("oliebollen");
  if (fulfillment === "afhalen") badges.push("afhaal");
  if (receipt.deliveryWarning) badges.push("! controleer adres");
  if (receipt.tags.includes("vaste klant")) badges.push("vast");
  if (isIceReceiptSummary(receipt)) badges.push("ijs");
  if (iceTubs > 0) badges.push(`${iceTubs} ijs`);
  if (isLargeReceipt(receipt)) badges.push("groot");
  if (isPriorityEarlyDelivery(receipt)) badges.push("vroeg");
  if (isCriticalReceipt(receipt)) badges.push("tijd");
  if (receipt.tags.includes("zorg")) badges.push("zorg");
  if (receipt.value) badges.push(formatCurrency(receipt.value));

  return badges.slice(0, 3);
}

function receiptFixedRouteHint(receipt: ReceiptSummary) {
  const match = [receipt.internalNote, receipt.customerNote]
    .join(" · ")
    .match(/Vaste route:\s*([^·]+)/i);
  if (!match) return "";

  return match[1].replace(/\s+/g, " ").trim().slice(0, 110);
}

function receiptInternalRouteNotes(receipt: ReceiptSummary) {
  const source = [receipt.internalNote, receipt.customerNote]
    .join(" · ")
    .split(/\s+·\s+/)
    .map((part) => part.replace(/^Regie:\s*/i, "").trim())
    .filter((part) => /^Vaste\s+(?:route|levertijd)\s*:?/i.test(part));
  const seen = new Set<string>();

  return source.filter((part) => {
    const key = normalizeMatchText(part);
    if (!key || seen.has(key)) return false;

    seen.add(key);
    return true;
  });
}

function routeLearningKeyPart(value: string) {
  return normalizeMatchText(value)
    .replace(/\b(?:voor\s+)?\d{1,2}:\d{2}\b/g, " ")
    .replace(/\beur\s+\d+(?:[,.]\d+)?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 90);
}

function routeLearningKeyForReceipt(receipt: ReceiptSummary, kind = "receipt") {
  const customer = routeLearningKeyPart(receipt.customer);
  const target = routeLearningKeyPart(receiptTargetLine(receipt));
  const receiptKind =
    kind === "ice" || isIceReceiptSummary(receipt) ? "ice" : "receipt";

  return `${receiptKind}:${customer || "klant"}:${target || "adres-check"}`;
}

function routeLearningStopForKey(
  routeLearning: RouteLearningSummary | null,
  key: string
) {
  if (!routeLearning) return null;

  return routeLearning.stops.find((stop) => stop.key === key) || null;
}

function routeLearningStopForReceipt(
  routeLearning: RouteLearningSummary | null,
  receipt: ReceiptSummary,
  kind = "receipt"
) {
  const exactStop = routeLearningStopForKey(
    routeLearning,
    routeLearningKeyForReceipt(receipt, kind)
  );
  // A customer's other delivery address is not evidence for this destination.
  return exactStop;
}

function busIdFromVehicleName(vehicle: string): BusId | "" {
  const text = vehicle.toLowerCase();
  if (/\bbus\s*a\b/.test(text)) return "A";
  if (/\bbus\s*b\b/.test(text)) return "B";

  return "";
}

// C and D are reserved vehicles, never options for the automatic A/B allocator.
function plannedBusId(vehicle: string): PlannedBusId | "" {
  return vehicle === "Bus C" ? "C" : vehicle === "Bus D" ? "D" : busIdFromVehicleName(vehicle);
}

function learnedBusForReceipt(
  routeLearning: RouteLearningSummary | null,
  receipt: ReceiptSummary
) {
  const learnedStop = routeLearningStopForReceipt(routeLearning, receipt);
  if (!learnedStop) return null;

  const bus = busIdFromVehicleName(learnedStop.preferredVehicle);
  if (!bus) return null;

  return {
    bus,
    samples: learnedStop.samples,
  };
}

function routeLearningPairSamples(
  routeLearning: RouteLearningSummary | null,
  fromKey: string,
  toKey: string
) {
  if (!routeLearning || !fromKey || !toKey) return 0;

  const key = `${fromKey}->${toKey}`;
  return routeLearning.pairs.find((pair) => pair.key === key)?.samples || 0;
}

function routeStopForReceipt(receipt: ReceiptSummary, prefix = ""): RouteStop {
  const target = receiptTargetLine(receipt);
  const time = routeTimeLabel(receipt);
  const fixedRouteHint = receiptFixedRouteHint(receipt);

  return {
    id: `${prefix}${receipt.id}`,
    sourceId: `receipt:${receipt.id}`,
    learningKey: routeLearningKeyForReceipt(receipt),
    learningLabel: receipt.customer,
    learningTarget: target,
    learningKind: "receipt",
    label: receipt.customer,
    detail: [time, target, fixedRouteHint ? `vast: ${fixedRouteHint}` : "", receipt.oliebollenLoad]
      .filter(Boolean)
      .join(" · "),
    badges: receiptStopBadges(receipt),
  };
}

function groupShopStops(
  receipts: ReceiptSummary[],
  shopKeys: ShopKey[],
  pairedIceReceipts: ReceiptSummary[]
): RouteStop[] {
  return shopKeys
    .map((shopKey) => {
      const shopMeta = shopRouteMeta[shopKey];
      const stopLabel = shopMeta.label;
      const shopReceipts = receipts.filter(
        (receipt) =>
          isShopReceipt(receipt) &&
          !isIceReceiptSummary(receipt) &&
          shopKeyForReceipt(receipt) === shopKey
      );
      const pickupReceipts = receipts.filter(
        (receipt) =>
          receiptFulfillment(receipt) === "afhalen" &&
          shopKeyForReceipt(receipt) === shopKey
      );
      const iceReceipts = pairedIceReceipts.filter(
        (receipt) => shopKeyForReceipt(receipt) === shopKey
      );
      const iceTubs = iceReceipts.reduce(
        (total, receipt) => total + iceTubCountForReceipt(receipt),
        0
      );
      const pastryUnits = shopReceipts.reduce(
        (total, receipt) => total + receiptPastryUnits(receipt),
        0
      );

      const detailParts = [shopMeta.address];
      if (shopReceipts.length) detailParts.push(`${shopReceipts.length} winkelbon`);
      if (pastryUnits) detailParts.push(`${formatCompactNumber(pastryUnits)} gebak/taart`);
      if (pickupReceipts.length) detailParts.push(`${pickupReceipts.length} afhaal`);
      if (iceTubs) detailParts.push(`${iceTubs} ijs / ${Math.ceil(iceTubs / 3)} tempex`);
      if (!shopReceipts.length && !pickupReceipts.length && !iceTubs) {
        detailParts.push("vaste winkelstop");
      }

      return {
        id: `shop-${shopKey}`,
        sourceId: `shop:${shopKey}`,
        learningKey: `shop:${shopKey}`,
        learningLabel: stopLabel,
        learningTarget: shopMeta.address,
        learningKind: "shop" as const,
        label: stopLabel,
        detail: detailParts.join(" · "),
        badges: [
          "winkel",
          ...(pastryUnits >= 80 || shopReceipts.length >= 2 ? ["druk"] : []),
        ],
      };
    });
}

function fixedShopStop(input: { receipts: ReceiptSummary[]; shopKey: ShopKey; label: string }): RouteStop {
  const stop = groupShopStops(input.receipts, [input.shopKey], [])[0];
  return { ...stop, label: input.label, learningLabel: input.label };
}

function fixedShopIceStops(input: {
  receipts: ReceiptSummary[];
  shopKey: ShopKey;
  label: string;
}): RouteStop[] {
  const shopMeta = shopRouteMeta[input.shopKey];
  const iceReceipts = input.receipts.filter(
    (receipt) =>
      isIceReceiptSummary(receipt) &&
      shopKeyForReceipt(receipt) === input.shopKey
  );
  if (!iceReceipts.length) return [];
  const iceTubs = iceReceipts.reduce(
    (total, receipt) => total + iceTubCountForReceipt(receipt),
    0
  );
  const detail = iceTubs
    ? `${shopMeta.address} · ${iceTubs} ijs / ${Math.ceil(iceTubs / 3)} tempex`
    : `${shopMeta.address} · ijsbon aanwezig`;

  return [{
    id: `shop-${input.shopKey}-ice`,
    sourceId: `shop:${input.shopKey}:ice`,
    learningKey: `shop:${input.shopKey}:ice`,
    learningLabel: input.label,
    learningTarget: shopMeta.address,
    learningKind: "ice",
    label: input.label,
    detail,
    badges: ["winkel", "ijs", ...(iceTubs ? [`${iceTubs} ijs`] : [])],
  }];
}

function shopEmballageStop(shopKey: ShopKey): RouteStop {
  const shopMeta = shopRouteMeta[shopKey];

  return {
    id: `shop-${shopKey}-emballage`,
    sourceId: `shop:${shopKey}:emballage`,
    learningKey: `shop:${shopKey}:emballage`,
    learningLabel: `${shopMeta.label} · emballage`,
    learningTarget: shopMeta.address,
    learningKind: "shop",
    label: `${shopMeta.label} · emballage`,
    detail: `${shopMeta.address} · alleen indien er tijd is`,
    badges: ["emballage", "indien tijd"],
  };
}

function isLentEmballageStop(stop: RouteStop) {
  return routeStopSourceKey(stop) === "shop:lent:emballage";
}

function isLentEmballageAreaRouteStop(stop: RouteStop) {
  if (stop.learningKind !== "receipt") return false;

  return /(?:^| )(?:dries en co|dries co|dries|lent|elst|bemmel|gendt)(?: |$)/.test(
    normalizeMatchText(
      [stop.label, stop.learningLabel || "", stop.learningTarget || "", stop.detail].join(
        " "
      )
    )
  );
}

function placeLentEmballageAfterLastAreaStop(stops: RouteStop[]) {
  const emballageStop = stops.find(isLentEmballageStop);
  if (!emballageStop) return stops;

  const stopsWithoutEmballage = stops.filter(
    (stop) => !isLentEmballageStop(stop)
  );
  const lastAreaStopIndex = stopsWithoutEmballage.findLastIndex(
    isLentEmballageAreaRouteStop
  );

  if (lastAreaStopIndex < 0) return [...stopsWithoutEmballage, emballageStop];

  return [
    ...stopsWithoutEmballage.slice(0, lastAreaStopIndex + 1),
    emballageStop,
    ...stopsWithoutEmballage.slice(lastAreaStopIndex + 1),
  ];
}

function isVermaatReceipt(receipt: ReceiptSummary) {
  return /(?:^| )vermaat(?: |$)/.test(receiptRouteIdentityText(receipt));
}

function isRadboudUniversityReceipt(receipt: ReceiptSummary) {
  return /(?:^| )(?:radboud universiteit|universiteit radboud|ru|aula|berchmanianum|catering refter|refter|coffeecorner ub|coffee corner ub|cultuur cafe|giga bite|grand cafe de iris|de iris|het gerecht|huize heyendael|panama|sportsbar the yard|the yard)(?: |$)/.test(
    receiptRouteIdentityText(receipt)
  );
}

function isRadboudUmcReceipt(receipt: ReceiptSummary) {
  const text = receiptRouteIdentityText(receipt);

  return (
    !isVermaatReceipt(receipt) &&
    !isRadboudUniversityReceipt(receipt) &&
    /(?:^| )(?:radboud umc|raboud umc|umc radboud|umc)(?: |$)/.test(text)
  );
}

function isHanReceipt(receipt: ReceiptSummary) {
  return /(?:^| )(?:hogeschool arnhem nijmegen|hoge school arnhem nijmegen|han|academie paramedische studies)(?: |$)/.test(
    receiptRouteIdentityText(receipt)
  );
}

function routeStopForRadboudUniversity(
  receipt: ReceiptSummary,
  prefix = ""
): RouteStop {
  const stop = routeStopForReceipt(receipt, prefix);
  const fixedRouteHint = receiptFixedRouteHint(receipt);

  return {
    ...stop,
    detail: [
      "voor 09:30",
      receiptTargetLine(receipt),
      fixedRouteHint ? `vast: ${fixedRouteHint}` : "",
    ]
      .filter(Boolean)
      .join(" · "),
    badges: Array.from(new Set(["vroeg", "tijd", ...stop.badges])).slice(0, 3),
  };
}

function busForShopKey(key: string): BusId | "" {
  if (key === "daalseweg" || key === "lent") return "A";
  if (key === "heyendaalseweg" || key === "ziekerstraat") return "B";

  return "";
}

function isCenterRouteText(text: string) {
  const normalizedText = normalizeMatchText(text);

  return /(?:^| )(centrum|credible|restaurant steven|hertogstraat|grote markt|plein 1944|marienburg|molenstraat|burchtstraat|broerstraat|koningstraat|houtstraat|waalkade|kelfkensbos|ganzenheuvel|augustijnenstraat|van welderenstraat|in de betouwstraat|lange hezelstraat|stikke hezelstraat|bloemerstraat|smetiusstraat|oranjesingel|oranje singel|keizer karelplein)(?: |$)/.test(
    normalizedText
  );
}

const cityRoutePostcodes = new Set([
  "6511",
  "6521",
  "6522",
  "6523",
  "6524",
  "6525",
  "6526",
  "6571",
  "6572",
]);
const outsideRoutePostcodes = new Set([
  "6512",
  "6531",
  "6532",
  "6533",
  "6534",
  "6535",
  "6536",
  "6537",
  "6538",
  "6541",
  "6542",
  "6543",
  "6544",
  "6545",
  "6546",
  "6663",
  "6678",
  "6681",
]);

function routePostcodeForText(value: string) {
  return value.match(/(?:^|\D)(\d{4})\s?[a-z]{2}(?:\D|$)/i)?.[1] || "";
}

function isCityRouteEfficiencyException(receipt: ReceiptSummary) {
  return /(?:^| )(?:bakkerij )?koenen(?: |$)/.test(
    receiptRouteIdentityText(receipt)
  );
}

function nijmegenRouteZoneForReceipt(
  receipt: ReceiptSummary
): NijmegenRouteZone {
  const identityText = receiptRouteIdentityText(receipt);
  const postcode = routePostcodeForText(receiptSearchText(receipt));

  // De routekaart is de basis, maar een adres dat logisch op de doorsteek ligt
  // mag met de efficiënte route mee. Koenen ligt tussen Heyendaal en Daalseweg.
  if (isCityRouteEfficiencyException(receipt)) return "city-red";

  if (
    isCenterRouteText(identityText) ||
    /(?:^| )(?:radboud|heyendaal|heyendaalseweg|daalseweg|han|kapittelweg|geert groote|brakkenstein|galgenveld|hunnerberg|nijmegen oost|maartenskliniek|sint maartens|berg en dal|beek ubbergen|ubbergen|oude kleefsebaan)(?: |$)/.test(
      identityText
    ) || cityRoutePostcodes.has(postcode)
  ) {
    return "city-red";
  }

  if (
    /(?:^| )(?:ziekerstraat|nijmegen west|waterkwartier|wolfskuil|hees|heseveld|neerbosch|dukenburg|lindenholt|hatert|hazenkamp|goffert|jonkerbos|sanadome|cwz|lent|oosterhout|bemmel|dries en co|dries co|elst)(?: |$)/.test(
      identityText
    ) ||
    outsideRoutePostcodes.has(postcode)
  ) {
    return "outside-blue";
  }

  // Sint Annastraat zelf en de verder gelegen gele gebieden blijven bewust
  // flexibel. Hun indeling wordt hieronder berekend op extra rijtijd en
  // verwachte terugkomst, niet op een vaste windrichting.
  return "flex-yellow";
}

function preferredBusForReceipt(receipt: ReceiptSummary): BusId | "" {
  const routeZone = nijmegenRouteZoneForReceipt(receipt);
  if (routeZone === "city-red") return "A";
  if (routeZone === "outside-blue") return "B";

  const text = receiptSearchText(receipt);
  if (isCenterRouteText(text)) return "B";

  const clusterKey = outsideClusterKeyForReceipt(receipt);
  if (
    clusterKey === "molenhoek-groesbeek" ||
    clusterKey === "berg-en-dal" ||
    clusterKey === "oost-buiten" ||
    clusterKey === "land-van-cuijk"
  ) {
    return "A";
  }
  if (
    clusterKey === "jonkerbos" ||
    clusterKey === "west-buiten" ||
    clusterKey === "noord-buiten"
  ) {
    return "B";
  }

  if (
    /radboud|heyendaal|han\b|kapittelweg|geert groote|maartenskliniek|brakkenstein|berg en dal|beek|ubbergen|groesbeek|malden|molenhoek|oost/.test(
      text
    )
  ) {
    return "A";
  }
  if (
    /ziekerstraat|centrum|lent|waalkade|jonkerbos|sanadome|cwz|goffert|crematorium|thermen|berendonck|wijchen|beuningen|oosterhout|bemmel|elst|arnhem|noord/.test(
      text
    )
  ) {
    return "B";
  }

  return "";
}

function outsideClusterKeyForReceipt(receipt: ReceiptSummary) {
  const text = `${receipt.customer} ${receiptTargetLine(receipt)}`.toLowerCase();
  const normalizedText = normalizeMatchText(text);

  if (/jonkerbos|sanadome|cwz|goffert|crematorium|nxp|novio tech|douglas/.test(text)) {
    return "jonkerbos";
  }
  if (/thermen|berendonck|wijchen|beuningen|winssen/.test(text)) {
    return "west-buiten";
  }
  if (
    /(?:^| )(jachtslot|mookerheide|molenhoek|heumensebaan|groesbeek|hopmans|hoge horst)(?: |$)/.test(
      normalizedText
    )
  ) {
    return "molenhoek-groesbeek";
  }
  if (/berg en dal|oude kleefsebaan|beek|ubbergen/.test(text)) {
    return "berg-en-dal";
  }
  if (/malden|heumen/.test(text)) {
    return "oost-buiten";
  }
  if (/grave|cuijk|gennep|ottersum|heijen/.test(text)) {
    return "land-van-cuijk";
  }
  if (/gendt|huigensstraat|bemmel|elst|arnhem|oosterhout/.test(text)) {
    return "noord-buiten";
  }

  return "";
}

function weekdayForIsoDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return -1;

  return new Date(year, month - 1, day).getDay();
}

function isMondayOrThursday(date: string) {
  const weekday = weekdayForIsoDate(date);

  return weekday === 1 || weekday === 4;
}

function routeDistance(first: RoutePoint, second: RoutePoint) {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function routePointForShopKey(shopKey: ShopKey | "") {
  if (!shopKey) return null;

  return shopRouteMeta[shopKey].point;
}

function routePointForSearchText(value: string): RoutePoint {
  const text = normalizeMatchText(value);
  const postcode = routePostcodeForText(value);

  if (/\bwinssen\b/.test(text) || postcode === "6645") return { x: -4.7, y: 6.7 };
  if (/dries|elst/.test(text)) return { x: -0.2, y: 8.1 };
  if (/gendt|huigensstraat|bemmel|arnhem/.test(text)) return { x: 1.1, y: 8.8 };
  if (/lent|oosterhout/.test(text)) return { x: 0.1, y: 5.9 };
  if (/(?:^| )(?:bakkerij )?koenen(?: |$)/.test(text)) {
    return { x: 0.55, y: 3.15 };
  }
  if (/credible|restaurant steven|centrum|hertogstraat|grote markt|waalkade/.test(text)) {
    return { x: -0.1, y: 3.7 };
  }
  if (/ziekerstraat|molenstraat|burchtstraat|marienburg|plein 1944/.test(text)) {
    return { x: -0.1, y: 3.4 };
  }
  if (/radboud|vermaat|umc|kapittelweg|geert groote|heyendaal/.test(text)) {
    return { x: 0.8, y: 2.7 };
  }
  if (/maartenskliniek|sint maartens|berg en dal|beek|ubbergen|oude kleefsebaan/.test(text)) {
    return { x: 1.7, y: 3.8 };
  }
  if (/sanadome|jonkerbos|cwz|goffert|nxp|novio tech|douglas/.test(text)) {
    return { x: -0.8, y: 2.1 };
  }
  if (/jachtslot|mookerheide|molenhoek|heumensebaan/.test(text)) {
    return { x: 0.8, y: -1.0 };
  }
  if (/groesbeek|hopmans|hoge horst/.test(text)) return { x: 2.2, y: 1.4 };
  if (/grave/.test(text)) return { x: -1.8, y: -3.8 };
  if (/gennep|cuijk|ottersum|heijen/.test(text)) return { x: 3.4, y: -7.2 };
  if (/malden|heumen/.test(text)) return { x: 0.2, y: 0.3 };
  if (/wijchen|beuningen|berendonck|thermen/.test(text)) {
    return { x: -2.5, y: 2.0 };
  }
  if (cityRoutePostcodes.has(postcode)) return { x: 0.85, y: 3.2 };
  if (outsideRoutePostcodes.has(postcode)) return { x: -0.65, y: 3.25 };

  // Onbekende en gele adressen starten op de scheidslijn. Zo duwt een
  // ontbrekende straatmatch ze niet stilzwijgend naar de oostkant.
  return { x: 0, y: 3.0 };
}

function receiptRoutePoint(receipt: ReceiptSummary): RoutePoint {
  const shopPoint = isShopReceipt(receipt) || receiptFulfillment(receipt) === "afhalen"
    ? routePointForShopKey(shopKeyForReceipt(receipt)) : null;
  if (shopPoint) return shopPoint;

  return routePointForSearchText(receiptTargetLine(receipt));
}

function routePointForStop(stop: RouteStop): RoutePoint {
  const sourceText = `${stop.sourceId} ${stop.learningKey || ""}`;
  const shopKey = (Object.keys(shopRouteMeta) as ShopKey[]).find((key) =>
    sourceText.includes(`shop:${key}`)
  );
  if (shopKey) return shopRouteMeta[shopKey].point;

  return routePointForSearchText(roadStopAddress(stop) || stop.label);
}

function acquisitionRouteClusterForStop(
  stop: RouteStop
): AcquisitionRouteCluster | "" {
  const sourceKey = routeStopSourceKey(stop);
  if (sourceKey.includes("shop:lent")) return "north";
  if (sourceKey.includes("shop:ziekerstraat")) return "center";
  if (
    sourceKey.includes("shop:heyendaalseweg") ||
    sourceKey.includes("shop:daalseweg")
  ) {
    return "east";
  }

  const searchText = [
    stop.label,
    stop.learningLabel || "",
    stop.learningTarget || "",
    stop.detail,
  ].join(" ");
  const postcode = routePostcodeForText(searchText);

  if (postcode === "6511") return "center";
  if (postcode === "6512") return "station";
  if (postcode === "6515") return "north";
  if (["6523", "6524", "6525", "6526"].includes(postcode)) return "east";
  if (["6531", "6532", "6533", "6534", "6535", "6536"].includes(postcode)) {
    return "south";
  }
  if (["6537", "6538"].includes(postcode)) return "dukenburg";
  if (["6541", "6542", "6543", "6544"].includes(postcode)) return "west";
  if (["6545", "6546"].includes(postcode)) return "west-hightech";
  if (["6551", "6641"].includes(postcode)) return "beuningen-weurt";

  const normalized = normalizeMatchText(searchText);
  if (/waalkade|oranjesingel|centrum|grote markt/.test(normalized)) return "center";
  if (/station|campusbaan/.test(normalized)) return "station";
  if (/lent|wendelring/.test(normalized)) return "north";
  if (/groesbeekseweg|heyendaal|wundtlaan/.test(normalized)) return "east";
  if (/jonkerbos|goffert|stadionplein|groenestraat/.test(normalized)) return "south";
  if (/wijchenseweg|takenhofplein|dukenburg/.test(normalized)) return "dukenburg";
  if (/microweg|lagelandseweg|vlotkampweg|kerkenbos/.test(normalized)) {
    return "west-hightech";
  }
  if (/weurt|beuningen|goudwerf|pieckelaan/.test(normalized)) {
    return "beuningen-weurt";
  }
  if (/energieweg|kanaalstraat|nijverheidsweg|winselingseweg|weurtseweg/.test(normalized)) {
    return "west";
  }

  return "";
}

const acquisitionAdjacentClusters: Record<
  AcquisitionRouteCluster,
  AcquisitionRouteCluster[]
> = {
  center: ["station"],
  station: ["center"],
  east: ["south"],
  south: ["east", "dukenburg"],
  dukenburg: ["south", "west"],
  west: ["dukenburg", "west-hightech", "beuningen-weurt"],
  "west-hightech": ["west", "beuningen-weurt"],
  north: [],
  "beuningen-weurt": ["west", "west-hightech"],
};

function isAcquisitionCampaignDate(
  date: string,
  campaign: AcquisitionCampaignSummary | null
) {
  return Boolean(
    campaign && date >= campaign.startDate && (!campaign.endDate || date <= campaign.endDate)
  );
}

function buildAcquisitionSuggestions(
  campaign: AcquisitionCampaignSummary | null,
  routeRounds: RouteRound[],
  date: string
): AcquisitionSuggestion[] {
  if (!campaign || !isAcquisitionCampaignDate(date, campaign)) return [];

  const deliveredStopIds = new Set(
    campaign.deliveries.map((delivery) => delivery.stopId)
  );
  const routedStopIds = new Set(
    routeRounds.flatMap((route) =>
      route.stops.flatMap((stop) => {
        const sourceKey = routeStopSourceKey(stop);
        return sourceKey.startsWith("acquisition:")
          ? [sourceKey.slice("acquisition:".length)]
          : [];
      })
    )
  );
  const routeMatches = routeRounds.flatMap((route) =>
    route.stops.flatMap((stop) => {
      const cluster = acquisitionRouteClusterForStop(stop);
      return cluster ? [{ route, stop, cluster }] : [];
    })
  );

  return campaign.stops
    .filter(
      (stop) =>
        !deliveredStopIds.has(stop.id) && !routedStopIds.has(stop.id)
    )
    .flatMap((stop) => {
      const exactMatch = routeMatches.find(
        (match) => match.cluster === stop.routeCluster
      );
      const nearbyMatch =
        exactMatch ||
        routeMatches.find((match) =>
          acquisitionAdjacentClusters[stop.routeCluster].includes(match.cluster)
        );
      if (!nearbyMatch) return [];

      return [{
        stop,
        routeId: nearbyMatch.route.id,
        routeTitle: nearbyMatch.route.title,
        vehicle: nearbyMatch.route.vehicle,
        afterStopId: nearbyMatch.stop.id,
        nearbyLabel: nearbyMatch.stop.label,
        exactMatch: Boolean(exactMatch),
      }];
    })
    .sort((first, second) => Number(second.exactMatch) - Number(first.exactMatch))
    .slice(0, 6);
}

const defaultRouteDepartureMinute = 8 * 60 + 5;
const betweenRouteLoadBufferMinutes = 10;

function clockMinuteFromText(value: string) {
  const match = value.match(/\b(\d{1,2}):(\d{2})\b/);
  if (!match) return null;

  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return null;

  return hour * 60 + minute;
}

function formatClockMinute(value: number) {
  const normalized = ((Math.round(value) % 1440) + 1440) % 1440;
  const hour = Math.floor(normalized / 60);
  const minute = normalized % 60;

  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function formatRouteDuration(value: number) {
  const minutes = Math.max(0, Math.round(value));
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;

  if (!hours) return `${remainder} min`;
  if (!remainder) return `${hours}u`;

  return `${hours}u ${remainder}m`;
}

function estimatedTravelMinutes(from: RoutePoint, to: RoutePoint) {
  const distance = routeDistance(from, to);
  if (distance < 0.15) return 0;

  return Math.max(4, Math.ceil(distance * 4.2 + 2));
}

type EstimatedRouteVisit = {
  key: string;
  point: RoutePoint;
  serviceMinutes: number;
};

function estimatedAssignmentRouteMinutes(
  shopKeys: ShopKey[],
  receipts: ReceiptSummary[]
) {
  const visits = new Map<string, EstimatedRouteVisit>();

  shopKeys.forEach((shopKey) => {
    visits.set(`shop:${shopKey}`, {
      key: `shop:${shopKey}`,
      point: shopRouteMeta[shopKey].point,
      serviceMinutes: 15,
    });
  });
  receipts.forEach((receipt) => {
    const targetKey =
      normalizeMatchText(receiptTargetLine(receipt)) || `receipt:${receipt.id}`;
    const key = `receipt:${targetKey}`;
    const serviceMinutes = isLargeReceipt(receipt) ? 8 : 5;
    const previousVisit = visits.get(key);

    visits.set(key, {
      key,
      point: receiptRoutePoint(receipt),
      serviceMinutes: Math.max(
        serviceMinutes,
        previousVisit?.serviceMinutes || 0
      ),
    });
  });

  const remaining = [...visits.values()];
  let currentPoint = depotRoutePoint;
  let minutes = 0;

  while (remaining.length) {
    let bestIndex = 0;
    let bestDistance = Number.POSITIVE_INFINITY;

    remaining.forEach((visit, index) => {
      const distance = routeDistance(currentPoint, visit.point);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestIndex = index;
      }
    });

    const [visit] = remaining.splice(bestIndex, 1);
    minutes += estimatedTravelMinutes(currentPoint, visit.point);
    minutes += visit.serviceMinutes;
    currentPoint = visit.point;
  }

  return minutes + estimatedTravelMinutes(currentPoint, depotRoutePoint);
}

function chooseBusByEstimatedRouteReturn(input: {
  receipt: ReceiptSummary;
  shopKeys: Record<BusId, ShopKey[]>;
  receipts: Record<BusId, ReceiptSummary[]>;
}) {
  const baseA = estimatedAssignmentRouteMinutes(
    input.shopKeys.A,
    input.receipts.A
  );
  const baseB = estimatedAssignmentRouteMinutes(
    input.shopKeys.B,
    input.receipts.B
  );
  const withA = estimatedAssignmentRouteMinutes(input.shopKeys.A, [
    ...input.receipts.A,
    input.receipt,
  ]);
  const withB = estimatedAssignmentRouteMinutes(input.shopKeys.B, [
    ...input.receipts.B,
    input.receipt,
  ]);

  // Totale rijtijd weegt het zwaarst. De laatste 20% voorkomt dat één bus
  // veel later terugkomt wanneer beide opties vrijwel even efficiënt zijn.
  const scoreA = withA + baseB + Math.max(withA, baseB) * 0.2;
  const scoreB = baseA + withB + Math.max(baseA, withB) * 0.2;

  if (Math.abs(scoreA - scoreB) < 0.75) {
    return baseA <= baseB ? "A" : "B";
  }

  return scoreA < scoreB ? "A" : "B";
}

function splitReceiptsByEstimatedRouteReturn(input: {
  receipts: ReceiptSummary[];
  shopKeys: Record<BusId, ShopKey[]>;
  baseReceipts: Record<BusId, ReceiptSummary[]>;
}) {
  const assigned: Record<BusId, ReceiptSummary[]> = { A: [], B: [] };

  sortDeliveryReceipts(input.receipts).forEach((receipt) => {
    const bus = chooseBusByEstimatedRouteReturn({
      receipt,
      shopKeys: input.shopKeys,
      receipts: {
        A: [...input.baseReceipts.A, ...assigned.A],
        B: [...input.baseReceipts.B, ...assigned.B],
      },
    });

    assigned[bus].push(receipt);
  });

  return assigned;
}

function estimatedServiceMinutes(stop: RouteStop) {
  if(Number.isFinite(stop.serviceMinutes)&&stop.serviceMinutes!>=0&&stop.serviceMinutes!<=90)return stop.serviceMinutes!;
  if (isLentEmballageStop(stop)) return 7;
  if (stop.learningKind === "shop") return 15;
  if (stop.learningKind === "ice") return 5;
  if (stop.learningKind === "check") return 4;
  if (stop.badges.includes("druk") || stop.badges.includes("groot")) return 8;

  return 5;
}

function shopVisitKey(stop: RouteStop) {
  if (isLentEmballageStop(stop)) return "";

  const sourceText = `${stop.sourceId} ${stop.learningKey || ""}`;
  const shopKey = (Object.keys(shopRouteMeta) as ShopKey[]).find((key) =>
    sourceText.includes(`shop:${key}`)
  );

  return shopKey && stop.learningKind === "shop" ? shopKey : "";
}

function buildRouteTiming(route: RouteRound, departureMinute: number): RouteTiming {
  let currentMinute = departureMinute;
  let currentPoint = depotRoutePoint;
  let previousShopVisitKey = "";
  let previousStop:RouteStop|undefined;
  const stops = route.stops.map((stop) => {
    const nextPoint = routePointForStop(stop);
    const roadMinutes=roadLegMinutes(route.road,previousStop?.id||DEPOT_ID,stop.id,previousStop?.location,stop.location);
    const estimate=estimatedTravelMinutes(currentPoint,nextPoint);
    const address = roadStopAddress(stop).trim().toLowerCase();
    const sameAddress = previousStop && (stop.location && previousStop.location
      ? stop.location.id === previousStop.location.id
      : /\d/.test(address) && address === roadStopAddress(previousStop).trim().toLowerCase());
    const travelMinutes = roadMinutes ?? (sameAddress ? 0 : Math.max(4, estimate));
    // Delivery windows remain visible, but never insert waiting into route times.
    const arrivalMinute = currentMinute + travelMinutes;
    const currentShopVisitKey = shopVisitKey(stop);
    const combinedWithPrevious = Boolean(
      currentShopVisitKey &&
        previousShopVisitKey === currentShopVisitKey &&
        travelMinutes === 0
    );
    const serviceMinutes = combinedWithPrevious
      ? 0
      : estimatedServiceMinutes(stop);

    currentMinute = arrivalMinute + serviceMinutes;
    currentPoint = nextPoint;
    previousShopVisitKey = currentShopVisitKey;
    previousStop=stop;

    return {
      roadBased:roadMinutes!==null,
      arrivalMinute,
      departureMinute: currentMinute,
      travelMinutes,
      serviceMinutes,
      combinedWithPrevious,
    };
  });
  const returnMinute = currentMinute + (roadLegMinutes(route.road,previousStop?.id||DEPOT_ID,DEPOT_ID,previousStop?.location) ?? estimatedTravelMinutes(currentPoint,depotRoutePoint));

  return {
    departureMinute,
    returnMinute,
    stops,
  };
}

function buildRouteGroupTimings(
  routes: RouteRound[],
  departureOverride = ""
) {
  const timings = new Map<string, RouteTiming>();
  let nextDepartureMinute =
    clockMinuteFromText(departureOverride) ?? defaultRouteDepartureMinute;

  routes.forEach((route, index) => {
    const explicitDeparture = clockMinuteFromText(route.departure);
    const departureMinute =
      index === 0
        ? clockMinuteFromText(departureOverride) ??
          explicitDeparture ??
          defaultRouteDepartureMinute
        : explicitDeparture ?? nextDepartureMinute;
    const timing = buildRouteTiming(route, departureMinute);

    timings.set(route.id, timing);
    if (route.stops.length > 0) {
      nextDepartureMinute = timing.returnMinute + betweenRouteLoadBufferMinutes;
    }
  });

  return timings;
}

function isRadboudReceipt(receipt: ReceiptSummary) {
  return (
    isVermaatReceipt(receipt) ||
    isRadboudUniversityReceipt(receipt) ||
    isRadboudUmcReceipt(receipt)
  );
}

function isSintMaartenskliniekReceipt(receipt: ReceiptSummary) {
  return /(?:^| )(?:maartenskliniek|sint maartens)(?: |$)/.test(
    receiptRouteIdentityText(receipt)
  );
}

function isDriesElstReceipt(receipt: ReceiptSummary) {
  return /(?:^| )(?:dries en co|dries co|dries|elst)(?: |$)/.test(
    receiptRouteIdentityText(receipt)
  );
}

function isLentEmballageAreaReceipt(receipt: ReceiptSummary) {
  if (!isRouteDelivery(receipt) || isShopReceipt(receipt)) return false;
  if (isDriesElstReceipt(receipt)) return true;

  return /(?:^| )(?:lent|bemmel|gendt)(?: |$)/.test(
    receiptRouteIdentityText(receipt)
  );
}

function isSanadomeReceipt(receipt: ReceiptSummary) {
  return /(?:^| )sanadome(?: |$)/.test(receiptRouteIdentityText(receipt));
}

function isGennepRouteReceipt(receipt: ReceiptSummary) {
  return /grave|gennep|cuijk|ottersum|heijen/i.test(receiptSearchText(receipt));
}

function isPriorityEarlyDelivery(receipt: ReceiptSummary) {
  const deadline = routeDeadlineMinutes(receipt);

  return (
    hasExplicitEarlyInstruction(receipt) ||
    deadline < 600 ||
    isRadboudReceipt(receipt) ||
    isSintMaartenskliniekReceipt(receipt) ||
    isDriesElstReceipt(receipt)
  );
}

function isFlexibleLateDelivery(receipt: ReceiptSummary, date = "") {
  const deadline = routeDeadlineMinutes(receipt);

  return (
    isSanadomeReceipt(receipt) ||
    (isGennepRouteReceipt(receipt) && (!date || isMondayOrThursday(date))) ||
    deadline >= 780
  );
}

function isOutsideRouteReceipt(receipt: ReceiptSummary) {
  return outsideClusterKeyForReceipt(receipt) !== "";
}

function isLentOutsideRouteReceipt(receipt: ReceiptSummary) {
  const clusterKey = outsideClusterKeyForReceipt(receipt);

  return (
    clusterKey === "jonkerbos" ||
    clusterKey === "west-buiten" ||
    clusterKey === "noord-buiten"
  );
}

function iceTubCountForReceipt(receipt: ReceiptSummary) {
  return receipt.lines.reduce((total, line) => {
    if (!isIceTubLineDescription(line.description)) return total;

    return total + numericQuantity(line.quantity);
  }, 0);
}

function receiptLoadScore(receipt: ReceiptSummary) {
  return (
    1 +
    Number(isCriticalReceipt(receipt)) * 0.8 +
    Number(isLargeReceipt(receipt)) * 2.4 +
    Number(isOutsideRouteReceipt(receipt)) * 1.4 +
    Math.min(4, receiptPastryUnits(receipt) / 45) +
    Math.min(4, iceTubCountForReceipt(receipt) / 3)
  );
}

function fitsNaturalFirstLoop(receipt: ReceiptSummary, bus: PlannedBus) {
  const shopKey = shopKeyForReceipt(receipt);
  if (shopKey && bus.shopKeys.includes(shopKey)) return true;

  const text = receiptSearchText(receipt);
  const clusterKey = outsideClusterKeyForReceipt(receipt);

  if (bus.id === "A") {
    return (
      clusterKey === "land-van-cuijk" ||
      clusterKey === "oost-buiten" ||
      clusterKey === "molenhoek-groesbeek" ||
      clusterKey === "berg-en-dal" ||
      /radboud|heyendaal|han\b|kapittelweg|geert groote|maartenskliniek|brakkenstein|berg en dal|beek|ubbergen|groesbeek|malden|molenhoek|oost/.test(
        text
      )
    );
  }

  return (
    clusterKey === "jonkerbos" ||
    clusterKey === "west-buiten" ||
    clusterKey === "noord-buiten" ||
    isCenterRouteText(text) ||
    /ziekerstraat|centrum|lent|waalkade|jonkerbos|sanadome|cwz|goffert|crematorium|thermen|berendonck|wijchen|beuningen|oosterhout|bemmel|elst|arnhem|noord/.test(
      text
    )
  );
}

function routeAreaOrderForReceipt(receipt: ReceiptSummary) {
  const shopKey = shopKeyForReceipt(receipt);
  if (shopKey === "heyendaalseweg") return 10;
  if (shopKey === "daalseweg") return 20;
  if (shopKey === "lent") return 30;
  if (shopKey === "ziekerstraat") return 40;

  const text = receiptSearchText(receipt);
  if (isCenterRouteText(text)) return 45;

  const clusterKey = outsideClusterKeyForReceipt(receipt);
  if (clusterKey === "jonkerbos") return 50;
  if (clusterKey === "west-buiten") return 60;
  if (clusterKey === "molenhoek-groesbeek") return 70;
  if (clusterKey === "berg-en-dal") return 72;
  if (clusterKey === "oost-buiten") return 74;
  if (clusterKey === "land-van-cuijk") return 78;
  if (clusterKey === "noord-buiten") return 86;

  return 90;
}

function routeDeadlinePriorityForReceipt(receipt: ReceiptSummary) {
  if (isEarlyException(receipt)) return 0;

  const minutes = routeDeadlineMinutes(receipt);
  if (minutes < 600) return 0;
  if (minutes < 720) return 1;
  if (minutes >= 780 && minutes < 9999) return 3;

  return 2;
}

function sortShopKeysByRoutePath(shopKeys: ShopKey[]) {
  const remaining = [...shopKeys];
  const sorted: ShopKey[] = [];
  let currentPoint = depotRoutePoint;

  while (remaining.length) {
    let bestIndex = 0;
    let bestScore = Number.POSITIVE_INFINITY;

    remaining.forEach((shopKey, index) => {
      const score = routeDistance(currentPoint, shopRouteMeta[shopKey].point);
      if (score < bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    });

    const [nextShopKey] = remaining.splice(bestIndex, 1);
    sorted.push(nextShopKey);
    currentPoint = shopRouteMeta[nextShopKey].point;
  }

  return sorted;
}

function lastShopRoutePoint(shopKeys: ShopKey[]) {
  const sortedShopKeys = sortShopKeysByRoutePath(shopKeys);
  const lastShopKey = sortedShopKeys.at(-1);

  return lastShopKey ? shopRouteMeta[lastShopKey].point : depotRoutePoint;
}

function sortReceiptsAlongRoute(
  receipts: ReceiptSummary[],
  startPoint: RoutePoint,
  routeLearning: RouteLearningSummary | null,
  startLearningKey = ""
) {
  const remaining = [...receipts];
  const sorted: ReceiptSummary[] = [];
  let currentPoint = startPoint;
  let currentLearningKey = startLearningKey;

  while (remaining.length) {
    let bestIndex = 0;
    let bestScore = Number.POSITIVE_INFINITY;

    remaining.forEach((receipt, index) => {
      const distanceScore = routeDistance(currentPoint, receiptRoutePoint(receipt));
      const deadline = routeDeadlineMinutes(receipt);
      const latePenalty = deadline >= 780 ? 1.8 : 0;
      const receiptLearningKey = routeLearningKeyForReceipt(receipt);
      const learnedPairBoost = Math.min(
        6,
        routeLearningPairSamples(
          routeLearning,
          currentLearningKey,
          receiptLearningKey
        ) * 1.25
      );
      const learnedReversePenalty = Math.min(
        4,
        routeLearningPairSamples(
          routeLearning,
          receiptLearningKey,
          currentLearningKey
        ) * 1
      );
      const score =
        distanceScore + latePenalty - learnedPairBoost + learnedReversePenalty;

      if (score < bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    });

    const [nextReceipt] = remaining.splice(bestIndex, 1);
    sorted.push(nextReceipt);
    currentPoint = receiptRoutePoint(nextReceipt);
    currentLearningKey = routeLearningKeyForReceipt(nextReceipt);
  }

  return sorted;
}

function sortReceiptsForRoute(
  receipts: ReceiptSummary[],
  shopKeys: ShopKey[],
  date: string,
  routeLearning: RouteLearningSummary | null
) {
  const startPoint = lastShopRoutePoint(shopKeys);
  const lastShopKey = sortShopKeysByRoutePath(shopKeys).at(-1);
  const startLearningKey = lastShopKey ? `shop:${lastShopKey}` : "";
  const early = receipts.filter(isPriorityEarlyDelivery).sort((first, second) => {
    const deadlineCompare = routeDeadlineMinutes(first) - routeDeadlineMinutes(second);
    if (deadlineCompare !== 0) return deadlineCompare;

    const firstPairBoost = routeLearningPairSamples(
      routeLearning,
      startLearningKey,
      routeLearningKeyForReceipt(first)
    );
    const secondPairBoost = routeLearningPairSamples(
      routeLearning,
      startLearningKey,
      routeLearningKeyForReceipt(second)
    );
    const pairCompare = secondPairBoost - firstPairBoost;
    if (pairCompare !== 0) return pairCompare;

    return (
      routeDistance(startPoint, receiptRoutePoint(first)) -
      routeDistance(startPoint, receiptRoutePoint(second))
    );
  });
  const normal = receipts.filter(
    (receipt) =>
      !isPriorityEarlyDelivery(receipt) && !isFlexibleLateDelivery(receipt, date)
  );
  const late = receipts.filter(
    (receipt) =>
      !isPriorityEarlyDelivery(receipt) && isFlexibleLateDelivery(receipt, date)
  );
  const afterEarlyPoint = early.length
    ? receiptRoutePoint(early.at(-1)!)
    : startPoint;
  const afterEarlyLearningKey = early.length
    ? routeLearningKeyForReceipt(early.at(-1)!)
    : startLearningKey;
  const normalSorted = sortReceiptsAlongRoute(
    normal,
    afterEarlyPoint,
    routeLearning,
    afterEarlyLearningKey
  );
  const afterNormalPoint = normalSorted.length
    ? receiptRoutePoint(normalSorted.at(-1)!)
    : afterEarlyPoint;
  const afterNormalLearningKey = normalSorted.length
    ? routeLearningKeyForReceipt(normalSorted.at(-1)!)
    : afterEarlyLearningKey;

  return [
    ...early,
    ...normalSorted,
    ...sortReceiptsAlongRoute(
      late,
      afterNormalPoint,
      routeLearning,
      afterNormalLearningKey
    ),
  ];
}

function sortDeliveryReceipts(receipts: ReceiptSummary[]) {
  return [...receipts].sort((first, second) => {
    const firstSchoolRouteIndex = specialSchoolDeliveryRouteIndex(first);
    const secondSchoolRouteIndex = specialSchoolDeliveryRouteIndex(second);
    if (firstSchoolRouteIndex >= 0 && secondSchoolRouteIndex >= 0) {
      return firstSchoolRouteIndex - secondSchoolRouteIndex;
    }
    const firstProCollegeRouteIndex = specialProCollegeRouteIndex(first);
    const secondProCollegeRouteIndex = specialProCollegeRouteIndex(second);
    if (firstProCollegeRouteIndex >= 0 && secondProCollegeRouteIndex >= 0) {
      return firstProCollegeRouteIndex - secondProCollegeRouteIndex;
    }

    const earlyCompare =
      Number(isEarlyException(second)) - Number(isEarlyException(first));
    if (earlyCompare !== 0) return earlyCompare;

    const firstDeadlinePriority = routeDeadlinePriorityForReceipt(first);
    const secondDeadlinePriority = routeDeadlinePriorityForReceipt(second);
    const timeCompare = routeDeadlineMinutes(first) - routeDeadlineMinutes(second);
    const firstHardDeadlinePriority =
      firstDeadlinePriority <= 1 ? firstDeadlinePriority : 2;
    const secondHardDeadlinePriority =
      secondDeadlinePriority <= 1 ? secondDeadlinePriority : 2;
    const hardDeadlineCompare =
      firstHardDeadlinePriority - secondHardDeadlinePriority;
    if (hardDeadlineCompare !== 0) return hardDeadlineCompare;
    if (firstHardDeadlinePriority <= 1 && timeCompare !== 0) return timeCompare;

    const areaCompare =
      routeAreaOrderForReceipt(first) - routeAreaOrderForReceipt(second);
    if (areaCompare !== 0) return areaCompare;

    const priorityCompare = firstDeadlinePriority - secondDeadlinePriority;
    if (priorityCompare !== 0) return priorityCompare;

    if (timeCompare !== 0) return timeCompare;

    const largeCompare = Number(isLargeReceipt(second)) - Number(isLargeReceipt(first));
    if (largeCompare !== 0) return largeCompare;

    return receiptTargetLine(first).localeCompare(receiptTargetLine(second));
  });
}

function buildDayLoadProfile(
  plan: DayPlan,
  receipts: ReceiptSummary[],
  pressureOverride: LogisticsLoadPressure | ""
): DayLoadProfile {
  const deliveryReceipts = receipts.filter(isRouteDelivery);
  const deliveryStops = new Set(
    deliveryReceipts.map((receipt) => normalizeMatchText(receiptTargetLine(receipt)))
  ).size;
  const largeReceipts = receipts.filter(isLargeReceipt).length;
  const pastryUnits = receipts.reduce(
    (total, receipt) => total + receiptPastryUnits(receipt),
    0
  );
  const criticalReceipts = receipts.filter(isCriticalReceipt).length;
  const score =
    deliveryReceipts.length * 1.2 +
    deliveryStops * 0.9 +
    largeReceipts * 4 +
    criticalReceipts * 1.4 +
    Math.floor(pastryUnits / 45) +
    Math.floor(plan.iceTubs / 9) +
    Math.floor(plan.orderValue / 900);
  const calculatedPressure: LogisticsLoadPressure =
    score >= 32 ? "hoog" : score >= 17 ? "middel" : "laag";
  const pressure = pressureOverride || calculatedPressure;

  return {
    pressure,
    deliveryReceipts: deliveryReceipts.length,
    deliveryStops,
    largeReceipts,
    pastryUnits,
    criticalReceipts,
  };
}

function teamStartTimeForPressure(pressure: LogisticsLoadPressure) {
  if (pressure === "laag") return "06:30";
  if (pressure === "hoog") return "05:45";

  return "06:00";
}

function teamSizeForDate(date: string) {
  if (date === specialSchoolDeliveryDate) return 3;

  const dayOfWeek = dayOfWeekForDate(date);

  if (dayOfWeek === 1 || dayOfWeek === 2) return 1;
  if (dayOfWeek >= 3 && dayOfWeek <= 6) return 2;

  return 1;
}

function buildLogisticsAdvice(
  loadProfile: DayLoadProfile,
  date: string
): LogisticsAdvice {
  return {
    teamStartTime: teamStartTimeForPressure(loadProfile.pressure),
    teamSize: teamSizeForDate(date),
    reason:
      date === specialSchoolDeliveryDate
        ? `Eenmalig 3 bezorgers voor de scholen- en Pro College-routes · drukte ${pressureLabelFor(
            loadProfile.pressure
          )} · rustig 06:30 · normaal 06:00 · druk 05:45`
        : `Drukte ${pressureLabelFor(
            loadProfile.pressure
          )} · rustig 06:30 · normaal 06:00 · druk 05:45 · ma/di 1, wo-za 2`,
  };
}

function routeBadgeFor(stopCount: number, loadProfile: DayLoadProfile) {
  if (stopCount === 0) return "geen stops";
  if (loadProfile.pressure === "hoog") return `${stopCount} stops · strak`;

  return `${stopCount} stops`;
}

function buildRouteRound(input: {
  id: string;
  title: string;
  vehicle: string;
  departure: string;
  tone: string;
  stops: RouteStop[];
  reason: string;
  load: string;
  loadProfile: DayLoadProfile;
}): RouteRound {
  return {
    id: input.id,
    title: input.title,
    vehicle: input.vehicle,
    departure: input.departure,
    badge: routeBadgeFor(input.stops.length, input.loadProfile),
    tone: input.tone,
    stops: input.stops,
    reason: input.reason,
    load: input.load,
  };
}

type PlannedBus = {
  id: BusId;
  title: string;
  tone: string;
  shopKeys: ShopKey[];
  early: ReceiptSummary[];
  first: ReceiptSummary[];
  firstIce: ReceiptSummary[];
  second: ReceiptSummary[];
  ice: ReceiptSummary[];
  firstScore: number;
  secondScore: number;
};

function createPlannedBus(input: {
  id: BusId;
  title: string;
  tone: string;
  shopKeys: ShopKey[];
}): PlannedBus {
  return {
    ...input,
    early: [],
    first: [],
    firstIce: [],
    second: [],
    ice: [],
    firstScore: 0,
    secondScore: 0,
  };
}

function shopLoadScore(receipts: ReceiptSummary[], shopKey: ShopKey) {
  const shopReceipts = receipts.filter(
    (receipt) => isShopReceipt(receipt) && shopKeyForReceipt(receipt) === shopKey
  );
  const pastryUnits = shopReceipts.reduce(
    (total, receipt) => total + receiptPastryUnits(receipt),
    0
  );
  const orderValue = shopReceipts.reduce(
    (total, receipt) => total + (receipt.value || 0),
    0
  );
  const iceTubs = shopReceipts.reduce(
    (total, receipt) => total + iceTubCountForReceipt(receipt),
    0
  );

  return (
    4 +
    shopReceipts.length * 2.8 +
    pastryUnits / 12 +
    orderValue / 220 +
    iceTubs / 2
  );
}

function shopRouteDistance(shopKeys: ShopKey[]) {
  const sortedShopKeys = sortShopKeysByRoutePath(shopKeys);
  let currentPoint = depotRoutePoint;
  let distance = 0;

  sortedShopKeys.forEach((shopKey) => {
    const nextPoint = shopRouteMeta[shopKey].point;
    distance += routeDistance(currentPoint, nextPoint);
    currentPoint = nextPoint;
  });

  return distance + routeDistance(currentPoint, depotRoutePoint);
}

function routeAssignmentCostForReceipt(
  receipt: ReceiptSummary,
  shopKeys: ShopKey[],
  date: string,
  routeLearning: RouteLearningSummary | null = null,
  busId: BusId | "" = ""
) {
  const point = receiptRoutePoint(receipt);
  const routeZone = nijmegenRouteZoneForReceipt(receipt);
  const nearestShopDistance = Math.min(
    ...shopKeys.map((shopKey) => routeDistance(point, shopRouteMeta[shopKey].point))
  );
  let cost = nearestShopDistance + routeDeadlinePriorityForReceipt(receipt) * 0.45;
  const learnedBus = learnedBusForReceipt(routeLearning, receipt);

  if (isRadboudReceipt(receipt) && shopKeys.includes("heyendaalseweg")) {
    cost -= 2.2;
  }
  if (
    isSintMaartenskliniekReceipt(receipt) &&
    (shopKeys.includes("heyendaalseweg") || shopKeys.includes("daalseweg"))
  ) {
    cost -= 1.5;
  }
  if (isDriesElstReceipt(receipt) && shopKeys.includes("lent")) {
    cost -= 1.8;
  }
  if (
    outsideClusterKeyForReceipt(receipt) === "noord-buiten" &&
    shopKeys.includes("lent")
  ) {
    cost -= 1.4;
  }
  if (isLentOutsideRouteReceipt(receipt) && shopKeys.includes("lent")) {
    cost -= 3.2;
  }
  if (isLentOutsideRouteReceipt(receipt) && !shopKeys.includes("lent")) {
    cost += 0.9;
  }
  if (isCenterRouteText(receiptSearchText(receipt)) && shopKeys.includes("ziekerstraat")) {
    cost -= 1.2;
  }
  if (isFlexibleLateDelivery(receipt, date)) {
    cost += 0.8;
  }
  if (routeZone === "city-red" && busId) {
    cost += busId === "A" ? -12 : 12;
  }
  if (routeZone === "outside-blue" && busId) {
    cost += busId === "B" ? -12 : 12;
  }
  if (learnedBus && busId && routeZone === "flex-yellow") {
    const learningWeight = Math.min(7, 2.2 + learnedBus.samples * 0.85);
    cost += learnedBus.bus === busId ? -learningWeight : learningWeight * 1.1;
  }

  return cost;
}

function shouldShiftDaalsewegToHeyendaalRoute(
  deliveryReceipts: ReceiptSummary[],
  loadProfile: DayLoadProfile
) {
  const outsideReceipts = deliveryReceipts.filter(isLentOutsideRouteReceipt);
  const outsideStops = new Set(
    outsideReceipts.map((receipt) => normalizeMatchText(receiptTargetLine(receipt)))
  ).size;
  const outsideLoadScore = outsideReceipts.reduce(
    (total, receipt) => total + receiptLoadScore(receipt),
    0
  );
  const outsideLargeReceipts = outsideReceipts.filter(isLargeReceipt).length;

  return (
    outsideStops >= 3 ||
    outsideReceipts.length >= 4 ||
    outsideLoadScore >= 10 ||
    outsideLargeReceipts >= 2 ||
    (loadProfile.pressure === "hoog" && outsideStops >= 2)
  );
}

function shopAssignmentCandidate(
  first: ShopKey[],
  second: ShopKey[]
): { A: ShopKey[]; B: ShopKey[] }[] {
  return [
    {
      A: sortShopKeysByRoutePath(first),
      B: sortShopKeysByRoutePath(second),
    },
    {
      A: sortShopKeysByRoutePath(second),
      B: sortShopKeysByRoutePath(first),
    },
  ];
}

function buildShopAssignmentCandidates(
  deliveryReceipts: ReceiptSummary[],
  loadProfile: DayLoadProfile
) {
  if (shouldShiftDaalsewegToHeyendaalRoute(deliveryReceipts, loadProfile)) {
    return shopAssignmentCandidate(
      ["lent"],
      ["heyendaalseweg", "daalseweg", "ziekerstraat"]
    );
  }

  return shopAssignmentCandidate(
    ["daalseweg", "lent"],
    ["heyendaalseweg", "ziekerstraat"]
  );
}

function chooseShopAssignment(
  plan: DayPlan,
  receipts: ReceiptSummary[],
  loadProfile: DayLoadProfile,
  routeLearning: RouteLearningSummary | null
) {
  const deliveryReceipts = receipts.filter(isRouteDelivery);
  const candidates = buildShopAssignmentCandidates(deliveryReceipts, loadProfile);
  let bestCandidate = candidates[0] || {
    A: ["daalseweg", "lent"] as ShopKey[],
    B: ["heyendaalseweg", "ziekerstraat"] as ShopKey[],
  };
  let bestScore = Number.POSITIVE_INFINITY;

  candidates.forEach((candidate) => {
    const loads: Record<BusId, number> = {
      A: candidate.A.reduce(
        (total, shopKey) => total + shopLoadScore(receipts, shopKey),
        0
      ),
      B: candidate.B.reduce(
        (total, shopKey) => total + shopLoadScore(receipts, shopKey),
        0
      ),
    };
    let score =
      shopRouteDistance(candidate.A) * 1.4 +
      shopRouteDistance(candidate.B) * 1.4 +
      Math.max(0, candidate.B.length - 2) * 2.8 +
      Math.max(0, candidate.A.length - 2) * 1.2;

    deliveryReceipts.forEach((receipt) => {
      const costA = routeAssignmentCostForReceipt(
        receipt,
        candidate.A,
        plan.date,
        routeLearning,
        "A"
      );
      const costB = routeAssignmentCostForReceipt(
        receipt,
        candidate.B,
        plan.date,
        routeLearning,
        "B"
      );
      const bus = costA <= costB ? "A" : "B";

      loads[bus] += receiptLoadScore(receipt);
      score += Math.min(costA, costB);
    });

    const normalizedA = loads.A / busRouteMeta.A.capacity;
    const normalizedB = loads.B / busRouteMeta.B.capacity;
    score += Math.abs(normalizedA - normalizedB) * 0.65;
    if (loads.B > loads.A) score += (loads.B - loads.A) * 0.45;
    if (loadProfile.pressure === "hoog" && candidate.B.length > 2) score += 4;

    if (score < bestScore) {
      bestScore = score;
      bestCandidate = candidate;
    }
  });

  return bestCandidate;
}

function chooseLightestBus(
  buses: Record<BusId, PlannedBus>,
  round: "first" | "second"
): BusId {
  const scoreKey = round === "first" ? "firstScore" : "secondScore";

  return buses.A[scoreKey] <= buses.B[scoreKey] ? "A" : "B";
}

function chooseBusForReceipt(input: {
  buses: Record<BusId, PlannedBus>;
  clusterAssignments: Map<string, BusId>;
  date: string;
  receipt: ReceiptSummary;
  routeLearning: RouteLearningSummary | null;
  round: "first" | "second";
}) {
  const shopKey = shopKeyForReceipt(input.receipt);
  if (shopKey) {
    const shopBus = (["A", "B"] as BusId[]).find((bus) =>
      input.buses[bus].shopKeys.includes(shopKey)
    );
    if (shopBus) return shopBus;
  }

  const routeZone = nijmegenRouteZoneForReceipt(input.receipt);
  if (routeZone === "city-red") return "A";
  if (routeZone === "outside-blue") return "B";
  if (routeZone === "flex-yellow") {
    return chooseBusByEstimatedRouteReturn({
      receipt: input.receipt,
      shopKeys: {
        A: input.buses.A.shopKeys,
        B: input.buses.B.shopKeys,
      },
      receipts: {
        A: [
          ...input.buses.A.early,
          ...input.buses.A.first,
          ...input.buses.A.firstIce,
          ...input.buses.A.second,
          ...input.buses.A.ice,
        ],
        B: [
          ...input.buses.B.early,
          ...input.buses.B.first,
          ...input.buses.B.firstIce,
          ...input.buses.B.second,
          ...input.buses.B.ice,
        ],
      },
    });
  }

  const routeCostA = routeAssignmentCostForReceipt(
    input.receipt,
    input.buses.A.shopKeys,
    input.date,
    input.routeLearning,
    "A"
  );
  const routeCostB = routeAssignmentCostForReceipt(
    input.receipt,
    input.buses.B.shopKeys,
    input.date,
    input.routeLearning,
    "B"
  );
  if (Math.abs(routeCostA - routeCostB) >= 1.2) {
    return routeCostA < routeCostB ? "A" : "B";
  }

  const preferredBus = preferredBusForReceipt(input.receipt);
  if (preferredBus) return preferredBus;

  const clusterKey = outsideClusterKeyForReceipt(input.receipt);
  const assignedClusterBus = clusterKey
    ? input.clusterAssignments.get(clusterKey)
    : null;
  if (assignedClusterBus) return assignedClusterBus;

  const bus = chooseLightestBus(input.buses, input.round);
  if (clusterKey) input.clusterAssignments.set(clusterKey, bus);

  return bus;
}

function shouldUseSecondRound(
  receipt: ReceiptSummary,
  bus: PlannedBus,
  loadProfile: DayLoadProfile,
  date: string
) {
  if (isPriorityEarlyDelivery(receipt)) return false;

  const minutes = routeDeadlineMinutes(receipt);
  if (minutes < 600) return false;
  if (
    isFlexibleLateDelivery(receipt, date) &&
    loadProfile.pressure !== "laag" &&
    bus.firstScore + receiptLoadScore(receipt) > 10
  ) {
    return true;
  }

  const maxFirstStops =
    loadProfile.pressure === "hoog" ? 9 : loadProfile.pressure === "middel" ? 11 : 13;
  const maxFirstScore =
    loadProfile.pressure === "hoog" ? 22 : loadProfile.pressure === "middel" ? 27 : 34;
  const projectedStops = bus.early.length + bus.first.length + 1;
  const projectedScore = bus.firstScore + receiptLoadScore(receipt);
  const canRideFirstLoop =
    fitsNaturalFirstLoop(receipt, bus) &&
    projectedStops <= maxFirstStops &&
    projectedScore <= maxFirstScore;

  if (canRideFirstLoop) return false;

  if (projectedStops > maxFirstStops && minutes >= 660) return true;
  if (projectedScore > maxFirstScore && minutes >= 660) return true;

  return (
    isLargeReceipt(receipt) &&
    minutes >= 720 &&
    (projectedStops >= maxFirstStops - 1 || projectedScore >= maxFirstScore * 0.85)
  );
}

function addReceiptToBus(
  bus: PlannedBus,
  receipt: ReceiptSummary,
  round: "early" | "first" | "firstIce" | "second" | "ice"
) {
  const score = receiptLoadScore(receipt);

  bus[round].push(receipt);
  if (round === "second" || round === "ice") {
    bus.secondScore += score;
  } else {
    bus.firstScore += score;
  }
}

function shouldDeliverIceWithShopReceipt(
  receipt: ReceiptSummary,
  loadProfile: DayLoadProfile
) {
  const iceTubs = iceTubCountForReceipt(receipt);
  if (!shopKeyForReceipt(receipt) || iceTubs <= 0) return false;
  if (loadProfile.pressure === "hoog") return false;

  return iceTubs <= (loadProfile.pressure === "middel" ? 6 : 9);
}

function iceStopForReceipt(receipt: ReceiptSummary): RouteStop {
  const target = receiptTargetLine(receipt);
  const time = routeTimeLabel(receipt);
  const iceTubs = iceTubCountForReceipt(receipt);
  const tempexBoxes = Math.ceil(iceTubs / 3);
  const detailParts = [
    time,
    target,
    iceTubs > 0 ? `${iceTubs} ijsbakken` : "ijsbon",
    tempexBoxes > 0 ? `${tempexBoxes} tempex` : "",
  ].filter(Boolean);

  return {
    id: `ice-${receipt.id}`,
    sourceId: `ice:${receipt.id}`,
    learningKey: routeLearningKeyForReceipt(receipt, "ice"),
    learningLabel: receipt.customer,
    learningTarget: target,
    learningKind: "ice",
    label: receipt.customer,
    detail: detailParts.join(" · "),
    badges: receiptStopBadges(receipt),
  };
}

function routeLoadLineForReceipts(receipts: ReceiptSummary[]) {
  const largeCount = receipts.filter(isLargeReceipt).length;
  const iceTubs = receipts.reduce(
    (total, receipt) => total + iceTubCountForReceipt(receipt),
    0
  );
  const detailParts = [
    `${receipts.length} bonnen`,
    largeCount ? `${largeCount} groot` : "",
    iceTubs ? `${iceTubs} ijs / ${Math.ceil(iceTubs / 3)} tempex` : "",
  ].filter(Boolean);

  return detailParts.join(" · ");
}

function busLoadLine(bus: PlannedBus, round: "first" | "second" | "ice") {
  if (round === "first") {
    return routeLoadLineForReceipts([
      ...bus.early,
      ...bus.first,
      ...bus.firstIce,
    ]);
  }
  if (round === "ice") return routeLoadLineForReceipts(bus.ice);

  return routeLoadLineForReceipts([...bus.second, ...bus.ice]);
}

function routeLoadLineWithFallback(loadLine: string, fallback: string) {
  if (/^0\s+/i.test(loadLine)) return loadLine;

  return `${loadLine} · ${fallback}`;
}

function routePrintTimeParts(stop: RouteStop) {
  const detailParts = stop.detail.split(" · ");
  const firstPart = detailParts[0] || "";
  const firstPartLooksLikeTime =
    /\b(?:voor\s+)?\d{1,2}:\d{2}\b/i.test(firstPart) ||
    /tijd\s+check/i.test(firstPart);

  return {
    time: firstPartLooksLikeTime ? firstPart : "",
    detail: routeStopAddressLabel(stop),
    load: oliebollenLoadFromDetail(stop.detail),
  };
}

function routePrintTimeMinutes(value: string) {
  return deliveryWindow(value).latest ?? 9999;
}

function routeStopMissesDeadline(
  stop: RouteStop,
  timing: RouteStopTiming | undefined
) {
  if (!timing) return false;

  const deliveryTime = routeStopDeliveryTime(stop);
  if (!deliveryTime) return false;

  const deadlineMinute = routePrintTimeMinutes(deliveryTime);
  return deadlineMinute < 9999 && timing.arrivalMinute > deadlineMinute;
}

function routePrintTimeBadgeHtml(stop: RouteStop) {
  const { time } = routePrintTimeParts(stop);
  if (!time) return "";

  const urgent = routePrintTimeMinutes(time) < 10 * 60;

  return `<span class="time-badge ${urgent ? "urgent" : ""}">${urgent ? "! " : ""}${escapeHtml(
    time
  )}</span>`;
}

function isSaturdayDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day) return false;

  return new Date(Date.UTC(year, month - 1, day)).getUTCDay() === 6;
}

function buildWeekdayFixedRouteRounds(
  plan: DayPlan,
  receipts: ReceiptSummary[],
  loadProfile: DayLoadProfile
): RouteRound[] {
  const deliveryReceipts = sortDeliveryReceipts(receipts.filter(isRouteDelivery));
  const assignedReceiptIds = new Set<string>();
  const takeReceipts = (predicate: (receipt: ReceiptSummary) => boolean) =>
    deliveryReceipts.filter((receipt) => {
      if (assignedReceiptIds.has(receipt.id) || !predicate(receipt)) return false;

      assignedReceiptIds.add(receipt.id);
      return true;
    });
  const asStops = (items: ReceiptSummary[], prefix: string) =>
    items.map((receipt) => routeStopForReceipt(receipt, prefix));

  const earlyOliebollen = takeReceipts(r => Boolean(r.oliebollenLoad) && routeDeadlineMinutes(r) <= 540);
  const schoolReceipts = takeReceipts(
    (receipt) =>
      plan.date === specialSchoolDeliveryDate &&
      isSpecialSchoolChildReceipt(receipt)
  ).sort(
    (first, second) =>
      specialSchoolDeliveryRouteIndex(first) -
      specialSchoolDeliveryRouteIndex(second)
  );
  const schoolReceiptsFor = (vehicle: string) =>
    schoolReceipts.filter(
      (receipt) => specialSchoolDeliveryVehicleForReceipt(receipt) === vehicle
    ).sort(
      (first, second) =>
        specialSchoolDeliveryVehicleRouteIndex(first) -
        specialSchoolDeliveryVehicleRouteIndex(second)
    );
  const busASchoolReceipts = schoolReceiptsFor("Bus A");
  const busBSchoolReceipts = schoolReceiptsFor("Bus B");
  const dedicatedSchoolReceipts = schoolReceiptsFor(
    specialSchoolDeliveryVehicle
  );
  const proCollegeReceipts = takeReceipts(
    (receipt) =>
      plan.date === specialProCollegeDeliveryDate &&
      isSpecialProCollegeChildReceipt(receipt)
  ).sort(
    (first, second) =>
      specialProCollegeRouteIndex(first) -
      specialProCollegeRouteIndex(second)
  );
  const proCollegeReceiptsFor = (vehicle: string, round: 1 | 2) =>
    proCollegeReceipts.filter(
      (receipt) =>
        specialProCollegeVehicleForReceipt(receipt) === vehicle &&
        specialProCollegeRoundForReceipt(receipt) === round
    );
  const busAProCollegeReceipts = proCollegeReceiptsFor("Bus A", 1);
  const busBFirstProCollegeReceipts = proCollegeReceiptsFor("Bus B", 1);
  const busBSecondProCollegeReceipts = proCollegeReceiptsFor("Bus B", 2);
  const dedicatedProCollegeReceipts = proCollegeReceiptsFor(
    specialSchoolDeliveryVehicle,
    1
  );
  const vermaatReceipts = takeReceipts(isVermaatReceipt);
  const sintMaartenskliniekReceipts = takeReceipts(
    isSintMaartenskliniekReceipt
  );
  const radboudUniversityReceipts = takeReceipts(
    isRadboudUniversityReceipt
  );
  const radboudUmcReceipts = takeReceipts(isRadboudUmcReceipt);
  const hanReceipts = takeReceipts(isHanReceipt);
  const driesReceipts = takeReceipts(isDriesElstReceipt);
  const lentEmballageAreaReceipts = takeReceipts(
    isLentEmballageAreaReceipt
  );
  const addLentEmballageStop =
    driesReceipts.length > 0 || lentEmballageAreaReceipts.length > 0;
  const sanadomeReceipts = takeReceipts(isSanadomeReceipt);
  const cityBridgeReceipts = takeReceipts(isCityRouteEfficiencyException);
  const fixedCityReceipts = takeReceipts(
    (receipt) => nijmegenRouteZoneForReceipt(receipt) === "city-red"
  );
  const fixedOutsideReceipts = takeReceipts(
    (receipt) => nijmegenRouteZoneForReceipt(receipt) === "outside-blue"
  );
  const flexibleReceipts = takeReceipts(() => true);
  const fixedCityFirstReceipts = fixedCityReceipts.filter(
    isPriorityEarlyDelivery
  );
  const fixedCitySecondReceipts = fixedCityReceipts.filter(
    (receipt) => !fixedCityFirstReceipts.includes(receipt)
  );
  const weekdayShopKeys: Record<BusId, ShopKey[]> = {
    A: ["heyendaalseweg", "daalseweg"],
    B: ["ziekerstraat", "lent"],
  };
  const baseWeekdayReceipts: Record<BusId, ReceiptSummary[]> = {
    A: [
      ...vermaatReceipts,
      ...sintMaartenskliniekReceipts,
      ...radboudUniversityReceipts,
      ...radboudUmcReceipts,
      ...hanReceipts,
      ...cityBridgeReceipts,
      ...fixedCityReceipts,
    ],
    B: [
      ...driesReceipts,
      ...lentEmballageAreaReceipts,
      ...sanadomeReceipts,
      ...fixedOutsideReceipts,
    ],
  };
  const flexibleAssignments = splitReceiptsByEstimatedRouteReturn({
    receipts: flexibleReceipts,
    shopKeys: weekdayShopKeys,
    baseReceipts: baseWeekdayReceipts,
  });
  const busAFlexibleFirstReceipts = flexibleAssignments.A.filter(
    isPriorityEarlyDelivery
  );
  const busAFlexibleSecondReceipts = flexibleAssignments.A.filter(
    (receipt) => !busAFlexibleFirstReceipts.includes(receipt)
  );
  const busBFlexibleFirstReceipts = flexibleAssignments.B.filter((receipt) => {
    const cluster = outsideClusterKeyForReceipt(receipt);

    return (
      isPriorityEarlyDelivery(receipt) ||
      cluster === "jonkerbos" ||
      cluster === "noord-buiten"
    );
  });
  const busBFlexibleSecondReceipts = flexibleAssignments.B.filter(
    (receipt) => !busBFlexibleFirstReceipts.includes(receipt)
  );

  const looseIceReceipts = sortDeliveryReceipts(
    receipts.filter(
      (receipt) =>
        isIceReceiptSummary(receipt) &&
        !(["heyendaalseweg", "daalseweg", "lent"] as ShopKey[]).includes(
          shopKeyForReceipt(receipt) as ShopKey
      )
    )
  );
  const fixedCityIceReceipts = looseIceReceipts.filter(
    (receipt) => nijmegenRouteZoneForReceipt(receipt) === "city-red"
  );
  const fixedOutsideIceReceipts = looseIceReceipts.filter(
    (receipt) =>
      nijmegenRouteZoneForReceipt(receipt) === "outside-blue"
  );
  const flexibleIceReceipts = looseIceReceipts.filter(
    (receipt) =>
      !fixedCityIceReceipts.includes(receipt) &&
      !fixedOutsideIceReceipts.includes(receipt)
  );
  const flexibleIceAssignments = splitReceiptsByEstimatedRouteReturn({
    receipts: flexibleIceReceipts,
    shopKeys: weekdayShopKeys,
    baseReceipts: {
      A: [...baseWeekdayReceipts.A, ...flexibleAssignments.A],
      B: [...baseWeekdayReceipts.B, ...flexibleAssignments.B],
    },
  });
  const busACityIceReceipts = [
    ...fixedCityIceReceipts,
    ...flexibleIceAssignments.A,
  ];
  const busBAllIceReceipts = [
    ...fixedOutsideIceReceipts,
    ...flexibleIceAssignments.B,
  ];
  const busBFirstIceReceipts = busBAllIceReceipts.filter((receipt) => {
    const cluster = outsideClusterKeyForReceipt(receipt);

    return (
      nijmegenRouteZoneForReceipt(receipt) === "outside-blue" ||
      cluster === "jonkerbos" ||
      cluster === "noord-buiten"
    );
  });
  const busBSecondIceReceipts = busBAllIceReceipts.filter(
    (receipt) => !busBFirstIceReceipts.includes(receipt)
  );
  const busASecondRouteReceipts = sortReceiptsAlongRoute(
    [...fixedCitySecondReceipts, ...busAFlexibleSecondReceipts],
    shopRouteMeta.daalseweg.point,
    null
  );
  const busBSecondRouteReceipts = sortReceiptsAlongRoute(
    busBFlexibleSecondReceipts,
    depotRoutePoint,
    null
  );

  const busAFirstStops: RouteStop[] = [
    ...asStops(earlyOliebollen, "A-oliebollen-"),
    ...asStops(busAProCollegeReceipts, "A-pro-college-"),
    fixedShopStop({
      receipts,
      shopKey: "heyendaalseweg",
      label: "Winkel Heyendaalseweg",
    }),
    ...asStops(cityBridgeReceipts, "A-city-bridge-"),
    ...asStops(busASchoolReceipts.slice(0, 1), "A-school-south-"),
    ...asStops(vermaatReceipts, "A-vermaat-"),
    ...asStops(busASchoolReceipts.slice(1), "A-school-east-"),
    fixedShopStop({
      receipts,
      shopKey: "daalseweg",
      label: "Winkel Daalseweg",
    }),
    ...asStops(sintMaartenskliniekReceipts, "A-maartens-"),
    ...radboudUniversityReceipts.map((receipt) =>
      routeStopForRadboudUniversity(receipt, "A-ru-")
    ),
    ...asStops(radboudUmcReceipts, "A-umc-"),
    ...asStops(hanReceipts, "A-han-"),
    ...asStops(fixedCityFirstReceipts, "A-map-red-early-"),
    ...asStops(busAFlexibleFirstReceipts, "A-map-yellow-early-"),
  ];
  const busASecondStops: RouteStop[] = [
    shopEmballageStop("heyendaalseweg"),
    ...fixedShopIceStops({
      receipts,
      shopKey: "heyendaalseweg",
      label: "IJs Heyendaal",
    }),
    shopEmballageStop("daalseweg"),
    ...fixedShopIceStops({
      receipts,
      shopKey: "daalseweg",
      label: "IJs Daalseweg",
    }),
    ...asStops(busASecondRouteReceipts, "A-map-route-"),
    ...busACityIceReceipts.map(iceStopForReceipt),
  ];
  const busBFirstStops: RouteStop[] = placeLentEmballageAfterLastAreaStop([
    fixedShopStop({
      receipts,
      shopKey: "ziekerstraat",
      label: "Winkel Ziekerstraat",
    }),
    ...groupShopStops(receipts, ["lent"], []),
    ...fixedShopIceStops({
      receipts,
      shopKey: "lent",
      label: "Winkel Lent ijs",
    }),
    ...asStops(busBSchoolReceipts, "B-school-north-"),
    ...asStops(busBFirstProCollegeReceipts, "B-pro-college-north-"),
    ...asStops(driesReceipts, "B-dries-"),
    ...asStops(lentEmballageAreaReceipts, "B-lent-area-"),
    ...(addLentEmballageStop ? [shopEmballageStop("lent")] : []),
    ...asStops(sanadomeReceipts, "B-sanadome-"),
    ...asStops(fixedOutsideReceipts, "B-map-blue-"),
    ...asStops(busBFlexibleFirstReceipts, "B-map-yellow-early-"),
    ...busBFirstIceReceipts.map(iceStopForReceipt),
  ]);
  const busBSecondStops: RouteStop[] = [
    ...asStops(busBSecondRouteReceipts, "B-map-yellow-"),
    ...asStops(busBSecondProCollegeReceipts, "B-pro-college-south-"),
    ...busBSecondIceReceipts.map(iceStopForReceipt),
  ];
  const dedicatedSchoolRouteStops = [
    ...asStops(dedicatedSchoolReceipts, "school-"),
    ...asStops(dedicatedProCollegeReceipts, "school-pro-college-"),
  ];

  return [
    buildRouteRound({
      id: "bus-A-1",
      title: "Ronde 1",
      vehicle: "Bus A",
      departure: (plan.isFuture ? "advies " : "") + (earlyOliebollen.length ? "07:30" : "08:05"),
      tone: busRouteMeta.A.tone,
      stops: busAFirstStops,
      reason:
        "Stadroute rood: winkels, vroege adressen en efficiënte doorsteken langs de Sint Annastraat.",
      load: routeLoadLineForStops(busAFirstStops),
      loadProfile,
    }),
    buildRouteRound({
      id: "bus-A-2",
      title: "Ronde 2",
      vehicle: "Bus A",
      departure: "na ronde 1",
      tone: "border-[#efc7b8] bg-[#fff3ed]",
      stops: busASecondStops,
      reason:
        "Stadroute rood met gele adressen die hier de minste extra rijtijd en beste terugkomst geven.",
      load: routeLoadLineForStops(busASecondStops),
      loadProfile,
    }),
    buildRouteRound({
      id: "bus-B-1",
      title: "Ronde 1",
      vehicle: "Bus B",
      departure: plan.isFuture ? "advies 08:05" : "08:05",
      tone: busRouteMeta.B.tone,
      stops: busBFirstStops,
      reason:
        "Buitenroute blauw: Ziekerstraat, Lent en adressen links van de Sint Annastraat.",
      load: routeLoadLineForStops(busBFirstStops),
      loadProfile,
    }),
    buildRouteRound({
      id: "bus-B-2",
      title: "Ronde 2",
      vehicle: "Bus B",
      departure: "na ronde 1",
      tone: "border-[#efc7b8] bg-[#fff3ed]",
      stops: busBSecondStops,
      reason:
        "Flexronde geel: verdere adressen alleen wanneer deze indeling de route en verwachte terugkomst verbetert.",
      load: routeLoadLineForStops(busBSecondStops),
      loadProfile,
    }),
    ...(dedicatedSchoolRouteStops.length
      ? [
          buildRouteRound({
            id: specialSchoolDeliveryRouteId,
            title: "Scholenroute",
            vehicle: specialSchoolDeliveryVehicle,
            departure: plan.isFuture ? "advies 08:05" : "08:05",
            tone: "border-[#cdb6c1] bg-[#f7f0f4]",
            stops: dedicatedSchoolRouteStops,
            reason:
              "Eenmalige west-/stadsroute. De overige scholen rijden geografisch mee met Bus A en Bus B; alle deelbonnen blijven aan hun hoofd-bon gekoppeld en tellen niet dubbel mee.",
            load: `${dedicatedSchoolReceipts.length} scholen · ${dedicatedProCollegeReceipts.reduce(
              (total, receipt) => total + receiptPastryUnits(receipt),
              0
            )} petit gateaux · ${dedicatedSchoolReceipts.length} kaarten`,
            loadProfile,
          }),
        ]
      : []),
  ];
}

function historyOrderPenalty(stops: RouteStop[], model: RouteHistoryModel) {
  let penalty = 0;
  for (let i = 0; i < stops.length; i++) for (let j = i + 1; j < stops.length; j++) {
    penalty += model.before.get(`${stops[j].learningKey}\n${stops[i].learningKey}`) || 0;
  }
  return penalty;
}

function routeProposalAssessment(rounds: RouteRound[], model: RouteHistoryModel) {
  const late = new Map<string, number>();
  const arrivals = new Map<string, number>();
  let minutes = 0;
  let orderPenalty = 0;
  for (const group of routeGroupsFor(rounds)) {
    const timings = buildRouteGroupTimings(group.routes);
    for (const route of group.routes) {
      const timing = timings.get(route.id)!;
      if (route.stops.length) minutes += timing.returnMinute - timing.departureMinute;
      orderPenalty += historyOrderPenalty(route.stops, model);
      route.stops.forEach((stop, i) => {
        arrivals.set(stop.sourceId, timing.stops[i].arrivalMinute);
        late.set(stop.sourceId, Math.max(0, timing.stops[i].arrivalMinute - (deliveryWindow(routeStopDeliveryTime(stop)).latest ?? 9999)));
      });
    }
  }
  const earlyPackaging = new Map<string, number>();
  for (const [key, arrival] of arrivals) {
    if (!key.endsWith(":emballage")) continue;
    const delivery = arrivals.get(key.replace(/:emballage$/, ""));
    if (delivery !== undefined) earlyPackaging.set(key, Math.max(0, delivery + 15 - arrival));
  }
  return { late, earlyPackaging, arrivals, minutes, score: minutes + orderPenalty * 8 };
}

/** Learn reviewed choices, then check them against today's quantities and time windows. */
function applyRouteHistory(
  initial: RouteRound[], date: string, load: DayLoadProfile,
  learning: RouteLearningSummary | null
): RouteRound[] {
  const weekday = dayOfWeekForDate(date);
  // Exceptional school runs retain their dedicated routing.
  if (weekday === 0 || initial.some(route => !/^Bus [AB]$/.test(route.vehicle))) return initial;
  const model = buildRouteHistoryModel(learning?.history || [], date,
    initial.flatMap(route => route.stops.map(stop => stop.learningKey || "")), load);
  if (model.days < 3) return initial;
  let rounds = initial;
  const original = routeProposalAssessment(initial, model);
  const changedRoutes = new Set<string>();

  function considerMove(sourceId: string, destinationId: string, mustImprove: boolean) {
    const source = rounds.find(route => route.stops.some(stop => stop.sourceId === sourceId));
    const target = rounds.find(route => route.id === destinationId);
    const stop = source?.stops.find(stop => stop.sourceId === sourceId);
    if (!source || !target || !stop || stop.id.startsWith("A-oliebollen-")) return;
    const crossingRound = source.id !== target.id;
    const receiving = target.stops.filter(item => item.sourceId !== sourceId);
    if (crossingRound && routeRoundNumber(target) === 1) {
      const bus = busIdFromVehicleName(target.vehicle);
      if (!bus) return;
      const capacity = model.firstRound[bus];
      const deliveries = [...receiving, stop].filter(item => item.learningKind === "receipt");
      if (capacity.days < 3 || deliveries.length > capacity.maxStops + 1 ||
          deliveries.filter(item => item.badges.includes("groot")).length > capacity.maxLarge + 1) return;
    }
    const baseline = routeProposalAssessment(rounds, model);
    let best: RouteRound[] | null = null;
    let bestScore = Infinity;
    const firstIsShop = routeRoundNumber(target) === 1 && target.stops[0]?.learningKind === "shop" && !target.stops[0].sourceId.endsWith(":emballage");
    const earlyCount = receiving.filter(s => s.id.startsWith("A-oliebollen-")).length;
    for (let index = firstIsShop ? 1 : earlyCount; index <= receiving.length; index++) {
      const stops = receiving.slice();
      stops.splice(index, 0, stop);
      const candidate = rounds.map(route => route.id === target.id ? { ...route, road: undefined, stops }
        : route.id === source.id ? { ...route, road: undefined, stops: route.stops.filter(item => item.sourceId !== sourceId) } : route);
      const assessment = routeProposalAssessment(candidate, model);
      // Never trade a new late customer for a more familiar order or a shorter total route.
      if ([...assessment.late].some(([key, value]) => value > (baseline.late.get(key) || 0))) continue;
      if ([...assessment.earlyPackaging].some(([key, value]) => value > (baseline.earlyPackaging.get(key) || 0))) continue;
      if (stop.sourceId.endsWith(":emballage")) {
        const delivery = assessment.arrivals.get(stop.sourceId.replace(/:emballage$/, ""));
        // Collection must follow the shop delivery, also when the other van collects.
        if (delivery === undefined || (assessment.arrivals.get(stop.sourceId) || 0) < delivery + 15) continue;
      }
      if (assessment.minutes > baseline.minutes + (mustImprove ? 0 : 15) || assessment.minutes > original.minutes + 20) continue;
      if ((mustImprove || !crossingRound) && assessment.score >= baseline.score - 0.5) continue;
      if (assessment.score < bestScore) { bestScore = assessment.score; best = candidate; }
    }
    if (best) {
      rounds = best;
      changedRoutes.add(source.id);
      changedRoutes.add(target.id);
    }
  }

  // Strong recurring choices first. Similar-day load can also keep a new, small stop in round one.
  for (const stop of initial.flatMap(route => route.stops).filter(stop => stop.learningKind === "receipt")) {
    const choice = model.choices.get(stop.learningKey || "");
    const source = rounds.find(route => route.stops.some(item => item.sourceId === stop.sourceId))!;
    if (choice) {
      const target = rounds.find(route => route.vehicle === `Bus ${choice.bus}` && routeRoundNumber(route) === choice.round);
      if (target) considerMove(stop.sourceId, target.id, false);
    } else if (routeRoundNumber(source) === 2 && !stop.badges.includes("groot")) {
      const bus = busIdFromVehicleName(source.vehicle);
      const pattern = bus && model.firstRound[bus];
      const first = rounds.find(route => route.vehicle === source.vehicle && routeRoundNumber(route) === 1);
      if (pattern && first && pattern.days >= 5 && pattern.singleShare >= 0.7) considerMove(stop.sourceId, first.id, true);
    }
  }
  for (const stop of initial.flatMap(route => route.stops).filter(stop => stop.sourceId.endsWith(":emballage"))) {
    const choice = model.choices.get(stop.learningKey || "");
    if (!choice || choice.days < 5 || choice.confidence < 0.8) continue;
    const target = rounds.find(route => route.vehicle === `Bus ${choice.bus}` && routeRoundNumber(route) === choice.round);
    if (target) considerMove(stop.sourceId, target.id, true);
  }
  // A second pass recovers established relative order after customers moved between buses.
  for (const route of rounds.slice()) for (const stop of route.stops) {
    if (stop.learningKind === "receipt") considerMove(stop.sourceId, route.id, true);
  }
  return rounds.map(route => changedRoutes.has(route.id)
    ? { ...refreshRouteRoundAfterManualMove(route, load), reason: `Voorstel op basis van ${model.days} eerdere ${weekday === 6 ? "zaterdagen" : "vergelijkbare dagen"}, met controle op bonnen en levertijden.` }
    : route);
}

function buildRouteRounds(
  plan: DayPlan, receipts: ReceiptSummary[], loadProfile: DayLoadProfile,
  routeLearning: RouteLearningSummary | null
): RouteRound[] {
  const busC = oliebollenRouteC(plan.date, receipts, plan.status === "definitief");
  const reserved = new Set(busC?.stops.map(stop => stop.sourceId));
  const regular = busC ? receipts.filter(b => !reserved.has("receipt:" + b.id)) : receipts;
  const rounds = buildBaseRouteRounds(plan, regular, loadProfile, routeLearning);
  const stops = rounds.flatMap(route => route.stops);
  const packagingByRoute = new Map<string, RouteStop[]>();
  for (const shopKey of Object.keys(shopRouteMeta) as ShopKey[]) {
    if (stops.some(stop => routeStopSourceKey(stop) === `shop:${shopKey}:emballage`)) continue;
    const delivery = rounds.find(route => route.stops.some(stop => routeStopSourceKey(stop) === `shop:${shopKey}`));
    if (!delivery) continue;
    const target = rounds.find(route => route.vehicle === delivery.vehicle && routeRoundNumber(route) === 2) || delivery;
    packagingByRoute.set(target.id, [...(packagingByRoute.get(target.id) || []), shopEmballageStop(shopKey)]);
  }
  const complete = rounds.map(route => ({ ...refreshRouteRoundAfterManualMove({ ...route,
    stops: placeLentEmballageAfterLastAreaStop([...route.stops, ...(packagingByRoute.get(route.id) || [])]),
  }, loadProfile), reason: route.reason }));
  const planned = applyRouteHistory(complete, plan.date, loadProfile, routeLearning);
  return withNewYearExtraVehicle(plan.date, busC ? [...planned, busC] : withOliebollenShopStops(plan.date, planned));
}

function buildBaseRouteRounds(
  plan: DayPlan,
  receipts: ReceiptSummary[],
  loadProfile: DayLoadProfile,
  routeLearning: RouteLearningSummary | null
): RouteRound[] {
  if (isSaturdayDate(plan.date)) {
    return buildSaturdayRouteRounds(plan, receipts, loadProfile, routeLearning);
  }

  const weekday = dayOfWeekForDate(plan.date);
  if (weekday >= 1 && weekday <= 5) {
    return buildWeekdayFixedRouteRounds(plan, receipts, loadProfile);
  }

  const shopAssignment = chooseShopAssignment(
    plan,
    receipts,
    loadProfile,
    routeLearning
  );
  const buses: Record<BusId, PlannedBus> = {
    A: createPlannedBus({
      id: "A",
      title: busRouteMeta.A.title,
      tone: busRouteMeta.A.tone,
      shopKeys: shopAssignment.A,
    }),
    B: createPlannedBus({
      id: "B",
      title: busRouteMeta.B.title,
      tone: busRouteMeta.B.tone,
      shopKeys: shopAssignment.B,
    }),
  };
  const lentBusId: BusId = buses.A.shopKeys.includes("lent") ? "A" : "B";
  const clusterAssignments = new Map<string, BusId>();
  const deliveryReceipts = sortDeliveryReceipts(receipts.filter(isRouteDelivery));
  const addLentEmballageStop = deliveryReceipts.some(
    isLentEmballageAreaReceipt
  );
  const iceReceipts = sortDeliveryReceipts(receipts.filter(isIceReceiptSummary));
  const rounds: RouteRound[] = [];

  deliveryReceipts.forEach((receipt) => {
    const isLentEmballageArea = isLentEmballageAreaReceipt(receipt);
    const firstChoiceBus = isLentEmballageArea
      ? lentBusId
      : chooseBusForReceipt({
          buses,
          clusterAssignments,
          date: plan.date,
          receipt,
          routeLearning,
          round: "first",
        });
    const round = isLentEmballageArea
      ? "first"
      : shouldUseSecondRound(
            receipt,
            buses[firstChoiceBus],
            loadProfile,
            plan.date
          )
        ? "second"
        : isPriorityEarlyDelivery(receipt)
          ? "early"
          : "first";
    const bus =
      round === "second"
        ? chooseBusForReceipt({
            buses,
            clusterAssignments,
            date: plan.date,
            receipt,
            routeLearning,
            round: "second",
          })
        : firstChoiceBus;

    addReceiptToBus(buses[bus], receipt, round);
  });

  iceReceipts.forEach((receipt) => {
    const bus = chooseBusForReceipt({
      buses,
      clusterAssignments,
      date: plan.date,
      receipt,
      routeLearning,
      round: "second",
    });
    const round = shouldDeliverIceWithShopReceipt(receipt, loadProfile)
      ? "firstIce"
      : "ice";

    addReceiptToBus(buses[bus], receipt, round);
  });

  ([buses.A, buses.B] as PlannedBus[]).forEach((bus) => {
    const shopStops = groupShopStops(
      receipts,
      sortShopKeysByRoutePath(bus.shopKeys),
      bus.firstIce
    );
    const looseFirstIceStops = sortDeliveryReceipts(
      bus.firstIce.filter((receipt) => !shopKeyForReceipt(receipt))
    ).map(iceStopForReceipt);
    const firstStops = placeLentEmballageAfterLastAreaStop([
      ...shopStops,
      ...sortReceiptsForRoute(
        bus.early,
        bus.shopKeys,
        plan.date,
        routeLearning
      ).map((receipt) => routeStopForReceipt(receipt, `${bus.id}-early-`)),
      ...looseFirstIceStops,
      ...sortReceiptsForRoute(
        bus.first,
        bus.shopKeys,
        plan.date,
        routeLearning
      ).map((receipt) => routeStopForReceipt(receipt, `${bus.id}-first-`)),
      ...(addLentEmballageStop && bus.id === lentBusId
        ? [shopEmballageStop("lent")]
        : []),
    ]);
    const secondStops = [
      ...sortReceiptsForRoute(
        bus.second,
        bus.shopKeys,
        plan.date,
        routeLearning
      ).map((receipt) => routeStopForReceipt(receipt, `${bus.id}-second-`)),
      ...sortReceiptsForRoute(
        bus.ice,
        bus.shopKeys,
        plan.date,
        routeLearning
      ).map(iceStopForReceipt),
    ];

    rounds.push(
      buildRouteRound({
        id: `bus-${bus.id}-1`,
        title: "Ronde 1",
        vehicle: bus.title,
        departure: plan.isFuture ? "advies 08:05" : "08:05",
        tone: bus.tone,
        stops: firstStops,
        reason:
          `${busRouteMeta[bus.id].description}. Eerst vaste winkels (${bus.shopKeys
            .map((shopKey) => shopRouteMeta[shopKey].shortLabel)
            .join(", ")}), daarna vroege en logische bezorgstops. Start/eind Ambachtsweg 4.`,
        load: routeLoadLineForStops(firstStops),
        loadProfile,
      })
    );

    rounds.push(
      buildRouteRound({
        id: `bus-${bus.id}-2`,
        title: "Ronde 2",
        vehicle: bus.title,
        departure: plan.isFuture ? "beslissen" : "na ronde 1",
        tone: "border-[#efc7b8] bg-[#fff3ed]",
        stops: secondStops,
        reason:
          "Tweede ronde voor ijs, Sanadome/Gennep/late bonnen of volume dat niet logisch in de eerste ronde past.",
        load: routeLoadLineForStops(secondStops),
        loadProfile,
      })
    );
  });


  return rounds;
}

function buildSaturdayRouteRounds(
  plan: DayPlan,
  receipts: ReceiptSummary[],
  loadProfile: DayLoadProfile,
  routeLearning: RouteLearningSummary | null
): RouteRound[] {
  // The reviewed Saturday shop rounds have differed from weekdays since October.
  // Learn shop placement only from Saturdays, with the recent pattern as fallback.
  const model = buildRouteHistoryModel(routeLearning?.history || [], plan.date,
    receipts.filter(isRouteDelivery).map(receipt => routeLearningKeyForReceipt(receipt)), loadProfile);
  const shopPlan = { A: { first: [] as ShopKey[], second: [] as ShopKey[] }, B: { first: [] as ShopKey[], second: [] as ShopKey[] } };
  for (const bus of ["A", "B"] as const) {
    for (const key of saturdayRouteShopPlan[bus].firstShopKeys) {
      const choice = model.choices.get(`shop:${key}`);
      const useChoice = choice && choice.confidence >= 0.8 && choice.days >= 3 && choice.round <= 2;
      shopPlan[useChoice ? choice.bus : bus][useChoice && choice.round === 2 ? "second" : "first"].push(key);
    }
  }
  for (const bus of ["A", "B"] as const) for (const round of ["first", "second"] as const) {
    shopPlan[bus][round].sort((a, b) => (model.before.get(`shop:${b}\nshop:${a}`) || 0) - (model.before.get(`shop:${a}\nshop:${b}`) || 0));
  }
  // Legacy aggregate choices mix weekdays and weekends. Saturday uses its dated history only.
  const saturdayLearning = routeLearning ? { ...routeLearning, stops: [], pairs: [] } : null;
  const buses: Record<BusId, PlannedBus> = {
    A: createPlannedBus({
      id: "A",
      title: busRouteMeta.A.title,
      tone: busRouteMeta.A.tone,
      shopKeys: [...shopPlan.A.first, ...shopPlan.A.second],
    }),
    B: createPlannedBus({
      id: "B",
      title: busRouteMeta.B.title,
      tone: busRouteMeta.B.tone,
      shopKeys: [...shopPlan.B.first, ...shopPlan.B.second],
    }),
  };
  const clusterAssignments = new Map<string, BusId>();
  const deliveryReceipts = sortDeliveryReceipts(receipts.filter(isRouteDelivery));
  const iceReceipts = sortDeliveryReceipts(receipts.filter(isIceReceiptSummary));
  const rounds: RouteRound[] = [];

  deliveryReceipts.forEach((receipt) => {
    const isLentEmballageArea = isLentEmballageAreaReceipt(receipt);
    const bus = isLentEmballageArea
      ? "B"
      : chooseBusForReceipt({
          buses,
          clusterAssignments,
          date: plan.date,
          receipt,
          routeLearning: saturdayLearning,
          round: "second",
        });
    // At 06:30 the vans take the shop stock first. Customer orders normally
    // leave after reloading; current deadlines are checked below.
    const round = "second";

    addReceiptToBus(buses[bus], receipt, round);
  });

  iceReceipts.forEach((receipt) => {
    const bus = chooseBusForReceipt({
      buses,
      clusterAssignments,
      date: plan.date,
      receipt,
      routeLearning: saturdayLearning,
      round: "second",
    });

    addReceiptToBus(buses[bus], receipt, "ice");
  });

  ([buses.A, buses.B] as PlannedBus[]).forEach((bus) => {
    const routePlan = {
      firstShopKeys: shopPlan[bus.id].first,
      secondShopKeys: shopPlan[bus.id].second,
      firstShopLabel: shopPlan[bus.id].first.map(key => shopRouteMeta[key].shortLabel).join(" + "),
      secondShopLabel: shopPlan[bus.id].second.map(key => shopRouteMeta[key].shortLabel).join(" + "),
    };
    const secondRouteReceipts = bus.second;
    const firstStops = groupShopStops(receipts, routePlan.firstShopKeys, []);
    const secondStops = [
      ...groupShopStops(receipts, routePlan.secondShopKeys, []),
      ...sortReceiptsForRoute(
        secondRouteReceipts,
        bus.shopKeys,
        plan.date,
        saturdayLearning
      ).map((receipt) => routeStopForReceipt(receipt, `${bus.id}-second-`)),
    ];
    const iceStops = sortReceiptsForRoute(
      bus.ice,
      bus.shopKeys,
      plan.date,
      saturdayLearning
    ).map(iceStopForReceipt);

    rounds.push(
      buildRouteRound({
        id: `bus-${bus.id}-1-saturday`,
        title: "Ronde 1",
        vehicle: bus.title,
        departure: plan.isFuture ? "advies 06:30" : "06:30",
        tone: bus.tone,
        stops: firstStops,
        reason: `Zaterdag: eerst ${routePlan.firstShopLabel}; vertrekdoel 06:30, daarna terug naar Ambachtsweg 4 om opnieuw te laden.`,
        load: routeLoadLineWithFallback(
          routeLoadLineForStops(firstStops),
          "volle bus"
        ),
        loadProfile,
      })
    );

    rounds.push(
      buildRouteRound({
        id: `bus-${bus.id}-2-saturday`,
        title: "Ronde 2",
        vehicle: bus.title,
        departure: plan.isFuture ? "na ronde 1" : "na ronde 1",
        tone: "border-[#efc7b8] bg-[#fff3ed]",
        stops: secondStops,
        reason: `Zaterdag: na de winkelronde ${routePlan.secondShopLabel ? routePlan.secondShopLabel + " en " : ""}de klantleveringen, met controle op levertijden.`,
        load: routeLoadLineWithFallback(
          routeLoadLineForStops(secondStops),
          "winkel + rest"
        ),
        loadProfile,
      })
    );

    if (iceStops.length) {
      rounds.push(
        buildRouteRound({
          id: `bus-${bus.id}-3-ice-saturday`,
          title: "Ronde 3 · IJs",
          vehicle: bus.title,
          departure: plan.isFuture ? "na ronde 2" : "na ronde 2",
          tone: "border-[#b8ddea] bg-[#eefaff]",
          stops: iceStops,
          reason: "Zaterdag: ijs apart houden tot na de vaste winkelrondes.",
          load: busLoadLine(bus, "ice"),
          loadProfile,
        })
      );
    }
  });


  return rounds;
}

function refreshRouteRoundAfterManualMove(
  route: RouteRound,
  loadProfile: DayLoadProfile
): RouteRound {
  return {
    ...route,
    badge: routeBadgeFor(route.stops.length, loadProfile),
    load: routeLoadLineForStops(route.stops),
    reason: "Handmatig samengesteld; print gebruikt deze volgorde.",
  };
}

function routeRoundNumber(route: RouteRound) {
  const titleMatch = route.title.match(/\bronde\s+(\d+)\b/i);
  if (titleMatch) return Number(titleMatch[1]) || 1;

  const idMatch = route.id.match(/\bbus-[ab]-(\d+)\b/i);
  if (idMatch) return Number(idMatch[1]) || 1;

  return 0;
}

function isPrimaryRouteRound(route: RouteRound) {
  return routeRoundNumber(route) === 1;
}

function isStandardRouteRound(route: RouteRound) {
  return (
    /^bus-[ab]-[12](?:-saturday)?$/i.test(route.id) || route.id === "bus-C-1" || route.id === "bus-D-1" ||
    route.id === specialSchoolDeliveryRouteId
  );
}

function isUserAddedRouteRound(route: RouteRound) {
  return /-extra-\d+/i.test(route.id);
}

function shouldShowRouteRound(route: RouteRound) {
  return (
    isStandardRouteRound(route) ||
    route.stops.length > 0 ||
    isUserAddedRouteRound(route)
  );
}

function compactEmptyRouteRounds(routeRounds: RouteRound[]) {
  return routeRounds.filter(shouldShowRouteRound);
}

function routeRoundsForPersistence(routeRounds: RouteRound[]) {
  return routeRounds.filter(shouldShowRouteRound);
}

function numberIntermediateRounds(routes: RouteRound[], vehicle: string) {
  let number = 0;
  return routes.map(route => {
    if (route.vehicle !== vehicle || !isUserAddedRouteRound(route) || !/^Tussenronde(?: \d+)?$/.test(route.title)) return route;
    const title = `Tussenronde ${++number}`;
    return route.title === title ? route : { ...route, title };
  });
}

function addRouteRoundAfter(
  routeRounds: RouteRound[],
  afterRouteId: string,
  loadProfile: DayLoadProfile
) {
  const index = routeRounds.findIndex(route => route.id === afterRouteId);
  if (index < 0) return routeRounds;
  const anchor = routeRounds[index];
  const laterRound = routeRounds.slice(index + 1).some(route => route.vehicle === anchor.vehicle && shouldShowRouteRound(route));
  const busRounds = routeRounds.filter(route => route.vehicle === anchor.vehicle && shouldShowRouteRound(route));
  const nextNumber = Math.max(1, ...busRounds.map(routeRoundNumber)) + 1;
  const bus = /^Bus ([A-Z])\b/i.exec(anchor.vehicle)?.[1].toUpperCase();
  const idPrefix = bus ? `bus-${bus}` : "route";
  const added = refreshRouteRoundAfterManualMove({
    ...anchor,
    id: `${idPrefix}-extra-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
    title: laterRound ? "Tussenronde" : `Ronde ${nextNumber}`,
    departure: "na vorige ronde",
    stops: [],
    road: undefined,
  }, loadProfile);

  const routes = [...routeRounds.slice(0, index + 1), added, ...routeRounds.slice(index + 1)];
  return laterRound ? numberIntermediateRounds(routes, anchor.vehicle) : routes;
}

function deleteRouteRoundFromRounds(
  routeRounds: RouteRound[],
  routeId: string,
  loadProfile: DayLoadProfile
) {
  const routeToDelete = routeRounds.find((route) => route.id === routeId);
  if (!routeToDelete || isStandardRouteRound(routeToDelete)) return routeRounds;

  const primaryRoute = routeRounds.find(
    (route) =>
      route.vehicle === routeToDelete.vehicle && isPrimaryRouteRound(route)
  );
  const destination = primaryRoute || routeRounds.find(route => route.vehicle === routeToDelete.vehicle);
  if (!destination || destination.id === routeToDelete.id) return routeRounds;

  const nextRoutes = routeRounds
    .filter((route) => route.id !== routeToDelete.id)
    .map((route) => ({
      ...route,
      stops:
        route.id === destination.id
          ? [...route.stops, ...routeToDelete.stops]
          : [...route.stops],
    }))
    .map((route) => refreshRouteRoundAfterManualMove(route, loadProfile));

  return numberIntermediateRounds(compactEmptyRouteRounds(nextRoutes), routeToDelete.vehicle);
}

function cloneRouteRounds(routeRounds: RouteRound[]): RouteRound[] {
  return routeRounds.map((route) => ({
    ...route,
    stops: route.stops.map((stop) => ({
      ...stop,
      badges: [...stop.badges],
    })),
  }));
}

function moveRouteStopInRounds(
  routeRounds: RouteRound[],
  move: RouteStopMove,
  loadProfile: DayLoadProfile
) {
  if (
    move.sourceRouteId === move.targetRouteId &&
    move.stopId === move.targetStopId
  ) {
    return routeRounds;
  }

  const draft = routeRounds.map((route) => ({
    ...route,
    stops: [...route.stops],
  }));
  const sourceRoute = draft.find((route) => route.id === move.sourceRouteId);
  const targetRoute = draft.find((route) => route.id === move.targetRouteId);
  if (!sourceRoute || !targetRoute) return routeRounds;

  const sourceStopIndex = sourceRoute.stops.findIndex(
    (stop) => stop.id === move.stopId
  );
  if (sourceStopIndex < 0) return routeRounds;

  const [stop] = sourceRoute.stops.splice(sourceStopIndex, 1);
  const targetStopIndex = move.targetStopId
    ? targetRoute.stops.findIndex((item) => item.id === move.targetStopId)
    : -1;
  const insertIndex =
    move.position === "end" || targetStopIndex < 0
      ? targetRoute.stops.length
      : targetStopIndex + (move.position === "after" ? 1 : 0);

  targetRoute.stops.splice(insertIndex, 0, stop);

  return draft.map((route) =>
    refreshRouteRoundAfterManualMove(route, loadProfile)
  );
}

function routeStopSourceKey(stop: RouteStop) {
  return stop.sourceId || stop.id;
}

function receiptIdForRouteStop(stop: RouteStop) {
  const sourceKey = routeStopSourceKey(stop);

  if (sourceKey.startsWith("receipt:")) {
    return sourceKey.slice("receipt:".length);
  }
  if (sourceKey.startsWith("ice:")) {
    return sourceKey.slice("ice:".length);
  }

  return "";
}

function routeStopBelongsToReceipt(stop: RouteStop, receiptId: string) {
  return receiptIdForRouteStop(stop) === receiptId;
}

function serializeRouteRounds(routeRounds: RouteRound[]) {
  return routeRounds.map((route) => ({
    id: route.id,
    title: route.title,
    vehicle: route.vehicle,
    departure: route.departure,
    badge: route.badge,
    tone: route.tone,
    reason: route.reason,
    road:route.road,
    load: route.load,
    stops: route.stops.map((stop) => ({
      id: stop.id,
      sourceId: routeStopSourceKey(stop),
      learningKey: stop.learningKey,
      learningLabel: stop.learningLabel,
      learningTarget: stop.learningTarget,
      location:stop.location,
      serviceMinutes:stop.serviceMinutes,
      learningKind: stop.learningKind,
      label: stop.label,
      detail: stop.detail,
      badges: stop.badges,
    })),
  }));
}

function reconcileRouteDraftRounds(
  routeDraft: RouteDraftSummary,
  automaticRouteRounds: RouteRound[],
  loadProfile: DayLoadProfile
): RouteRound[] {
  const automaticStopBySourceKey = new Map<string, RouteStop>();
  const automaticRouteById = new Map(
    automaticRouteRounds.map((route) => [route.id, route])
  );
  const migrateSpecialDeliveryPlan =
    automaticRouteById.has(specialSchoolDeliveryRouteId) &&
    !routeDraft.routes.some(
      (route) => route.id === specialSchoolDeliveryRouteId
    );

  if (migrateSpecialDeliveryPlan) {
    return automaticRouteRounds.map((route) =>
      refreshRouteRoundAfterManualMove(route, loadProfile)
    );
  }

  automaticRouteRounds.forEach((route) => {
    route.stops.forEach((stop) => {
      automaticStopBySourceKey.set(routeStopSourceKey(stop), stop);
    });
  });

  const usedSourceKeys = new Set<string>();
  const busC = automaticRouteById.get("bus-C-1");
  const excludedSourceIds = busC ? routeCExclusions(busC, routeDraft.excludedSourceIds || []) : new Set(routeDraft.excludedSourceIds);
  const saved = busC ? withOliebollenRouteC(routeDraft.routes, busC, routeDraft.excludedSourceIds) : routeDraft.routes;
  const reconciledRoutes = saved.map((draftRoute) => {
    const automaticRoute = automaticRouteById.get(draftRoute.id);
    const stops = draftRoute.stops
      .map((draftStop) => {
        const sourceKey = draftStop.sourceId || draftStop.id;
        if (excludedSourceIds.has(sourceKey) || usedSourceKeys.has(sourceKey)) return null;
        if (sinterklaasAcquisitionEndDate && routeDraft.date > sinterklaasAcquisitionEndDate &&
          (sourceKey.startsWith("acquisition:") || draftStop.badges.includes("acquisitie") || /^Brievenbuspakketje\s*·/i.test(draftStop.label))) return null;
        if (
          sourceKey.startsWith("manual:") ||
          sourceKey.startsWith("acquisition:")
        ) {
          usedSourceKeys.add(sourceKey);
          return draftStop;
        }

        const stop = automaticStopBySourceKey.get(sourceKey);
        if (!stop) return null;

        usedSourceKeys.add(sourceKey);
        // Shop loads belong to this particular trip. Refresh the shop's receipt
        // counts, but keep the planned crates on the route and its printout.
        // Business delivery quantities always come from the latest receipt.
        const sameAddress = draftStop.learningTarget === stop.learningTarget;
        const savedLoad = sameAddress && routeDraft.date === "2026-12-31" &&
          sourceKey.startsWith("shop:") && !sourceKey.endsWith(":emballage") &&
          !oliebollenLoadFromDetail(stop.detail) && oliebollenLoadFromDetail(draftStop.detail);
        return {...stop,detail:savedLoad ? stop.detail + " · " + savedLoad : stop.detail,
          location:sameAddress ? draftStop.location : undefined,serviceMinutes:draftStop.serviceMinutes};
      })
      .filter((stop): stop is RouteStop => Boolean(stop));

    return refreshRouteRoundAfterManualMove(
      {
        ...(automaticRoute || draftRoute),
        road:draftRoute.road,
        departure: /^vertrek\s+\d{1,2}:\d{2}$/i.test(draftRoute.departure)
          ? draftRoute.departure
          : (automaticRoute || draftRoute).departure,
        stops,
      },
      loadProfile
    );
  });

  automaticRouteRounds.forEach((automaticRoute) => {
    const unassignedStops = automaticRoute.stops.filter(
      (stop) =>
        !usedSourceKeys.has(routeStopSourceKey(stop)) &&
        !excludedSourceIds.has(routeStopSourceKey(stop))
    );

    const existingRoute = reconciledRoutes.find(
      (route) => route.id === automaticRoute.id
    );

    if (existingRoute) {
      existingRoute.stops.unshift(...unassignedStops.filter(s => s.id.startsWith("A-oliebollen-")));
      existingRoute.stops.push(...unassignedStops.filter(s => !s.id.startsWith("A-oliebollen-")));
      const refreshedRoute = refreshRouteRoundAfterManualMove(
        existingRoute,
        loadProfile
      );
      Object.assign(existingRoute, refreshedRoute);
      return;
    }

    reconciledRoutes.push(
      refreshRouteRoundAfterManualMove(
        {
          ...automaticRoute,
          stops: unassignedStops,
        },
        loadProfile
      )
    );
  });

  return reconciledRoutes.map(route => refreshRouteRoundAfterManualMove(route, loadProfile));
}

function buildReceiptLines(receipt: ReceiptSeed, plan: DayPlan): ReceiptLine[] {
  if (receipt.tags.includes("ijs")) {
    return [
      {
        quantity: String(plan.iceTubs),
        description: "IJs 5L bak",
        note: `${plan.tempexBoxes} zwarte tempexbakken klaarzetten.`,
      },
      {
        quantity: "1",
        description: "Koelcontrole",
        note: "IJs apart laden en ronde 2 beoordelen.",
      },
    ];
  }

  if (receipt.tags.includes("winkel")) {
    return [
      {
        quantity: "1",
        description: "Winkelvoorraad volgens interne paklijst",
        note: "Brood en gebak per winkel bij elkaar houden.",
      },
      {
        quantity: "1",
        description: "Retour fust controleren",
        note: "Lege kratten direct scheiden bij terugkomst.",
      },
    ];
  }

  if (receipt.customer === "Sanadome") {
    return [
      { quantity: "120", description: "Gesorteerd gebak" },
      { quantity: "30", description: "Petit fours" },
      {
        quantity: "1",
        description: "Presentatiedozen",
        note: "Achter winkelbakken houden, tenzij bon expliciet vroeg meldt.",
      },
    ];
  }

  if (receipt.customer === "Bruidsproeverij") {
    return [
      { quantity: "1", description: "Proeverijbox" },
      { quantity: "1", description: "Presentatiemap" },
      {
        quantity: "1",
        description: "Koel/fragiel",
        note: "Niet onder winkelkratten plaatsen.",
      },
    ];
  }

  if (receipt.tags.includes("zorg")) {
    return [
      { quantity: "8", description: "Taart/gebak assorti" },
      { quantity: "60", description: "Petit fours" },
      {
        quantity: "1",
        description: "Afdelingcheck",
        note: "Naam en afdeling op bon controleren.",
      },
    ];
  }

  if (receipt.tags.includes("campus")) {
    return [
      { quantity: "10", description: "Luxe gebak assorti" },
      { quantity: "2", description: "Doos petit fours" },
      {
        quantity: "1",
        description: "Campuslevering",
        note: "Samen plannen met Heyendaal/Radboud.",
      },
    ];
  }

  if (receipt.tags.includes("groot")) {
    return [
      { quantity: "200", description: "Gesorteerd gebak" },
      {
        quantity: "1",
        description: "Transportkrat breekbaar",
        note: "Volume checken voor tweede ronde.",
      },
    ];
  }

  if (receipt.tags.includes("check")) {
    return [
      { quantity: "1", description: "Contantbon assortiment" },
      {
        quantity: "1",
        description: "Adres en tijd controleren",
        note: "Pas route vastzetten na controle.",
      },
    ];
  }

  const assortedQuantity = receipt.value && receipt.value >= 150 ? "18" : "8";

  return [
    { quantity: assortedQuantity, description: "Gesorteerd gebak" },
    {
      quantity: "1",
      description: "Bezorging contantbon",
      note: `Tijdvak ${receipt.time}.`,
    },
  ];
}

function buildReceiptCustomerNote(receipt: ReceiptSeed) {
  if (receipt.customerNote) return receipt.customerNote;
  if (receipt.tags.includes("zorg")) {
    return "Afgeven bij receptie of afdeling, naam op bon controleren.";
  }
  if (receipt.tags.includes("winkel")) {
    return "Interne levering voor winkel, buiten externe dagwaarde.";
  }
  if (receipt.tags.includes("ijs")) {
    return "Tempex dicht laten tot lossen, ijs niet tussen gebak zetten.";
  }
  if (receipt.tags.includes("check")) {
    return "Adres, alternatief afleveradres en bezorgtijd controleren voor vertrek.";
  }

  return "Geen aparte klantopmerking.";
}

function buildReceiptAlternativeAddress(receipt: ReceiptSeed) {
  if (receipt.alternativeAddress) return receipt.alternativeAddress;
  if (receipt.route === "Check") return "Alternatief adres in Orbak controleren";
  if (receipt.customer === "Radboud") return "Campus hoofdingang / receptie";
  if (receipt.customer === "Sint Maartenskliniek") return "Hoofdreceptie bij dichte afdeling";

  return undefined;
}

function hydrateReceipt(receipt: ReceiptSeed, plan: DayPlan): ReceiptSummary {
  return {
    ...receipt,
    receiptNumber: receipt.receiptNumber || receipt.id,
    deliveryAddress: receipt.deliveryAddress || receipt.address,
    alternativeAddress: buildReceiptAlternativeAddress(receipt),
    customerNote: buildReceiptCustomerNote(receipt),
    internalNote: receipt.internalNote || receipt.note,
    lines: buildReceiptLines(receipt, plan),
  };
}

function buildReceiptSummaries(
  plan: DayPlan,
  importedBatch: LogisticsBatch | null
): ReceiptSummary[] {
  if (importedBatch?.receipts.length) {
    // The bakery withdrew this provisional Gennep bon. Its numbers belong
    // to the previous day. Keep the archived batch and later final bons intact.
    const withdrawn = importedBatch.date === "2026-12-29" && importedBatch.status === "prognose";
    return importedBatch.receipts.filter(b => !(withdrawn && b.receiptNumber === "105" &&
      /^Albert Heijn Gennep$/i.test(b.customer.trim()) && /oliebol/i.test(b.originalNotes || b.customerNote || "")))
      .map(normalizeImportedReceipt);
  }

  const sharedReceipts: ReceiptSeed[] = [
    {
      id: "CB-001",
      time: "08:00",
      customer: "Hinke",
      address: "Berg en Dalseweg 45, Nijmegen",
      route: "Bus A",
      tags: ["tijd", "bezorgen"],
      fulfillment: "bezorgen",
      value: 68,
      note: "Vroegste bon, eerst klaarzetten.",
    },
    {
      id: "CB-002",
      time: "09:00-10:00",
      customer: "Janssen",
      address: "St. Annastraat 20, Nijmegen",
      route: "Bus A",
      tags: ["tijd", "bezorgen"],
      fulfillment: "bezorgen",
      value: 94,
      note: "Voor vertrekcontrole bellen bij vertraging.",
    },
    {
      id: "CB-003",
      time: "09:15-10:00",
      customer: "Sanadome",
      address: "Weg door Jonkerbos 90, Nijmegen",
      route: "Bus B",
      tags: ["groot", "gebak", "bezorgen"],
      fulfillment: "bezorgen",
      value: 420,
      note: "Grote gebaksorder na winkelstops, tenzij expliciet vroeg.",
    },
    {
      id: "CB-004",
      time: "09:30-10:00",
      customer: "Sint Maartenskliniek",
      address: "Hengstdal 3, Ubbergen",
      route: "Bus A",
      tags: ["zorg", "tijd", "bezorgen"],
      fulfillment: "bezorgen",
      value: 310,
      note: "Niet achter winkelvoorraad laten verdwijnen.",
    },
    {
      id: "CB-005",
      time: "09:00-10:00",
      customer: "Radboud",
      address: "Heyendaalseweg 141, Nijmegen",
      route: "Bus A",
      tags: ["tijd", "campus", "bezorgen"],
      fulfillment: "bezorgen",
      value: 280,
      note: "Combineren met Heyendaal/Daalseweg als dat tijd wint.",
    },
    {
      id: "CB-006",
      time: "09:30",
      customer: "Winkel Heyendaalseweg",
      address: "interne levering",
      route: "Bus A",
      tags: ["winkel", "intern"],
      fulfillment: "afhalen",
      pickupLocation: "Heyendaalseweg",
      note: "Niet meetellen in externe waarde.",
    },
    {
      id: "CB-007",
      time: "09:40",
      customer: "Winkel Daalseweg",
      address: "interne levering",
      route: "Bus A",
      tags: ["winkel", "intern"],
      fulfillment: "afhalen",
      pickupLocation: "Daalseweg",
      note: "Niet meetellen in externe waarde.",
    },
    {
      id: "CB-008",
      time: "09:45",
      customer: "IJssalons",
      address: "ijssalonbonnen controleren",
      route: "Ronde 2",
      tags: ["ijs", "intern", "bezorgen", `${plan.tempexBoxes} tempex`],
      fulfillment: "bezorgen",
      note: `${plan.iceTubs} bakken ijs, apart laden.`,
    },
    {
      id: "CB-009",
      time: "10:00",
      customer: "Winkel Ziekerstraat",
      address: "interne levering",
      route: "Bus B",
      tags: ["winkel", "intern"],
      fulfillment: "afhalen",
      pickupLocation: "Ziekerstraat",
      note: "Eerste vaste centrum/winkelstop.",
    },
    {
      id: "CB-010",
      time: "10:15",
      customer: "Winkel Lent",
      address: "interne levering",
      route: "Bus B",
      tags: ["winkel", "intern"],
      fulfillment: "afhalen",
      pickupLocation: "Lent",
      note: "Laatste vaste winkelstop.",
    },
    {
      id: "CB-011",
      time: "10:30",
      customer: "Van der Valk",
      address: "Lent",
      route: "Bus B",
      tags: ["extern"],
      value: 185,
      note: "Na Lent logisch meenemen.",
    },
    {
      id: "CB-012",
      time: "10:45",
      customer: "HAN",
      address: "Kapittelweg",
      route: "Bus A",
      tags: ["campus"],
      value: 156,
      note: "Combineren met Radboud/Heyendaal.",
    },
    {
      id: "CB-013",
      time: "11:00",
      customer: "Gemeente Nijmegen",
      address: "Centrum",
      route: "Bus B",
      tags: ["extern"],
      value: 225,
      note: "Centrumrit niet voor Ziekerstraat blokkeren.",
    },
    {
      id: "CB-014",
      time: "11:15",
      customer: "Tandartspraktijk",
      address: "Daalseweg",
      route: "Bus A",
      tags: ["extern"],
      value: 78,
      note: "Kleine bon, kan met Daalseweg mee.",
    },
    {
      id: "CB-015",
      time: "11:30",
      customer: "Bouwbedrijf",
      address: "Nijmegen west",
      route: "Check",
      tags: ["check"],
      value: 134,
      note: "Adres checken voor routevastzetting.",
    },
    {
      id: "CB-016",
      time: "12:00",
      customer: "Lunchkamer",
      address: "Centrum",
      route: "Bus B",
      tags: ["extern"],
      value: 96,
      note: "Bij centrumblok houden.",
    },
    {
      id: "CB-017",
      time: "12:15",
      customer: "Kantoororder",
      address: "Heyendaal",
      route: "Bus A",
      tags: ["extern"],
      value: 146,
      note: "Past na campusblok.",
    },
    {
      id: "CB-018",
      time: "12:30",
      customer: "Particulier",
      address: "Lent",
      route: "Bus B",
      tags: ["extern"],
      value: 42,
      note: "Klein, niet apart voor rijden.",
    },
    {
      id: "CB-019",
      time: "13:00",
      customer: "Bedrijfscatering",
      address: "Nijmegen",
      route: "Check",
      tags: ["groot", "check"],
      value: 380,
      note: "Volume controleren voor tweede ronde.",
    },
    {
      id: "CB-020",
      time: "13:15",
      customer: "Jarige klant",
      address: "Daalseweg buurt",
      route: "Bus A",
      tags: ["extern"],
      value: 64,
      note: "Breekbaar gebak, bovenop houden.",
    },
    {
      id: "CB-021",
      time: "13:30",
      customer: "School",
      address: "Oost",
      route: "Bus A",
      tags: ["extern", "groot"],
      value: 295,
      note: "Grote aantallen geven productiedruk.",
    },
    {
      id: "CB-022",
      time: "14:00",
      customer: "Receptieorder",
      address: "Centrum",
      route: "Bus B",
      tags: ["extern"],
      value: 115,
      note: "Kan in centrumblok.",
    },
    {
      id: "CB-023",
      time: "14:30",
      customer: "Ziekenhuis afdeling",
      address: "Radboud",
      route: "Bus A",
      tags: ["zorg", "extern"],
      value: 236,
      note: "Niet vergeten bij ochtend-campus.",
    },
    {
      id: "CB-024",
      time: "15:00",
      customer: "Bruidsproeverij",
      address: "Ziekerstraat",
      route: "Bus B",
      tags: ["extern", "check"],
      value: 210,
      note: "Presentatie netjes apart houden.",
    },
    {
      id: "CB-025",
      time: "15:30",
      customer: "Laatste losse bon",
      address: "Nijmegen",
      route: "Check",
      tags: ["check"],
      value: 61,
      note: "Alleen meenemen als route logisch blijft.",
    },
  ];

  const visibleReceiptCount =
    process.env.NODE_ENV === "development" && plan.orderCount === 0
      ? 10
      : plan.orderCount;
  const visibleReceipts = sharedReceipts
    .slice(0, visibleReceiptCount)
    .map((receipt) => hydrateReceipt(receipt, plan));

  if (plan.isFuture) {
    return visibleReceipts.map((receipt, index) => ({
      ...receipt,
      id: `P-${String(index + 1).padStart(3, "0")}`,
      note: receipt.tags.includes("intern")
        ? receipt.note
        : "Prognosebon, definitieve aantallen na 20:00.",
      internalNote: receipt.tags.includes("intern")
        ? receipt.internalNote
        : "Prognosebon, definitieve aantallen na 20:00.",
      customerNote: receipt.tags.includes("intern")
        ? receipt.customerNote
        : "Nog prognose: controleer na de definitieve batch.",
    }));
  }

  return visibleReceipts;
}

function learningSignalsFor(
  date: string,
  feedback: string,
  pressureOverride: LogisticsLoadPressure | "",
  operations?: LogisticsDayOperations
) {
  const text = feedback.toLowerCase();
  const signals: string[] = [];

  if (pressureOverride) {
    signals.push(`drukte handmatig: ${pressureLabelFor(pressureOverride)}`);
  }
  if (operations?.teamStartTime) signals.push(`team startte ${operations.teamStartTime}`);
  if (operations?.teamEndTime) signals.push(`team klaar ${operations.teamEndTime}`);
  if (operations?.teamMembers?.length) {
    signals.push(`${operations.teamMembers.length} mensen logistiek`);
  }
  if (operations?.busDepartures?.A) signals.push(`${newYearVehicleName(date, "Bus A")} weg ${operations.busDepartures.A}`);
  if (operations?.busDepartures?.B) signals.push(`${newYearVehicleName(date, "Bus B")} weg ${operations.busDepartures.B}`);
  if (text.includes("rustig")) signals.push("rustig label bewaren");
  if (text.includes("druk")) signals.push("drukte hoger wegen");
  if (text.includes("grote") || text.includes("200")) signals.push("grote order = laadtijd");
  if (text.includes("gebak") || text.includes("petit")) signals.push("gebakspiek herkennen");
  if (text.includes("ijs")) signals.push("ijsvolume apart plannen");
  if (text.includes("08:10") || text.includes("laat") || text.includes("vertraging")) {
    signals.push("vertrekbuffer verhogen");
  }

  return signals.length ? signals : ["nog geen signaal"];
}

export default function BakkerijLogistiekDashboard({initialDate, initialPanel, showIceTotals}:{initialDate?:string; initialPanel?:Naslag; showIceTotals:boolean}) {
  const [activeTab, setActiveTab] = useState<DashboardTab>("routes");
  const [dateState, setDateState] = useState<DateState>(()=>{const state=createDateState();return initialDate?{...state,selectedDate:initialDate}:state;});
  const [fileSnapshot, setFileSnapshot] = useState<FileSnapshot | null>(null);
  const [importedBatch, setImportedBatch] = useState<LogisticsBatch | null>(null);
  const [businessData, setBusinessData] = useState<{date: string; receipts: LogisticsReceipt[]; valueExclusions: BusinessValueExclusion[]; warnings: string[]; available: boolean}>({date:"",receipts:[],valueExclusions:[],warnings:[],available:false});
  const [batchByDate, setBatchByDate] = useState<
    Record<string, LogisticsBatch | null>
  >({});
  const [webshopImages, setWebshopImages] = useState<WebshopImageSummary[]>([]);
  const [receiptOverrides, setReceiptOverrides] = useState<
    ReceiptOverrideSummary[]
  >([]);
  const [routeDraft, setRouteDraft] = useState<RouteDraftSummary | null>(null);
  const [routeLearning, setRouteLearning] =
    useState<RouteLearningSummary | null>(null);
  const [fixedCustomers, setFixedCustomers] = useState<FixedCustomerSummary[]>(
    []
  );
  const [preparationProducts, setPreparationProducts] = useState<
    PreparationProductSummary[]
  >([]);
  const [acquisitionCampaign, setAcquisitionCampaign] =
    useState<AcquisitionCampaignSummary | null>(null);
  const [acquisitionOverviewOpen, setAcquisitionOverviewOpen] = useState(false);
  const [acquisitionUpdatingStopId, setAcquisitionUpdatingStopId] =
    useState("");
  const [acquisitionMessage, setAcquisitionMessage] = useState("");
  const [preparationProductManagerCategory, setPreparationProductManagerCategory] =
    useState<PreparationCategory | null>(null);
  const [preparationProductMessage, setPreparationProductMessage] = useState("");
  const [isSavingPreparationProducts, setIsSavingPreparationProducts] =
    useState(false);
  const [batchLoadState, setBatchLoadState] = useState<BatchLoadState>("idle");
  const [loadedBatchDate, setLoadedBatchDate] = useState("");
  const [batchReloadCounter, setBatchReloadCounter] = useState(0);
  const routeSaveQueueRef = useRef<ReturnType<typeof createRouteSaveQueue> | null>(null);
  if (routeSaveQueueRef.current === null) routeSaveQueueRef.current = createRouteSaveQueue();
  const pendingRouteDateRef = useRef("");
  const routeViewDateRef = useRef("");
  const [routeSaveState, setRouteSaveState] = useState<RouteSaveState>("idle");
  const [routeSaveMessage, setRouteSaveMessage] = useState("");
  useEffect(() => {
    if (routeSaveState !== "saved") return;
    const timer = window.setTimeout(() => setRouteSaveState(current => current === "saved" ? "idle" : current), 2500);
    return () => window.clearTimeout(timer);
  }, [routeSaveState, routeSaveMessage]);
  const [isImporting, setIsImporting] = useState(false);
  const [isOpeningTomorrow, setIsOpeningTomorrow] = useState(false);
  const [importError, setImportError] = useState("");
  const [overrideMessage, setOverrideMessage] = useState("");
  const [photoLinkMessage, setPhotoLinkMessage] = useState("");
  const [advancePhotoOpen, setAdvancePhotoOpen] = useState(false);
  const [marzipanPrintChoiceOpen, setMarzipanPrintChoiceOpen] =
    useState(false);
  const [routeStopDeleteChoice, setRouteStopDeleteChoice] =
    useState<RouteStopDeleteChoice | null>(null);
  const [receiptDeleteRequest, setReceiptDeleteRequest] =
    useState<ReceiptSummary | null>(null);
  const [routeStopDeleteError, setRouteStopDeleteError] = useState("");
  const [isDeletingReceipt, setIsDeletingReceipt] = useState(false);
  const [schoolDeliveryOverviewOpen, setSchoolDeliveryOverviewOpen] =
    useState(false);
  const [proCollegeDeliveryOverviewOpen, setProCollegeDeliveryOverviewOpen] =
    useState(false);
  const [advancePhotoDate, setAdvancePhotoDate] = useState(() =>
    toInputDate(addDays(new Date(), 14))
  );
  const [advancePhotoCustomer, setAdvancePhotoCustomer] = useState("");
  const [advancePhotoFile, setAdvancePhotoFile] = useState<File | null>(null);
  const [isUploadingAdvancePhoto, setIsUploadingAdvancePhoto] = useState(false);
  const [feedbackByDate, setFeedbackByDate] = useState<Record<string, string>>(
    {}
  );
  const [pressureByDate, setPressureByDate] = useState<
    Record<string, LogisticsLoadPressure | "">
  >({});
  const [operationsByDate, setOperationsByDate] = useState<
    Record<string, OperationsDraft>
  >({});
  const [recentDayFeedback, setRecentDayFeedback] = useState<
    DayFeedbackSummary[]
  >([]);
  const [feedbackMessage, setFeedbackMessage] = useState("");
  const [isSavingFeedback, setIsSavingFeedback] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dateStateRef = useRef(dateState);
  const tomorrowPrefetchRef = useRef<{
    date: string;
    promise: Promise<LogisticsBatch | null>;
  } | null>(null);
  const activeImportedBatch =
    importedBatch?.date === dateState.selectedDate ? importedBatch : null;
  const [olieState, setOlieState] = useState<DispatchState | null>(null);
  const activeOlie = olieState?.date === dateState.selectedDate ? olieState : null;
  const deliveries = activeOlie?.deliveries;
  const activeBusinessData = businessData.date === dateState.selectedDate ? businessData : null;
  const futureGateMessage = futurePlanGateMessage(
    dateState,
    Boolean(activeImportedBatch || fileSnapshot || activeBusinessData?.receipts.length || deliveries?.length || isOliebollenShopDay(dateState.selectedDate)),
    routeDraft
  );
  const futureGateLoading = Boolean(futureGateMessage && batchLoadState === "loading");
  const futureGateError = Boolean(futureGateMessage && batchLoadState === "error");

  const selectedPlan = useMemo(
    () => buildDayPlan(dateState, fileSnapshot, activeImportedBatch),
    [dateState, fileSnapshot, activeImportedBatch]
  );
  const monthDay = selectedPlan.date.slice(5);
  const needsOliebollen = monthDay >= "12-28" && (selectedPlan.date.startsWith("2026-") || monthDay === "12-31");
  const pendingOliebollen = needsOliebollen && (!activeOlie || activeOlie.failed);
  const baseReceiptSummaries = useMemo(
    () => {
      const current = (deliveries?.length || isOliebollenShopDay(selectedPlan.date)) && !activeImportedBatch?.receipts.length
        ? [] : buildReceiptSummaries(selectedPlan, activeImportedBatch);
      return mergeDispatch(mergeBusinessRouteReceipts(current, (activeBusinessData?.receipts || []).map(normalizeImportedReceipt)), deliveries || [], isOliebollenShopDay(selectedPlan.date) && activeImportedBatch?.status === "definitief");
    },
    [selectedPlan, activeImportedBatch, activeBusinessData, deliveries]
  );
  const excludedSourcesKey = JSON.stringify(routeDraft?.excludedSourceIds || []);
  const routeExcludedSourceIds = useMemo(() => JSON.parse(excludedSourcesKey) as string[], [excludedSourcesKey]);
  const receiptSummaries = useMemo(
    () => {
      const overriddenReceipts = applyReceiptOverrides(
        baseReceiptSummaries,
        receiptOverrides,
        selectedPlan.date
      );
      const receiptsAfterLegacyDeletion = applyLegacyProCollegeFullDeletion(
        overriddenReceipts,
        selectedPlan.date,
        routeExcludedSourceIds
      );

      return applyFixedCustomerDefaults(
        receiptsAfterLegacyDeletion,
        fixedCustomers
      );
    },
    [
      baseReceiptSummaries,
      fixedCustomers,
      receiptOverrides,
      routeExcludedSourceIds,
      selectedPlan.date,
    ]
  );
  const operationalPlan = useMemo(
    () => dayPlanWithReceiptTotals(selectedPlan, receiptSummaries, activeBusinessData?.valueExclusions),
    [receiptSummaries, selectedPlan, activeBusinessData]
  );
  const logisticsReceiptSummaries = useMemo(
    () =>
      applySpecialProCollegeDeliverySplit(
        applySpecialSchoolDeliverySplit(receiptSummaries, selectedPlan.date),
        selectedPlan.date
      ),
    [receiptSummaries, selectedPlan.date]
  );
  const proCollegeDeliverySourceReceipt = useMemo(
    () => receiptSummaries.find(isSpecialProCollegeSourceReceipt) || null,
    [receiptSummaries]
  );
  const orderReceiptSummaries = useMemo(
    () =>
      proCollegeDeliverySourceReceipt
        ? [...logisticsReceiptSummaries, proCollegeDeliverySourceReceipt]
        : logisticsReceiptSummaries,
    [logisticsReceiptSummaries, proCollegeDeliverySourceReceipt]
  );
  const schoolDeliverySourceReceipt = useMemo(
    () => receiptSummaries.find(isSpecialSchoolSourceReceipt) || null,
    [receiptSummaries]
  );
  const showSpecialSchoolDelivery =
    selectedPlan.date === specialSchoolDeliveryDate;
  const showSpecialProCollegeDelivery =
    selectedPlan.date === specialProCollegeDeliveryDate;
  const pressureOverride = pressureByDate[selectedPlan.date] || "";
  const loadProfile = useMemo(
    () =>
      buildDayLoadProfile(
        operationalPlan,
        logisticsReceiptSummaries,
        pressureOverride
      ),
    [logisticsReceiptSummaries, operationalPlan, pressureOverride]
  );
  const productionTotals = useMemo(
    () => buildBakeryProductionTotals(receiptSummaries),
    [receiptSummaries]
  );
  const weddingCakeReferences = useMemo(
    () =>
      receiptSummaries.flatMap((receipt) => {
        if (isInternalReceiptSummary(receipt) || !isWeddingCakeReceipt(receipt)) {
          return [];
        }

        const reference = weddingCakeReferenceForReceipt(
          receipt,
          selectedPlan.date
        );

        return reference
          ? [{ receiptId: receipt.id, reference }]
          : [];
      }),
    [receiptSummaries, selectedPlan.date]
  );
  const stats = useMemo(
    () => buildStats(operationalPlan, productionTotals, showIceTotals),
    [operationalPlan, productionTotals, showIceTotals]
  );
  const automaticRouteRounds = useMemo(
    () =>
      buildRouteRounds(
        operationalPlan,
        logisticsReceiptSummaries,
        loadProfile,
        routeLearning
      ),
    [loadProfile, logisticsReceiptSummaries, operationalPlan, routeLearning]
  );
  const [manualRouteRounds, setManualRouteRounds] = useState<
    RouteRound[] | null
  >(null);
  const [excludedRouteStopSourceIds, setExcludedRouteStopSourceIds] = useState<
    string[]
  >([]);
  const [deletedRouteStopSnapshot, setDeletedRouteStopSnapshot] =
    useState<DeletedRouteStopSnapshot | null>(null);
  const [routesEdited, setRoutesEdited] = useState(false);
  const [routeHasUnsavedChanges, setRouteHasUnsavedChanges] = useState(false);
  const { routes: routeRounds, message: roadTimingMessage } = useRoadRouteTimes(
    manualRouteRounds || automaticRouteRounds,
    activeTab === "routes" && batchLoadState === "ready" && loadedBatchDate === selectedPlan.date
  );
  const acquisitionSuggestions = useMemo(
    () =>
      buildAcquisitionSuggestions(
        acquisitionCampaign,
        routeRounds,
        selectedPlan.date
      ),
    [acquisitionCampaign, routeRounds, selectedPlan.date]
  );
  const acquisitionDeliveredCount = acquisitionCampaign?.deliveries.length || 0;
  const acquisitionTotalCount = acquisitionCampaign?.stops.length || 0;
  const acquisitionRemainingCount = Math.max(
    0,
    acquisitionTotalCount - acquisitionDeliveredCount
  );
  const showAcquisitionCampaign = isAcquisitionCampaignDate(
    selectedPlan.date,
    acquisitionCampaign
  );
  const routeCanSave =
    routeHasUnsavedChanges || (routesEdited && routeDraft?.isFinal !== true);
  const marzipanPrintItems = useMemo(
    () => buildMarzipanPrintItems(receiptSummaries, webshopImages),
    [receiptSummaries, webshopImages]
  );
  const incompletePhotoImports = webshopImages.filter(hasIncompleteWebshopPhotos);
  const { historyByDate: photoPrintHistoryByDate, recordPrint, syncMessage: photoPrintSyncMessage, refresh: refreshPhotoPrintHistory, loading: photoPrintHistoryLoading } = usePhotoPrintHistory(selectedPlan.date, batchReloadCounter);
  const photoPrintHistory = photoPrintHistoryByDate[selectedPlan.date] || null;
  const printedPhotoKeys = useMemo(
    () => {
      const keys = new Set(photoPrintHistory?.printedKeys || []);
      marzipanPrintItems.forEach(item => {
        if (item.legacyPrintKey && keys.has(item.legacyPrintKey)) keys.add(item.printKey);
      });
      return keys;
    },
    [photoPrintHistory, marzipanPrintItems]
  );
  const newMarzipanPrintItems = useMemo(
    () =>
      marzipanPrintItems.filter((item) => !printedPhotoKeys.has(item.printKey)),
    [marzipanPrintItems, printedPhotoKeys]
  );
  const marzipanPhotoPrintGroups = useMemo(
    () => buildPhotoPrintGroups(marzipanPrintItems, printedPhotoKeys),
    [marzipanPrintItems, printedPhotoKeys]
  );
  const writtenTextPrintItems = useMemo(
    () => buildWrittenTextPrintItems(receiptSummaries),
    [receiptSummaries]
  );
  const arendNumberPrintOrders = useMemo(
    () => buildArendNumberPrintOrders(receiptSummaries),
    [receiptSummaries]
  );
  const arendNumberPrintCount = useMemo(
    () =>
      arendNumberPrintOrders.reduce(
        (sum, order) => sum + order.defaultSquareCount,
        0
      ),
    [arendNumberPrintOrders]
  );
  const feedback = feedbackByDate[selectedPlan.date] || "";
  const operationsDraft =
    operationsByDate[selectedPlan.date] || emptyOperationsDraft();
  const logisticsAdvice = useMemo(
    () => buildLogisticsAdvice(loadProfile, selectedPlan.date),
    [loadProfile, selectedPlan.date]
  );
  const learningSignals = useMemo(
    () =>
      learningSignalsFor(
        selectedPlan.date,
        feedback,
        pressureOverride,
        operationsDraftToPayload(operationsDraft)
      ),
    [feedback, operationsDraft, pressureOverride, selectedPlan.date]
  );
  const todayBatch = dateState.selectedDate === dateState.today
    ? activeImportedBatch
    : batchByDate[dateState.today];
  const tomorrowBatch = dateState.selectedDate === dateState.tomorrow
    ? activeImportedBatch
    : batchByDate[dateState.tomorrow];
  const todayBatchStatus =
    selectedPlan.date === dateState.today && fileSnapshot
      ? fileSnapshot.status
      : todayBatch?.status;
  const tomorrowBatchStatus =
    selectedPlan.date === dateState.tomorrow && fileSnapshot
      ? fileSnapshot.status
      : tomorrowBatch?.status;
  const tomorrowDefinitiveBatchMissing =
    isNextLogisticsDateCalendarTomorrow(dateState) &&
    minuteOfDay(dateState.hour, dateState.minute) >=
      DEFINITIVE_BATCH_START_MINUTE_OF_DAY &&
    tomorrowBatchStatus !== "definitief";
  const selectedBatch = activeImportedBatch || batchByDate[selectedPlan.date] || null;
  const selectedBatchStatus = fileSnapshot?.status || selectedBatch?.status;
  const definitiveBatchExpected =
    selectedPlan.date === dateState.today ||
    (selectedPlan.date === dateState.tomorrow &&
      isNextLogisticsDateCalendarTomorrow(dateState) &&
      minuteOfDay(dateState.hour, dateState.minute) >=
        DEFINITIVE_BATCH_START_MINUTE_OF_DAY);
  const batchWarning = batchWarningFor(batchLoadState, selectedBatchStatus, definitiveBatchExpected, importError);
  const showManualBatchUpload = definitiveBatchExpected && selectedBatchStatus !== "definitief";

  useEffect(() => {
    dateStateRef.current = dateState;
  }, [dateState]);

  useEffect(() => {
    const date = dateState.tomorrow;
    const controller = new AbortController();
    let cancelled = false;
    const promise = fetch(
      `/api/bakkerij-logistiek?date=${encodeURIComponent(date)}`,
      { cache: "no-store", signal: controller.signal }
    )
      .then(async (response) => {
        if (!response.ok) return null;
        const data = (await response.json()) as { batch?: LogisticsBatch | null };
        return data.batch || null;
      })
      .catch(() => null);

    void promise.then((batch) => {
      if (cancelled) return;
      setBatchByDate((current) => ({ ...current, [date]: batch }));
    });

    tomorrowPrefetchRef.current = { date, promise };
    return () => {
      cancelled = true;
      controller.abort();
      if (tomorrowPrefetchRef.current?.date === date) {
        tomorrowPrefetchRef.current = null;
      }
    };
  }, [batchReloadCounter, dateState.tomorrow]);

  useEffect(() => {
    function syncOpenAppDate() {
      const current = dateStateRef.current;
      const next = syncDateState(current);

      if (next === current) return;

      const selectedDateChanged = next.selectedDate !== current.selectedDate;
      const calendarChanged =
        next.today !== current.today || next.tomorrow !== current.tomorrow;
      const definitiveWindowStarted =
        minuteOfDay(current.hour, current.minute) <
          DEFINITIVE_BATCH_START_MINUTE_OF_DAY &&
        minuteOfDay(next.hour, next.minute) >= DEFINITIVE_BATCH_START_MINUTE_OF_DAY;

      dateStateRef.current = next;
      setDateState(next);

      if (selectedDateChanged) {
        setFileSnapshot(null);
        setDeletedRouteStopSnapshot(null);
      }

      const forecastWindowOpened =
        Boolean(tomorrowPrognoseGate(current)) && !tomorrowPrognoseGate(next);

      if (calendarChanged || definitiveWindowStarted || forecastWindowOpened) {
        setImportError("");
        setBatchReloadCounter((value) => value + 1);
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        syncOpenAppDate();
      }
    }

    syncOpenAppDate();

    const intervalId = window.setInterval(syncOpenAppDate, 60 * 1000);
    window.addEventListener("focus", syncOpenAppDate);
    window.addEventListener("pageshow", syncOpenAppDate);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", syncOpenAppDate);
      window.removeEventListener("pageshow", syncOpenAppDate);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    if (routeViewDateRef.current !== selectedPlan.date) {
      routeViewDateRef.current = selectedPlan.date;
      pendingRouteDateRef.current = "";
    }
    else if (routeHasUnsavedChanges) return;
    if (pendingRouteDateRef.current === selectedPlan.date) return;
    if (routeDraft?.date === selectedPlan.date) {
      setManualRouteRounds(
        reconcileRouteDraftRounds(routeDraft, automaticRouteRounds, loadProfile)
      );
      setExcludedRouteStopSourceIds(routeDraft.excludedSourceIds || []);
      setRoutesEdited(true);
      setRouteHasUnsavedChanges(false);
      return;
    }

    setManualRouteRounds(null);
    setExcludedRouteStopSourceIds([]);
    setRoutesEdited(false);
    setRouteHasUnsavedChanges(false);
  }, [automaticRouteRounds, loadProfile, routeDraft, selectedPlan.date, routeHasUnsavedChanges]);

  useEffect(() => {
    setAcquisitionMessage("");
  }, [selectedPlan.date]);

  useEffect(() => {
    let ignoreResult = false;

    async function loadBatch() {
      setBatchLoadState("loading");
      setImportError("");

      try {
        const response = await fetch(
          `/api/bakkerij-logistiek?date=${encodeURIComponent(dateState.selectedDate)}`,
          { cache: "no-store" }
        );
        const data = (await response.json()) as {
          batch?: LogisticsBatch | null;
          businessReceipts?: LogisticsReceipt[];
          businessValueExclusions?: BusinessValueExclusion[];
          businessWarnings?: string[];
          businessAvailable?: boolean;
          dayFeedback?: DayFeedbackSummary | null;
          recentDayFeedback?: DayFeedbackSummary[];
          webshopImages?: WebshopImageSummary[];
          receiptOverrides?: ReceiptOverrideSummary[];
          routeDraft?: RouteDraftSummary | null;
          routeLearning?: RouteLearningSummary | null;
          fixedCustomers?: FixedCustomerSummary[];
          preparationProducts?: PreparationProductSummary[];
          acquisitionCampaign?: AcquisitionCampaignSummary | null;
          message?: string;
        };

        if (ignoreResult) return;

        if (!response.ok) {
          setBatchLoadState("error");
          setWebshopImages([]);
          setReceiptOverrides([]);
          setRouteDraft(null);
          setRouteLearning(null);
          setFixedCustomers([]);
          setPreparationProducts([]);
          setImportError(data.message || "Bonnen ophalen is niet gelukt.");
          return;
        }

        setBusinessData(current => ({
          date: dateState.selectedDate,
          receipts: data.businessAvailable === true
            ? data.businessReceipts || []
            : current.date === dateState.selectedDate ? current.receipts : [],
          valueExclusions: data.businessAvailable === true
            ? data.businessValueExclusions || []
            : current.date === dateState.selectedDate ? current.valueExclusions : [],
          warnings: data.businessWarnings || [],
          available: data.businessAvailable === true,
        }));
        setImportedBatch(data.batch || null);
        setBatchByDate((current) => ({
          ...current,
          [dateState.selectedDate]: data.batch || null,
        }));
        setWebshopImages(data.webshopImages || []);
        setReceiptOverrides(data.receiptOverrides || []);
        setRouteDraft(data.routeDraft || null);
        setRouteLearning(data.routeLearning || null);
        setFixedCustomers(data.fixedCustomers || []);
        setPreparationProducts(data.preparationProducts || []);
        setAcquisitionCampaign(data.acquisitionCampaign || null);
        setRecentDayFeedback(data.recentDayFeedback || []);
        setFeedbackByDate((current) => ({
          ...current,
          [dateState.selectedDate]: data.dayFeedback?.text || "",
        }));
        setPressureByDate((current) => ({
          ...current,
          [dateState.selectedDate]: data.dayFeedback?.pressureOverride || "",
        }));
        setOperationsByDate((current) => ({
          ...current,
          [dateState.selectedDate]: operationsDraftFromFeedback(
            data.dayFeedback?.operations
          ),
        }));
        setLoadedBatchDate(dateState.selectedDate);
        setBatchLoadState("ready");
      } catch {
        if (!ignoreResult) {
          setBatchLoadState("error");
          setReceiptOverrides([]);
          setRouteDraft(null);
          setRouteLearning(null);
          setFixedCustomers([]);
        }
      }
    }

    loadBatch();

    return () => {
      ignoreResult = true;
    };
  }, [dateState.selectedDate, batchReloadCounter]);

  // The packing table polls the server. If its final import is newer than
  // the route, pick it up as well (including a later corrected day report).
  const refreshedImport = useRef("");
  useEffect(() => {
    const at = activeOlie?.finalImportedAt;
    if (!at || batchLoadState !== "ready" || isImporting || routeHasUnsavedChanges ||
        loadedBatchDate !== dateState.selectedDate || pendingRouteDateRef.current === loadedBatchDate) return;
    if (activeImportedBatch?.status === "definitief" && activeImportedBatch.importedAt >= at) return;
    const key = loadedBatchDate + ":" + at;
    if (refreshedImport.current === key) return;
    refreshedImport.current = key;
    setFileSnapshot(null);
    setBatchReloadCounter(n => n + 1);
  }, [activeOlie?.finalImportedAt, activeImportedBatch, batchLoadState, dateState.selectedDate, isImporting, loadedBatchDate, routeHasUnsavedChanges]);

  function selectDate(date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) return;

    if (date !== dateStateRef.current.selectedDate) setBatchLoadState("loading");
    setDateState((current) => ({ ...current, selectedDate: date }));
    setFileSnapshot(null);
    setImportError("");
    setOverrideMessage("");
    setPhotoLinkMessage("");
    setFeedbackMessage("");
    setRouteSaveMessage("");
    setRouteSaveState("idle");
    setRouteHasUnsavedChanges(false);
    setDeletedRouteStopSnapshot(null);
  }

  async function openTomorrow() {
    const date = dateStateRef.current.tomorrow;
    if (dateStateRef.current.selectedDate === date || isOpeningTomorrow) return;

    setIsOpeningTomorrow(true);
    try {
      const prefetch = tomorrowPrefetchRef.current;
      const prefetchedBatch = prefetch?.date === date
        ? await prefetch.promise
        : null;
      const batch = prefetchedBatch || await fetch(`/api/bakkerij-logistiek?date=${encodeURIComponent(date)}`, {
            cache: "no-store",
          })
            .then(async (response) => {
              if (!response.ok) return null;
              const data = (await response.json()) as { batch?: LogisticsBatch | null };
              return data.batch || null;
            })
            .catch(() => null);

      setImportedBatch(batch);
      setBatchByDate((current) => ({ ...current, [date]: batch }));
      selectDate(date);
    } finally {
      setIsOpeningTomorrow(false);
    }
  }

  function refreshBatch() {
    setBatchLoadState("loading");
    setFileSnapshot(null);
    setImportError("");
    setDeletedRouteStopSnapshot(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    setBatchReloadCounter((current) => current + 1);
  }

  function openMarzipanPrintMenu() {
    setMarzipanPrintChoiceOpen(true);
    void refreshPhotoPrintHistory();
  }

  function printMarzipanPhotos(items: MarzipanPrintItem[], mode: PhotoPrintMode) {
    const printDate = selectedPlan.date;
    const jobId = crypto.randomUUID();
    openMarzipanPhotoSheet(selectedPlan, items, () => recordPrint(printDate, items.map(item => item.printKey), mode, jobId));
  }

  function printArendNumbers() {
    setMarzipanPrintChoiceOpen(false);
    openArendNumberSheet(selectedPlan, arendNumberPrintOrders);
  }

  function printSelectedMarzipanPhotos(selection: PhotoPrintSelection[], mode: PhotoPrintMode) {
    const items = selectPhotoPrintItems(marzipanPrintItems, printedPhotoKeys, selection, mode);
    printMarzipanPhotos(items, mode);
  }

  async function saveRouteDraft(
    routeRoundsToSave: RouteRound[], learn = true,
    excludedSourceIds = excludedRouteStopSourceIds
  ) {
    const date = selectedPlan.date;
    if (pendingOliebollen) {
      setRouteSaveState("error");
      setRouteSaveMessage("Haal eerst de oliebollenleveringen op zodat alle stops op de route staan.");
      return false;
    }
    if (batchLoadState !== "ready" || !activeBusinessData?.available) {
      setRouteSaveState("error");
      setRouteSaveMessage("Haal eerst de bonnen en B2B-bezorgingen opnieuw op voordat je de route opslaat. Zo blijven alle bezorgingen behouden.");
      return false;
    }
    pendingRouteDateRef.current = date;
    setRouteSaveState("saving");
    setRouteSaveMessage(learn ? "route opslaan en routegeheugen bijwerken..." : "routeconcept opslaan...");
    const payload = JSON.stringify({ date, routes: serializeRouteRounds(routeRoundsForPersistence(routeRoundsToSave)),
      baselineRoutes: learn ? serializeRouteRounds(automaticRouteRounds) : undefined, load: learn ? loadProfile : undefined, excludedSourceIds, learn });
    const job = routeSaveQueueRef.current!.enqueue(async () => {
      const response = await fetch("/api/bakkerij-logistiek/route-draft", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: payload,
      });
      const data = await response.json() as { ok?: boolean; routeDraft?: RouteDraftSummary | null; routeLearning?: RouteLearningSummary | null; message?: string };
      if (!response.ok || !data.ok || !data.routeDraft) throw new Error(data.message || "Route opslaan is niet gelukt.");
      return data;
    }, !learn);
    try {
      const data = await job.promise;
      if (!data || !job.isLatest()) return false;
      if (pendingRouteDateRef.current === date) pendingRouteDateRef.current = "";
      if (dateStateRef.current.selectedDate !== date) return false;
      setRouteDraft(data.routeDraft!);
      if (data.routeLearning !== undefined) setRouteLearning(data.routeLearning);
      setRouteHasUnsavedChanges(false);
      setRouteSaveState("saved");
      setRouteSaveMessage(learn ? `route opgeslagen om ${getUploadTime()}` : `routeconcept bewaard om ${getUploadTime()}`);
      return true;
    } catch (error) {
      if (!job.isLatest() || dateStateRef.current.selectedDate !== date) return false;
      // Retain the visible edits and offer another save, rather than reverting them.
      setRouteHasUnsavedChanges(true);
      setRouteSaveState("error");
      setRouteSaveMessage(error instanceof Error ? error.message : "Route opslaan is niet gelukt.");
      return false;
    }
  }

  function moveRouteStop(move: RouteStopMove) {
    const currentRoutes = routeRounds;
    const movedRoutes = moveRouteStopInRounds(currentRoutes, move, loadProfile);
    if (movedRoutes === currentRoutes) return;

    const nextRoutes = compactEmptyRouteRounds(movedRoutes);

    setManualRouteRounds(nextRoutes);
    setDeletedRouteStopSnapshot(null);
    setRoutesEdited(true);
    setRouteHasUnsavedChanges(true);
    setRouteSaveState("idle");
    setRouteSaveMessage("concept gewijzigd · nog niet definitief opgeslagen");
    void saveRouteDraft(nextRoutes, false);
  }

  function updatePlannedBusDeparture(bus: PlannedBusId, value: string) {
    const currentRoutes = routeRounds;
    const departure = value || (bus === "D" ? "05:30" : bus === "C" ? "08:00" : formatClockMinute(defaultRouteDepartureMinute));
    const departureLabel = `vertrek ${departure}`;
    let firstRouteUpdated = false;
    const nextRoutes = currentRoutes.map((route) => {
      if (
        firstRouteUpdated ||
        plannedBusId(route.vehicle) !== bus
      ) {
        return route;
      }

      firstRouteUpdated = true;
      return { ...route, departure: departureLabel };
    });
    if (!firstRouteUpdated) return;

    setManualRouteRounds(nextRoutes);
    setRoutesEdited(true);
    setRouteHasUnsavedChanges(true);
    setRouteSaveState("idle");
    setRouteSaveMessage(
      `vertrektijd ${newYearVehicleName(selectedPlan.date, "Bus " + bus)} ingesteld op ${departure}`
    );
    void saveRouteDraft(nextRoutes, false);
  }

  function addRouteRound(afterRouteId: string) {
    const currentRoutes = routeRounds;
    const nextRoutes = addRouteRoundAfter(currentRoutes, afterRouteId, loadProfile);
    if (nextRoutes === currentRoutes) return;

    setManualRouteRounds(nextRoutes);
    setDeletedRouteStopSnapshot(null);
    setRoutesEdited(true);
    setRouteHasUnsavedChanges(true);
    setRouteSaveState("idle");
    setRouteSaveMessage("ronde toegevoegd · nog niet definitief opgeslagen");
    void saveRouteDraft(nextRoutes, false);
  }

  function addManualRouteStop(routeId: string, label: string, detail: string, smart?:SmartStopInsertion) {
    const cleanLabel = label.replace(/\s+/g, " ").trim();
    const cleanDetail = detail.replace(/\s+/g, " ").trim();
    if (!cleanLabel) return;

    const stopId = `manual-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;
    const manualStop: RouteStop = {
      id: stopId,
      sourceId: `manual:${stopId}`,
      learningKey: `manual:${cleanLabel}:${cleanDetail}`.slice(0, 220),
      learningLabel: cleanLabel,
      learningTarget: cleanDetail,
      learningKind: "check",
      label: cleanLabel,
      location:smart?.location,
      serviceMinutes:smart?.serviceMinutes,
      detail: cleanDetail || "Handmatige stop",
      badges: cleanLabel.startsWith("Brievenbuspakketje · ") ? ["handmatig", "acquisitie", "sinterklaasfolder"] : ["handmatig"],
    };
    return insertManualStop(routeId, manualStop, smart);
  }

  function insertManualStop(routeId: string, manualStop: RouteStop, smart?: SmartStopInsertion) {
    const currentRoutes = routeRounds;
    const target = currentRoutes.find(route => route.id === routeId);
    if (!target) return false;
    if (smart && smart.snapshot !== routeFingerprint(target.stops)) {
      setRouteSaveMessage("Route gewijzigd. Bereken de nieuwe stop opnieuw.");
      return false;
    }
    const stopId = manualStop.id;
    const nextRoutes = currentRoutes.map((route) =>
      route.id === routeId
        ? refreshRouteRoundAfterManualMove(
            {
              ...route,
              road: smart?.road ? renameRoadPoint(smart.road, NEW_STOP_ID, stopId) : route.road,
              stops: smart?[...route.stops.slice(0,smart.index),manualStop,...route.stops.slice(smart.index)].map(stop=>({...stop,location:stop.id===stopId?smart.location:smart.road?.locations[stop.id]||stop.location})):[...route.stops,manualStop],
            },
            loadProfile
          )
        : route
    );

    setManualRouteRounds(nextRoutes);
    setDeletedRouteStopSnapshot(null);
    setRoutesEdited(true);
    setRouteHasUnsavedChanges(true);
    setRouteSaveState("idle");
    setRouteSaveMessage(
      "handmatige stop toegevoegd · nog niet definitief opgeslagen"
    );
    void saveRouteDraft(nextRoutes, false);
    return true;
  }

  async function addAcquisitionSuggestion(
    suggestion: AcquisitionSuggestion
  ) {
    if (acquisitionUpdatingStopId) return;

    const currentRoutes = routeRounds;
    const sourceId = `acquisition:${suggestion.stop.id}`;
    if (
      currentRoutes.some((route) =>
        route.stops.some((stop) => routeStopSourceKey(stop) === sourceId)
      )
    ) {
      return;
    }

    const acquisitionStop: RouteStop = {
      id: `acquisition-${suggestion.stop.id}`,
      sourceId,
      learningKey: sourceId,
      learningLabel: suggestion.stop.company,
      learningTarget: `${suggestion.stop.street}, ${suggestion.stop.postalCode} ${suggestion.stop.city}`,
      learningKind: "check",
      label: `Brievenbuspakketje · ${suggestion.stop.company}`,
      detail: `SINTERKLAASFOLDER · ${suggestion.stop.street}, ${suggestion.stop.postalCode} ${suggestion.stop.city} · t.a.v. ${suggestion.stop.attention}`,
      badges: ["acquisitie", "sinterklaasfolder"],
    };
    const nextRoutes = currentRoutes.map((route) => {
      if (route.id !== suggestion.routeId) return route;

      const stops = [...route.stops];
      const nearbyIndex = stops.findIndex(
        (stop) => stop.id === suggestion.afterStopId
      );
      stops.splice(nearbyIndex >= 0 ? nearbyIndex + 1 : stops.length, 0, acquisitionStop);

      return refreshRouteRoundAfterManualMove({ ...route, stops }, loadProfile);
    });

    setAcquisitionUpdatingStopId(suggestion.stop.id);
    setAcquisitionMessage(`${suggestion.stop.company} wordt aan de route toegevoegd...`);
    setManualRouteRounds(nextRoutes);
    setDeletedRouteStopSnapshot(null);
    setRoutesEdited(true);
    setRouteHasUnsavedChanges(true);
    setRouteSaveState("idle");

    try {
      const routeSaved = await saveRouteDraft(nextRoutes, false);
      if (!routeSaved) {
        throw new Error("De route kon niet worden bewaard.");
      }

      const response = await fetch(
        "/api/bakkerij-logistiek/acquisition-campaign",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "deliver",
            stopId: suggestion.stop.id,
            date: selectedPlan.date,
            routeId: suggestion.routeId,
            routeTitle: suggestion.routeTitle,
            vehicle: suggestion.vehicle,
          }),
        }
      );
      const data = (await response.json()) as {
        ok?: boolean;
        campaign?: AcquisitionCampaignSummary;
        message?: string;
      };
      if (!response.ok || !data.ok || !data.campaign) {
        throw new Error(
          data.message || "De campagnevoortgang kon niet worden bijgewerkt."
        );
      }

      setAcquisitionCampaign(data.campaign);
      setAcquisitionMessage(
        `${suggestion.stop.company} staat opvallend in ${suggestion.routeTitle}.`
      );
    } catch (error) {
      setAcquisitionMessage(
        error instanceof Error
          ? error.message
          : "Het acquisitieadres toevoegen is niet gelukt."
      );
    } finally {
      setAcquisitionUpdatingStopId("");
    }
  }

  async function removeAcquisitionRouteStop(
    routeId: string,
    stopId: string,
    acquisitionStopId: string
  ) {
    if (acquisitionUpdatingStopId) return;

    const currentRoutes = routeRounds;
    const stop = currentRoutes
      .find((route) => route.id === routeId)
      ?.stops.find((item) => item.id === stopId);
    if (!stop) return;

    const nextRoutes = compactEmptyRouteRounds(
      currentRoutes.map((route) =>
        route.id === routeId
          ? refreshRouteRoundAfterManualMove(
              {
                ...route,
                stops: route.stops.filter((item) => item.id !== stopId),
              },
              loadProfile
            )
          : route
      )
    );

    setAcquisitionUpdatingStopId(acquisitionStopId);
    setAcquisitionMessage(`${stop.label} wordt uit de route gehaald...`);
    setManualRouteRounds(nextRoutes);
    setDeletedRouteStopSnapshot(null);
    setRoutesEdited(true);
    setRouteHasUnsavedChanges(true);
    setRouteSaveState("idle");

    try {
      const routeSaved = await saveRouteDraft(nextRoutes, false);
      if (!routeSaved) {
        throw new Error("De aangepaste route kon niet worden bewaard.");
      }

      const response = await fetch(
        "/api/bakkerij-logistiek/acquisition-campaign",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "undo", stopId: acquisitionStopId }),
        }
      );
      const data = (await response.json()) as {
        ok?: boolean;
        campaign?: AcquisitionCampaignSummary;
        message?: string;
      };
      if (!response.ok || !data.ok || !data.campaign) {
        throw new Error(
          data.message || "De campagnevoortgang kon niet worden teruggedraaid."
        );
      }

      setAcquisitionCampaign(data.campaign);
      setAcquisitionMessage(`${stop.label} staat weer bij de suggesties.`);
    } catch (error) {
      setAcquisitionMessage(
        error instanceof Error
          ? error.message
          : "Het acquisitieadres verwijderen is niet gelukt."
      );
    } finally {
      setAcquisitionUpdatingStopId("");
    }
  }

  function removeRouteStopOnly(routeId: string, stopId: string) {
    const currentRoutes = routeRounds;
    const sourceRoute = currentRoutes.find((route) => route.id === routeId);
    const stop = sourceRoute?.stops.find((item) => item.id === stopId);
    if (!sourceRoute || !stop) return;

    const sourceKey = routeStopSourceKey(stop);
    const nextExcludedSourceIds =
      sourceKey.startsWith("manual:") || sourceKey.startsWith("acquisition:")
      ? excludedRouteStopSourceIds
      : Array.from(new Set([...excludedRouteStopSourceIds, sourceKey]));
    const nextRoutes = compactEmptyRouteRounds(
      currentRoutes.map((route) =>
        route.id === routeId
          ? refreshRouteRoundAfterManualMove(
              {
                ...route,
                stops: route.stops.filter((item) => item.id !== stopId),
              },
              loadProfile
            )
          : route
      )
    );

    setManualRouteRounds(nextRoutes);
    setExcludedRouteStopSourceIds(nextExcludedSourceIds);
    setDeletedRouteStopSnapshot({
      stopLabel: stop.label,
      routeRounds: cloneRouteRounds(currentRoutes),
      excludedSourceIds: [...excludedRouteStopSourceIds],
    });
    setRoutesEdited(true);
    setRouteHasUnsavedChanges(true);
    setRouteSaveState("idle");
    setRouteSaveMessage("stop verwijderd · nog niet definitief opgeslagen");
    setRouteStopDeleteChoice(null);
    setRouteStopDeleteError("");
    void saveRouteDraft(nextRoutes, false, nextExcludedSourceIds);
  }

  function deleteRouteStop(routeId: string, stopId: string) {
    const currentRoutes = routeRounds;
    const sourceRoute = currentRoutes.find((route) => route.id === routeId);
    const stop = sourceRoute?.stops.find((item) => item.id === stopId);
    if (!sourceRoute || !stop) return;

    const sourceKey = routeStopSourceKey(stop);
    if (sourceKey.startsWith("acquisition:")) {
      const confirmed = window.confirm(
        `Wil je "${stop.label}" uit de route halen en weer beschikbaar maken als suggestie?`
      );
      if (confirmed) {
        void removeAcquisitionRouteStop(
          routeId,
          stopId,
          sourceKey.slice("acquisition:".length)
        );
      }
      return;
    }

    const receiptId = receiptIdForRouteStop(stop);
    const canDeleteReceipt = receiptSummaries.some(
      (receipt) => receipt.id === receiptId
    );

    if (!receiptId || !canDeleteReceipt) {
      const confirmed = window.confirm(
        `Weet je zeker dat je "${stop.label}" alleen uit ${sourceRoute.title} wil verwijderen?`
      );
      if (confirmed) removeRouteStopOnly(routeId, stopId);
      return;
    }

    setRouteStopDeleteError("");
    setRouteStopDeleteChoice({
      receiptId,
      routeId,
      routeTitle: sourceRoute.title,
      stopId,
      stopLabel: stop.label,
    });
  }

  async function deleteReceiptFromDayStart(receiptId: string) {
    const receipt = receiptSummaries.find(
      (item) => item.id === receiptId
    );
    if (!receipt || isDeletingReceipt) return;

    const existingOverride = receiptOverrides.find(
      (override) =>
        override.id === receiptOverrideId(selectedPlan.date, receipt)
    );
    const currentRoutes = routeRounds;
    const nextRoutes = compactEmptyRouteRounds(
      currentRoutes.map((route) =>
        refreshRouteRoundAfterManualMove(
          {
            ...route,
            stops: route.stops.filter(
              (stop) => !routeStopBelongsToReceipt(stop, receipt.id)
            ),
          },
          loadProfile
        )
      )
    );

    setIsDeletingReceipt(true);
    setRouteStopDeleteError("");

    try {
      const response = await fetch("/api/bakkerij-logistiek/receipt-overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedPlan.date,
          receiptId: receipt.id,
          receiptNumber: receipt.receiptNumber,
          ...draftForReceiptOverride(existingOverride),
          removed: true,
        }),
      });
      const data = (await response.json()) as {
        override?: ReceiptOverrideSummary;
        message?: string;
      };

      if (!response.ok || !data.override?.removed) {
        throw new Error(data.message || "De volledige bon verwijderen is niet gelukt.");
      }

      setReceiptOverrides((current) => [
        data.override!,
        ...current.filter((item) => item.id !== data.override!.id),
      ]);
      setManualRouteRounds(nextRoutes);
      setDeletedRouteStopSnapshot(null);
      setRoutesEdited(true);
      setRouteHasUnsavedChanges(true);
      setRouteSaveState("idle");
      setRouteSaveMessage(
        `${receipt.customer} volledig uit de dagstart verwijderd`
      );
      setRouteStopDeleteChoice(null);
      setReceiptDeleteRequest(null);
      void saveRouteDraft(nextRoutes, false);
    } catch (error) {
      setRouteStopDeleteError(
        error instanceof Error
          ? error.message
          : "De volledige bon verwijderen is niet gelukt."
      );
    } finally {
      setIsDeletingReceipt(false);
    }
  }

  function deleteRouteRound(routeId: string) {
    const currentRoutes = routeRounds;
    const route = currentRoutes.find((item) => item.id === routeId);
    if (!route || isStandardRouteRound(route)) return;

    const nextRoutes = deleteRouteRoundFromRounds(
      currentRoutes,
      routeId,
      loadProfile
    );
    if (nextRoutes === currentRoutes) return;

    setManualRouteRounds(nextRoutes);
    setDeletedRouteStopSnapshot(null);
    setRoutesEdited(true);
    setRouteHasUnsavedChanges(true);
    setRouteSaveState("idle");
    setRouteSaveMessage(
      route.stops.length
        ? `${route.title} verwijderd · stops naar ronde 1 gezet`
        : `${route.title} verwijderd`
    );
    void saveRouteDraft(nextRoutes, false);
  }

  function undoRouteStopDelete() {
    if (!deletedRouteStopSnapshot) return;

    const restoredRoutes = cloneRouteRounds(deletedRouteStopSnapshot.routeRounds);
    const restoredExcludedSourceIds = [
      ...deletedRouteStopSnapshot.excludedSourceIds,
    ];

    setManualRouteRounds(restoredRoutes);
    setExcludedRouteStopSourceIds(restoredExcludedSourceIds);
    setDeletedRouteStopSnapshot(null);
    setRoutesEdited(true);
    setRouteHasUnsavedChanges(true);
    setRouteSaveState("idle");
    setRouteSaveMessage(
      `${deletedRouteStopSnapshot.stopLabel} teruggezet · nog niet definitief opgeslagen`
    );
    void saveRouteDraft(restoredRoutes, false, restoredExcludedSourceIds);
  }

  function saveCurrentRouteDraft() {
    void saveRouteDraft(routeRounds, true);
  }

  async function resetRouteDraft() {
    const confirmed = window.confirm(
      "Weet je zeker dat je de route opnieuw wilt berekenen? Je handmatige route-indeling wordt vervangen door de automatische indeling."
    );
    if (!confirmed) return;

    routeSaveQueueRef.current!.invalidate();
    pendingRouteDateRef.current = "";
    await routeSaveQueueRef.current!.settled();
    const currentRoutes = routeRounds;
    const acquisitionPlacements = currentRoutes.flatMap((route) =>
      route.stops
        .filter((stop) =>
          routeStopSourceKey(stop).startsWith("acquisition:")
        )
        .map((stop) => ({ routeId: route.id, vehicle: route.vehicle, stop }))
    );
    setManualRouteRounds(null);
    setExcludedRouteStopSourceIds([]);
    setDeletedRouteStopSnapshot(null);
    setRoutesEdited(false);
    setRouteHasUnsavedChanges(false);
    setRouteDraft(null);
    setRouteSaveState("saving");
    setRouteSaveMessage("route opnieuw berekenen...");

    try {
      const response = await fetch("/api/bakkerij-logistiek/route-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedPlan.date,
          reset: true,
        }),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        routeLearning?: RouteLearningSummary | null;
        message?: string;
      };

      if (!response.ok || !data.ok) {
        throw new Error(data.message || "Route opnieuw berekenen is niet gelukt.");
      }

      setRouteLearning(data.routeLearning || null);
      if (acquisitionPlacements.length > 0) {
        const recalculatedRoutes = cloneRouteRounds(automaticRouteRounds);
        acquisitionPlacements.forEach((placement) => {
          const targetRoute =
            recalculatedRoutes.find((route) => route.id === placement.routeId) ||
            recalculatedRoutes.find(
              (route) => route.vehicle === placement.vehicle
            );
          if (
            !targetRoute ||
            targetRoute.stops.some(
              (stop) =>
                routeStopSourceKey(stop) ===
                routeStopSourceKey(placement.stop)
            )
          ) {
            return;
          }
          targetRoute.stops.push(placement.stop);
          Object.assign(
            targetRoute,
            refreshRouteRoundAfterManualMove(targetRoute, loadProfile)
          );
        });

        setManualRouteRounds(recalculatedRoutes);
        setRoutesEdited(true);
        setRouteHasUnsavedChanges(true);
        const saved = await saveRouteDraft(recalculatedRoutes, false, []);
        if (saved) {
          setRouteSaveMessage(
            "route opnieuw berekend · Sinterklaasfolder-stops behouden"
          );
        }
        return;
      }
      setRouteSaveState("idle");
      setRouteSaveMessage("automatische route actief · leerdata bewaard");
    } catch (error) {
      setRouteSaveState("error");
      setRouteSaveMessage(
        error instanceof Error
          ? error.message
          : "Route opnieuw berekenen is niet gelukt."
      );
    }
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;

    setIsImporting(true);
    setImportError("");

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("file", file));
      formData.set("source", "manual");
      formData.set("status", defaultManualUploadStatus(dateState, activeImportedBatch));

      const response = await fetch("/api/bakkerij-logistiek/import", {
        method: "POST",
        body: formData,
      });
      const data = (await response.json()) as {
        batch?: LogisticsBatch;
        message?: string;
      };

      if (!response.ok || !data.batch) {
        throw new Error(data.message || "Batch inlezen is niet gelukt.");
      }

      setImportedBatch(data.batch);
      // Fetch the matching route draft/customer metadata after a manual import;
      // keep printing disabled until this fresh read has completed.
      setBatchLoadState("loading");
      setBatchReloadCounter((current) => current + 1);
      setBatchByDate((current) => ({
        ...current,
        [data.batch!.date]: data.batch!,
      }));
      setRouteDraft(null);
      setRouteHasUnsavedChanges(false);
      setDateState((current) => ({ ...current, selectedDate: data.batch!.date }));
      setFileSnapshot({
        name: files.length === 1 ? files[0].name : `${files.length} PDF-delen`,
        size: files.reduce((total, file) => total + file.size, 0),
        status: data.batch.status,
      });
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : "Batch inlezen is niet gelukt."
      );
    } finally {
      setIsImporting(false);
    }
  }

  async function saveReceiptOverride(
    receipt: ReceiptSummary,
    draft: ReceiptOverrideDraft
  ) {
    setOverrideMessage("bonaanpassing opslaan...");

    try {
      const response = await fetch("/api/bakkerij-logistiek/receipt-overrides", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedPlan.date,
          receiptId: receipt.id,
          receiptNumber: receipt.receiptNumber,
          ...draft,
        }),
      });
      const data = (await response.json()) as {
        deleted?: boolean;
        message?: string;
        override?: ReceiptOverrideSummary;
      };

      if (!response.ok || !data.override) {
        throw new Error(data.message || "Bonaanpassing opslaan is niet gelukt.");
      }

      setReceiptOverrides((current) => {
        const withoutCurrent = current.filter(
          (item) => item.id !== data.override!.id
        );

        return data.deleted
          ? withoutCurrent
          : [data.override!, ...withoutCurrent];
      });
      setOverrideMessage(
        data.deleted ? "Bonaanpassing gewist." : "Bonaanpassing opgeslagen."
      );
    } catch (error) {
      setOverrideMessage(
        error instanceof Error
          ? error.message
          : "Bonaanpassing opslaan is niet gelukt."
      );
    }
  }

  async function uploadManualWebshopImageForReceipt(
    receipt: ReceiptSummary,
    file: File
  ) {
    setPhotoLinkMessage("foto voorbereiden...");

    try {
      const uploadFile = await prepareManualPhotoUploadFile(file);
      const formData = new FormData();
      formData.set("file", uploadFile);
      formData.set("date", selectedPlan.date);
      formData.set("receiptId", receipt.id);
      formData.set("receiptNumber", receipt.receiptNumber);
      formData.set("receiptCustomer", receipt.customer);
      formData.set("productSummary", photoProductSummaryForReceipt(receipt));

      setPhotoLinkMessage("foto uploaden...");
      const response = await fetch(
        "/api/bakkerij-logistiek/webshop-images/manual",
        {
          method: "POST",
          body: formData,
        }
      );
      const data = (await response.json()) as {
        image?: WebshopImageSummary;
        message?: string;
      };

      if (!response.ok || !data.image) {
        throw new Error(data.message || "Foto uploaden is niet gelukt.");
      }

      setWebshopImages((current) => [
        data.image!,
        ...current.filter((item) => item.id !== data.image!.id),
      ]);
      setPhotoLinkMessage(`Foto gekoppeld aan ${receipt.customer}.`);
    } catch (error) {
      setPhotoLinkMessage(
        error instanceof Error ? error.message : "Foto uploaden is niet gelukt."
      );
    }
  }

  async function uploadAdvanceWebshopImage() {
    if (!advancePhotoDate || !advancePhotoCustomer.trim() || !advancePhotoFile) {
      setPhotoLinkMessage("Vul leverdatum en klantnaam in en kies een afbeelding.");
      return;
    }

    setIsUploadingAdvancePhoto(true);
    setPhotoLinkMessage("Afbeelding vooruit opslaan...");
    try {
      const uploadFile = await prepareManualPhotoUploadFile(advancePhotoFile);
      const formData = new FormData();
      formData.set("file", uploadFile);
      formData.set("date", advancePhotoDate);
      formData.set("receiptCustomer", advancePhotoCustomer.trim());
      formData.set("productSummary", "Vooruit ontvangen klantlogo of klantfoto");

      const response = await fetch(
        "/api/bakkerij-logistiek/webshop-images/manual",
        { method: "POST", body: formData }
      );
      const data = (await response.json()) as {
        image?: WebshopImageSummary;
        message?: string;
      };
      if (!response.ok || !data.image) {
        throw new Error(data.message || "Afbeelding opslaan is niet gelukt.");
      }

      if (advancePhotoDate === selectedPlan.date) {
        setWebshopImages((current) => [
          data.image!,
          ...current.filter((item) => item.id !== data.image!.id),
        ]);
      }
      setPhotoLinkMessage(
        `Afbeelding bewaard voor ${advancePhotoCustomer.trim()} op ${formatReceiptDateLabel(advancePhotoDate)}.`
      );
      setAdvancePhotoOpen(false);
      setAdvancePhotoCustomer("");
      setAdvancePhotoFile(null);
    } catch (error) {
      setPhotoLinkMessage(
        error instanceof Error ? error.message : "Afbeelding opslaan is niet gelukt."
      );
    } finally {
      setIsUploadingAdvancePhoto(false);
    }
  }

  async function linkWebshopImageToReceipt(
    image: WebshopImageSummary,
    receipt: ReceiptSummary
  ) {
    setPhotoLinkMessage("foto koppelen...");

    try {
      const response = await fetch("/api/bakkerij-logistiek/webshop-images/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageId: image.id,
          receiptId: receipt.id,
          receiptNumber: receipt.receiptNumber,
          receiptCustomer: receipt.customer,
        }),
      });
      const data = (await response.json()) as {
        image?: WebshopImageSummary;
        message?: string;
      };

      if (!response.ok || !data.image) {
        throw new Error(data.message || "Foto koppelen is niet gelukt.");
      }

      setWebshopImages((current) =>
        current.map((item) => (item.id === data.image!.id ? data.image! : item))
      );
      setPhotoLinkMessage(`Foto gekoppeld aan ${receipt.customer}.`);
    } catch (error) {
      setPhotoLinkMessage(
        error instanceof Error ? error.message : "Foto koppelen is niet gelukt."
      );
    }
  }

  async function unlinkWebshopImageFromReceipt(image: WebshopImageSummary) {
    setPhotoLinkMessage("foto loskoppelen...");

    try {
      const response = await fetch("/api/bakkerij-logistiek/webshop-images/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "unlink",
          imageId: image.id,
        }),
      });
      const data = (await response.json()) as {
        image?: WebshopImageSummary;
        message?: string;
      };

      if (!response.ok || !data.image) {
        throw new Error(data.message || "Foto loskoppelen is niet gelukt.");
      }

      setWebshopImages((current) =>
        current.map((item) => (item.id === data.image!.id ? data.image! : item))
      );
      setPhotoLinkMessage("Foto is losgekoppeld.");
    } catch (error) {
      setPhotoLinkMessage(
        error instanceof Error
          ? error.message
          : "Foto loskoppelen is niet gelukt."
      );
    }
  }

  async function deleteWebshopImage(image: WebshopImageSummary) {
    setPhotoLinkMessage("foto verwijderen...");

    try {
      const response = await fetch("/api/bakkerij-logistiek/webshop-images/link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete",
          imageId: image.id,
        }),
      });
      const data = (await response.json()) as {
        deleted?: boolean;
        imageId?: string;
        message?: string;
      };

      if (!response.ok || !data.deleted) {
        throw new Error(data.message || "Foto verwijderen is niet gelukt.");
      }

      setWebshopImages((current) =>
        current.filter((item) => item.id !== (data.imageId || image.id))
      );
      setPhotoLinkMessage("Foto verwijderd.");
    } catch (error) {
      setPhotoLinkMessage(
        error instanceof Error
          ? error.message
          : "Foto verwijderen is niet gelukt."
      );
    }
  }

  function updateFeedback(value: string) {
    setFeedbackByDate((current) => ({
      ...current,
      [selectedPlan.date]: value,
    }));
  }

  function updatePressureOverride(value: LogisticsLoadPressure | "") {
    setPressureByDate((current) => ({
      ...current,
      [selectedPlan.date]: value,
    }));
  }

  function updateOperationsDraft(updater: (draft: OperationsDraft) => OperationsDraft) {
    setOperationsByDate((current) => ({
      ...current,
      [selectedPlan.date]: updater(
        current[selectedPlan.date] || emptyOperationsDraft()
      ),
    }));
  }

  function updateBusDeparture(bus: BusId, value: string) {
    updateOperationsDraft((draft) => ({
      ...draft,
      busDepartures: {
        ...draft.busDepartures,
        [bus]: value,
      },
    }));
  }

  function updateTeamTime(field: "teamStartTime" | "teamEndTime", value: string) {
    updateOperationsDraft((draft) => ({
      ...draft,
      [field]: value,
    }));
  }

  function updateTeamMemberName(memberId: string, value: string) {
    updateOperationsDraft((draft) => ({
      ...draft,
      teamMembers: draft.teamMembers.map((member) =>
        member.id === memberId ? { ...member, name: value } : member
      ),
    }));
  }

  function addTeamMember() {
    updateOperationsDraft((draft) => ({
      ...draft,
      teamMembers: [
        ...draft.teamMembers,
        {
          id: `persoon-${Date.now()}`,
          name: "",
        },
      ],
    }));
  }

  function removeTeamMember(memberId: string) {
    updateOperationsDraft((draft) => {
      const nextMembers = draft.teamMembers.filter(
        (member) => member.id !== memberId
      );

      return {
        ...draft,
        teamMembers: nextMembers.length
          ? nextMembers
          : emptyOperationsDraft().teamMembers,
      };
    });
  }

  async function saveFeedback() {
    setIsSavingFeedback(true);
    setFeedbackMessage("feedback opslaan...");

    try {
      const response = await fetch("/api/bakkerij-logistiek/day-feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedPlan.date,
          text: feedback,
          pressureOverride,
          operations: operationsDraftToPayload(operationsDraft),
        }),
      });
      const data = (await response.json()) as {
        feedback?: DayFeedbackSummary;
        message?: string;
      };

      if (!response.ok || !data.feedback) {
        throw new Error(data.message || "Feedback opslaan is niet gelukt.");
      }

      setFeedbackByDate((current) => ({
        ...current,
        [data.feedback!.date]: data.feedback!.text,
      }));
      setPressureByDate((current) => ({
        ...current,
        [data.feedback!.date]: data.feedback!.pressureOverride || "",
      }));
      setOperationsByDate((current) => ({
        ...current,
        [data.feedback!.date]: operationsDraftFromFeedback(
          data.feedback!.operations
        ),
      }));
      setRecentDayFeedback((current) => [
        data.feedback!,
        ...current.filter((item) => item.date !== data.feedback!.date),
      ]);
      setFeedbackMessage("Feedback opgeslagen en verwerkt.");
    } catch (error) {
      setFeedbackMessage(
        error instanceof Error ? error.message : "Feedback opslaan is niet gelukt."
      );
    } finally {
      setIsSavingFeedback(false);
    }
  }

  async function savePreparationProducts(
    category: PreparationCategory,
    products: PreparationProductSummary[]
  ) {
    const categoryLabel = category === "bakkerij" ? "Bakkerijlijst" : "Logistieklijst";
    const allProducts = [
      ...preparationProducts.filter((product) => product.category !== category),
      ...products,
    ];
    setIsSavingPreparationProducts(true);
    setPreparationProductMessage(`${categoryLabel.toLowerCase()} opslaan...`);

    try {
      const response = await fetch(
        "/api/bakkerij-logistiek/preparation-products",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ products: allProducts }),
        }
      );
      const data = (await response.json()) as {
        ok?: boolean;
        products?: PreparationProductSummary[];
        message?: string;
      };

      if (!response.ok || !data.ok || !data.products) {
        throw new Error(
          data.message || `${categoryLabel} opslaan is niet gelukt.`
        );
      }

      setPreparationProducts(data.products);
      const savedCount = data.products.filter(
        (product) => product.category === category
      ).length;
      setPreparationProductMessage(
        `${savedCount} producten in de ${categoryLabel.toLowerCase()} opgeslagen.`
      );
      return true;
    } catch (error) {
      setPreparationProductMessage(
        error instanceof Error
          ? error.message
          : `${categoryLabel} opslaan is niet gelukt.`
      );
      return false;
    } finally {
      setIsSavingPreparationProducts(false);
    }
  }

  return (
    <StrikShell wide backHref="/">
      <div className="flex flex-wrap items-center gap-x-3">
        <StrikPageHeader title="Dagstart" icon={strikIcons.logistiekDagstart} />
        <DagstartNaslag initialPanel={initialPanel} />
      </div>
      {activeBusinessData?.warnings.map(message => <p role="alert" key={message}>{message}</p>)}
      {monthDay >= "12-01" && monthDay < "12-23" && (
        <BusinessDeliveries christmas date={selectedPlan.date} today={dateState.today} reloadKey={batchReloadCounter} receipts={receiptSummaries} />
      )}
      {monthDay >= "12-28" && (
        <OliebollenDistribution date={selectedPlan.date} onSelectDate={selectDate} reloadKey={batchReloadCounter} publish={setOlieState} />
      )}

      {baseReceiptSummaries.filter(b => b.oliebollenLoad && !routeRounds.some(route => route.stops.some(
        stop => stop.sourceId === "receipt:"+b.id && stop.detail.includes(b.oliebollenLoad!)
      ))).map(b => <p role="alert" key={b.id}>Controleer de route voor {b.customer}. Deze levering ontbreekt of de aantallen zijn veranderd. {b.oliebollenLoad}</p>)}
      {futureGateMessage ? (
        <div className="relative mt-5 min-h-[35rem]">
          <WaitingPlanBackdrop />
          <section
            role="status"
            aria-labelledby="tomorrow-prognose-title"
            aria-describedby="tomorrow-prognose-message"
            className="absolute left-1/2 top-10 z-10 w-[min(100%,36rem)] -translate-x-1/2 border border-[#d7cec4] bg-[#fbf7ef] p-6 text-center shadow-lg"
          >
          <p className="text-xs font-black uppercase tracking-[0.2em] text-[#a85a3f]">
            {futureGateLoading ? "Even geduld" : "Let op"}
          </p>
          <h2 id="tomorrow-prognose-title" className="mt-2 text-xl font-black text-[#1a1815]">
            {futureGateLoading
              ? `Planning voor ${planTitleForDate(dateState).toLowerCase()} laden...`
              : tomorrowPrognoseGate(dateState)
                ? `Planning voor ${planTitleForDate(dateState).toLowerCase()} verwacht vanaf ${dayOfWeekForDate(dateState.today) === 6 ? "07:15" : "circa 11:15"}`
                : `De planning voor ${planTitleForDate(dateState).toLowerCase()} is nog niet beschikbaar`}
          </h2>
          <p id="tomorrow-prognose-message" className="mt-3 text-sm font-semibold text-[#6b645b]">
            {futureGateLoading
              ? "We controleren of de prognose al is ingeladen."
              : futureGateError
                ? "Ophalen is niet gelukt. Probeer het opnieuw."
                : futureGateMessage}
          </p>
          <div className="mt-5 flex flex-wrap items-end justify-center gap-2">
            <label className="text-left text-xs font-black text-[#4a4540]">
              Andere datum
              <input
                type="date"
                value={dateState.selectedDate}
                aria-label="Leverdatum kiezen"
                onChange={(event) => selectDate(event.target.value)}
                className="mt-1 block min-h-10 border border-[#d7cec4] bg-white px-2 text-sm font-bold text-[#1a1815]"
              />
            </label>
            <button
              type="button"
              onClick={() => selectDate(dateState.today)}
              className="min-h-10 bg-[#1a1815] px-4 text-sm font-black text-white"
            >
              Terug naar vandaag
            </button>
            <button
              type="button"
              disabled={batchLoadState === "loading"}
              onClick={refreshBatch}
              className="min-h-10 border border-[#d7cec4] bg-white px-4 text-sm font-black text-[#1a1815] disabled:opacity-50"
            >
              Opnieuw controleren
            </button>
          </div>
          </section>
        </div>
      ) : (
      <>
      <div className={styles.dayOverview}>
      <section aria-label="Dag kiezen en bonnen beheren" className={styles.dayToolbar}>
        <div className={styles.dayToolbarLayout}>
          <div className="min-w-0">
            <div className={styles.dateChoices}>
              <BatchDayButton
                active={selectedPlan.date === dateState.today}
                date={dateState.today}
                label="Vandaag"
                onClick={() => selectDate(dateState.today)}
                status={todayBatchStatus}
                importedAt={todayBatch?.importedAt}
              />
              <BatchDayButton
                active={selectedPlan.date === dateState.tomorrow}
                alert={tomorrowDefinitiveBatchMissing}
                date={dateState.tomorrow}
                disabled={isOpeningTomorrow}
                label={nextLogisticsDateLabel(dateState)}
                loading={isOpeningTomorrow}
                onClick={() => void openTomorrow()}
                status={tomorrowBatchStatus}
                importedAt={tomorrowBatch?.importedAt}
              />
              <label
                aria-label="Leverdatum kiezen"
                title="Leverdatum kiezen"
                className={styles.calendarButton}
                data-active={selectedPlan.date !== dateState.today && selectedPlan.date !== dateState.tomorrow || undefined}
              >
                <CalendarIcon />
                <input
                  type="date"
                  value={selectedPlan.date}
                  aria-label="Leverdatum kiezen"
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  onChange={(event) => selectDate(event.target.value)}
                />
              </label>
            </div>
            {isImporting ? (
              <span role="status" className={styles.batchStatus}>Bonnen inladen…</span>
            ) : batchWarning ? (
              <details key={selectedPlan.date} className={styles.batchWarning}>
                <summary aria-label={batchWarning} title={batchWarning}><span aria-hidden="true">!</span></summary>
                <div className={styles.batchStatus}>
                  <span>{batchWarning}</span>
                  {showManualBatchUpload && (
                    <button type="button" onClick={() => fileInputRef.current?.click()}>Handmatig uploaden</button>
                  )}
                  {batchLoadState === "error" && (
                    <button type="button" onClick={refreshBatch}>Opnieuw ophalen</button>
                  )}
                </div>
              </details>
            ) : null}
          </div>

          <div className={styles.batchActions}>
            <div className="flex flex-wrap items-center justify-end gap-1.5">
              {showAcquisitionCampaign && acquisitionCampaign && (
                <div className="flex h-9 overflow-hidden rounded-xl border border-[#d46b3f] bg-[#fff0d7] text-[#713519] shadow-sm">
                  <button
                    type="button"
                    onClick={() => setAcquisitionOverviewOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 text-[0.64rem] font-black leading-none transition hover:bg-[#ffe1b2] sm:px-3 sm:text-[0.7rem]"
                  >
                    <GiftIcon />
                    <span className="sm:hidden">
                      Nog {acquisitionRemainingCount} pakketjes
                    </span>
                    <span className="hidden sm:inline">
                      Brievenbuspakketjes Sint · {acquisitionDeliveredCount}/
                      {acquisitionTotalCount} ingepland · nog {acquisitionRemainingCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-label="Bekijk ingeplande en resterende brievenbuspakketjes"
                    title="Campagne-overzicht"
                    onClick={() => setAcquisitionOverviewOpen(true)}
                    className="flex w-8 items-center justify-center border-l border-[#dca37f] bg-white/45 text-xs font-black transition hover:bg-white/75"
                  >
                    i
                  </button>
                </div>
              )}
              {showSpecialSchoolDelivery && (
                <button
                  type="button"
                  onClick={() => setSchoolDeliveryOverviewOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#9fb6c8] bg-[#eaf4fb] px-2.5 text-[0.64rem] font-black leading-none text-[#244c67] shadow-sm transition hover:bg-[#dceef9] sm:px-3 sm:text-[0.7rem]"
                >
                  <SchoolIcon />
                  <span className="sm:hidden">15 scholen</span>
                  <span className="hidden sm:inline">
                    St Josephschool · 15 adressen
                  </span>
                </button>
              )}
              {showSpecialProCollegeDelivery && (
                <button
                  type="button"
                  onClick={() => setProCollegeDeliveryOverviewOpen(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#d0b7c4] bg-[#f6edf2] px-2.5 text-[0.64rem] font-black leading-none text-[#654454] shadow-sm transition hover:bg-[#efdee7] sm:px-3 sm:text-[0.7rem]"
                >
                  <SchoolIcon />
                  <span className="sm:hidden">4 Pro College</span>
                  <span className="hidden sm:inline">
                    Pro College · 4 adressen
                  </span>
                </button>
              )}
              <RefreshButton
                disabled={batchLoadState === "loading" || isImporting}
                loading={batchLoadState === "loading"}
                onClick={refreshBatch}
              />
              <MarzipanPhotoPrintButton
                count={newMarzipanPrintItems.length + arendNumberPrintCount}
                allPrinted={incompletePhotoImports.length === 0 && !photoPrintHistoryLoading && marzipanPrintItems.length > 0 && newMarzipanPrintItems.length === 0 && arendNumberPrintCount === 0}
                disabled={false}
                onClick={openMarzipanPrintMenu}
              />
              <WrittenTextPrintButton
                count={writtenTextPrintItems.length}
                disabled={writtenTextPrintItems.length === 0}
                onClick={() =>
                  openWrittenTextSheet(selectedPlan, writtenTextPrintItems)
                }
              />
              <span className="ml-1 border-l border-[#e8e4de] pl-2">
                <PreparationPrintButton
                  printDisabled={receiptSummaries.length === 0}
                  onManage={(category) => {
                    setPreparationProductMessage("");
                    setPreparationProductManagerCategory(category);
                  }}
                  onSelect={(category) =>
                    openPreparationSheet(
                      selectedPlan,
                      receiptSummaries,
                      category,
                      preparationProducts
                    )
                  }
                />
              </span>
              {fileSnapshot && (
                <button
                  type="button"
                  aria-label="Batch wissen"
                  title="Batch wissen"
                  onClick={() => {
                    setFileSnapshot(null);
                    setImportError("");
                    if (fileInputRef.current) fileInputRef.current.value = "";
                  }}
                  className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e8e4de] bg-white text-sm font-black text-[#6b645b] shadow-sm transition hover:bg-[#faf8f5]"
                >
                  X
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setAdvancePhotoOpen(true)}
              className="rounded-full border border-[#e2ddd6] bg-[#faf8f5] px-2.5 py-1 text-[0.6rem] font-semibold italic leading-none text-[#7b746c] transition hover:border-[#cfc7bd] hover:bg-white hover:text-[#4a4540] sm:px-3 sm:text-[0.66rem]"
            >
              <span className="sm:hidden">Foto/logo opslaan</span>
              <span className="hidden sm:inline">Foto of logo vooruit opslaan</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.xls,.xlsx,.csv"
              multiple
              className="sr-only"
              onChange={handleFileChange}
            />
          </div>
        </div>
      </section>

      {incompletePhotoImports.length > 0 && <div role="alert" className="mt-2 rounded-xl border-2 border-[#a13227] bg-[#fff0ed] p-3 text-sm font-bold text-[#8c241d]">
        Foto-import onvolledig: {Array.from(new Set(incompletePhotoImports.map(image => `${image.customerName || "Klant controleren"}${image.orderNumber ? ` · ${image.orderNumber}` : ""}`))).join(", ")}. De foto&apos;s van deze bestellingen blijven uit de printselectie tot de import compleet is.
        <button type="button" className="ml-2 min-h-11 underline underline-offset-2" onClick={() => setActiveTab("bonnen")}>Bonnen bekijken</button>
      </div>}
      <section aria-label="Dagtotalen" className={styles.metricGrid} data-with-ice={showIceTotals || undefined}>
        {stats.map((stat) => {
          const hint = stat.earlyCount === undefined
            ? stat.label
            : `${stat.label} · ${stat.earlyCount} uiterlijk 10:00`;
          return (
            <div key={stat.kind} className={styles.metricCell} data-kind={stat.kind}>
              <details name="dagstart-dagtotaal" className={styles.metricDetails}>
                <summary title={hint} data-alert={stat.alert || undefined}>
                  <span className="sr-only">{stat.label} </span>
                  <DayTotalIcon kind={stat.kind} />
                  <strong>{stat.value}</strong>
                  {stat.earlyCount !== undefined && (
                    <span className={styles.earlyCount} data-early={stat.earlyCount > 0 || undefined}>
                      <span aria-hidden="true">/ </span>{stat.earlyCount}<span className="sr-only"> uiterlijk 10:00</span>
                    </span>
                  )}
                  {stat.alert && <><WarningIcon /><span className="sr-only"> · Extra druk</span></>}
                </summary>
                <span className={styles.metricHint}>{hint}</span>
              </details>
              {stat.kind === "cake" && weddingCakeReferences.map(({ receiptId, reference }, index) => (
                <a
                  key={receiptId}
                  href={reference.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open definitieve bruidstaart ${reference.code || reference.search}`}
                  title={`Definitieve bruidstaart ${reference.code || reference.search} openen`}
                  className="relative inline-flex h-6 w-7 shrink-0 items-center justify-center rounded-lg border border-[#b9cdb4] bg-[#edf5ea] text-[#315641] hover:bg-[#dcebd8]"
                >
                  <span aria-hidden="true" className="h-4 w-4 bg-current" style={{ mask: `url("${strikIcons.bruidstaart}") center / contain no-repeat` }} />
                  <span className="absolute -right-1 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#1f4f35] px-0.5 text-[0.48rem] font-black leading-none text-white">{index + 1}</span>
                </a>
              ))}
            </div>
          );
        })}
      </section>

      </div>

      <div className={styles.viewTabs} role="group" aria-label="Weergave dagstart">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setActiveTab(tab.id)}
              className={styles.viewTab}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="mt-2">
        {activeTab === "routes" && (
          <DriverAssignments key={selectedPlan.date} day={selectedPlan.date}
            savedAt={routeDraft?.updatedAt} saveRoute={() => saveRouteDraft(routeRounds, false)}>
            <RoutesPanel
              acquisitionCampaign={showAcquisitionCampaign ? acquisitionCampaign : null}
              acquisitionMessage={acquisitionMessage}
              acquisitionSuggestions={acquisitionSuggestions}
              acquisitionUpdatingStopId={acquisitionUpdatingStopId}
              deletedRouteStopLabel={deletedRouteStopSnapshot?.stopLabel || ""}
              onAcquisitionAdd={addAcquisitionSuggestion}
              onPlannedDepartureChange={updatePlannedBusDeparture}
              onRouteAdd={addRouteRound}
              onRouteDelete={deleteRouteRound}
              onRouteStopAdd={addManualRouteStop}
              onOliebollenAdd={(routeId, key) => insertManualStop(routeId, oliebollenShopStop(key, crypto.randomUUID()))}
              onRouteStopDelete={deleteRouteStop}
              onRouteStopMove={moveRouteStop}
              onRouteStopUndo={undoRouteStopDelete}
              onRoutesReset={resetRouteDraft}
              onRoutesSave={saveCurrentRouteDraft}
              routeCanSave={routeCanSave}
              routePrintBlockedReason={getRoutePrintBlockedReason(batchLoadState, isImporting, loadedBatchDate === selectedPlan.date) ||
                (pendingOliebollen ? (activeOlie?.failed ? "Haal de oliebollenleveringen opnieuw op voor de volledige route." : "Oliebollenleveringen ophalen…") : "")}
              routeRounds={routeRounds}
              roadTimingMessage={roadTimingMessage}
              routeSaveMessage={routeSaveMessage}
              routeSaveState={routeSaveState}
              routesEdited={routesEdited}
              selectedPlan={selectedPlan}
            />
          </DriverAssignments>
        )}
        {activeTab === "bonnen" && (
          <OrdersPanel
            receiptSummaries={orderReceiptSummaries}
            receiptOverrides={receiptOverrides}
            onSaveReceiptOverride={saveReceiptOverride}
            onLinkWebshopImageToReceipt={linkWebshopImageToReceipt}
            onUnlinkWebshopImageFromReceipt={unlinkWebshopImageFromReceipt}
            onDeleteWebshopImage={deleteWebshopImage}
            onDeleteReceipt={(receipt) => {
              setRouteStopDeleteError("");
              setReceiptDeleteRequest(receipt);
            }}
            onUploadManualWebshopImageForReceipt={
              uploadManualWebshopImageForReceipt
            }
            overrideMessage={overrideMessage}
            photoLinkMessage={photoLinkMessage}
            routeRounds={routeRounds}
            selectedPlan={selectedPlan}
            webshopImages={webshopImages}
            photoPrintGroups={photoPrintHistoryLoading ? undefined : marzipanPhotoPrintGroups}
          />
        )}
        {activeTab === "leren" && (
          <LearningPanel
            feedback={feedback}
            isSaving={isSavingFeedback}
            logisticsAdvice={logisticsAdvice}
            message={feedbackMessage}
            learningSignals={learningSignals}
            operationsDraft={operationsDraft}
            routeLearning={routeLearning}
            onAddTeamMember={addTeamMember}
            onBusDepartureChange={updateBusDeparture}
            onFeedbackChange={updateFeedback}
            onPressureChange={updatePressureOverride}
            onRemoveTeamMember={removeTeamMember}
            onSave={saveFeedback}
            onTeamMemberNameChange={updateTeamMemberName}
            onTeamTimeChange={updateTeamTime}
            pressureOverride={pressureOverride}
            recentDayFeedback={recentDayFeedback}
            selectedPlan={selectedPlan}
          />
        )}
        {routeStopDeleteChoice && (
          <RouteStopDeleteModal
            choice={routeStopDeleteChoice}
            error={routeStopDeleteError}
            isDeletingReceipt={isDeletingReceipt}
            onClose={() => {
              if (isDeletingReceipt) return;
              setRouteStopDeleteChoice(null);
              setRouteStopDeleteError("");
            }}
            onDeleteReceipt={() =>
              void deleteReceiptFromDayStart(routeStopDeleteChoice.receiptId)
            }
            onRemoveFromRoute={() =>
              removeRouteStopOnly(
                routeStopDeleteChoice.routeId,
                routeStopDeleteChoice.stopId
              )
            }
          />
        )}
        {receiptDeleteRequest && (
          <ReceiptDeleteModal
            error={routeStopDeleteError}
            isDeleting={isDeletingReceipt}
            onClose={() => {
              if (isDeletingReceipt) return;
              setReceiptDeleteRequest(null);
              setRouteStopDeleteError("");
            }}
            onConfirm={() =>
              void deleteReceiptFromDayStart(receiptDeleteRequest.id)
            }
            receipt={receiptDeleteRequest}
          />
        )}
        {advancePhotoOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
            <section className="w-full max-w-lg border border-[#d7cec4] bg-white p-5 shadow-2xl">
              <h2 className="text-xl font-black text-[#1a1815]">
                Foto of logo vooruit opslaan
              </h2>
              <p className="mt-1 text-sm font-bold text-[#6b645b]">
                Nog geen bon nodig. De app koppelt later op leverdatum en klantnaam.
              </p>
              <label className="mt-4 block text-xs font-black uppercase text-[#4a4540]">
                Leverdatum
                <input
                  type="date"
                  value={advancePhotoDate}
                  onChange={(event) => setAdvancePhotoDate(event.target.value)}
                  className="mt-1 h-11 w-full border border-[#d7cec4] px-3 text-sm font-bold"
                />
              </label>
              <label className="mt-3 block text-xs font-black uppercase text-[#4a4540]">
                Klantnaam of achternaam
                <input
                  value={advancePhotoCustomer}
                  onChange={(event) => setAdvancePhotoCustomer(event.target.value)}
                  placeholder="Bijvoorbeeld Kemp"
                  className="mt-1 h-11 w-full border border-[#d7cec4] px-3 text-sm font-bold"
                />
              </label>
              <label className="mt-3 block text-xs font-black uppercase text-[#4a4540]">
                Afbeelding
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/*"
                  onChange={(event) =>
                    setAdvancePhotoFile(event.target.files?.[0] || null)
                  }
                  className="mt-1 block w-full border border-[#d7cec4] bg-[#faf8f5] p-2 text-sm font-bold"
                />
              </label>
              {photoLinkMessage && (
                <p className="mt-3 text-sm font-bold text-[#6f5212]">
                  {photoLinkMessage}
                </p>
              )}
              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAdvancePhotoOpen(false)}
                  className="min-h-10 border border-[#d7cec4] bg-white px-4 text-sm font-black"
                >
                  Annuleren
                </button>
                <button
                  type="button"
                  disabled={
                    isUploadingAdvancePhoto ||
                    !advancePhotoDate ||
                    !advancePhotoCustomer.trim() ||
                    !advancePhotoFile
                  }
                  onClick={() => void uploadAdvanceWebshopImage()}
                  className="min-h-10 bg-[#1a1815] px-4 text-sm font-black text-white disabled:opacity-40"
                >
                  {isUploadingAdvancePhoto ? "Opslaan..." : "In archief opslaan"}
                </button>
              </div>
            </section>
          </div>
        )}
        {marzipanPrintChoiceOpen && (
          <PhotoPrintChoiceModal
            arendCount={arendNumberPrintCount}
            groups={marzipanPhotoPrintGroups}
            loading={photoPrintHistoryLoading}
            syncMessage={photoPrintSyncMessage}
            onRefresh={() => { void refreshPhotoPrintHistory(); }}
            onClose={() => setMarzipanPrintChoiceOpen(false)}
            onPrintArend={printArendNumbers}
            onPrint={printSelectedMarzipanPhotos}
          />
        )}
        {preparationProductManagerCategory && (
          <PreparationProductsModal
            category={preparationProductManagerCategory}
            isSaving={isSavingPreparationProducts}
            message={preparationProductMessage}
            onClose={() => setPreparationProductManagerCategory(null)}
            onSave={savePreparationProducts}
            products={preparationProducts}
          />
        )}
        {schoolDeliveryOverviewOpen && showSpecialSchoolDelivery && (
          <SpecialSchoolDeliveryModal
            onClose={() => setSchoolDeliveryOverviewOpen(false)}
            plan={selectedPlan}
            sourceReceipt={schoolDeliverySourceReceipt}
          />
        )}
        {proCollegeDeliveryOverviewOpen && showSpecialProCollegeDelivery && (
          <SpecialProCollegeDeliveryModal
            onClose={() => setProCollegeDeliveryOverviewOpen(false)}
            plan={selectedPlan}
            sourceReceipt={proCollegeDeliverySourceReceipt}
          />
        )}
        {acquisitionOverviewOpen && acquisitionCampaign && (
          <AcquisitionCampaignModal
            campaign={acquisitionCampaign}
            onClose={() => setAcquisitionOverviewOpen(false)}
          />
        )}
      </div>
      </>
      )}
    </StrikShell>
  );
}

function AcquisitionCampaignModal({
  campaign,
  onClose,
}: Readonly<{
  campaign: AcquisitionCampaignSummary;
  onClose: () => void;
}>) {
  const deliveryByStopId = new Map(
    campaign.deliveries.map((delivery) => [delivery.stopId, delivery])
  );
  const deliveredStops = campaign.stops
    .filter((stop) => deliveryByStopId.has(stop.id))
    .sort((first, second) =>
      (deliveryByStopId.get(second.id)?.deliveredAt || "").localeCompare(
        deliveryByStopId.get(first.id)?.deliveredAt || ""
      )
    );
  const remainingStops = campaign.stops.filter(
    (stop) => !deliveryByStopId.has(stop.id)
  );

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/50 p-3 sm:p-5">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="acquisition-campaign-title"
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border-2 border-[#d46b3f] bg-[#fffaf2] shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 bg-[#8c3f25] px-4 py-4 text-white sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#fff0d7] text-[#713519]">
              <GiftIcon />
            </span>
            <div className="min-w-0">
              <p className="text-[0.62rem] font-black uppercase tracking-[0.15em] text-[#ffd9bc]">
                Eigen bezorgroutes · resterende voorraad vanaf 21 oktober
              </p>
              <h2
                id="acquisition-campaign-title"
                className="mt-0.5 text-xl font-black leading-tight"
              >
                {campaign.title}
              </h2>
              <p className="mt-1 text-xs font-bold text-[#ffe8d7]">
                {deliveredStops.length}/{campaign.stops.length} ingepland · nog {remainingStops.length} te gaan
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Campagne-overzicht sluiten"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/35 bg-white/10 text-xl font-black transition hover:bg-white/20"
          >
            ×
          </button>
        </header>

        <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 sm:grid-cols-2 sm:p-4">
          <section className="min-w-0 rounded-2xl border border-[#bad2b8] bg-[#f0f7ed] p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-[#284b32]">In route gezet</h3>
              <span className="rounded-full bg-[#dbead7] px-2 py-1 text-[0.62rem] font-black text-[#284b32]">
                {deliveredStops.length}
              </span>
            </div>
            <div className="mt-2 grid gap-1.5">
              {deliveredStops.length === 0 && (
                <p className="rounded-xl bg-white/70 px-3 py-3 text-xs font-semibold italic text-[#62705d]">
                  Nog niets ingepland. Voeg een pakketje via + In route toe aan een route.
                </p>
              )}
              {deliveredStops.map((stop) => {
                const delivery = deliveryByStopId.get(stop.id)!;
                return (
                  <article
                    key={stop.id}
                    className="rounded-xl border border-[#d5e5d2] bg-white px-3 py-2"
                  >
                    <p className="text-xs font-black text-[#1a1815]">
                      ✓ {stop.company}
                    </p>
                    <p className="mt-0.5 text-[0.64rem] font-semibold text-[#6b645b]">
                      {stop.street} · {stop.postalCode} {stop.city}
                    </p>
                    <p className="mt-1 text-[0.6rem] font-bold italic text-[#4f6e54]">
                      {formatDateLabel(delivery.date)} · {delivery.vehicle} · {delivery.routeTitle}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="min-w-0 rounded-2xl border border-[#edc7a8] bg-[#fff3e2] p-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-black text-[#713519]">Nog in te plannen</h3>
              <span className="rounded-full bg-[#ffe1b8] px-2 py-1 text-[0.62rem] font-black text-[#713519]">
                {remainingStops.length}
              </span>
            </div>
            <div className="mt-2 grid gap-1.5">
              {remainingStops.length === 0 && (
                <p className="rounded-xl bg-white/75 px-3 py-3 text-xs font-black text-[#284b32]">
                  Alle pakketjes staan in een route.
                </p>
              )}
              {remainingStops.map((stop) => (
                <article
                  key={stop.id}
                  className="rounded-xl border border-[#f0d5bc] bg-white px-3 py-2"
                >
                  <p className="text-xs font-black text-[#1a1815]">
                    {stop.company}
                  </p>
                  <p className="mt-0.5 text-[0.64rem] font-semibold text-[#6b645b]">
                    {stop.street} · {stop.postalCode} {stop.city}
                  </p>
                </article>
              ))}
            </div>
          </section>
        </div>
      </section>
    </div>
  );
}

function ReceiptDeleteModal({
  error,
  isDeleting,
  onClose,
  onConfirm,
  receipt,
}: Readonly<{
  error: string;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
  receipt: ReceiptSummary;
}>) {
  const receiptNumber = receipt.receiptNumber || receipt.id;

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="receipt-delete-title"
        className="w-full max-w-md rounded-3xl border border-[#d7cec4] bg-[#f8f6f1] p-5 shadow-2xl"
      >
        <p className="text-[0.62rem] font-black uppercase tracking-[0.14em] text-[#8a8178]">
          Extra controle
        </p>
        <h2
          id="receipt-delete-title"
          className="mt-1 text-xl font-black tracking-normal text-[#1a1815]"
        >
          Hele bon verwijderen?
        </h2>
        <p className="mt-1 text-sm font-bold text-[#6b645b]">
          {receipt.customer} · bon {receiptNumber}
        </p>
        <p className="mt-3 rounded-xl bg-[#fff2ef] px-3 py-2 text-xs font-semibold leading-relaxed text-[#805047]">
          De bon verdwijnt uit de bonnenlijst en alle routes. Bonwaarde,
          aantallen, petit fours en overige producttotalen worden direct
          gecorrigeerd.
        </p>

        {error && (
          <p className="mt-3 rounded-xl bg-[#fff0ed] px-3 py-2 text-xs font-bold text-[#a73d2e]">
            {error}
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={isDeleting}
            onClick={onClose}
            className="min-h-11 rounded-xl border border-[#d7cec4] bg-white px-4 text-xs font-black text-[#554d45] disabled:opacity-40"
          >
            Annuleren
          </button>
          <button
            type="button"
            disabled={isDeleting}
            onClick={onConfirm}
            className="min-h-11 rounded-xl bg-[#d75a48] px-4 text-xs font-black text-white transition hover:bg-[#bb4939] disabled:cursor-wait disabled:opacity-55"
          >
            {isDeleting ? "Verwijderen..." : "Hele bon verwijderen"}
          </button>
        </div>
      </section>
    </div>
  );
}

function RouteStopDeleteModal({
  choice,
  error,
  isDeletingReceipt,
  onClose,
  onDeleteReceipt,
  onRemoveFromRoute,
}: Readonly<{
  choice: RouteStopDeleteChoice;
  error: string;
  isDeletingReceipt: boolean;
  onClose: () => void;
  onDeleteReceipt: () => void;
  onRemoveFromRoute: () => void;
}>) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="route-stop-delete-title"
        className="w-full max-w-md rounded-3xl border border-[#d7cec4] bg-[#f8f6f1] p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[0.62rem] font-black uppercase tracking-[0.14em] text-[#8a8178]">
              Extra controle
            </p>
            <h2
              id="route-stop-delete-title"
              className="mt-1 text-xl font-black tracking-normal text-[#1a1815]"
            >
              Wat wil je verwijderen?
            </h2>
            <p className="mt-1 text-sm font-bold text-[#6b645b]">
              {choice.stopLabel} · {choice.routeTitle}
            </p>
          </div>
          <button
            type="button"
            aria-label="Sluiten"
            disabled={isDeletingReceipt}
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#d7cec4] bg-white text-lg font-black text-[#554d45] disabled:opacity-40"
          >
            ×
          </button>
        </div>

        <div className="mt-4 grid gap-2">
          <button
            type="button"
            disabled={isDeletingReceipt}
            onClick={onRemoveFromRoute}
            className="rounded-2xl border border-[#bfd0b8] bg-[#edf5ea] px-4 py-3 text-left transition hover:bg-[#e5f0e1] disabled:opacity-40"
          >
            <strong className="block text-sm font-black text-[#1a1815]">
              Alleen uit de logistiek verwijderen
            </strong>
            <small className="mt-1 block text-xs font-semibold leading-snug text-[#62705d]">
              De bon en alle totalen blijven staan; alleen deze routestop verdwijnt.
            </small>
          </button>

          <button
            type="button"
            disabled={isDeletingReceipt}
            onClick={onDeleteReceipt}
            className="rounded-2xl border border-[#e1aa9f] bg-[#fff2ef] px-4 py-3 text-left transition hover:bg-[#ffe9e4] disabled:cursor-wait disabled:opacity-55"
          >
            <strong className="block text-sm font-black text-[#a73d2e]">
              {isDeletingReceipt ? "Bon verwijderen..." : "Hele bon verwijderen"}
            </strong>
            <small className="mt-1 block text-xs font-semibold leading-snug text-[#805047]">
              Verwijdert de bon uit de dagstart en corrigeert bonwaarde, aantallen en producttotalen.
            </small>
          </button>
        </div>

        {error && (
          <p className="mt-3 rounded-xl bg-[#fff0ed] px-3 py-2 text-xs font-bold text-[#a73d2e]">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={isDeletingReceipt}
          onClick={onClose}
          className="mt-4 min-h-10 w-full rounded-xl border border-[#d7cec4] bg-white px-4 text-xs font-black text-[#554d45] disabled:opacity-40"
        >
          Annuleren
        </button>
      </section>
    </div>
  );
}

function SpecialSchoolDeliveryModal({
  onClose,
  plan,
  sourceReceipt,
}: Readonly<{
  onClose: () => void;
  plan: DayPlan;
  sourceReceipt: ReceiptSummary | null;
}>) {
  const sourceNumber = sourceReceipt?.receiptNumber || sourceReceipt?.id || "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-2 sm:p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="school-delivery-title"
        className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-3xl border border-[#cad8e1] bg-[#f8fbfd] shadow-2xl"
      >
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#dce6ec] bg-white px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-[0.62rem] font-black uppercase tracking-[0.14em] text-[#527187]">
              Eenmalige schoollevering · maandag
            </p>
            <h2
              id="school-delivery-title"
              className="mt-0.5 text-xl font-black tracking-normal text-[#17232b] sm:text-2xl"
            >
              St Josephschool · 15 afleveradressen
            </h2>
            <p className="mt-1 text-xs font-semibold text-[#61717c]">
              {specialSchoolDeliveryCakeCount()} taarten · bij ieder adres een kaart
              {sourceNumber
                ? ` · gekoppeld aan hoofd-bon ${sourceNumber}`
                : " · koppelt automatisch zodra de hoofd-bon binnenkomt"}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => openSpecialSchoolDeliverySheet(plan, sourceReceipt)}
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#244c67] px-3 text-xs font-black text-white"
            >
              <PrintIcon />
              Overzicht printen
            </button>
            <button
              type="button"
              aria-label="Sluiten"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#cfd9df] bg-white text-base font-black text-[#435762]"
            >
              ×
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {!sourceReceipt && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#e9c876] bg-[#fff7d9] px-3 py-2 text-xs font-bold text-[#6f5212]">
              <WarningIcon />
              <span>
                De 15 logistieke deelbonnen staan al klaar. De financiële
                hoofd-bon “St Josephschool” wordt na de definitieve import
                automatisch gekoppeld; deze adressen worden daarbij niet
                overschreven.
              </span>
            </div>
          )}
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {specialSchoolDeliveryStops.map((stop, index) => (
              <article
                key={stop.id}
                className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2 rounded-2xl border border-[#dbe5ea] bg-white p-2.5 shadow-sm"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#244c67] text-xs font-black text-white">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-black leading-tight tracking-normal text-[#17232b]">
                    {stop.name}
                  </h3>
                  <p className="mt-0.5 text-[0.68rem] font-semibold leading-tight text-[#687985]">
                    {stop.address} · {stop.postalCity}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    <span className="rounded-full bg-[#244c67] px-2 py-1 text-[0.58rem] font-black leading-none text-white">
                      {stop.vehicle}
                    </span>
                    {stop.cakes.map((cake) => (
                      <span
                        key={cake}
                        className="rounded-full bg-[#edf3f6] px-2 py-1 text-[0.58rem] font-bold leading-none text-[#3d5666]"
                      >
                        {cake}
                      </span>
                    ))}
                    <span className="rounded-full border border-[#d8b760] bg-[#fff7d9] px-2 py-1 text-[0.58rem] font-black leading-none text-[#6f5212]">
                      + kaart
                    </span>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#dce6ec] bg-white px-4 py-2.5 sm:px-5">
          <p className="text-[0.68rem] font-semibold text-[#61717c]">
            De hoofd-bon telt één keer mee voor omzet en productie; deze 15
            deelbonnen alleen voor route, laden en afleveren.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl border border-[#cfd9df] bg-white px-4 text-xs font-black text-[#435762]"
          >
            Sluiten
          </button>
        </footer>
      </section>
    </div>
  );
}

function SpecialProCollegeDeliveryModal({
  onClose,
  plan,
  sourceReceipt,
}: Readonly<{
  onClose: () => void;
  plan: DayPlan;
  sourceReceipt: ReceiptSummary | null;
}>) {
  const sourceNumber = sourceReceipt?.receiptNumber || sourceReceipt?.id || "";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-2 sm:p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="pro-college-delivery-title"
        className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-[#d8c6cf] bg-[#fbf7f9] shadow-2xl"
      >
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#eadfe4] bg-white px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <p className="text-[0.62rem] font-black uppercase tracking-[0.14em] text-[#8a6074]">
              Eenmalige deellevering · maandag
            </p>
            <h2
              id="pro-college-delivery-title"
              className="mt-0.5 text-xl font-black tracking-normal text-[#32232a] sm:text-2xl"
            >
              Pro College · 4 afleveradressen
            </h2>
            <p className="mt-1 text-xs font-semibold text-[#75646c]">
              {specialProCollegeDeliveryPieceCount()} petit gateaux
              {sourceNumber
                ? ` · gekoppeld aan hoofd-bon ${sourceNumber}`
                : " · koppelt automatisch zodra de hoofd-bon binnenkomt"}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                openSpecialProCollegeDeliverySheet(plan, sourceReceipt)
              }
              className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#7b5367] px-3 text-xs font-black text-white"
            >
              <PrintIcon />
              Overzicht printen
            </button>
            <button
              type="button"
              aria-label="Sluiten"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#ddd0d6] bg-white text-base font-black text-[#654f59]"
            >
              ×
            </button>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
          {!sourceReceipt && (
            <div className="mb-3 flex items-start gap-2 rounded-xl border border-[#e9c876] bg-[#fff7d9] px-3 py-2 text-xs font-bold text-[#6f5212]">
              <WarningIcon />
              <span>
                De vier logistieke deelbonnen staan klaar. Zodra de hoofd-bon
                “Pro College” is ingeladen, koppelt de app die automatisch.
              </span>
            </div>
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            {specialProCollegeDeliveryStops.map((stop, index) => (
              <article
                key={stop.id}
                className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2 rounded-2xl border border-[#e5d9df] bg-white p-3 shadow-sm"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#a27a8e] text-xs font-black text-white">
                  {index + 1}
                </span>
                <div className="min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="truncate text-sm font-black leading-tight tracking-normal text-[#32232a]">
                      {stop.name}
                    </h3>
                    <span className="shrink-0 rounded-full bg-[#f2e9ee] px-2 py-1 text-[0.58rem] font-black leading-none text-[#6e4d5d]">
                      {stop.vehicle}
                      {stop.vehicle === "Bus B" ? ` · ronde ${stop.round}` : ""}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[0.68rem] font-semibold leading-tight text-[#75646c]">
                    {stop.address} · {stop.postalCity}
                  </p>
                  <p className="mt-2 text-base font-black leading-none text-[#32232a]">
                    {stop.quantity} petit gateaux
                  </p>
                </div>
              </article>
            ))}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eadfe4] bg-white px-4 py-2.5 sm:px-5">
          <p className="text-[0.68rem] font-semibold text-[#75646c]">
            De originele bon blijft zichtbaar en telt één keer mee; de vier
            deelbonnen zijn alleen voor route, laden en afleveren.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl border border-[#ddd0d6] bg-white px-4 text-xs font-black text-[#654f59]"
          >
            Sluiten
          </button>
        </footer>
      </section>
    </div>
  );
}

function routeGroupsFor(routeRounds: RouteRound[]): RouteGroup[] {
  const groups = new Map<string, RouteRound[]>();

  routeRounds.forEach((route) => {
    if (!shouldShowRouteRound(route)) return;

    const routes = groups.get(route.vehicle) || [];
    routes.push(route);
    groups.set(route.vehicle, routes);
  });

  const preferredVehicleOrder = [
    "Bus A",
    "Bus B",
    specialSchoolDeliveryVehicle,
  ];
  const vehicles = [
    ...preferredVehicleOrder.filter((vehicle) => groups.has(vehicle)),
    ...Array.from(groups.keys()).filter(
      (vehicle) => !preferredVehicleOrder.includes(vehicle)
    ),
  ];

  return vehicles
    .map((vehicle) => ({
      vehicle,
      routes: groups.get(vehicle) || [],
    }));
}

function routeGroupDisplayTitle(vehicle: string, date = "") {
  const newYearLabel = newYearVehicleLabel(date, vehicle);
  if (newYearLabel) return newYearLabel;
  if (vehicle === "Bus A") return "Bus A · Stadroute";
  if (vehicle === "Bus B") return "Bus B · Buitenroute";
  if (vehicle === "Bus C") return "Bus C · Oliebollen";
  if (vehicle === "Bus D") return "Bus D · Extra bus";
  if (vehicle === specialSchoolDeliveryVehicle) {
    return "Extra bezorger · Scholenroute";
  }

  return vehicle;
}

function routeStopAddressLabel(stop: RouteStop) {
  return roadStopAddress(stop) || "Adres controleren";
}

const routeDragMimeType = "application/x-strik-route-stop";

function isRouteDragState(value: unknown): value is RouteDragState {
  if (!value || typeof value !== "object") return false;

  const candidate = value as Partial<RouteDragState>;
  return (
    typeof candidate.sourceRouteId === "string" &&
    typeof candidate.stopId === "string"
  );
}

function routeDragStateFromEvent(
  event: React.DragEvent<HTMLElement>,
  fallback: RouteDragState | null
) {
  const raw =
    event.dataTransfer.getData(routeDragMimeType) ||
    event.dataTransfer.getData("text/plain");
  if (!raw) return fallback;

  try {
    const data: unknown = JSON.parse(raw);
    if (isRouteDragState(data)) return data;
  } catch {
    return fallback;
  }

  return fallback;
}

function eventHasRouteDragState(
  event: React.DragEvent<HTMLElement>,
  fallback: RouteDragState | null
) {
  if (fallback) return true;

  return Array.from(event.dataTransfer.types).includes(routeDragMimeType);
}

function ManualPackageForm({ campaign, routes, busy, onAdd, onCustomAdd }: {
  campaign?: AcquisitionCampaignSummary | null;
  routes: RouteRound[];
  busy: boolean;
  onAdd: (suggestion: AcquisitionSuggestion) => Promise<void>;
  onCustomAdd: (routeId: string, label: string, detail: string) => void;
}) {
  const [packageId, setPackageId] = useState("");
  const [routeId, setRouteId] = useState("");
  const [company, setCompany] = useState("");
  const [address, setAddress] = useState("");
  const used = new Set(routes.flatMap(route => route.stops.map(routeStopSourceKey)));
  const delivered = new Set(campaign?.deliveries.map(delivery => delivery.stopId));
  const remaining = campaign?.stops.filter(stop => !delivered.has(stop.id) && !used.has(`acquisition:${stop.id}`)) || [];
  const selectedPackage = remaining.find(stop => stop.id === packageId);
  const selectedRoute = routes.find(route => route.id === routeId);
  const custom = packageId === "custom";
  return <details className="border-t border-[#edc7a8] px-3 py-1">
    <summary className="min-h-9 cursor-pointer content-center text-xs font-bold text-[#713519]">Zelf pakketje toevoegen</summary>
    <form className="grid gap-2 py-2 sm:grid-cols-2 lg:grid-cols-3" onSubmit={event => {
      event.preventDefault();
      if (busy || !selectedRoute) return;
      if (custom && company.trim() && address.trim()) {
        onCustomAdd(selectedRoute.id, `Brievenbuspakketje · ${company.trim()}`, `SINTERKLAASFOLDER · ${address.trim()}`);
        setCompany(""); setAddress("");
      } else if (selectedPackage) {
        void onAdd({ stop: selectedPackage, routeId: selectedRoute.id, routeTitle: selectedRoute.title, vehicle: selectedRoute.vehicle, afterStopId: selectedRoute.stops.at(-1)?.id || "", nearbyLabel: "Handmatig gekozen", exactMatch: false });
      }
    }}>
      <label className="grid gap-1 text-xs font-semibold">Pakketje<select required value={custom ? "custom" : selectedPackage?.id || ""} onChange={event => setPackageId(event.target.value)} className="min-h-10 min-w-0 rounded-lg border border-[#edc7a8] bg-white px-2 text-xs"><option value="">Kies een pakketje</option>{remaining.map(stop => <option key={stop.id} value={stop.id}>{stop.company}</option>)}<option value="custom">Ander pakketje · zelf invullen</option></select></label>
      <label className="grid gap-1 text-xs font-semibold">Ronde<select required value={selectedRoute?.id || ""} onChange={event => setRouteId(event.target.value)} className="min-h-10 min-w-0 rounded-lg border border-[#edc7a8] bg-white px-2 text-xs"><option value="">Kies een ronde</option>{routes.map(route => <option key={route.id} value={route.id}>{route.vehicle} · {route.title}</option>)}</select></label>
      {custom ? <><label className="grid gap-1 text-xs font-semibold">Bedrijf / ontvanger<input required maxLength={150} value={company} onChange={event => setCompany(event.target.value)} className="min-h-10 min-w-0 rounded-lg border border-[#edc7a8] bg-white px-2 text-xs" /></label><label className="grid gap-1 text-xs font-semibold">Adres / t.a.v.<input required maxLength={300} value={address} onChange={event => setAddress(event.target.value)} className="min-h-10 min-w-0 rounded-lg border border-[#edc7a8] bg-white px-2 text-xs" /></label></> : null}
      <button type="submit" disabled={busy || !selectedRoute || (!selectedPackage && !custom)} className="min-h-10 self-end rounded-lg bg-[#8c3f25] px-3 text-xs font-bold text-white disabled:opacity-45">{busy ? "Toevoegen…" : "+ Pakketje in route"}</button>
    </form>
  </details>;
}

function RoutesPanel({
  acquisitionCampaign,
  acquisitionMessage,
  acquisitionSuggestions,
  acquisitionUpdatingStopId,
  deletedRouteStopLabel,
  onAcquisitionAdd,
  onPlannedDepartureChange,
  onRouteAdd,
  onRouteDelete,
  onRouteStopAdd,
  onOliebollenAdd,
  onRouteStopDelete,
  onRouteStopMove,
  onRouteStopUndo,
  onRoutesReset,
  onRoutesSave,
  routeCanSave,
  routePrintBlockedReason,
  routeRounds,
  roadTimingMessage,
  routeSaveMessage,
  routeSaveState,
  routesEdited,
  selectedPlan,
}: Readonly<{
  acquisitionCampaign?: AcquisitionCampaignSummary | null;
  acquisitionMessage: string;
  acquisitionSuggestions: AcquisitionSuggestion[];
  acquisitionUpdatingStopId: string;
  deletedRouteStopLabel: string;
  onAcquisitionAdd: (suggestion: AcquisitionSuggestion) => Promise<void>;
  onPlannedDepartureChange: (bus: PlannedBusId, value: string) => void;
  onRouteAdd: (afterRouteId: string) => void;
  onRouteDelete: (routeId: string) => void;
  onRouteStopAdd: (routeId: string, label: string, detail: string, smart?:SmartStopInsertion) => boolean|void;
  onOliebollenAdd: (routeId: string, key: ShopKey) => void;
  onRouteStopDelete: (routeId: string, stopId: string) => void;
  onRouteStopMove: (move: RouteStopMove) => void;
  onRouteStopUndo: () => void;
  onRoutesReset: () => void;
  onRoutesSave: () => void;
  routeCanSave: boolean;
  routePrintBlockedReason: string;
  routeRounds: RouteRound[];
  roadTimingMessage: string;
  routeSaveMessage: string;
  routeSaveState: RouteSaveState;
  routesEdited: boolean;
  selectedPlan: DayPlan;
}>) {
  const [noteRound, setNoteRound] = useState("");
  const [addingRouteId,setAddingRouteId]=useState("");
  const [dragging, setDragging] = useState<RouteDragState | null>(null);
  const [dropIndicator, setDropIndicator] =
    useState<RouteDropIndicator | null>(null);
  const routeGroups = useMemo(() => routeGroupsFor(routeRounds), [routeRounds]);
  const routeTimingsByVehicle = useMemo(() => new Map(routeGroups.map(group =>
    [group.vehicle, buildRouteGroupTimings(group.routes)]
  )), [routeGroups]);
  const plannedBuses: PlannedBusId[] = ["A", "B"];
  if (routeRounds.some(route => route.vehicle === "Bus C")) plannedBuses.push("C");
  if (routeRounds.some(route => route.vehicle === "Bus D")) plannedBuses.push("D");
  const plannedBusDepartures = plannedBuses.reduce(
    (departures, bus) => {
      const firstRoute = routeRounds.find(
        (route) => plannedBusId(route.vehicle) === bus
      );
      departures[bus] = formatClockMinute(
        clockMinuteFromText(firstRoute?.departure || "") ??
          defaultRouteDepartureMinute
      );
      return departures;
    },
    { A: "08:05", B: "08:05", C: "08:00", D: "05:30" } as Record<PlannedBusId, string>
  );

  function handleStopDragStart(
    event: React.DragEvent<HTMLLIElement>,
    sourceRouteId: string,
    stopId: string
  ) {
    const dragState = { sourceRouteId, stopId };
    setDragging(dragState);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData(routeDragMimeType, JSON.stringify(dragState));
    event.dataTransfer.setData("text/plain", JSON.stringify(dragState));
  }

  function handleRouteDragOver(
    event: React.DragEvent<HTMLElement>,
    targetRouteId?: string
  ) {
    if (!eventHasRouteDragState(event, dragging)) return;

    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";
    if (targetRouteId) {
      setDropIndicator(current => current?.routeId === targetRouteId && current.position === "end"
        ? current : { routeId: targetRouteId, position: "end" });
    }
  }

  function handleStopDragOver(
    event: React.DragEvent<HTMLLIElement>,
    targetRouteId: string,
    targetStopId: string
  ) {
    if (!eventHasRouteDragState(event, dragging)) return;

    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "move";

    const rect = event.currentTarget.getBoundingClientRect();
    const position = event.clientY < rect.top + rect.height / 2 ? "before" : "after";
    setDropIndicator(current => current?.routeId === targetRouteId && current.stopId === targetStopId && current.position === position
      ? current : { routeId: targetRouteId, stopId: targetStopId, position });
  }

  function handleStopDrop(
    event: React.DragEvent<HTMLLIElement>,
    targetRouteId: string,
    targetStopId: string
  ) {
    event.preventDefault();
    event.stopPropagation();

    const dragState = routeDragStateFromEvent(event, dragging);
    if (!dragState) return;

    const rect = event.currentTarget.getBoundingClientRect();
    const position = event.clientY < rect.top + rect.height / 2
      ? "before"
      : "after";

    onRouteStopMove({
      ...dragState,
      targetRouteId,
      targetStopId,
      position,
    });
    setDragging(null);
    setDropIndicator(null);
  }

  function handleRouteDrop(
    event: React.DragEvent<HTMLElement>,
    targetRouteId: string
  ) {
    event.preventDefault();

    const dragState = routeDragStateFromEvent(event, dragging);
    if (!dragState) return;

    onRouteStopMove({
      ...dragState,
      targetRouteId,
      position: "end",
    });
    setDragging(null);
    setDropIndicator(null);
  }

  function addManualStop(routeId: string) {setAddingRouteId(routeId);}
  const addingRoute=routeRounds.find(route=>route.id===addingRouteId);
  const addingDeparture=addingRoute?routeTimingsByVehicle.get(addingRoute.vehicle)?.get(addingRoute.id)?.departureMinute||defaultRouteDepartureMinute:defaultRouteDepartureMinute;

  return (
    <section className="grid gap-3">
      {addingRoute&&<AddRouteStopDialog route={addingRoute} departureMinute={addingDeparture} stops={addingRoute.stops.map(stop=>({id:stop.id,label:stop.label,address:stop.learningTarget||routeStopAddressLabel(stop),location:stop.location,serviceMinutes:estimatedServiceMinutes(stop),deadlineMinute:routeStopDeliveryTime(stop)?routePrintTimeMinutes(routeStopDeliveryTime(stop)):undefined})).map(stop=>({...stop,deadlineMinute:stop.deadlineMinute!==undefined&&stop.deadlineMinute<2880?stop.deadlineMinute:undefined}))} onAdd={(label,detail,smart)=>onRouteStopAdd(addingRoute.id,label,detail,smart)} onClose={()=>setAddingRouteId("")}/>}

      <div className={styles.routeToolbar}>
        <h2>Routeplanning</h2>
        <div className={styles.departures} role="group" aria-label="Vertrektijdsuggesties">
          {plannedBuses.map(bus => {
            const name = newYearVehicleName(selectedPlan.date, `Bus ${bus}`);
            return <label key={bus} className={styles.departure} title={`Vertrektijdsuggestie ${name} aanpassen`}>
              <ClockIcon />
              <span>{name}</span>
              <input
                type="time"
                aria-label={`Vertrektijd ${name}`}
                value={plannedBusDepartures[bus]}
                onChange={event => onPlannedDepartureChange(bus, event.target.value)}
              />
            </label>;
          })}
          <details className={styles.roadInfo}>
            <summary aria-label="Over de rijtijden" title="Over de rijtijden">i</summary>
            <div>
              Rijtijden zonder actuele files · OSRM / <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>
            </div>
          </details>
        </div>
        <div className={styles.routeActions}>
          {deletedRouteStopLabel && (
            <button type="button" onClick={onRouteStopUndo} className={styles.undoButton}>
              Ongedaan
            </button>
          )}
          <RouteConfirmButton
            disabled={!routeCanSave || routeSaveState === "saving"}
            state={routeSaveState}
            onClick={onRoutesSave}
          />
          <RouteRecalculateButton
            disabled={!routesEdited || routeSaveState === "saving"}
            onClick={onRoutesReset}
          />
        </div>
        {roadTimingMessage && <span role="status" className={styles.roadMessage}>{roadTimingMessage}</span>}
        {(routeSaveState === "error" || routeSaveState === "saving") && (
          <span role={routeSaveState === "error" ? "alert" : "status"}
            className={styles.saveMessage} data-error={routeSaveState === "error" || undefined}>
            {routeSaveMessage || "Route opslaan..."}
          </span>
        )}
      </div>

      {acquisitionCampaign && isAcquisitionCampaignDate(selectedPlan.date, acquisitionCampaign) && (
        <section className="overflow-hidden rounded-xl border border-[#edc7a8] bg-[#fffaf2]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#edc7a8] px-3 py-2 text-[#713519]">
            <h3 className="text-xs font-bold">Brievenbuspakketjes</h3>
            <span className="text-[0.65rem] font-semibold">{acquisitionSuggestions.length} routesuggestie{acquisitionSuggestions.length === 1 ? "" : "s"}</span>
          </div>
          {acquisitionSuggestions.length > 0 && (
            <div className="grid gap-1.5 p-2 sm:grid-cols-2 xl:grid-cols-3">
              {acquisitionSuggestions.map((suggestion) => (
                <article
                  key={suggestion.stop.id}
                  className="flex min-w-0 items-center gap-2 rounded-lg border border-[#edc7a8] bg-white px-2 py-1.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.7rem] font-bold text-[#1a1815]">
                      {suggestion.stop.company}
                    </p>
                    <p className="truncate text-[0.64rem] font-semibold text-[#6b645b]">
                      {suggestion.stop.street} · {suggestion.stop.postalCode}
                    </p>
                    <p className="truncate text-[0.58rem] font-semibold text-[#9a4f2e]">
                      {suggestion.exactMatch ? "Langs" : "Vlak bij"} {suggestion.nearbyLabel} · {suggestion.routeTitle}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(acquisitionUpdatingStopId)}
                    onClick={() => void onAcquisitionAdd(suggestion)}
                    className="min-h-9 shrink-0 rounded-lg bg-[#ef6a37] px-2.5 text-[0.64rem] font-black text-white transition hover:bg-[#d95325] disabled:cursor-wait disabled:opacity-45"
                  >
                    {acquisitionUpdatingStopId === suggestion.stop.id
                      ? "Bezig..."
                      : "+ In route"}
                  </button>
                </article>
              ))}
            </div>
          )}
          <ManualPackageForm key={selectedPlan.date} campaign={acquisitionCampaign} routes={routeRounds} busy={Boolean(acquisitionUpdatingStopId)} onAdd={onAcquisitionAdd} onCustomAdd={onRouteStopAdd} />
          {acquisitionMessage && (
            <p
              aria-live="polite"
              className="border-t border-[#edc7a8] px-3 py-1.5 text-[0.64rem] font-bold text-[#713519]"
            >
              {acquisitionMessage}
            </p>
          )}
        </section>
      )}

      {routePrintBlockedReason && (
        <p role="status" className={styles.routeWarning}>
          <WarningIcon /> <span>{routePrintBlockedReason}</span>
        </p>
      )}
      <div
        className={`grid gap-2.5 md:grid-cols-2 ${
          routeGroups.length >= 3 ? "xl:grid-cols-3" : ""
        }`}
      >
        {routeGroups.map((group) => {
          const printableRouteCount = group.routes.filter(
            (route) => route.stops.length > 0
          ).length;
          const deliveryRoundCount = group.routes.filter(route => route.stops.length > 0 && !isPackagingOnlyRound(route)).length;
          const packagingRoundCount = group.routes.filter(isPackagingOnlyRound).length;
          const busId = plannedBusId(group.vehicle);
          const vehicleName = newYearVehicleName(selectedPlan.date, group.vehicle);
          const departureOverride = busId ? plannedBusDepartures[busId] : "";
          const routeTimings = routeTimingsByVehicle.get(group.vehicle)!;

          return (
            <article
              key={group.vehicle}
              className={styles.busCard}
              data-bus={busId || "extra"}
            >
              <header className={styles.busHeader}>
                <a className={styles.busWheel}
                  href={`/bezorgers?dag=${selectedPlan.date}&voorbeeld=${encodeURIComponent(group.routes[0].id)}`}
                  aria-label={`Bekijk ${vehicleName} als bezorger`} title="Bekijk als bezorger" />
                <div className="min-w-0">
                  <h3 className={styles.busTitle}>{routeGroupDisplayTitle(group.vehicle, selectedPlan.date)}</h3>
                  <p className={styles.busRounds}>
                    {deliveryRoundCount} bezorgronde{deliveryRoundCount === 1 ? "" : "s"}
                    {packagingRoundCount > 0 ? " + emballage" : ""}
                  </p>
                  <BusDriverPicker vehicle={vehicleName} routes={group.routes} disabled={Boolean(routePrintBlockedReason)} />
                </div>
                <RoutePrintButton
                  disabled={Boolean(routePrintBlockedReason) || printableRouteCount === 0}
                  label={`Route printen voor ${vehicleName}`}
                  onClick={() =>
                    openBusRouteSheet(
                      selectedPlan,
                      group,
                      departureOverride
                    )
                  }
                />
              </header>
              <div className="grid gap-2 p-2">
                {group.routes.map((route) => {
                  const routeTiming = routeTimings.get(route.id);
                  const missedDeadlineCount = route.stops.reduce(
                    (total, stop, index) =>
                      total +
                      Number(
                        routeStopMissesDeadline(
                          stop,
                          routeTiming?.stops[index]
                        )
                      ),
                    0
                  );

                  return (
                    <section
                    key={route.id}
                    onDragOver={(event) => handleRouteDragOver(event, route.id)}
                    onDrop={(event) => handleRouteDrop(event, route.id)}
                    className={`${styles.busRound} rounded-lg border p-2 transition ${
                      dragging
                        ? "outline outline-1 outline-offset-1 outline-[#d7cec4]"
                        : ""
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[0.68rem] font-bold italic leading-none tracking-normal text-[#4a4540]">
                          {isPackagingOnlyRound(route) ? "Emballage · alleen indien tijd" : route.title}
                        </p>
                        {routeTiming && route.stops.length > 0 && (
                          <p className="mt-1 flex flex-wrap items-center gap-x-1 text-[0.62rem] font-black tracking-normal text-[#426145]">
                            <ClockIcon />
                            Richtlijn {formatClockMinute(routeTiming.departureMinute)}
                            <span>→ terug ±{formatClockMinute(routeTiming.returnMinute)}</span>
                            <span className="font-semibold text-[#6b7468]">
                              · norm {formatRouteDuration(
                                routeTiming.returnMinute -
                                  routeTiming.departureMinute
                              )}
                            </span>
                            {missedDeadlineCount > 0 && (
                              <span
                                title="Geschatte aankomst valt na de uiterlijke bontijd. Vertrek eerder of versleep de stop."
                                className="flex items-center gap-0.5 rounded-full bg-[#fee4de] px-1.5 py-0.5 text-[#a92f20]"
                              >
                                <WarningIcon />
                                {missedDeadlineCount} tijdconflict
                                {missedDeadlineCount === 1 ? "" : "en"}
                              </span>
                            )}
                          </p>
                        )}
                      </div>
                      {!isStandardRouteRound(route) && (
                        <button
                          type="button"
                          aria-label={`${route.title} verwijderen`}
                          title="Ronde verwijderen"
                          onClick={() => onRouteDelete(route.id)}
                          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-white/80 bg-white/80 text-xs font-black text-[#6b645b] transition hover:border-[#9b2d1f] hover:text-[#9b2d1f]"
                        >
                          X
                        </button>
                      )}
                    </div>
                    {route.stops.length > 0 && <div className="mt-1">
                      <button type="button" className={styles.noteToggle}
                        aria-expanded={noteRound === route.id} aria-label={`Opmerking voor bezorger · ${vehicleName} · ${route.title}`}
                        onClick={() => setNoteRound(noteRound === route.id ? "" : route.id)}>
                        Opmerking voor bezorger
                      </button>
                      {noteRound === route.id && <DagstartDriverNotes key={selectedPlan.date + route.id} day={selectedPlan.date} bus={route.id} />}
                    </div>}
                    <ol className="mt-2 grid min-h-12 gap-1">
                      {route.stops.length === 0 && (
                        <li className="relative border border-dashed border-white/90 bg-white/70 px-2 py-2 text-xs font-black tracking-normal text-[#8b8278]">
                          {dropIndicator?.routeId === route.id &&
                            dropIndicator.position === "end" && (
                              <RouteDropLine />
                            )}
                          Leeg
                        </li>
                      )}
                      {route.stops.map((stop, index) => {
                        const stopTiming = routeTiming?.stops[index];
                        const missesDeadline = routeStopMissesDeadline(
                          stop,
                          stopTiming
                        );
                        const isAcquisitionStop =
                          stop.badges.includes("acquisitie");
                        const isOliebollenDelivery = isOliebollenShopStop(stop);

                        return (
                          <li
                          key={stop.id}
                          draggable
                          aria-grabbed={dragging?.stopId === stop.id}
                          onDragStart={(event) =>
                            handleStopDragStart(event, route.id, stop.id)
                          }
                          onDragEnd={() => {
                            setDragging(null);
                            setDropIndicator(null);
                          }}
                          onDragOver={(event) =>
                            handleStopDragOver(event, route.id, stop.id)
                          }
                          onDrop={(event) =>
                            handleStopDrop(event, route.id, stop.id)
                          }
                          className={`relative grid cursor-grab grid-cols-[1rem_1.45rem_minmax(0,1fr)_auto_1.5rem] items-center gap-1.5 rounded-md border px-1.5 py-1.5 transition hover:shadow-sm active:cursor-grabbing ${
                            isOliebollenDelivery
                              ? styles.olieShop
                              : isAcquisitionStop
                              ? "border-2 border-[#d96a3c] bg-[#fff0d7] shadow-[inset_5px_0_0_#8c3f25] hover:border-[#b94f27]"
                              : missesDeadline
                              ? "border-[#ef9d8f] bg-[#fff4f1] hover:border-[#d86755]"
                              : "border-white/80 bg-white hover:border-[#d7cec4]"
                          } ${
                            dragging?.stopId === stop.id ? "opacity-45" : ""
                          }`}
                        >
                          {dropIndicator?.routeId === route.id &&
                            dropIndicator.stopId === stop.id &&
                            dropIndicator.position !== "end" && (
                              <RouteDropLine position={dropIndicator.position} />
                            )}
                          <span
                            title="Versleep"
                            className="flex h-5 w-4 items-center justify-center text-[#8b8278]"
                          >
                            <GripIcon />
                          </span>
                          <span
                            className={`${styles.busMarker} flex h-5 w-5 items-center justify-center rounded-full border text-[0.62rem] font-black tabular-nums tracking-normal`}
                          >
                            {index + 1}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-[0.8rem] font-black leading-tight tracking-normal text-[#1a1815]">
                              {stop.label}
                            </span>
                            <span className="mt-0.5 block truncate text-[0.72rem] font-normal leading-tight tracking-normal text-[#6b645b]">
                              {routeStopAddressLabel(stop)}
                            </span>
                            {oliebollenLoadFromDetail(stop.detail) && <span className="block text-xs font-bold"><OliebollenNote note={oliebollenLoadFromDetail(stop.detail)} /></span>}
                            {stopTiming && (
                              <span className="mt-0.5 block text-[0.59rem] font-bold leading-tight tracking-normal text-[#527057]">
                                <span className="flex flex-wrap items-center gap-1">
                                  <ClockIcon />
                                  ±{formatClockMinute(stopTiming.arrivalMinute)} aankomst
                                  <span className="text-[#7b8277]">
                                    · {stopTiming.travelMinutes
                                      ? `${stopTiming.travelMinutes} min rijden${stopTiming.roadBased?"":" · schatting"}`
                                      : "zelfde locatie"}
                                    {stopTiming.combinedWithPrevious
                                      ? " · zelfde winkelbezoek, tijd inbegrepen"
                                      : ` · ${stopTiming.serviceMinutes} min stop`}
                                    {` · vertrek ±${formatClockMinute(stopTiming.departureMinute)}`}
                                  </span>
                                </span>
                              </span>
                            )}
                          </span>
                          {isOliebollenDelivery ? (
                            <svg viewBox="0 0 32 28" width="28" height="24" fill="#fed500" aria-hidden="true">
                              <circle cx="16" cy="8" r="6" /><circle cx="9" cy="20" r="6" /><circle cx="23" cy="20" r="6" />
                              <path d="M5 3v6M2 6h6M27 5v4M25 7h4" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
                            </svg>
                          ) : isAcquisitionStop ? (
                            <span className="flex items-center gap-1 whitespace-nowrap rounded-full border border-[#d96a3c] bg-[#8c3f25] px-1.5 py-1 text-[0.58rem] font-black tracking-normal text-white">
                              <GiftIcon />
                              <span className="sm:hidden">SINT</span>
                              <span className="hidden sm:inline">SINT PAKKETJE</span>
                            </span>
                          ) : routeStopSourceKey(stop).endsWith(":emballage") ? (
                            <span
                              title="Alleen meenemen indien er tijd is"
                              className="flex items-center gap-1 whitespace-nowrap rounded-full border border-[#e3c45d] bg-[#fff4bf] px-1.5 py-1 text-[0.6rem] font-black tracking-normal text-[#705510]"
                            >
                              <WarningIcon />
                              Alleen indien er tijd is
                            </span>
                          ) : missesDeadline ? (
                            <span
                              title="Geschatte aankomst is na de uiterlijke bontijd. Vertrek eerder of versleep deze stop."
                              className="flex items-center gap-1 whitespace-nowrap rounded-full border border-[#ef9d8f] bg-[#fee4de] px-1.5 py-1 text-[0.6rem] font-black tracking-normal text-[#a92f20]"
                            >
                              <WarningIcon />
                              Te laat · {routeStopDeliveryTime(stop)}
                            </span>
                          ) : (
                            <span className="max-w-32 whitespace-normal text-right text-[0.68rem] font-black tabular-nums tracking-normal text-[#4a4540]">
                              {routeStopDeliveryTime(stop) || "—"}
                            </span>
                          )}
                          <button
                            type="button"
                            aria-label={`${stop.label} uit route halen`}
                            title="Stop verwijderen"
                            onClick={(event) => {
                              event.stopPropagation();
                              onRouteStopDelete(route.id, stop.id);
                            }}
                            className="flex h-5 w-5 items-center justify-center border border-[#e8e4de] bg-white text-[0.6rem] font-black text-[#6b645b] transition hover:border-[#9b2d1f] hover:text-[#9b2d1f]"
                          >
                            X
                          </button>
                          </li>
                        );
                      })}
                      {route.stops.length > 0 &&
                        dropIndicator?.routeId === route.id &&
                        dropIndicator.position === "end" && (
                          <li className="relative h-3 list-none">
                            <RouteDropLine position="after" />
                          </li>
                        )}
                    </ol>
                    <button
                      type="button"
                      aria-label={`Adres toevoegen aan ${route.title}`}
                      title="Adres handmatig toevoegen"
                      onClick={() => addManualStop(route.id)}
                      className="mt-1.5 flex min-h-7 w-full items-center gap-2 rounded-md border border-dashed border-white/90 bg-white/55 px-2 text-left text-[0.65rem] font-semibold italic tracking-normal text-[#6b645b] transition hover:border-[#b9b1a8] hover:bg-white"
                    >
                      <span className={`${styles.busMarker} flex h-4 w-4 items-center justify-center rounded-full border text-xs font-black not-italic`}>
                        +
                      </span>
                      Adres toevoegen
                    </button>
                    {isOliebollenShopDay(selectedPlan.date) && (
                      <select
                        aria-label={`Extra oliebollenstop in ${vehicleName} · ${route.title}`}
                        className={styles.olieAdd}
                        value=""
                        disabled={Boolean(routePrintBlockedReason)}
                        onChange={event => {
                          const key = event.target.value as ShopKey;
                          if (key) onOliebollenAdd(route.id, key);
                        }}
                      >
                        <option disabled value="">+ Extra oliebollenstop</option>
                        {(Object.keys(shopRouteMeta) as ShopKey[]).map(key => (
                          <option key={key} value={key} disabled={route.stops.some(stop => stop.learningKey === `shop:${key}:oliebollen`)}>
                            {shopRouteMeta[key].shortLabel}
                          </option>
                        ))}
                      </select>
                    )}
                    <button
                      type="button"
                      className={styles.addRound}
                      aria-label={`Ronde toevoegen na ${route.title} · ${vehicleName}`}
                      title={`Ronde toevoegen na ${route.title}`}
                      disabled={Boolean(routePrintBlockedReason)}
                      onClick={() => onRouteAdd(route.id)}
                    >
                      <span aria-hidden="true">+</span>
                    </button>
                    </section>
                  );
                })}
              </div>
            </article>
          );
        })}
        {routeGroups.length === 0 && (
          <div className="border border-[#e8e4de] bg-white p-3 text-sm font-bold tracking-normal text-[#6b645b] shadow-sm">
            Geen routes gevonden voor deze dag.
          </div>
        )}
      </div>
    </section>
  );
}

function OrdersPanel({
  onDeleteReceipt,
  onDeleteWebshopImage,
  onLinkWebshopImageToReceipt,
  onUnlinkWebshopImageFromReceipt,
  onUploadManualWebshopImageForReceipt,
  onSaveReceiptOverride,
  overrideMessage,
  photoLinkMessage,
  photoPrintGroups,
  receiptOverrides,
  receiptSummaries,
  routeRounds,
  selectedPlan,
  webshopImages,
}: Readonly<{
  onDeleteReceipt: (receipt: ReceiptSummary) => void;
  onDeleteWebshopImage: (image: WebshopImageSummary) => Promise<void>;
  onLinkWebshopImageToReceipt: (
    image: WebshopImageSummary,
    receipt: ReceiptSummary
  ) => Promise<void>;
  onUnlinkWebshopImageFromReceipt: (image: WebshopImageSummary) => Promise<void>;
  onUploadManualWebshopImageForReceipt: (
    receipt: ReceiptSummary,
    file: File
  ) => Promise<void>;
  onSaveReceiptOverride: (
    receipt: ReceiptSummary,
    draft: ReceiptOverrideDraft
  ) => Promise<void>;
  overrideMessage: string;
  photoLinkMessage: string;
  photoPrintGroups?: PhotoPrintGroup[];
  receiptOverrides: ReceiptOverrideSummary[];
  receiptSummaries: ReceiptSummary[];
  routeRounds: RouteRound[];
  selectedPlan: DayPlan;
  webshopImages: WebshopImageSummary[];
}>) {
  const [selectedReceiptId, setSelectedReceiptId] = useState("");
  const [activeFilter, setActiveFilter] = useState<OrdersFilter>("all");
  const filteredReceipts = useMemo(
    () =>
      receiptSummaries
        .filter((receipt) => receiptMatchesFilter(receipt, activeFilter))
        .sort((first, second) =>
          first.customer.localeCompare(second.customer, "nl", {
            sensitivity: "base",
          })
        ),
    [activeFilter, receiptSummaries]
  );
  const selectedReceipt =
    filteredReceipts.find((receipt) => receipt.id === selectedReceiptId) ||
    filteredReceipts[0] ||
    null;
  const activeReceiptId = selectedReceipt?.id || "";
  const selectedOverride = selectedReceipt
    ? receiptOverrides.find(
        (override) =>
          override.id === receiptOverrideId(selectedPlan.date, selectedReceipt)
      ) || null
    : null;
  const selectedImageMatches = selectedReceipt
    ? imageMatchesForReceipt(selectedReceipt, webshopImages)
    : [];
  const unmatchedImages = useMemo(
    () =>
      webshopImages.filter(
        (image) => !imageHasReceiptMatch(image, receiptSummaries)
      ),
    [receiptSummaries, webshopImages]
  );

  return (
    <section className="grid gap-3">
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-2 px-1">
        <h2 className="text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[#52654f]">
          Bonnen
        </h2>
        <div className="flex items-center gap-1.5">
          <span className="w-fit rounded-lg border border-white/70 bg-white/55 px-2.5 py-1 text-[0.65rem] font-bold tracking-normal text-[#6b645b]">
            {filteredReceipts.length}/{receiptSummaries.length} · foto {webshopImages.length}
          </span>
          <ReceiptPrintButton
            disabled={!selectedReceipt}
            label={
              selectedReceipt
                ? `Contantbon ${selectedReceipt.receiptNumber || selectedReceipt.id} printen`
                : "Contantbon printen"
            }
            onClick={() => {
              if (!selectedReceipt) return;
              openReceiptPrintSheet(selectedReceipt, selectedPlan);
            }}
          />
        </div>
      </div>

      <div className="grid gap-3 md:grid-cols-[minmax(15rem,0.48fr)_minmax(0,1fr)]">
        <div className="rounded-lg border border-[#e8e4de] bg-white p-2.5 shadow-sm sm:p-3">
          <label className="flex items-center gap-2" htmlFor="receipt-location-filter">
            <span className="shrink-0 text-[0.62rem] font-bold uppercase tracking-[0.1em] text-[#8b8278]">
              Toon
            </span>
            <select
              id="receipt-location-filter"
              value={activeFilter}
              onChange={(event) => setActiveFilter(event.target.value as OrdersFilter)}
              className="h-8 min-w-0 flex-1 rounded-lg border border-[#ddd7cf] bg-[#faf8f5] px-2.5 text-[0.72rem] font-bold tracking-normal text-[#1a1815] outline-none transition focus:border-[#8ba287] focus:bg-white"
            >
              {ordersFilters.map((filter) => (
                <option key={filter.id} value={filter.id}>
                  {filter.label} ({receiptFilterCount(receiptSummaries, filter.id)})
                </option>
              ))}
            </select>
          </label>
          <div className="mt-2 h-[24rem] overflow-y-auto pr-1 sm:h-[28rem]">
          <div className="grid gap-1.5">
            {filteredReceipts.map((receipt) => (
              <ReceiptRow
                key={receipt.id}
                active={receipt.id === activeReceiptId}
                bus={receiptBusForRoutes(receipt, routeRounds, selectedPlan.date)}
                date={selectedPlan.date}
                imageCount={imageMatchesForReceipt(receipt, webshopImages).length}
                onSelect={() => setSelectedReceiptId(receipt.id)}
                receipt={receipt}
              />
            ))}
            {filteredReceipts.length === 0 && (
              <div className="border border-[#efe7dd] bg-[#faf8f5] p-3 text-sm font-bold tracking-normal text-[#6b645b]">
                Geen bonnen voor deze dag.
              </div>
            )}
            {unmatchedImages.length > 0 && (
              <div className="mt-1 border border-[#eadb8b] bg-[#fff8d8] p-2">
                <p className="text-[0.62rem] font-black uppercase tracking-normal text-[#6f5212]">
                  Foto check {unmatchedImages.length}
                </p>
                {photoLinkMessage && (
                  <p className="mt-1 truncate text-[0.64rem] font-bold tracking-normal text-[#6f5212]">
                    {photoLinkMessage}
                  </p>
                )}
                <div className="mt-1 grid gap-1">
                  {unmatchedImages.map((image) => (
                    <div
                      key={image.id}
                      className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-1.5 border border-[#eadb8b] bg-white/75 p-1"
                    >
                      <a
                        href={image.photoUrl}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Webshopfoto openen"
                        className="block h-8 w-8 bg-[#faf8f5] bg-cover bg-center"
                        style={thumbnailStyleFor(image)}
                      />
                      <a
                        href={image.photoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-w-0 text-[0.64rem] font-normal leading-tight tracking-normal text-[#1a1815] underline-offset-2 hover:underline"
                      >
                        <span className="block truncate font-bold">
                          {image.fileName ||
                            image.customerName ||
                            "Klant onbekend"}
                        </span>
                        <span className="block truncate text-[#6f5212]">
                          {image.orderNumber || "geen bestelnummer"} ·{" "}
                          {image.customerName || "naam check"}
                        </span>
                        {image.productSummary && (
                          <span className="block truncate text-[#555]">
                            {image.productSummary}
                          </span>
                        )}
                      </a>
                      {selectedReceipt && (
                        <button
                          type="button"
                          onClick={() =>
                            void onLinkWebshopImageToReceipt(
                              image,
                              selectedReceipt
                            )
                          }
                          className="min-h-7 border border-[#1a1815] bg-[#1a1815] px-1.5 text-[0.6rem] font-black uppercase tracking-normal text-white transition hover:bg-[#3b352f]"
                        >
                          Koppel
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          </div>
        </div>

        <ReceiptDetail
          imageMatches={selectedImageMatches}
          photoPrintGroups={photoPrintGroups}
          onDeleteReceipt={onDeleteReceipt}
          onDeleteWebshopImage={onDeleteWebshopImage}
          onUnlinkWebshopImageFromReceipt={onUnlinkWebshopImageFromReceipt}
          onUploadManualWebshopImageForReceipt={
            onUploadManualWebshopImageForReceipt
          }
          onSaveReceiptOverride={onSaveReceiptOverride}
          override={selectedOverride}
          overrideMessage={overrideMessage}
          photoLinkMessage={photoLinkMessage}
          receipt={selectedReceipt}
          selectedPlan={selectedPlan}
        />
      </div>
    </section>
  );
}

function ReceiptRow({
  active,
  bus,
  date,
  imageCount,
  onSelect,
  receipt,
}: Readonly<{
  active: boolean;
  bus: PlannedBusId | "";
  date: string;
  imageCount: number;
  onSelect: () => void;
  receipt: ReceiptSummary;
}>) {
  const time = receiptListTimeLabel(receipt);
  const tone = receiptToneFor(receipt);
  const locationBadge = receiptLocationBadge(receipt);
  const busName = newYearVehicleName(date, `Bus ${bus}`);
  const showName = busName !== `Bus ${bus}`;

  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={`grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-2 rounded-lg border border-l-4 px-2.5 py-2 text-left transition ${
        active
          ? "border-[#1a1815] bg-white shadow-sm"
          : "border-[#efe7dd] bg-[#faf8f5] hover:border-[#d7cec4] hover:bg-white"
      } ${receiptAccentClasses(tone)}`}
    >
      <div className="min-w-0">
        <p className="truncate text-[0.88rem] font-black leading-tight tracking-normal text-[#1a1815] sm:text-[0.94rem]">
          {receipt.customer}
        </p>
        {receipt.deliveryWarning && (
          <p className="mt-1 text-xs font-bold leading-snug text-[#925f0e]" title={receipt.deliveryWarning}>
            ! Controleer bezorgadres
          </p>
        )}
        {time && (
          <p className="mt-0.5 truncate text-[0.68rem] font-medium leading-tight tracking-normal text-[#6b645b]">
            {time}
          </p>
        )}
        <div className="mt-1.5 flex items-center gap-1.5 overflow-hidden text-[0.6rem] font-medium leading-none tracking-normal text-[#8b8278]">
          <span>{receipt.lines.length} regels</span>
          {imageCount > 0 && (
            <span className="rounded-full border border-[#d6e5d8] bg-white px-1.5 py-0.5 font-bold text-[#315641]">
              foto {imageCount}
            </span>
          )}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="flex items-center justify-end gap-1">
          <span
            className={`inline-flex min-w-7 justify-center rounded-md border px-1.5 py-1 text-[0.58rem] font-black leading-none tracking-normal ${receiptToneBadgeClasses(
              tone
            )}`}
          >
            {locationBadge}
          </span>
          {bus && (
            <span
              aria-label={busName}
              title={busName}
              className={`flex h-6 ${showName ? "px-1.5" : "w-6"} items-center justify-center rounded-full border text-[0.62rem] font-black leading-none ${
                bus === "C"
                  ? "border-[#a27a8e] bg-white text-[#1a1815]"
                  : bus === "A"
                  ? "border-[#abc6a8] bg-[#e4eee0] text-[#315641]"
                  : "border-[#ead178] bg-[#fff0b8] text-[#6f5212]"
              }`}
            >
              {showName ? busName : bus}
            </span>
          )}
        </div>
        {receipt.value ? (
          <p className="mt-1.5 text-[0.62rem] font-medium leading-none tracking-normal text-[#6b645b]">
            {formatCompactCurrency(receipt.value)}
          </p>
        ) : isSpecialSchoolChildReceipt(receipt) ? (
          <p className="mt-1.5 text-[0.58rem] font-bold leading-none tracking-normal text-[#527187]">
            deelbon
          </p>
        ) : (
          <p className="mt-1.5 text-[0.62rem] font-medium leading-none tracking-normal text-[#8b8278]">
            intern
          </p>
        )}
      </div>
    </button>
  );
}

function ReceiptAddressBlock({
  receipt,
  selectedPlan,
}: Readonly<{ receipt: ReceiptSummary; selectedPlan: DayPlan }>) {
  const fulfillment = receiptFulfillment(receipt);
  const mainAddress =
    fulfillment === "bezorgen"
      ? receipt.alternativeAddress || receipt.deliveryAddress || receipt.address
      : receipt.address;
  const showOriginalAddress =
    fulfillment === "bezorgen" &&
    receipt.address &&
    mainAddress &&
    receipt.address !== mainAddress;
  const receiptNumber = receipt.receiptNumber || receipt.id;
  const weddingCakeReference = weddingCakeReferenceForReceipt(
    receipt,
    selectedPlan.date
  );

  return (
    <div className="bg-white px-3 py-3">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <div className="pl-3">
          <p className="text-sm font-black leading-tight tracking-normal text-[#000] sm:text-base">
            {receiptNumber} {receipt.customer}
          </p>
          {mainAddress && (
            <p className="mt-1 max-w-md whitespace-pre-line text-xs font-bold leading-snug tracking-normal text-[#111]">
              {mainAddress}
            </p>
          )}
          {showOriginalAddress && (
            <p className="mt-1 max-w-md text-[0.62rem] font-normal leading-snug tracking-normal text-[#666]">
              Origineel adres: {receipt.address}
            </p>
          )}
          {weddingCakeReference && (
            <a
              href={weddingCakeReference.href}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex border border-[#ead8aa] bg-[#fff7df] px-2 py-1 text-[0.62rem] font-black uppercase tracking-normal text-[#5c4921] underline-offset-2 hover:underline"
            >
              Definitieve bruidstaart {weddingCakeReference.code || weddingCakeReference.search}
            </a>
          )}
        </div>
        <div className="text-left sm:min-w-56 sm:text-right">
          <p className="text-sm font-black leading-tight tracking-normal text-[#000]">
            {formatReceiptDateLabel(selectedPlan.date)}
          </p>
        </div>
      </div>
    </div>
  );
}

function thumbnailStyleFor(image: WebshopImageSummary) {
  return {
    backgroundImage: `url("${image.photoUrl.replace(/"/g, "%22")}")`,
  };
}

function WebshopImageBlock({
  images,
  printGroups,
  onDelete,
  onUnlink,
  receipt,
}: Readonly<{
  images: WebshopImageSummary[];
  printGroups?: PhotoPrintGroup[];
  onDelete: (image: WebshopImageSummary) => Promise<void>;
  onUnlink: (image: WebshopImageSummary) => Promise<void>;
  receipt: ReceiptSummary;
}>) {
  if (images.length === 0) return null;
  const expectedCount = Math.max(images.length, ...images.map(image => image.expectedPhotoCount || 0));
  const importWarnings = Array.from(new Set(images.flatMap(image => [...(image.importWarnings || []), ...(image.expectedPhotoCount && (image.importedPhotoCount || 0) < image.expectedPhotoCount ? [`Slechts ${image.importedPhotoCount || 0} van ${image.expectedPhotoCount} foto's beschikbaar.`] : [])])));


  return (
    <div className="border-b border-dashed border-[#d7d7d7] bg-white p-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-black uppercase tracking-normal text-[#111]">
          Marsepeinfoto
        </p>
        <span className="text-[0.68rem] font-black tracking-normal text-[#555]">
          {expectedCount > images.length ? `${images.length} van ${expectedCount}` : images.length}
        </span>
      </div>
      {importWarnings.length > 0 && <div role="alert" className="mt-2 rounded-lg border-2 border-[#a13227] bg-[#fff0ed] p-3 text-sm font-bold text-[#8c241d]">
        <p>Foto-import onvolledig · printen voor deze bestelling geblokkeerd</p>
        {importWarnings.map(warning => <p key={warning} className="mt-1">{warning}</p>)}
        <p className="mt-1">Controleer de oorspronkelijke webshopmail en lees deze opnieuw in.</p>
      </div>}
      <div className="mt-2 grid gap-1.5">
        {images.map((image, imageIndex) => {
          const imagePrintGroups = printGroups?.filter(group => group.imageId === image.id && group.receiptNumber === (receipt.receiptNumber || receipt.id));
          const pendingCount = imagePrintGroups?.reduce((sum, group) => sum + group.newItemCount, 0) || 0;
          const totalCount = imagePrintGroups?.reduce((sum, group) => sum + group.itemCount, 0) || 0;
          const manualUpload = isManualUploadedWebshopImage(image);
          const displayCustomerName =
            image.customerName ||
            image.matchedReceiptCustomer ||
            receipt.customer ||
            "Klant controleren";
          const notes = image.notes.filter(
            (note) =>
              displayCustomerName === "Klant controleren" ||
              !/geen klantnaam gevonden/i.test(note)
          );

          return (
            <div
              key={image.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border border-[#d7d7d7] bg-white p-1.5 text-left transition hover:border-[#111]"
            >
              <a
                href={image.photoUrl}
                target="_blank"
                rel="noreferrer"
                className="grid min-w-0 grid-cols-[3rem_minmax(0,1fr)] gap-2"
              >
                <span
                  aria-hidden="true"
                  className="h-12 w-12 bg-[#faf8f5] bg-cover bg-center"
                  style={thumbnailStyleFor(image)}
                />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-black tracking-normal text-[#111]">
                    Foto {imageIndex + 1} van {expectedCount} · {displayCustomerName}
                  </span>
                  <span className="mt-0.5 block truncate text-[0.68rem] font-normal tracking-normal text-[#555]">
                    {image.orderNumber || "zonder bestelnummer"} · match{" "}
                    {image.matchSource === "manual"
                      ? "handmatig"
                      : image.confidence}
                  </span>
                  {totalCount > 0 && <span className={`mt-1 block text-[0.68rem] font-black ${pendingCount === 0 ? "text-[#2d6b43]" : "text-[#8b621c]"}`}>
                    {pendingCount === 0 ? "✓ Geprint" : pendingCount < totalCount ? "◐ Deels geprint" : "○ Nog te printen"} · {totalCount - pendingCount}/{totalCount}
                  </span>}
                  {image.productSummary && (
                    <span className="mt-0.5 block truncate text-[0.65rem] font-normal tracking-normal text-[#555]">
                      {image.productQuantity !== undefined ? `${image.productQuantity}× ` : ""}{image.productSummary}
                    </span>
                  )}
                  {image.fileName && (
                    <span className="mt-0.5 block truncate text-[0.65rem] font-normal tracking-normal text-[#555]">
                      {image.fileName}
                    </span>
                  )}
                  {!image.customerName && displayCustomerName !== "Klant controleren" && (
                    <span className="mt-0.5 block truncate text-[0.65rem] font-normal tracking-normal text-[#555]">
                      klant uit gekoppelde bon
                    </span>
                  )}
                  {notes.length > 0 && (
                    <span className="mt-0.5 block truncate text-[0.65rem] font-normal tracking-normal text-[#555]">
                      {notes.join(" ")}
                    </span>
                  )}
                </span>
              </a>
              {manualUpload ? (
                <button
                  type="button"
                  onClick={() => void onDelete(image)}
                  className="min-h-8 border border-[#d4695f] bg-white px-2 text-[0.62rem] font-black uppercase tracking-normal text-[#9a2f28] transition hover:bg-[#fff1ef]"
                >
                  Verwijder
                </button>
              ) : image.matchSource === "manual" ? (
                <button
                  type="button"
                  onClick={() => void onUnlink(image)}
                  className="min-h-8 border border-[#d4695f] bg-white px-2 text-[0.62rem] font-black uppercase tracking-normal text-[#9a2f28] transition hover:bg-[#fff1ef]"
                >
                  Ontkoppel
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function receiptLineTotal(line: ReceiptLine) {
  if (line.unitPrice === undefined) return undefined;

  const quantity = numericQuantity(line.quantity);
  return line.unitPrice * (quantity > 0 ? quantity : 1);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function cleanReceiptDisplayNote(value: string, lines: ReceiptLine[] = []) {
  const lineDescriptions = lines
    .map((line) => cleanReceiptLineDescription(line.description))
    .filter((description) => description.length >= 4)
    .sort((first, second) => second.length - first.length);
  let clean = value;

  lineDescriptions.forEach((description) => {
    clean = clean.replace(
      new RegExp(
        `(?:\\d+(?:[.,]\\d+)?\\s+)?${escapeRegExp(description)}\\s*(?:€\\s*[\\d.,:]+\\s*|\\d{1,9}(?:[.,]\\d{1,3})?\\s*){0,5}`,
        "gi"
      ),
      " "
    );
  });

  const withoutNoise = clean
    .replace(
      /\b(?:\d+(?:[.,]\d+)?\s+)?(?:(?:strik's\s+)?(?:marsepeintaart|slagroomtaart|cremetaart)|petit\s+four)[^€]{4,180}\s+€\s*[\d.,:]+(?:\s+\d+(?:[.,]\d+)?\s+€\s*[\d.,:]+(?:\s+€\s*[\d.,:]+)*)?/gi,
      ""
    )
    .replace(
      /\b(?:kleur\s+petit\s*fours?|foto\s*\/\s*logo|foto|logo|geschreven\s+tekst|tekst\s+op\s+(?:taart|gebak|cake|product)|tekst|vulling|voorsnijden)\s*:.*?(?=\s+(?:kleur\s+petit\s*fours?|foto\s*\/\s*logo|foto|logo|geschreven\s+tekst|tekst\s+op\s+(?:taart|gebak|cake|product)|tekst|vulling|voorsnijden)\s*:|\s+(?:\d+(?:[.,]\d+)?\s+)?(?:betaald|niet betaald|gewenste betaling|trial mode|click here|&euro;|€\s*[\d.,:]+\s+met referentie)\b|$)/gi,
      ""
    )
    .replace(/(?:€\s*)?[\d.,:]+\s*€/g, "")
    .replace(/\b(?:\d+(?:[.,]\d+)?\s+)?€\s*[\d.,:]+\b/g, "")
    .replace(/€+/g, "")
    .replace(/trial mode\s*[–-]\s*click here for more information/gi, "")
    .replace(/\btrial mode\b\s*[–-]?/gi, "")
    .replace(/click here for more information/gi, "")
    .replace(/betaald via\s+\[[^\]]+\]\.?/gi, "")
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, " ")
    .replace(/&euro;\s*[\d.,:]+\s+met referentie\s+\S+/gi, "")
    .replace(/€\s*[\d.,:]+\s+met referentie\s+\S+/gi, "")
    .replace(/\b(?:niet\s+)?betaald\s*!+/gi, "")
    .replace(/^\d+(?:[.,]\d+)?\s+/g, "")
    .replace(/\s+\d+(?:[.,]\d+)?$/g, "")
    .replace(/[–—-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const cleaned = stripEmbeddedDisplayDeliveryNoise(
    trimDisplayNoteToCustomerInstruction(withoutNoise)
  );

  if (isProductResidueDisplayNote(cleaned) || isReceiptNoteRemainder(cleaned)) {
    return "";
  }

  return cleaned;
}

function stripInternalRouteNotesFromDisplayNote(value: string) {
  return value
    .split(/\s+·\s+/)
    .filter(
      (part) => !/^\s*Vaste\s+(?:route|levertijd)\s*:?/i.test(part.trim())
    )
    .join(" · ")
    .replace(/\s+/g, " ")
    .trim();
}

function visibleReceiptNotes(receipt: ReceiptSummary, lines: ReceiptLine[]) {
  if (receipt.originalNotes !== undefined) return receipt.originalNotes ? [receipt.originalNotes] : [];
  return [receipt.customerNote]
    .map((note) =>
      note
        ? stripInternalRouteNotesFromDisplayNote(
            cleanReceiptDisplayNote(note, lines)
          )
        : ""
    )
    .filter(
      (note) =>
        note &&
        !/^geen aparte opmerking\.?$/i.test(note) &&
        !/^geen aparte logistieke waarschuwing\.?$/i.test(note)
    );
}

function isReceiptNoteRemainder(value: string) {
  const normalized = value
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

  return (
    /^(?:\d+\s*)?jaar!?\s*-?$/i.test(normalized) ||
    /^\d+(?:[.,]\d+)?\s*-?$/.test(normalized) ||
    /^-+$/.test(normalized)
  );
}

function ReceiptOverrideEditor({
  message,
  onSave,
  override,
  receipt,
}: Readonly<{
  message: string;
  onSave: (
    receipt: ReceiptSummary,
    draft: ReceiptOverrideDraft
  ) => Promise<void>;
  override: ReceiptOverrideSummary | null;
  receipt: ReceiptSummary;
}>) {
  const [draft, setDraft] = useState(() => draftForReceiptOverride(override));
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const hasSavedOverride = overrideHasValue(draftForReceiptOverride(override));

  async function saveDraft(nextDraft = draft) {
    setSaving(true);
    try {
      await onSave(receipt, nextDraft);
    } finally {
      setSaving(false);
    }
  }

  async function clearDraft() {
    const emptyDraft = emptyReceiptOverrideDraft();
    setDraft(emptyDraft);
    await saveDraft(emptyDraft);
  }

  return (
    <div className="border-b border-dashed border-[#d7d7d7] bg-white p-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-label="Bon aanpassen"
          title="Bon aanpassen"
          onClick={() => setOpen((current) => !current)}
          className="flex h-8 w-8 items-center justify-center border border-[#d7d7d7] bg-white text-[#111] transition hover:bg-[#f5f5f5]"
        >
          <PencilIcon />
        </button>
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {hasSavedOverride && (
            <span className="border border-[#111] bg-white px-1.5 py-0.5 text-[0.6rem] font-black uppercase tracking-normal text-[#111]">
              aangepast
            </span>
          )}
          {message && (
            <span className="truncate text-[0.64rem] font-normal tracking-normal text-[#555]">
              {message}
            </span>
          )}
        </div>
        {open && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => saveDraft()}
              className="min-h-8 border border-[#111] bg-[#111] px-2 text-[0.68rem] font-black tracking-normal text-white transition hover:bg-[#333] disabled:cursor-not-allowed disabled:opacity-50"
            >
              OK
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={clearDraft}
              className="min-h-8 border border-[#d7d7d7] bg-white px-2 text-[0.68rem] font-black tracking-normal text-[#111] transition hover:bg-[#f5f5f5] disabled:cursor-not-allowed disabled:opacity-50"
            >
              Wis
            </button>
          </div>
        )}
      </div>

      {open && (
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
          <label className="grid gap-1">
            <span className="text-[0.58rem] font-black uppercase tracking-normal text-[#555]">
              Tijd
            </span>
            <input
              value={draft.time}
              onChange={(event) =>
                setDraft((current) => ({ ...current, time: event.target.value }))
              }
              placeholder={receipt.time}
              className="h-8 border border-[#d7d7d7] bg-white px-2 text-xs font-bold tracking-normal text-[#111] outline-none focus:border-[#111]"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[0.58rem] font-black uppercase tracking-normal text-[#555]">
              Soort
            </span>
            <select
              value={draft.fulfillment}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  fulfillment: event.target.value as LogisticsFulfillment | "",
                  pickupLocation:
                    event.target.value === "bezorgen"
                      ? ""
                      : current.pickupLocation,
                }))
              }
              className="h-8 border border-[#d7d7d7] bg-white px-2 text-xs font-bold tracking-normal text-[#111] outline-none focus:border-[#111]"
            >
              <option value="">bon</option>
              <option value="bezorgen">bezorgen</option>
              <option value="afhalen">afhalen</option>
              <option value="onbekend">check</option>
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-[0.58rem] font-black uppercase tracking-normal text-[#555]">
              Adres
            </span>
            <input
              value={draft.deliveryAddress}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  deliveryAddress: event.target.value,
                }))
              }
              placeholder={receipt.deliveryAddress}
              className="h-8 border border-[#d7d7d7] bg-white px-2 text-xs font-bold tracking-normal text-[#111] outline-none focus:border-[#111]"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[0.58rem] font-black uppercase tracking-normal text-[#555]">
              Alternatief
            </span>
            <input
              value={draft.alternativeAddress}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  alternativeAddress: event.target.value,
                }))
              }
              placeholder={receipt.alternativeAddress || "geen alternatief"}
              className="h-8 border border-[#d7d7d7] bg-white px-2 text-xs font-bold tracking-normal text-[#111] outline-none focus:border-[#111]"
            />
          </label>
          <label className="grid gap-1">
            <span className="text-[0.58rem] font-black uppercase tracking-normal text-[#555]">
              Wordt gehaald bij
            </span>
            <select
              value={draft.pickupLocation}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  pickupLocation: event.target.value,
                  fulfillment: event.target.value ? "afhalen" : current.fulfillment,
                }))
              }
              className="h-8 border border-[#d7d7d7] bg-white px-2 text-xs font-bold tracking-normal text-[#111] outline-none focus:border-[#111]"
            >
              <option value="">geen winkel</option>
              <option value="Heyendaalseweg">HEY</option>
              <option value="Daalseweg">DAAL</option>
              <option value="Ziekerstraat">ZIEK</option>
              <option value="Lent">LENT</option>
            </select>
          </label>
          <label className="grid gap-1">
            <span className="text-[0.58rem] font-black uppercase tracking-normal text-[#555]">
              Notitie
            </span>
            <input
              value={draft.routeNote}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  routeNote: event.target.value,
                }))
              }
              placeholder="let op ophalen in die winkel"
              className="h-8 border border-[#d7d7d7] bg-white px-2 text-xs font-bold tracking-normal text-[#111] outline-none focus:border-[#111]"
            />
          </label>
        </div>
      )}
    </div>
  );
}

function fulfillmentSentenceFor(receipt: ReceiptSummary) {
  const fulfillment = receiptFulfillment(receipt);
  const time = receiptListTimeLabel(receipt);
  const rangeMatch = time.match(/^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/);

  if (fulfillment === "afhalen") {
    if (rangeMatch) {
      return `Wordt gehaald tussen ${rangeMatch[1]} en ${rangeMatch[2]}`;
    }
    if (time) return `Wordt gehaald om ${time}`;

    return "Wordt gehaald";
  }

  if (fulfillment === "bezorgen") {
    if (rangeMatch) {
      return `Wordt bezorgd voor ${rangeMatch[2]}`;
    }
    if (time) return `Wordt bezorgd om ${time}`;

    return "Wordt bezorgd";
  }

  return time ? `Tijd controleren: ${time}` : "Afhalen of bezorgen controleren";
}

function fulfillmentTargetFor(receipt: ReceiptSummary) {
  if (receiptFulfillment(receipt) === "afhalen") {
    return pickupLocationFor(receipt) || "Winkel controleren";
  }

  return receipt.alternativeAddress || receipt.deliveryAddress || receipt.address;
}

function weddingCakeReferenceForReceipt(
  receipt: ReceiptSummary,
  date: string
): WeddingCakeReceiptReference | null {
  const haystack = [
    receipt.customer,
    receipt.customerNote,
    receipt.internalNote,
    receipt.note,
    receipt.lines
      .map((line) => [line.articleNumber, line.description, line.note].join(" "))
      .join(" "),
  ].join(" ");
  const hasWeddingSignal =
    /\b(?:bruidstaart|bruidstaarten|bruids|bruidspaar|trouwtaart|trouwen)\b/i.test(
      haystack
    );
  const explicitCodeMatch = haystack.match(
    /\b(?:herkenningscode|bruidstaart\s*code|bruidstaartcode|trouwtaart\s*code|code)\s*[:#-]?\s*([A-Z0-9][A-Z0-9-]{2,24})\b/i
  );
  const compactCodeMatch = hasWeddingSignal
    ? haystack.match(/\b((?:BT|BR|BRUID|TAART|WED)[-\s]?\d{2,8})\b/i)
    : null;
  const code = (explicitCodeMatch?.[1] || compactCodeMatch?.[1] || "")
    .replace(/\s+/g, "-")
    .trim();
  const fallbackName = customerLastNameFor(receipt.customer);
  const search = code || (hasWeddingSignal ? fallbackName || receipt.customer : "");

  if (!search) return null;

  const params = new URLSearchParams();
  params.set("open", search);
  params.set("datum", date);

  return {
    search,
    code,
    href: `/bruidstaarten/overzicht?${params.toString()}`,
  };
}

function ReceiptFulfillmentBlock({
  receipt,
}: Readonly<{ receipt: ReceiptSummary }>) {
  const tone = receiptToneFor(receipt);
  const target = fulfillmentTargetFor(receipt);
  const panelTone =
    tone === "lent"
      ? "border-[#8fbc8c] bg-[#eef8ed]"
      : tone === "heyendaalseweg"
        ? "border-[#e5cf68] bg-[#fff7cf]"
        : tone === "ziekerstraat"
          ? "border-[#eeaaa3] bg-[#fff0ef]"
          : tone === "daalseweg"
            ? "border-[#8dbde9] bg-[#eef7ff]"
            : "border-[#c8c3bb] bg-[#f2f1ee]";

  return (
    <div className={`mt-5 border border-l-4 px-3 py-3 text-center ${panelTone}`}>
      {receipt.deliveryWarning && (
        <div role="status" className="mb-3 rounded-md border border-[#dfb251] bg-[#fff4cd] px-3 py-2 text-sm font-bold leading-snug text-[#704811]">
          <strong className="block">! Controleer bezorgadres</strong>
          {receipt.deliveryWarning.replace(/^Controleer bezorgadres:\s*/i, "")}
        </div>
      )}
      <p className="text-lg font-black leading-tight tracking-normal text-[#111] sm:text-xl">
        {fulfillmentSentenceFor(receipt)}
      </p>
      {target && (
        <p className="mt-1 whitespace-pre-line text-xl font-black leading-tight tracking-normal text-[#111] sm:text-2xl">
          {target}
        </p>
      )}
    </div>
  );
}

function ReceiptDetail({
  imageMatches,
  onDeleteReceipt,
  onDeleteWebshopImage,
  onUnlinkWebshopImageFromReceipt,
  onUploadManualWebshopImageForReceipt,
  onSaveReceiptOverride,
  override,
  overrideMessage,
  photoLinkMessage,
  photoPrintGroups,
  receipt,
  selectedPlan,
}: Readonly<{
  imageMatches: WebshopImageSummary[];
  onDeleteReceipt: (receipt: ReceiptSummary) => void;
  onDeleteWebshopImage: (image: WebshopImageSummary) => Promise<void>;
  onUnlinkWebshopImageFromReceipt: (
    image: WebshopImageSummary
  ) => Promise<void>;
  onUploadManualWebshopImageForReceipt: (
    receipt: ReceiptSummary,
    file: File
  ) => Promise<void>;
  onSaveReceiptOverride: (
    receipt: ReceiptSummary,
    draft: ReceiptOverrideDraft
  ) => Promise<void>;
  override: ReceiptOverrideSummary | null;
  overrideMessage: string;
  photoLinkMessage: string;
  photoPrintGroups?: PhotoPrintGroup[];
  receipt: ReceiptSummary | null;
  selectedPlan: DayPlan;
}>) {
  const manualPhotoInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingManualPhoto, setIsUploadingManualPhoto] = useState(false);

  async function handleManualPhotoChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file || !receipt) return;

    setIsUploadingManualPhoto(true);
    try {
      await onUploadManualWebshopImageForReceipt(receipt, file);
    } finally {
      setIsUploadingManualPhoto(false);
      event.target.value = "";
    }
  }

  if (!receipt) {
    return (
      <div className="flex h-[30rem] items-center justify-center rounded-lg border border-[#e8e4de] bg-white p-4 text-sm font-bold tracking-normal text-[#6b645b] shadow-sm">
        Geen contantbon geselecteerd.
      </div>
    );
  }

  const receiptNumber = receipt.receiptNumber || receipt.id;
  const displayLines = receipt.lines
    .map(normalizeKnownReceiptLine)
    .filter((line) => !shouldDropReceiptLine(line));
  const visibleNotes = visibleReceiptNotes(receipt, displayLines);
  const internalRouteNotes = receiptInternalRouteNotes(receipt);
  const showManualPhotoUpload =
    receiptNeedsManualPhotoUpload(receipt) &&
    !douglasDefaultLogoForReceipt(receipt);
  return (
    <article className="h-[30rem] overflow-y-auto rounded-sm border border-[#111] bg-[#f3f1ed] p-2 text-[#000] shadow-sm">
      <div className="min-h-full bg-white px-2 py-2 font-sans text-[#000] sm:px-3">
        <div className="border-2 border-[#111] border-b-8 bg-white px-3 py-2">
          <div className="grid items-start gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
            <div className="text-left">
              <p className="text-sm font-black leading-tight tracking-normal">
                Strik Patisserie BV
              </p>
              <p className="mt-1 text-xs font-black leading-tight tracking-normal">
                Ambachtsweg 4
              </p>
              <p className="text-xs font-black leading-tight tracking-normal">
                6581 AX&nbsp;&nbsp; MALDEN
              </p>
            </div>
            <div className="text-center">
              <h2 className="text-2xl font-black leading-none tracking-normal sm:text-3xl">
                Contantbon
              </h2>
              <p className="mt-1 text-[0.62rem] font-black uppercase tracking-normal">
                bon {receiptNumber}
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-sm font-black leading-tight tracking-normal">
                info@strik-patisserie.nl
              </p>
              <p className="mt-4 text-xs font-black leading-tight tracking-normal">
                NL36RABO0167935798
              </p>
            </div>
          </div>
        </div>

        <ReceiptAddressBlock receipt={receipt} selectedPlan={selectedPlan} />

        {!isSpecialSchoolChildReceipt(receipt) &&
          !isSpecialProCollegeChildReceipt(receipt) && (
            <div className="flex justify-end border-b border-dashed border-[#e0dbd4] bg-white px-3 py-2">
              <button
                type="button"
                onClick={() => onDeleteReceipt(receipt)}
                className="min-h-8 rounded-lg border border-[#e1aa9f] bg-[#fff2ef] px-2.5 text-[0.62rem] font-black text-[#a73d2e] transition hover:bg-[#ffe9e4]"
              >
                Hele bon verwijderen
              </button>
            </div>
          )}

        <ReceiptOverrideEditor
          key={`${receipt.id}-${override?.updatedAt || "nieuw"}`}
          message={overrideMessage}
          onSave={onSaveReceiptOverride}
          override={override}
          receipt={receipt}
        />

        <div className="bg-white px-3 pb-3 pt-6">
          <table className="w-full border-collapse text-[0.72rem] tracking-normal text-[#000]">
            <thead>
              <tr className="border-b-2 border-[#c9c9c9] text-left font-normal">
                <th className="w-14 pb-1 font-normal">Aantal</th>
                <th className="w-20 pb-1 font-normal">Artikel</th>
                <th className="pb-1 font-normal">Artikelomschrijving</th>
                <th className="w-20 pb-1 text-right font-normal">Prijs incl.</th>
                <th className="w-24 pb-1 text-right font-normal">Totaal</th>
              </tr>
            </thead>
            <tbody>
              {displayLines.map((line, index) => {
                const total = receiptLineTotal(line);
                const optionLine = isProductOptionLine(line);

                return (
                  <tr
                    key={`${receipt.id}-line-${index}`}
                    className={`align-top ${
                      optionLine ? "font-normal italic" : "font-bold"
                    }`}
                  >
                    <td className="py-0.5 pr-2 text-right tabular-nums">
                      {line.quantity}
                    </td>
                    <td className="py-0.5 pr-2 font-normal tabular-nums text-[#333]">
                      {line.catalogArticleNumber || line.articleNumber || ""}
                    </td>
                    <td className="py-0.5 pr-2">
                      <span>{line.description}</span>
                      {line.note && (
                        <span className="mt-0.5 block text-[0.64rem] font-normal leading-tight text-[#333]">
                          <span className="whitespace-pre-line">{line.note}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-0.5 text-right font-normal tabular-nums">
                      {line.unitPrice !== undefined
                        ? formatReceiptMoney(line.unitPrice)
                        : ""}
                    </td>
                    <td className="py-0.5 text-right font-normal tabular-nums">
                      {total !== undefined ? formatReceiptMoney(total) : ""}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <div className="mt-2 border-t-2 border-[#c9c9c9] pt-2">
            <div className="ml-auto grid w-full max-w-xs grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1 text-sm tracking-normal">
              <span className="font-bold">Totaalprijs</span>
              <span className="text-right font-normal tabular-nums">
                {receipt.value ? formatReceiptMoney(receipt.value) : "intern"}
              </span>
            </div>
          </div>

          {visibleNotes.length > 0 && (
            <div className="mt-4 border-t border-[#d0d0d0] px-2 py-2 text-center">
              {visibleNotes.map((note, index) => (
                <p
                  key={`${receipt.id}-note-${index}`}
                  className="whitespace-pre-line text-xs font-normal italic leading-snug tracking-normal text-[#333]"
                >
                  {note}
                </p>
              ))}
            </div>
          )}
          <ReceiptFulfillmentBlock receipt={receipt} />
          {internalRouteNotes.length > 0 && (
            <div className="mt-2 border border-dashed border-[#d7d1c8] bg-[#faf8f5] px-2 py-1.5 text-[0.62rem] font-bold leading-snug tracking-normal text-[#8a8178]">
              <span className="mr-1 font-black uppercase text-[#6b645b]">
                Route
              </span>
              {internalRouteNotes.join(" · ")}
            </div>
          )}
          <WebshopImageBlock
            images={imageMatches}
            printGroups={photoPrintGroups}
            onDelete={onDeleteWebshopImage}
            onUnlink={onUnlinkWebshopImageFromReceipt}
            receipt={receipt}
          />
          {showManualPhotoUpload && (
            <div className="border-b border-dashed border-[#d7d7d7] bg-[#fff8d8] p-3">
              <input
                ref={manualPhotoInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                className="hidden"
                onChange={(event) => void handleManualPhotoChange(event)}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-black uppercase tracking-normal text-[#6f5212]">
                    Logo of foto uit e-mail
                  </p>
                  <p className="mt-0.5 text-[0.65rem] font-bold tracking-normal text-[#6f5212]">
                    Wordt gekoppeld aan {receipt.customer} · levering {formatReceiptDateLabel(selectedPlan.date)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={isUploadingManualPhoto}
                  onClick={() => manualPhotoInputRef.current?.click()}
                  className="min-h-8 border border-[#1a1815] bg-[#1a1815] px-2.5 text-[0.62rem] font-black uppercase tracking-normal text-white transition hover:bg-[#3b352f] disabled:cursor-wait disabled:opacity-60"
                >
                  {isUploadingManualPhoto ? "Uploaden" : "Handmatig uploaden"}
                </button>
              </div>
              {photoLinkMessage && (
                <p className="mt-1 truncate text-[0.65rem] font-bold tracking-normal text-[#6f5212]">
                  {photoLinkMessage}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function LearningPanel({
  feedback,
  isSaving,
  learningSignals,
  logisticsAdvice,
  message,
  onAddTeamMember,
  onBusDepartureChange,
  onFeedbackChange,
  onPressureChange,
  onRemoveTeamMember,
  onSave,
  onTeamMemberNameChange,
  onTeamTimeChange,
  operationsDraft,
  pressureOverride,
  recentDayFeedback,
  routeLearning,
  selectedPlan,
}: Readonly<{
  feedback: string;
  isSaving: boolean;
  learningSignals: string[];
  logisticsAdvice: LogisticsAdvice;
  message: string;
  onAddTeamMember: () => void;
  onBusDepartureChange: (bus: BusId, value: string) => void;
  onFeedbackChange: (value: string) => void;
  onPressureChange: (value: LogisticsLoadPressure | "") => void;
  onRemoveTeamMember: (memberId: string) => void;
  onSave: () => void;
  onTeamMemberNameChange: (memberId: string, value: string) => void;
  onTeamTimeChange: (field: "teamStartTime" | "teamEndTime", value: string) => void;
  operationsDraft: OperationsDraft;
  pressureOverride: LogisticsLoadPressure | "";
  recentDayFeedback: DayFeedbackSummary[];
  routeLearning: RouteLearningSummary | null;
  selectedPlan: DayPlan;
}>) {
  const learnedStops = routeLearning?.stops.slice(0, 6) || [];
  const learnedPairs = routeLearning?.pairs.slice(0, 4) || [];
  const savedOperationsCount = recentDayFeedback.filter(
    (item) => item.operations
  ).length;

  return (
    <section className="grid gap-3 md:grid-cols-[minmax(0,1.15fr)_minmax(18rem,0.85fr)]">
      <div className="grid gap-3">
        <div className="rounded-lg border border-[#d6e5d8] bg-[#f6faf4] p-3 shadow-sm sm:p-4">
          <p className="text-[0.68rem] font-black uppercase tracking-normal text-[#6f7d68]">
            Richtlijn startteam · {selectedPlan.title}
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <AdviceMetric label="Start" value={logisticsAdvice.teamStartTime} />
            <AdviceMetric
              label="Bezetting"
              value={`${logisticsAdvice.teamSize} pers`}
            />
          </div>
          <p className="mt-3 text-xs font-bold tracking-normal text-[#6f7d68]">
            {logisticsAdvice.reason}
          </p>
        </div>

        <div className="rounded-lg border border-[#e8e4de] bg-white p-3 shadow-sm sm:p-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black tracking-normal text-[#1a1815]">
                Logistiek logboek
              </h2>
              <p className="text-xs font-bold tracking-normal text-[#8a8178]">
                {savedOperationsCount} dag(en) met teamdata in geheugen
              </p>
            </div>
            <button
              type="button"
              aria-label="Feedback opslaan"
              title="Feedback opslaan"
              disabled={isSaving}
              onClick={onSave}
              className="flex h-9 w-9 items-center justify-center border border-[#d6e5d8] bg-[#f6faf4] text-sm font-black text-[#1a1815] shadow-sm transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              OK
            </button>
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="grid gap-2">
              <p className="text-[0.68rem] font-black uppercase tracking-normal text-[#8a8178]">
                Vertrek
              </p>
              {(["A", "B"] as BusId[]).map((bus) => (
                <label
                  key={bus}
                  className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-2 text-xs font-black tracking-normal text-[#6b645b]"
                >
                  {newYearVehicleName(selectedPlan.date, `Bus ${bus}`)}
                  <input
                    type="time"
                    value={operationsDraft.busDepartures[bus]}
                    onChange={(event) =>
                      onBusDepartureChange(bus, event.target.value)
                    }
                    className="min-h-10 border border-[#e8e4de] bg-[#faf8f5] px-2 text-sm font-black tracking-normal text-[#1a1815] outline-none focus:border-[#ef5737]"
                  />
                </label>
              ))}
            </div>

            <div className="grid gap-2">
              <p className="text-[0.68rem] font-black uppercase tracking-normal text-[#8a8178]">
                Team
              </p>
              <label className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-2 text-xs font-black tracking-normal text-[#6b645b]">
                Start
                <input
                  type="time"
                  value={operationsDraft.teamStartTime}
                  onChange={(event) =>
                    onTeamTimeChange("teamStartTime", event.target.value)
                  }
                  className="min-h-10 border border-[#e8e4de] bg-[#faf8f5] px-2 text-sm font-black tracking-normal text-[#1a1815] outline-none focus:border-[#ef5737]"
                />
              </label>
              <label className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-2 text-xs font-black tracking-normal text-[#6b645b]">
                Klaar
                <input
                  type="time"
                  value={operationsDraft.teamEndTime}
                  onChange={(event) =>
                    onTeamTimeChange("teamEndTime", event.target.value)
                  }
                  className="min-h-10 border border-[#e8e4de] bg-[#faf8f5] px-2 text-sm font-black tracking-normal text-[#1a1815] outline-none focus:border-[#ef5737]"
                />
              </label>
            </div>
          </div>

          <div className="mt-3 border-t border-[#e8e4de] pt-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[0.68rem] font-black uppercase tracking-normal text-[#8a8178]">
                Personen
              </p>
              <button
                type="button"
                onClick={onAddTeamMember}
                className="border border-[#d6e5d8] bg-[#f6faf4] px-2 py-1 text-xs font-black tracking-normal text-[#1a1815] transition hover:bg-white"
              >
                + persoon
              </button>
            </div>
            <div className="mt-2 grid gap-2">
              {operationsDraft.teamMembers.map((member, index) => (
                <div
                  key={member.id}
                  className="grid grid-cols-[minmax(0,1fr)_2rem] gap-2"
                >
                  <input
                    type="text"
                    value={member.name}
                    onChange={(event) =>
                      onTeamMemberNameChange(member.id, event.target.value)
                    }
                    placeholder={`Pers ${index + 1}`}
                    className="min-h-10 border border-[#e8e4de] bg-[#faf8f5] px-2 text-sm font-black tracking-normal text-[#1a1815] outline-none focus:border-[#ef5737]"
                  />
                  <button
                    type="button"
                    aria-label="Persoon verwijderen"
                    title="Persoon verwijderen"
                    onClick={() => onRemoveTeamMember(member.id)}
                    className="flex h-10 items-center justify-center border border-[#e8e4de] bg-white text-sm font-black text-[#8a8178] transition hover:border-[#1a1815] hover:text-[#1a1815]"
                  >
                    -
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-4 border border-[#e8e4de] bg-[#faf8f5] p-1">
            {pressureOptions.map((option) => {
              const active = pressureOverride === option.value;

              return (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onPressureChange(option.value)}
                  className={`min-h-9 px-1 text-xs font-black tracking-normal transition ${
                    active
                      ? "bg-[#1a1815] text-white"
                      : "bg-white text-[#6b645b] hover:bg-[#f6faf4]"
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <textarea
            value={feedback}
            onChange={(event) => onFeedbackChange(event.target.value)}
            placeholder={selectedPlan.date === "2026-12-31" ? "Bijv. de Oscar bus vertrok later door de extra lading..." : "Bijv. bus B moest later weg door ijsvolume..."}
            className="mt-3 min-h-24 w-full resize-y border border-[#e8e4de] bg-[#faf8f5] p-3 text-sm font-bold leading-snug tracking-normal text-[#1a1815] outline-none focus:border-[#ef5737]"
          />
          {message && (
            <p className="mt-2 text-xs font-bold tracking-normal text-[#6b645b]">
              {message}
            </p>
          )}
        </div>
      </div>

      <div className="rounded-lg border border-[#d6e5d8] bg-[#f6faf4] p-3 shadow-sm sm:p-4">
        <p className="text-xs font-black uppercase tracking-normal text-[#4a6d5a]">
          Leersignalen · {selectedPlan.title}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {learningSignals.map((signal) => (
            <span
              key={signal}
              className="border border-[#d6e5d8] bg-white px-2 py-1 text-xs font-black tracking-normal text-[#1a1815]"
            >
              {signal}
            </span>
          ))}
        </div>

        <div className="mt-4 border-t border-[#d6e5d8] pt-3">
          <p className="text-xs font-black uppercase tracking-normal text-[#4a6d5a]">
            Routegeheugen · {routeLearning?.observationCount || 0} routes
          </p>
          <div className="mt-2 grid gap-2">
            {learnedStops.length ? (
              learnedStops.map((stop) => (
                <div
                  key={stop.key}
                  className="border border-[#d6e5d8] bg-white px-2 py-1.5"
                >
                  <p className="truncate text-xs font-black tracking-normal text-[#1a1815]">
                    {stop.label}
                  </p>
                  <p className="truncate text-[0.68rem] font-bold tracking-normal text-[#6b645b]">
                    {newYearVehicleName(selectedPlan.date, stop.preferredVehicle || "bus check")} · {stop.samples}x
                  </p>
                </div>
              ))
            ) : (
              <p className="text-xs font-bold tracking-normal text-[#6b645b]">
                Nog geen handmatige routevolgordes opgeslagen.
              </p>
            )}
          </div>
          {learnedPairs.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {learnedPairs.map((pair) => (
                <span
                  key={pair.key}
                  className="border border-[#d6e5d8] bg-white px-2 py-1 text-[0.68rem] font-black tracking-normal text-[#1a1815]"
                >
                  {pair.fromLabel}
                  {" -> "}
                  {pair.toLabel}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function AdviceMetric({
  label,
  value,
}: Readonly<{
  label: string;
  value: string;
}>) {
  return (
    <div className="rounded-md border border-[#d6e5d8] bg-white px-2 py-2">
      <p className="text-[0.62rem] font-black uppercase tracking-normal text-[#8a8178]">
        {label}
      </p>
      <p className="mt-1 text-lg font-black tracking-normal text-[#1a1815]">
        {value}
      </p>
    </div>
  );
}

function PencilIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.2"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5z" />
    </svg>
  );
}

function BatchDayButton({
  active,
  alert = false,
  date,
  disabled = false,
  label,
  loading = false,
  onClick,
  status,
  importedAt,
}: Readonly<{
  active: boolean;
  alert?: boolean;
  date: string;
  disabled?: boolean;
  label: string;
  loading?: boolean;
  onClick: () => void;
  status?: BatchStatus;
  importedAt?: string;
}>) {
  const tone = alert
    ? "border-[#dc8c7b] bg-[#fde5df] text-[#923a2a]"
    : status === "definitief"
      ? "border-[#a8c4a6] bg-[#e4eee0] text-[#244b32]"
      : status === "prognose"
        ? "border-[#9ebbd4] bg-[#e4f0fa] text-[#244f70]"
        : "border-[#ddd8d1] bg-[#f1efec] text-[#6b645b]";

  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      title={`${label} · ${formatDateLabel(date)}${status ? ` · ${status}` : ""}${importedAt ? ` · ingeladen op ${formatDateTimeLabel(importedAt)}` : ""}`}
      className={`${styles.dayButton} ${tone}`}
    >
      <span className="block text-sm font-black leading-none tracking-normal">
        {loading ? "Ophalen..." : label}
      </span>
      <span className="mt-1 block text-[0.62rem] font-bold leading-none opacity-70">
        {formatDateLabel(date)}
      </span>
    </button>
  );
}

function RefreshButton({
  disabled,
  loading,
  onClick,
}: Readonly<{
  disabled: boolean;
  loading: boolean;
  onClick: () => void;
}>) {
  return (
    <button
      type="button"
      aria-label="Bonnen opnieuw ophalen"
      title="Bonnen opnieuw ophalen"
      disabled={disabled}
      onClick={onClick}
      className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#e8e4de] bg-white text-[#1a1815] shadow-sm transition hover:bg-[#faf8f5] disabled:cursor-not-allowed disabled:opacity-50"
    >
      <RefreshIcon spinning={loading} />
    </button>
  );
}

function MarzipanPhotoPrintButton({
  count,
  allPrinted,
  disabled,
  onClick,
}: Readonly<{
  count: number;
  allPrinted: boolean;
  disabled: boolean;
  onClick: () => void;
}>) {
  return (
    <button
      type="button"
      aria-label="Fotoprint en cijferprints"
      title={allPrinted ? "Printstudio · foto’s herdrukken of cijferprint maken" : `Printstudio · ${count} foto’s nog te printen · cijfer & tekst ontwerpen`}
      disabled={disabled}
      onClick={onClick}
      className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#e8e4de] bg-white text-[#1a1815] shadow-sm transition hover:bg-[#faf8f5] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <PhotoSheetIcon />
      {allPrinted && <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#2d6b43] text-[0.6rem] font-black text-white">✓</span>}
      {count > 0 && (
        <span className="absolute -right-1 -top-1 min-w-4 rounded-full border border-[#1a1815] bg-[#1a1815] px-1 text-center text-[0.56rem] font-black leading-4 tracking-normal text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </button>
  );
}

function WrittenTextPrintButton({
  count,
  disabled,
  onClick,
}: Readonly<{
  count: number;
  disabled: boolean;
  onClick: () => void;
}>) {
  return (
    <button
      type="button"
      aria-label="Geschreven teksten controleren"
      title="Geschreven teksten controleren"
      disabled={disabled}
      onClick={onClick}
      className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-[#e8e4de] bg-white text-[#1a1815] shadow-sm transition hover:bg-[#faf8f5] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <TextSheetIcon />
      {count > 0 && (
        <span className="absolute -right-1 -top-1 min-w-4 rounded-full border border-[#1a1815] bg-[#1a1815] px-1 text-center text-[0.56rem] font-black leading-4 tracking-normal text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </button>
  );
}

function RouteRecalculateButton({
  disabled,
  onClick,
}: Readonly<{
  disabled: boolean;
  onClick: () => void;
}>) {
  return (
    <button
      type="button"
      aria-label="Herbereken automatisch"
      title="Herbereken automatisch"
      disabled={disabled}
      onClick={onClick}
      className={styles.routeAction}
    >
      <RefreshIcon spinning={false} />
    </button>
  );
}

function RouteConfirmButton({
  disabled,
  state,
  onClick,
}: Readonly<{
  disabled: boolean;
  state: RouteSaveState;
  onClick: () => void;
}>) {
  const saved = state === "saved";
  const saving = state === "saving";
  const label = saved ? "Route opgeslagen" : saving ? "Route opslaan…" : "Route opslaan";
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-busy={saving}
        title={saved ? "Route opgeslagen" : "Route opslaan en routegeheugen bijwerken"}
        disabled={disabled}
        onClick={onClick}
        className={styles.routeAction}
        data-saved={saved || undefined}
      >
        {saved ? <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round"><path d="m5 12 4 4L19 6" /></svg>
          : saving ? <RefreshIcon spinning /> : <SaveIcon />}
      </button>
      <span role="status" className="sr-only">{saved ? "Route opgeslagen" : ""}</span>
    </>
  );
}

function RoutePrintButton({
  disabled,
  label,
  onClick,
}: Readonly<{
  disabled?: boolean;
  label: string;
  onClick: () => void;
}>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={styles.busAction}
    >
      <PrintIcon />
    </button>
  );
}

function ReceiptPrintButton({
  disabled,
  label,
  onClick,
}: Readonly<{
  disabled?: boolean;
  label: string;
  onClick: () => void;
}>) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center border border-[#d7d1c8] bg-white text-[#1a1815] shadow-sm transition hover:border-[#1a1815] hover:bg-[#faf8f5] disabled:cursor-not-allowed disabled:opacity-40"
    >
      <PrintIcon />
    </button>
  );
}

function cleanManagedPreparationArticleNumber(value: string) {
  return value
    .toUpperCase()
    .replace(/,/g, ".")
    .replace(/\s+/g, "")
    .replace(/[^A-Z0-9.]/g, "")
    .slice(0, 24);
}

function PreparationProductsModal({
  category,
  isSaving,
  message,
  onClose,
  onSave,
  products,
}: Readonly<{
  category: PreparationCategory;
  isSaving: boolean;
  message: string;
  onClose: () => void;
  onSave: (
    category: PreparationCategory,
    products: PreparationProductSummary[]
  ) => Promise<boolean>;
  products: PreparationProductSummary[];
}>) {
  const [draft, setDraft] = useState<PreparationProductSummary[]>(() =>
    products.filter((product) => product.category === category)
  );
  const [articleNumber, setArticleNumber] = useState("");
  const [articleName, setArticleName] = useState("");
  const [validationMessage, setValidationMessage] = useState("");
  const listLabel = category === "bakkerij" ? "Bakkerijlijst" : "Logistieklijst";

  useEffect(() => {
    setDraft(products.filter((product) => product.category === category));
  }, [category, products]);

  function addProduct() {
    const number = cleanManagedPreparationArticleNumber(articleNumber);
    const name = articleName.replace(/\s+/g, " ").trim();

    if (!/^(?:(?:\d{3,9}|[A-Z]{1,4}\d{3,9})(?:\.[A-Z0-9]{1,8})?|\.[A-Z0-9]{1,8})$/.test(number)) {
      setValidationMessage("Vul een geldig, volledig artikelnummer in.");
      return;
    }
    if (!name) {
      setValidationMessage("Vul ook de artikelnaam in.");
      return;
    }
    if (draft.some((product) => product.articleNumber === number)) {
      setValidationMessage(`${number} staat al in de ${listLabel.toLowerCase()}.`);
      return;
    }

    setDraft((current) =>
      [
        ...current,
        {
          id: `preparation:${category}:${number}`,
          category,
          articleNumber: number,
          articleName: name,
          updatedAt: new Date().toISOString(),
        },
      ].sort((first, second) =>
        first.articleNumber.localeCompare(second.articleNumber, "nl-NL", {
          numeric: true,
        })
      )
    );
    setArticleNumber("");
    setArticleName("");
    setValidationMessage("");
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4">
      <section
        aria-labelledby="preparation-products-title"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#d7cec4] bg-[#fbf9f5] shadow-2xl"
      >
        <header className="flex items-start justify-between gap-3 border-b border-[#e8e1d8] px-4 py-3 sm:px-5">
          <div>
            <p className="text-[0.62rem] font-black uppercase tracking-[0.14em] text-[#6f836b]">
              Voorbereidingslijst
            </p>
            <h2
              id="preparation-products-title"
              className="mt-0.5 text-xl font-black tracking-normal text-[#1a1815] sm:text-2xl"
            >
              {listLabel} beheren
            </h2>
            <p className="mt-1 text-xs font-semibold leading-snug text-[#6b645b]">
              Het artikelnummer wordt exact gematcht. De naam is alleen een
              extra controle en mag op de bon iets afwijken.
            </p>
          </div>
          <button
            type="button"
            aria-label="Sluiten"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#d7cec4] bg-white text-base font-black text-[#4a4540]"
          >
            ×
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3 sm:px-5">
          <div className="grid gap-1.5">
            {draft.map((product) => (
              <div
                key={product.articleNumber}
                className="grid grid-cols-[6.8rem_minmax(0,1fr)_2rem] items-center gap-2 rounded-xl border border-[#e6dfd6] bg-white px-2.5 py-2"
              >
                <span className="text-[0.7rem] font-black tabular-nums text-[#31523b]">
                  {product.articleNumber}
                </span>
                <span className="truncate text-[0.76rem] font-bold tracking-normal text-[#1a1815]">
                  {product.articleName}
                </span>
                <button
                  type="button"
                  aria-label={`${product.articleName} verwijderen`}
                  title={`Uit de ${listLabel.toLowerCase()} verwijderen`}
                  onClick={() => {
                    setDraft((current) =>
                      current.filter((item) => item.id !== product.id)
                    );
                    setValidationMessage("");
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-black text-[#9b2d1f] transition hover:bg-[#fff0eb]"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <div className="mt-3 rounded-2xl border border-[#cfdacb] bg-[#eef4eb] p-3">
            <p className="text-[0.62rem] font-black uppercase tracking-[0.12em] text-[#52654f]">
              Artikel toevoegen
            </p>
            <div className="mt-2 grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
              <input
                aria-label="Artikelnummer"
                inputMode="text"
                value={articleNumber}
                onChange={(event) => {
                  setArticleNumber(
                    cleanManagedPreparationArticleNumber(event.target.value)
                  );
                  setValidationMessage("");
                }}
                placeholder="Bijv. 20100.686"
                className="h-10 min-w-0 rounded-xl border border-[#c9d2c5] bg-white px-3 text-sm font-black tabular-nums outline-none focus:border-[#6f836b]"
              />
              <input
                aria-label="Artikelnaam"
                value={articleName}
                onChange={(event) => {
                  setArticleName(event.target.value);
                  setValidationMessage("");
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Enter") return;
                  event.preventDefault();
                  addProduct();
                }}
                placeholder="Artikelnaam ter controle"
                className="h-10 min-w-0 rounded-xl border border-[#c9d2c5] bg-white px-3 text-sm font-bold outline-none focus:border-[#6f836b]"
              />
              <button
                type="button"
                onClick={addProduct}
                className="h-10 rounded-xl bg-[#31523b] px-4 text-xs font-black text-white"
              >
                + Toevoegen
              </button>
            </div>
            {validationMessage && (
              <p className="mt-2 text-xs font-bold text-[#a43d28]">
                {validationMessage}
              </p>
            )}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e8e1d8] bg-white px-4 py-3 sm:px-5">
          <p className="text-xs font-semibold text-[#6b645b]">
            {message || `${draft.length} producten in de ${listLabel.toLowerCase()}`}
          </p>
          <div className="ml-auto flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl border border-[#d7cec4] bg-white px-4 text-xs font-black text-[#4a4540]"
            >
              Annuleren
            </button>
            <button
              type="button"
              disabled={isSaving || draft.length === 0}
              onClick={() => void onSave(category, draft)}
              className="h-10 rounded-xl bg-[#1a1815] px-4 text-xs font-black text-white disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSaving ? "Opslaan..." : "Lijst opslaan"}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}

function PreparationPrintButton({
  printDisabled,
  onManage,
  onSelect,
}: Readonly<{
  printDisabled?: boolean;
  onManage: (category: PreparationCategory) => void;
  onSelect: (category: PreparationCategory) => void;
}>) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-label="Voorbereidingslijst openen"
        title="Voorbereidingslijst openen"
        onClick={() => setOpen((current) => !current)}
        className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-[#e8e4de] bg-[#faf8f5] text-[#6b645b] shadow-sm transition hover:bg-white"
      >
        <PreparationIcon />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 grid min-w-48 gap-1 rounded-xl border border-[#d7d1c8] bg-white p-1 shadow-lg">
          {(["bakkerij", "logistiek"] as PreparationCategory[]).map(
            (category) => (
              <button
                key={category}
                type="button"
                disabled={printDisabled}
                onClick={() => {
                  setOpen(false);
                  onSelect(category);
                }}
                className="min-h-8 rounded-lg px-2 text-left text-[0.68rem] font-black uppercase tracking-normal text-[#1a1815] transition hover:bg-[#faf8f5] disabled:cursor-not-allowed disabled:opacity-35"
              >
                {preparationCategories[category].shortLabel}
              </button>
            )
          )}
          {(["bakkerij", "logistiek"] as PreparationCategory[]).map(
            (category, index) => (
              <button
                key={`manage-${category}`}
                type="button"
                onClick={() => {
                  setOpen(false);
                  onManage(category);
                }}
                className={`min-h-8 rounded-lg px-2 text-left text-[0.68rem] font-bold tracking-normal text-[#6b645b] transition hover:bg-[#faf8f5] hover:text-[#1a1815] ${
                  index === 0 ? "border-t border-[#eee9e2]" : ""
                }`}
              >
                {category === "bakkerij"
                  ? "Bakkerijlijst beheren"
                  : "Logistieklijst beheren"}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}

function RouteDropLine({
  position = "before",
}: Readonly<{
  position?: "before" | "after";
}>) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute left-0 right-0 z-10 h-1 rounded-full bg-[#2fbf71] shadow-[0_0_0_2px_rgba(47,191,113,0.22)] ${
        position === "after" ? "-bottom-1" : "-top-1"
      }`}
    >
      <span className="absolute -left-1 -top-1 h-3 w-3 rounded-full border-2 border-white bg-[#2fbf71]" />
    </span>
  );
}

function GripIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      className="h-3.5 w-3.5"
      aria-hidden="true"
      fill="currentColor"
    >
      <circle cx="5" cy="3" r="1" />
      <circle cx="11" cy="3" r="1" />
      <circle cx="5" cy="8" r="1" />
      <circle cx="11" cy="8" r="1" />
      <circle cx="5" cy="13" r="1" />
      <circle cx="11" cy="13" r="1" />
    </svg>
  );
}

function SaveIcon() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.2"
    >
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" />
      <path d="M17 21v-8H7v8" />
      <path d="M7 3v5h8" />
    </svg>
  );
}

function CalendarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[1.1rem] w-[1.1rem]"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M8 3v4M16 3v4M3.5 9.5h17" />
      <path d="M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01" />
    </svg>
  );
}

function SchoolIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M3 21h18M5 21V9h14v12M3 9l9-6 9 6" />
      <path d="M9 21v-5h6v5M8 12h.01M12 12h.01M16 12h.01" />
    </svg>
  );
}

function GiftIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 shrink-0"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.9"
    >
      <path d="M3 9h18v12H3zM2 5h20v4H2zM12 5v16" />
      <path d="M12 5H7.8C6.2 5 5 4.2 5 3.1 5 2 6 1.4 7.2 1.7 9.2 2.1 10.8 3.5 12 5Z" />
      <path d="M12 5h4.2C17.8 5 19 4.2 19 3.1 19 2 18 1.4 16.8 1.7 14.8 2.1 13.2 3.5 12 5Z" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5 shrink-0"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.2"
    >
      <path d="M10.2 4.2 2.6 18a2 2 0 0 0 1.8 3h15.2a2 2 0 0 0 1.8-3L13.8 4.2a2 2 0 0 0-3.6 0Z" />
      <path d="M12 9v5M12 18h.01" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-3.5 w-3.5 shrink-0"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function PhotoSheetIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[1.35rem] w-[1.35rem]"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
    >
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.5" />
      <path d="m21 15-4.5-4.5L7 19" />
      <path d="m14 19-3.5-3.5" />
    </svg>
  );
}

function TextSheetIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[1.35rem] w-[1.35rem]"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    >
      <text
        x="4"
        y="17"
        fill="currentColor"
        stroke="none"
        fontFamily="Snell Roundhand, Apple Chancery, Segoe Script, cursive"
        fontSize="18"
        fontStyle="italic"
        fontWeight="600"
      >
        A
      </text>
      <path d="M6 19.2c3.4-1.1 7.3-.2 11.6-1.5 1.1-.3 1.9-.8 2.4-1.4" />
    </svg>
  );
}

function PreparationIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[1.35rem] w-[1.35rem]"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
    >
      <path d="M9 3h6l1 2h3v16H5V5h3l1-2z" />
      <path d="M9 8h6" />
      <path d="M8 13h3" />
      <path d="M8 17h3" />
      <path d="m15 13 1.5 1.5L20 11" />
      <path d="m15 17 1.5 1.5L20 15" />
    </svg>
  );
}

function PrintIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
    >
      <path d="M6 9V3h12v6" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <path d="M6 14h12v7H6z" />
      <path d="M18 12h.01" />
    </svg>
  );
}

function RefreshIcon({ spinning }: Readonly<{ spinning: boolean }>) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={`h-[1.35rem] w-[1.35rem] ${spinning ? "animate-spin" : ""}`}
      aria-hidden="true"
    >
      <path
        d="M20 6v5h-5M4 18v-5h5M18.3 10A7 7 0 0 0 6.7 7M5.7 14A7 7 0 0 0 17.3 17"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
      />
    </svg>
  );
}
