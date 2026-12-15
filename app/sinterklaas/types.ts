export type ChocolateLetterChocolate = "melk" | "puur" | "wit" | "vegan-puur";
export type ChocolateLetterSize = "klein" | "groot";
export type ChocolateLetterStyle = "spuit" | "vorm";
export type ChocolateLetterSource = "winkel" | "online";

export type ChocolateLetterLine = {
  id: string;
  letter: string;
  chocolate: ChocolateLetterChocolate;
  size: ChocolateLetterSize;
  style: ChocolateLetterStyle;
  quantity: number;
  logo: boolean;
  notes: string;
  specialRequests?: ("glutenvrij" | "notenvrij" | "vegan" | "lactosevrij")[];
};

export type LetterOrderActor = { id: string; name: string };
export type LetterOrderAudit = { actor: LetterOrderActor; at: string; action: "created" | "updated"; changes: { field: string; before: unknown; after: unknown }[] };
export type ChocolateLetterOrder = {
  delivery?: import("./letters/storeLetterDelivery").StoreLetterDelivery | null;
  createdBy?: LetterOrderActor | null;
  audit?: LetterOrderAudit[];
  id: string;
  year: string;
  code: string;
  customerName: string;
  customerEmail: string;
  phone: string;
  shop: string;
  pickupDate: string;
  pickupLocation: string;
  source: ChocolateLetterSource;
  sourceKey: string;
  sourceImportedAt: string;
  sourceBatch: string;
  status: "besteld" | "in-productie" | "klaar" | "opgehaald" | "geannuleerd";
  notes: string;
  lines: ChocolateLetterLine[];
  sendCustomerEmail: boolean;
  giftWrap: boolean;
  paid: boolean;
  paidAmountCents: number;
  paidAt: string;
  totalCents: number;
  productionChecklistReady?: boolean;
  productionDone: boolean;
  productionDoneAt: string;
  productionDoneBy: string;
  pickedUp: boolean;
  pickedUpAt: string;
  bakeryEmailSentAt: string;
  bakeryEmailError: string;
  customerConfirmationSentAt: string;
  customerConfirmationError: string;
  customerReminderSentForDate: string;
  customerReminderError: string;
  createdAt: string;
  updatedAt: string;
};

export type SinterklaasB2BOrder = {
  logoAttachmentCount?: number | null;
  logoPrintComplete?: boolean | null;
  quotationMail?: {
    version: string;
    customer?: B2BConfirmationReceipt;
  };
  confirmationMail?: {
    version: string;
    backupVersion: string;
    customer?: B2BConfirmationReceipt;
    backup?: B2BConfirmationReceipt;
  };
  folderQuote?: { reference: string; receivedAt: string; mailSentAt: string; mailState: string; quoteText: string };
  id: string;
  year: string;
  season: "sint" | "kerst" | "sint-kerst";
  customerName: string;
  contactName: string;
  customerEmail: string;
  phone: string;
  deliveryWindowType: "date" | "range" | "week";
  deliveryDate: string;
  sourceDeliveryDate?: string;
  deliveryDateEnd: string;
  deliveryWeek: string;
  productionDate: string;
  department: "chocolade" | "bakkerij" | "beide";
  orderText: string;
  letterOrderText: string;
  letterLines: B2BLetterLine[];
  logo: string;
  packaging: string;
  importantNotes: string;
  priceAgreement: string;
  totalExVat: string;
  deliveryMethod: string;
  deliveryAddress: string;
  invoiceInfo: string;
  source: "handmatig" | "excel";
  sourceSheet: string;
  status: "aanvraag" | "offerte" | "akkoord" | "afgewezen";
  entered: boolean;
  paidInStore: boolean;
  fromWebshop?: boolean;
  paymentMethod?: "invoice" | "store";
  invoiceViaApp?: boolean;
  appInvoiceState?: import("./b2b/invoices").InvoiceContext["state"];
  productionScheduled: boolean;
  logoChecked: boolean;
  packagingChecked: boolean;
  textChecked: boolean;
  textInstructions: string;
  productionChecklistReady?: boolean;
  productionDone: boolean;
  letterProductionDone: boolean;
  packed: boolean;
  delivered: boolean;
  cancelled: boolean;
  productionDoneAt: string;
  packedAt: string;
  deliveredAt: string;
  reminderEmailedAt: string;
  reminderEmailError: string;
  confirmationEmailedAt: string;
  confirmationEmailError: string;
  createdAt: string;
  updatedAt: string;
};

export type B2BConfirmationReceipt = {
  version: string;
  email: string;
  state: string;
  sentAt: string;
  error: string;
};

export type B2BLetterLine = {
  decoration?: string;
  withLogo?: boolean;
  id: string;
  letter: string;
  chocolate: "melk" | "puur" | "wit";
  style: "spuit" | "vorm";
  size: "klein" | "groot";
  quantity: number;
  exceptions: B2BLetterException[];
};

export type B2BLetterException = "notenvrij" | "vegan" | "glutenvrij" | "lactosevrij";

export type SinterklaasListResponse<T> = {
  orders: T[];
  total?: number;
  generatedAt?: string;
};
