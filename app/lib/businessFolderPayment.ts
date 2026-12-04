export type FolderPaymentMethod = "invoice" | "store";

// The active edition is selected by the server, not by the customer's clock.
export const requiresFolderCheckoutDetails = (seasonYear: number) => seasonYear >= 2027;
export function folderPaymentError(seasonYear: number, method: unknown): string {
  if (method === "invoice" || method === "store") return "";
  return requiresFolderCheckoutDetails(seasonYear) || Boolean(method)
    ? "Kies of je op factuur of in de winkel wilt betalen." : "";
}
export const folderPaymentLabel = (method: FolderPaymentMethod) => method === "store" ? "In de winkel betalen" : "Op factuur";
