// paidInStore is the existing persisted payment flag. It now covers every paid method.
type Handling = { entered?: boolean; paidInStore?: boolean; fromWebshop?: boolean; invoiceViaApp?: boolean; paymentMethod?: "invoice" | "store" };
export function b2bEntrySource(order: Handling) {
  if (order.invoiceViaApp) return "Factuur via app";
  if (order.fromWebshop) return "Via webshop";
  return null;
}
export const b2bNeedsEntry = (order: Handling) => !order.entered && !b2bEntrySource(order);
export const b2bStorePayment = (order: Handling) => order.paymentMethod === "store" || Boolean(order.fromWebshop);
export const b2bNeedsStorePayment = (order: Handling) => !order.paidInStore && b2bStorePayment(order);
export const b2bNeedsInvoice = (order: Handling) => !order.paidInStore && !b2bStorePayment(order);
export const b2bPaymentLabel = (order: Handling) => order.paidInStore ? "Al betaald" : b2bStorePayment(order) ? "Nog betalen in winkel" : "Op factuur";
export const b2bPaymentHint = (order: Handling) => order.paidInStore ? "Geen factuur sturen · al betaald." : order.invoiceViaApp ? "Facturatie loopt via de Strik-app." : order.fromWebshop ? "Betaling in de winkel nog open · geen aparte B2B-factuur sturen." : order.paymentMethod === "store" ? "Transactie klaarzetten in de winkel · nog niet betaald · geen aparte B2B-factuur sturen." : "Deze bestelling op factuur afhandelen.";
