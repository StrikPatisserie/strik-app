// VAT 0 represents a general gift voucher: no VAT at issue, VAT at redemption.
export type InvoiceDraft = {
  name: string; address: string; email: string; cc: string; reference: string; referenceRequired: boolean;
  rows: { description: string; quantity: number; unit: string; vat: number }[];
};
export type InvoiceSnapshot = {
  printOnly?: boolean; paid?: boolean; corrected?: boolean; correctionDate?: string; correctionOf?: string; correctionReason?: string; pricesIncludeVat?: boolean;
  number: string; orderId: string; issueDate: string; dueDate: string; deliveryDate: string;
  deliveryDateEnd?: string; manual?: boolean; deliveryMethod: string; deliveryAddress: string; contactName: string; accountingEmail: string;
  seller: { name: string; address: string; kvk: string; vatId: string; iban: string; email: string };
  billing: Omit<InvoiceDraft, "rows"> & {
    rows: { description: string; quantity: number; unit: number; vat: number; net: number; unitGross?: number; gross?: number }[];
    net: number; tax: number; gross: number; taxes: { rate: number; base: number; amount: number }[];
  };
};
export type InvoicePart = { part: number; reference: string; net: number; state: string; number: string; sentAt: string };
export type InvoiceContext = {
  part?: number; parts?: InvoicePart[];
  orderId: string; customer: string; sourceHash: string; reason: string; changed: boolean;
  paid?: boolean; mode?: "manual" | "automatic" | "print" | "split"; manualAvailable?: boolean; logisticsEnabled?: boolean; scheduleReason?: string; agreedNet: number | null; invoiceInfo: string; priceAgreement: string; sendDate: string;
  draftRevision?: number; draft: InvoiceDraft; state: "draft" | "paused" | "scheduled" | "issued" | "sending" | "failed" | "sent";
  number: string; sentAt: string; error: string; snapshot: InvoiceSnapshot | null;
};
export const invoiceEuro = (cents: number) => new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(cents / 100);
export const invoiceDate = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split("-").reverse().join("-") : date;

export type InvoiceReview = { snapshot: InvoiceSnapshot; html: string; subject: string; reviewToken: string };
