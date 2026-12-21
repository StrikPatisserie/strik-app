import { acceptsCakeSize, cakeArticle, cakeSize, verifiedCakeSize } from "../../../productie/cakeFormats";
import type { MatrixArticle } from "../../../management/kerstmatrix/matrix";
import type { SalesProduct } from "./forecast";
import { forecastCakeSizes, salesArticleCodes, usableSalesArticle } from "./salesArticles";

import { STOL_ARTICLE, stolSubcode } from "../../../productie/christmasStollen";

export type OrderedArticle = Pick<MatrixArticle, "code" | "name" | "total">;
export type OrderQuantity = { amount: number; complete: boolean };
export type OrderStand = { printed: string; items: OrderedArticle[] };

const normalized = (value: string) => value.toLocaleLowerCase("nl").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();

function matrixSize(article: OrderedArticle, parent: string, suffix: string) {
  const match = normalized(article.name).match(/\b(?:gesneden (?:in )?)?\d{1,2}(?:\s*-\s*\d{1,2})?\s*(?:personen|pers|punten|p)\b/g);
  const sizes = new Set((match || []).map(label => cakeSize(label)).filter(Boolean));
  const known = verifiedCakeSize(parent, suffix);
  if (known) sizes.add(known);
  return sizes.size === 1 ? [...sizes][0] : undefined;
}

function matchVariant(product: SalesProduct, article: OrderedArticle, parent: string, size?: string) {
  if (parent === STOL_ARTICLE) {
    const subcode = stolSubcode(article.name, article.code.split(".")[1]);
    return subcode && product.dispatchSubcode ? product.dispatchSubcode === subcode : null;
  }
  if (product.wholeCakeArticle) return true;
  if (cakeArticle(parent)) {
    const sizes = product.combinedFlan ? ["10-12", "14", "cut14"]
      : product.id === "aggregate:marsepeintaarten-10-12p" ? ["10-12"]
      : forecastCakeSizes(product);
    if (sizes.length) return size ? sizes.some(target => acceptsCakeSize(target, size)) : null;
  }
  if (product.salesVariant && product.salesVariant !== "standaard") {
    const name = normalized(article.name), variant = normalized(product.salesVariant);
    return name.endsWith(" " + variant) ? true : null;
  }
  if (product.articleAmbiguous && !product.dispatchUnitsPerPack) return null;
  return true;
}

/** Resolve each order line once in the full planning selection, before UI filters.
 * The two flavours in a mixed dessert box are separate physical products. */
export function planningOrders(products: SalesProduct[], stand: Pick<OrderStand, "items"> | null, sparse = false) {
  // Bij de winkelprognose is een ontbrekende regel geen bestelling van nul.
  const matched = new Set<string>();
  const quantities = new Map<string, OrderQuantity>();
  const other: OrderedArticle[] = [];
  const review: OrderedArticle[] = [];
  if (!stand) return { quantities, other, review };
  const byCode = new Map<string, SalesProduct[]>();
  for (const product of products) {
    const codes = salesArticleCodes(product);
    const known = !product.unitUnconfirmed && codes.length > 0 && codes.every(usableSalesArticle);
    quantities.set(product.id, { amount: 0, complete: known });
    for (const code of codes.filter(usableSalesArticle)) {
      const group = byCode.get(code) || [];
      group.push(product);
      byCode.set(code, group);
    }
  }
  for (const article of stand.items) {
    const [parent, suffix] = article.code.split(".");
    const candidates = byCode.get(parent) || [];
    const size = cakeArticle(parent) ? matrixSize(article, parent, suffix) : undefined;
    const matches = candidates.map(product => ({ product, match: matchVariant(product, article, parent, size) }));
    const certain = matches.filter(entry => entry.match === true);
    const mixedBox = certain.length > 1 && certain.every(({ product }) => !!product.dispatchUnitsPerPack);
    if ((certain.length === 1 || mixedBox) && certain.every(({product}) => !product.unitUnconfirmed)) {
      for (const { product } of certain) {
        matched.add(product.id);
        const quantity = quantities.get(product.id)!;
        const factor = product.dispatchUnitsPerPack ?? product.unitsPerSale ?? 1;
        quantity.amount = Math.round((quantity.amount + article.total * factor) * 1000) / 1000;
      }
    } else {
      if (candidates.length) review.push(article);
      else other.push(article);
      for (const { product, match } of matches) if (match !== false) quantities.get(product.id)!.complete = false;
    }
  }
  if (sparse) for (const id of quantities.keys()) if (!matched.has(id)) quantities.delete(id);
  return { quantities, other, review };
}

export function orderSignal(ordered: number | null, week: number | null, seasonGoal: number | null) {
  const target = week ?? seasonGoal;
  if (ordered === null || ordered <= 0 || target === null || ordered < target * 0.8) return null;
  const goal = week === null ? "seizoensdoel" : "weekdoel";
  const difference = Math.round((ordered - target) * 1000) / 1000;
  if (difference > 0) return { level: "over", label: "+" + difference.toLocaleString("nl-NL") + " boven " + goal };
  return { level: "near", label: difference === 0 ? (week === null ? "Seizoensdoel bereikt" : "Weekdoel bereikt")
    : Math.floor(100 * ordered / target) + "% van " + goal };
}
