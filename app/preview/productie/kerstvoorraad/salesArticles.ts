import type { SalesProduct } from "./forecast";

export const usableSalesArticle = (code: string) => !!code && code !== "-" && code !== "9999999999";

/** Keep every original Cash-it article in a grouped row. The Set prevents
 * aliases or formats sharing an article from subtracting the same sales twice.
 * Keep missing codes too, so incomplete groups still require a mapping. */
export function salesArticleCodes(product: SalesProduct): string[] {
  const codes = product.members?.length
    ? product.members.flatMap(salesArticleCodes)
    : product.combinedFlan?.cashCodes || [product.cashCode];
  return [...new Set(codes.map(code => code.trim()))];
}

// Verified on the 2026 dispatch receipts. The 2025 debtor report uses different suffixes.
export function dispatchSubcode2026(product: SalesProduct): string | undefined {
  if (product.cashCode !== "20100" || product.members || product.combinedFlan) return;
  if (product.name === "Red Velvet · 6–8p" && product.salesVariant === "6–8p") return "686";
  if (product.name === "Red Velvet · 10–12p" && product.salesVariant === "10–12p") return "687";
}
