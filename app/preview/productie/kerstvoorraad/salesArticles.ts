import { cakeArticle, cakeSize } from "../../../productie/cakeFormats";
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

/** Only an explicit forecast format can claim a receipt variant. An unsized
 * sibling or a historical group never receives the parent's total as well. */
export function forecastCakeSizes(product: SalesProduct): string[] {
  if (!cakeArticle(product.cashCode)) return [];
  if (product.combinedFlan && salesArticleCodes(product).length === 1) return ["10-12", "14", "cut14"];
  if (product.members) return [];
  const label = product.name.split(" · ").at(-1);
  const size = cakeSize(label && label !== product.name ? label : product.salesVariant || "");
  return size ? [size] : [];
}
