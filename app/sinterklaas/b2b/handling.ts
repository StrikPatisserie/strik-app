// paidInStore is the existing persisted payment flag. It now covers every paid method.
type Handling = { entered?: boolean; paidInStore?: boolean; fromWebshop?: boolean };
export const b2bNeedsEntry = (order: Handling) => !order.entered && !order.fromWebshop;
export const b2bNeedsInvoice = (order: Handling) => !order.paidInStore && !order.fromWebshop;
export const b2bPaymentLabel = (order: Handling) => order.paidInStore ? "Al betaald" : order.fromWebshop ? "Nog betalen in winkel" : "Op factuur";
export const b2bPaymentHint = (order: Handling) => order.paidInStore ? "Geen factuur sturen · al betaald." : order.fromWebshop ? "Betaling in de winkel nog open · geen aparte B2B-factuur sturen." : "Deze bestelling op factuur afhandelen.";
