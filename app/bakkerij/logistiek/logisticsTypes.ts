import type { RouteHistoryDay } from "./routeHistory";
import type {AddressLocation,RoadRoute} from "./roadRouting";
export type LogisticsBatchStatus =
  | "wacht"
  | "prognose"
  | "definitief"
  | "handmatig"
  | "historie";

export type LogisticsBatchSource = "gmail" | "manual";

export type LogisticsFulfillment = "bezorgen" | "afhalen" | "onbekend";

export type LogisticsLoadPressure = "laag" | "middel" | "hoog";

export type LogisticsTeamMember = {
  id: string;
  name: string;
};

export type LogisticsDayOperations = {
  busDepartures?: Partial<Record<"A" | "B", string>>;
  teamStartTime?: string;
  teamEndTime?: string;
  teamMembers?: LogisticsTeamMember[];
};

export type LogisticsReceiptLine = {
  articleNumber?: string;
  catalogArticleNumber?: string;
  quantity: string;
  description: string;
  note?: string;
  unitPrice?: number;
};

export type LogisticsPreparationProduct = {
  id: string;
  category: "bakkerij" | "logistiek";
  articleNumber: string;
  articleName: string;
  updatedAt: string;
};

export type LogisticsAcquisitionStop = {
  id: string;
  company: string;
  attention: string;
  street: string;
  postalCode: string;
  city: string;
  routeCluster:
    | "center"
    | "station"
    | "east"
    | "south"
    | "dukenburg"
    | "west"
    | "west-hightech"
    | "north"
    | "beuningen-weurt";
};

export type LogisticsAcquisitionDelivery = {
  stopId: string;
  date: string;
  routeId: string;
  routeTitle: string;
  vehicle: string;
  deliveredAt: string;
};

export type LogisticsAcquisitionCampaign = {
  id: string;
  title: string;
  startDate: string;
  endDate: string;
  stops: LogisticsAcquisitionStop[];
  deliveries: LogisticsAcquisitionDelivery[];
  updatedAt: string;
};

export type LogisticsReceipt = {
  oliebollenLoad?: string;
  oliebollenRound?: number;
  businessOrderId?: string;
  id: string;
  receiptNumber: string;
  time: string;
  customer: string;
  address: string;
  deliveryAddress: string;
  alternativeAddress?: string;
  fulfillment?: LogisticsFulfillment;
  pickupLocation?: string;
  route: string;
  tags: string[];
  value?: number;
  note: string;
  customerNote: string;
  /** Original note lines from the PDF, before interpretation or display cleanup. */
  originalNotes?: string;
  deliveryWarning?: string;
  internalNote: string;
  lines: LogisticsReceiptLine[];
};

export type LogisticsReceiptOverride = {
  id: string;
  date: string;
  receiptId: string;
  receiptNumber: string;
  removed: boolean;
  time: string;
  fulfillment: LogisticsFulfillment | "";
  deliveryAddress: string;
  alternativeAddress: string;
  pickupLocation: string;
  routeNote: string;
  updatedAt: string;
};

export type LogisticsDayFeedback = {
  id: string;
  date: string;
  text: string;
  pressureOverride?: LogisticsLoadPressure | "";
  operations?: LogisticsDayOperations;
  signals: string[];
  updatedAt: string;
};

export type LogisticsRouteDraftStop = {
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

export type LogisticsRouteDraftRound = {
  road?:RoadRoute;
  id: string;
  title: string;
  vehicle: string;
  departure: string;
  badge: string;
  tone: string;
  stops: LogisticsRouteDraftStop[];
  reason: string;
  load: string;
};

export type LogisticsRouteDraft = {
  id: string;
  date: string;
  routes: LogisticsRouteDraftRound[];
  excludedSourceIds?: string[];
  isFinal?: boolean;
  finalizedAt?: string;
  updatedAt: string;
};

export type LogisticsRouteLearningObservationStop = {
  key: string;
  label: string;
  target: string;
  kind: "shop" | "receipt" | "ice" | "check";
  vehicle: string;
  routeId: string;
  routeTitle: string;
  position: number;
  originalVehicle?: string;
  originalRouteId?: string;
  originalRouteTitle?: string;
  originalPosition?: number;
  moved?: boolean;
  badges: string[];
};

export type LogisticsRouteLoadContext = {
  deliveryReceipts: number; deliveryStops: number; largeReceipts: number; pastryUnits: number; criticalReceipts: number;
};

export type LogisticsRouteLearningObservation = {
  load?: LogisticsRouteLoadContext;
  id: string;
  date: string;
  stops: LogisticsRouteLearningObservationStop[];
  updatedAt: string;
};

export type LogisticsRouteLearningStop = {
  key: string;
  label: string;
  target: string;
  kind: "shop" | "receipt" | "ice" | "check";
  preferredVehicle: string;
  preferredRouteId: string;
  averagePosition: number;
  samples: number;
  lastSeenAt: string;
};

export type LogisticsRouteLearningPair = {
  key: string;
  fromKey: string;
  toKey: string;
  fromLabel: string;
  toLabel: string;
  samples: number;
  lastSeenAt: string;
};

export type LogisticsRouteLearning = {
  history?: RouteHistoryDay[];
  id: "system";
  stops: LogisticsRouteLearningStop[];
  pairs: LogisticsRouteLearningPair[];
  observationCount: number;
  updatedAt: string;
};

export type LogisticsFixedCustomer = {
  id: string;
  customerNumbers: string[];
  customerName: string;
  deliveryWindow: string;
  address: string;
  routeNote: string;
  updatedAt: string;
};

export type LogisticsBatch = {
  id: string;
  date: string;
  status: LogisticsBatchStatus;
  source: LogisticsBatchSource;
  fileName: string;
  subject: string;
  from: string;
  receivedAt: string;
  importedAt: string;
  importWaveId?: string;
  pageCount: number;
  orderCount: number;
  orderValue: number;
  orderPressure: string;
  iceTubs: number;
  tempexBoxes: number;
  criticalWindows: number;
  receipts: LogisticsReceipt[];
  warnings: string[];
};

export type LogisticsWebshopImageConfidence = "hoog" | "middel" | "laag";

export type LogisticsWebshopImage = {
  id: string;
  messageId: string;
  orderNumber: string;
  deliveryDate: string;
  customerName: string;
  photoUrl: string;
  sourceUrl: string;
  fileName: string;
  productSummary?: string;
  sourceLineId?: string;
  sourceLineNumber?: number;
  productQuantity?: number;
  expectedPhotoCount?: number;
  importedPhotoCount?: number;
  importWarnings?: string[];
  matchedReceiptId?: string;
  matchedReceiptNumber?: string;
  matchedReceiptCustomer?: string;
  matchedAt?: string;
  matchSource?: "manual" | "auto";
  subject: string;
  from: string;
  receivedAt: string;
  importedAt: string;
  confidence: LogisticsWebshopImageConfidence;
  notes: string[];
};
