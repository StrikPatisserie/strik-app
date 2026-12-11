import type { ProductChoice, SalesProduct } from "./forecast";

/** Cash-it's 2025 quantity export counted subcode 20106.732 at 1.45 units
 * per cake. Debtor quantities and current dispatches are already whole cakes. */
export function cheesecakeSalesInPieces(product: SalesProduct): SalesProduct {
  if (product.cashCode !== "20106" || product.salesVariant !== "10–12p" || product.introducedYear === 2026 || product.members) return product;
  const pieces = (units: number) => Math.round(units / 1.45 * 1e6) / 1e6;
  return {
    ...product,
    cash: product.cash === null ? null : pieces(product.cash),
    week52: product.week52 && { ...product.week52, cash: pieces(product.week52.cash) },
  };
}

// These regular cakes are also on the 2026 Grand Dessert list.
const grandDessertCakes = new Set(["20100", "20101", "20102", "20106"]);
export function alsoInChristmasAssortment(product: SalesProduct) {
  return product.group === "taart" && grandDessertCakes.has(product.cashCode);
}

/** The six Christmas cake formats stay together, even without sales or a recipe.
 * Source rows and quantities remain the historical 2025 basis. */
export function christmasCakeVariant(product: SalesProduct) {
  const flavour = ["25830", "25831", "25832"].indexOf(product.cashCode);
  if (flavour < 0 || product.members?.length) return null;
  const size = (product.salesVariant || product.name).replace(/\s/g, "");
  const small = /6[–-]8/.test(size);
  if (!small && !/10[–-]12/.test(size)) return null;
  return { rank: small ? flavour : flavour + 3, size: small ? flavour === 0 ? "4–6p" : "6–8p" : "10–12p" };
}

export function hiddenStockProduct(product: SalesProduct, choice?: ProductChoice) {
  return !!choice?.adjustment?.hidden && !christmasCakeVariant(product);
}
