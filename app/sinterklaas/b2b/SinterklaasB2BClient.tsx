"use client";

import Link from "next/link";
import OrderLogos from "./logos/OrderLogos";
import OrderPrintMenu from "./OrderPrintMenu";
import { buildB2BOrderPrintData } from "./orderPrintData";
import {logoOrderRequested} from "./logos/model";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import styles from "./B2BOrders.module.css";
import GroupedLetterEditor from "./GroupedLetterEditor";
import GroupedLetterBreakdown from "./GroupedLetterBreakdown";
import { parseLetterGroup, groupLetterSummary, groupLetterTotals, letterGroupMatchesOrder, letterGroupOrderFields, validateLetterGroup, type LetterOrderGroup } from "./groupedLetterOrders";
import B2BProductText from "./B2BProductText";
import B2BEntryHelp from "./B2BEntryHelp";
import B2BInvoice from "./B2BInvoice";
import { appInvoiceBadge, b2bNeedsStorePayment, b2bStorePayment, b2bEntrySource, b2bNeedsEntry, b2bNeedsInvoice, b2bPaymentLabel, b2bPaymentHint } from "./handling";
import B2BConfirmationDialog, { canMailQuotation, customerConfirmationSent, customerConfirmationNeedsUpdate, customerQuotationSent, shouldOfferCustomerConfirmation } from "./B2BConfirmationDialog";
import B2BApprovalDialog from "./B2BApprovalDialog";
import B2BProductionTotals from "./B2BProductionTotals";
import B2BWorkOverview from "./B2BWorkOverview";
import B2BDistributionList from "./B2BDistributionList";
import type { WorkOverviewEntry } from "./workOverview";
import { buildProductionTotals } from "./productionTotals";
import { b2bProductionLetters, combinationProduct, readCombinationChoice, stripCombinationChocolate } from "../b2bCombinationLetters";
import { editableFolderOrderText } from "../../lib/businessFolderOrderText";
import { parseBusinessDate } from "../../lib/businessDeliveryMoment";
import { BUSINESS_PICKUP_LOCATIONS, businessPickupAddress, businessPickupLabel } from "../../lib/businessPickupLocations";
import {
  businessAddressPostcode,
  businessDeliveryLine,
  businessDeliveryQuote,
  splitBusinessDeliveryPrice,
  type BusinessDeliveryPricing,
} from "../../lib/businessDeliveryPricing";
import { B2B_ORDER_BACK_EVENT, businessSeasonColors, businessSeasons, orderBelongsToSeason, seasonLabel, type BusinessSeason } from "../../lib/businessSeasons";
import { christmasProducts } from "../../kerst-voor-bedrijven/christmasProducts";
import { BUSINESS_FOLDER_PRICE_TIERS } from "../../lib/business-folder-pricing";
import {
  deleteB2BOrder,
  fetchB2BOrders,
  retryB2BConfirmation,
  saveB2BOrder,
  updateB2BOrder,
} from "../sinterklaasApi";
import type { SinterklaasB2BOrder } from "../types";
import type { B2BLetterLine } from "../types";
import { B2B_PACKAGE_LETTER_PREFIX, b2bLetterInPackage, B2B_LETTER_EXCEPTIONS, B2B_SPUIT_LETTERS, B2B_VORM_LETTERS, b2bLetterHasLogo, b2bLetterDecoration, b2bLetterLineLabel, b2bLetterTotal } from "../b2bLetterLines";
import B2BLetterLineBadges from "../B2BLetterLineBadges";
import {
  PACKAGE_LETTERS,
  productHasLetterChoice,
  productVariantChoice,
  productLetterChoice,
  productChoiceWithLetter,
  defaultProductChoice,
  folderProducts,
  b2bExtraProducts,
  productChoiceCandidates,
  productChoiceLabel,
  productLogoPrice,
  productSupportsLogo,
  productUnitPrice,
  products,
  pricedProduct,
  tierFor,
  type Product,
} from "../../sint-voor-bedrijven/sintProducts";

type B2BProgressField = "entered" | "productionDone" | "delivered" | "paidInStore" | "fromWebshop";

const CUSTOM_PRODUCT_ID = "anders";
const PRODUCT_SECTION_HEADING = "PRODUCTEN EN PRIJS";
const OTHER_ORDER_HEADING = "OVERIGE ORDERAFSPRAKEN";
const INDIVIDUAL_GIFT_WRAP = "Alles apart in cadeaupapier verpakken.";

function hasIndividualGiftWrap(packaging: string) {
  return packaging.split("\n").some(line => line.trim() === INDIVIDUAL_GIFT_WRAP);
}

function packagingWithoutGiftWrap(packaging: string) {
  return packaging.split("\n").filter(line => line.trim() !== INDIVIDUAL_GIFT_WRAP).join("\n");
}

function withIndividualGiftWrap(packaging: string, enabled: boolean) {
  const notes = packagingWithoutGiftWrap(packaging);
  return enabled ? [INDIVIDUAL_GIFT_WRAP, notes].filter(Boolean).join("\n") : notes;
}

type B2BProductLine = {
  id: string;
  productId: string;
  choice: string;
  description: string;
  quantity: number;
  unitPriceEx: string;
  manualPrice: boolean;
  withLogo: boolean;
  logoUnitPriceEx?: string;
  logoPriceDraft?: string;
  letterChocolate?: B2BLetterLine["chocolate"] | "";
  packageLetter?: string;
};

type LetterDraft = Omit<B2BLetterLine, "chocolate" | "style" | "size"> & {
  includedInPackage?: boolean;
  chocolate: B2BLetterLine["chocolate"] | "";
  style: B2BLetterLine["style"] | "";
  size: B2BLetterLine["size"] | "";
};

function emptyLetterDraft(): LetterDraft {
  return { id: "", letter: "", chocolate: "", style: "", size: "", quantity: 0, exceptions: [], withLogo: false };
}

function emptyProductDraft(): B2BProductLine {
  return { id: "", productId: "", choice: "__unset__", description: "", quantity: 0, unitPriceEx: "", manualPrice: false, withLogo: false };
}

type B2BFormState = {
  letterGroup: LetterOrderGroup | null;
  customerName: string;
  contactName: string;
  customerEmail: string;
  phone: string;
  deliveryWindowType: SinterklaasB2BOrder["deliveryWindowType"];
  deliveryDate: string;
  deliveryDateEnd: string;
  deliveryWeek: string;
  productionDate: string;
  department: SinterklaasB2BOrder["department"];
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
  deliveryPricing: BusinessDeliveryPricing;
  invoiceInfo: string;
  paymentMethod: "invoice" | "store";
  status: SinterklaasB2BOrder["status"];
  textInstructions: string;
  productLines: B2BProductLine[];
};

const CHRISTMAS_CATALOG: Product[] = christmasProducts.map(product => ({ ...product, id: `kerst-${product.id}`, description: product.detail, image: product.image || "", options: [product.detail], shelfLifeInfo: [], allergens: [], tiers: BUSINESS_FOLDER_PRICE_TIERS, accent: "green" }));
const PRODUCT_CATALOG = [products[0], products[1], ...folderProducts, ...b2bExtraProducts, ...CHRISTMAS_CATALOG].map(product => ({ ...product, logoAvailable: true, logoBlockedChoices: [] }));
const MANUAL_PRODUCT_CATALOG = PRODUCT_CATALOG.filter(
  (product) => product.id !== "chocoladeletter" && product.id !== "chocolade-vormletter"
);

function roundCents(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function money(value: number) {
  return new Intl.NumberFormat("nl-NL", {
    style: "currency",
    currency: "EUR",
  }).format(value);
}

function decimalInput(value: number) {
  return roundCents(value).toFixed(2);
}

function moneyNumber(value: string) {
  const normalized = value
    .replace(/[^\d,.-]/g, "")
    .replace(/\.(?=\d{3}(?:\D|$))/g, "")
    .replace(",", ".");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
}

// B2B staff can price every logo independently; published folder quotes keep
// their original surcharge when imported. Amounts here are per piece, ex VAT.
function defaultLogoPrice(line: Pick<B2BProductLine, "productId" | "description">) {
  return /(?:^|[\s-])(?:kerst|paas)?stol(?:len)?(?:$|[\s-])/i.test(`${line.productId} ${line.description}`) ? 1 : 0.5;
}

function lineLogoPrice(line: B2BProductLine) {
  return line.logoUnitPriceEx === undefined ? defaultLogoPrice(line) : roundCents(moneyNumber(line.logoUnitPriceEx));
}

function validLogoAmount(value: string) {
  return /^\d+(?:[.,]\d{1,2})?$/.test(value.trim()) && Number(value.replace(",", ".")) <= 10000;
}

function validLogoPrice(line: B2BProductLine) {
  const value = line.logoPriceDraft ?? line.logoUnitPriceEx;
  return !line.withLogo || value === undefined || validLogoAmount(value);
}

function withLogoPrice(line: B2BProductLine, value: string) {
  // Keep the last valid amount while someone clears/types into the field.
  // This prevents an incomplete or invalid value from changing an agreed base price.
  if (!validLogoAmount(value)) return { ...line, logoPriceDraft: value };
  const next = { ...line, logoUnitPriceEx: decimalInput(Number(value.replace(",", "."))), logoPriceDraft: value };
  return { ...next, ...(line.manualPrice && line.withLogo ? {
    unitPriceEx: decimalInput(Math.max(0, moneyNumber(line.unitPriceEx) + lineLogoPrice(next) - lineLogoPrice(line))),
  } : {}) };
}

function catalogProduct(productId: string) {
  return PRODUCT_CATALOG.find((product) => product.id === productId);
}

function choicesForProduct(product: Product) {
  if (product.id === "chocoladeletter") return ["Klein", "Groot"];
  return productHasLetterChoice(product) ? product.variants!.map(variant => variant.label) : productChoiceCandidates(product);
}

function validProductChoice(product: Product, choice: string) {
  return productHasLetterChoice(product) ? productChoiceCandidates(product).includes(choice) : choicesForProduct(product).includes(choice);
}

function configuredProduct(product: Product, choice: string) {
  if (product.id === "chocoladeletter") {
    return { ...product, retailPriceIncl: choice === "Groot" ? 13.95 : 8.95 };
  }
  return pricedProduct(product, choice);
}

function visibleChoiceLabel(product: Product, choice: string) {
  if (product.id === "chocoladeletter") return choice || "Klein";
  return productChoiceLabel(product, choice);
}

function internalChoiceLabel(product: Product, choice: string) {
  if (productHasLetterChoice(product)) return productVariantChoice(product, choice);
  const label = visibleChoiceLabel(product, choice);
  if (product.id !== "speculaasplak-gedicht") return label;
  const configured = configuredProduct(product, choice);
  const retailPriceIncl = roundCents(
    (configured.retailPriceIncl || 0) + (configured.fixedSurchargeIncl || 0)
  );
  return `${label} · ${money(retailPriceIncl)} incl.`;
}

function lineDescription(line: B2BProductLine) {
  if (line.productId === CUSTOM_PRODUCT_ID) return line.description.trim() ? `${line.description.trim()}${line.withLogo ? " · eigen logo" : ""}` : "";
  const product = catalogProduct(line.productId);
  if (!product) return `${line.description.trim()}${line.withLogo ? " · eigen logo" : ""}`;
  const choice = visibleChoiceLabel(product, line.choice);
  const includeChoice = choice && choice !== "Standaard";
  const withLogo = line.withLogo && productSupportsLogo(product, line.choice);
  const logoPlacement = withLogo && product.logoPlacement ? ` · logo op ${product.logoPlacement}` : "";
  return `${product.name}${includeChoice ? ` · ${choice}` : ""}${product.id === "klein-sintpakket" && line.packageLetter ? ` · letter ${line.packageLetter}` : ""}${combinationProduct(product.id) && line.letterChocolate ? ` · chocolade ${line.letterChocolate}` : ""}${logoPlacement}${withLogo ? " · eigen logo" : ""}`;
}

type B2BLinePriceBreakdown = {
  line: B2BProductLine;
  basePrice: number;
  optionSurcharge: number;
  logoSurcharge: number;
  unitPrice: number;
  automatic: boolean;
};

function productQuantities(lines: B2BProductLine[]) {
  return lines.reduce((totals, line) => {
    if (line.productId !== CUSTOM_PRODUCT_ID) {
      totals.set(line.productId, (totals.get(line.productId) || 0) + Math.max(0, line.quantity));
    }
    return totals;
  }, new Map<string, number>());
}

function automaticPriceBreakdown(
  line: B2BProductLine,
  quantities: Map<string, number>
): B2BLinePriceBreakdown | null {
  if (line.productId === CUSTOM_PRODUCT_ID) return null;
  const product = catalogProduct(line.productId);
  if (!product || product.manualPriceOnly) return null;
  const configured = configuredProduct(product, line.choice);
  const tier = tierFor(configured, Math.max(1, quantities.get(line.productId) || line.quantity));
  const basePrice = productUnitPrice(configured, tier, false);
  // productUnitPrice already includes fixed options (such as the poem).
  // Adding the retail surcharge here again charged it twice and mixed VAT bases.
  const optionSurcharge = 0;
  const logoSurcharge = line.withLogo && productSupportsLogo(product, line.choice)
    ? lineLogoPrice(line)
    : 0;
  return {
    line,
    basePrice,
    optionSurcharge,
    logoSurcharge,
    unitPrice: roundCents(basePrice + optionSurcharge + logoSurcharge),
    automatic: true,
  };
}

function linePriceBreakdowns(lines: B2BProductLine[]) {
  const quantities = productQuantities(lines);
  return lines.map((line) => {
    const storedPrice = moneyNumber(line.unitPriceEx);
    if (line.manualPrice) return {
      line,
      basePrice: storedPrice,
      optionSurcharge: 0,
      logoSurcharge: 0,
      unitPrice: storedPrice,
      automatic: false,
    };
    return automaticPriceBreakdown(line, quantities) || {
      line,
      basePrice: storedPrice,
      optionSurcharge: 0,
      logoSurcharge: 0,
      unitPrice: storedPrice,
      automatic: false,
    };
  });
}

function repriceProductLines(lines: B2BProductLine[]) {
  const quantities = productQuantities(lines);

  return lines.map((original) => {
    const product = catalogProduct(original.productId);
    const line = product && original.withLogo && !productSupportsLogo(product, original.choice) ? withProductLogo(original, false) : original;
    if (line.manualPrice || line.productId === CUSTOM_PRODUCT_ID) return line;
    if (!product) return line;
    const price = automaticPriceBreakdown(line, quantities);
    if (!price) return line;
    return {
      ...line,
      withLogo: line.withLogo && productSupportsLogo(product, line.choice),
      unitPriceEx: decimalInput(price.unitPrice),
    };
  });
}

function newProductLine(productId = folderProducts[0]?.id || MANUAL_PRODUCT_CATALOG[0]?.id || CUSTOM_PRODUCT_ID): B2BProductLine {
  const product = catalogProduct(productId);
  const choice = product ? (product.id === "chocoladeletter" ? "Klein" : defaultProductChoice(product)) : "";
  return repriceProductLines([{
    id: `product-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    productId,
    choice,
    description: product?.name || "",
    quantity: 1,
    unitPriceEx: "0.00",
    manualPrice: productId === CUSTOM_PRODUCT_ID || Boolean(product?.manualPriceOnly),
    withLogo: false,
  }])[0];
}

function productLinesTotal(lines: B2BProductLine[]) {
  return roundCents(lines.reduce(
    (total, line) => total + Math.max(0, line.quantity) * moneyNumber(line.unitPriceEx),
    0
  ));
}

function productLinesTotalIncl(lines: B2BProductLine[]) {
  const quantities = productQuantities(lines);
  return roundCents(lines.reduce((total, line) => {
    const automatic = automaticPriceBreakdown(line, quantities);
    const product = catalogProduct(line.productId);
    // Use the folder's inclusive unit price, rather than converting an already
    // rounded exclusive subtotal back to VAT-inclusive prices (30 x 13.80 = 414).
    // Matching saved quotes use this too; genuine price agreements stay intact.
    if (product && automatic && Math.abs(moneyNumber(line.unitPriceEx) - automatic.unitPrice) < 0.005) {
      const configured = configuredProduct(product, line.choice);
      const tier = tierFor(configured, Math.max(1, quantities.get(line.productId) || line.quantity));
      const unitIncl = roundCents(productUnitPrice(configured, tier, true) +
        (line.withLogo ? roundCents(lineLogoPrice(line) * 1.09) : 0));
      return total + roundCents(line.quantity * unitIncl);
    }
    return total + roundCents(line.quantity * moneyNumber(line.unitPriceEx) * 1.09);
  }, 0));
}

function logoTotal(lines: B2BProductLine[]) {
  return roundCents(lines.reduce((sum, line) => sum + (line.withLogo ? line.quantity * lineLogoPrice(line) : 0), 0));
}

function unitPriceWithoutLogo(line: B2BProductLine) {
  return roundCents(Math.max(0, moneyNumber(line.unitPriceEx) - (line.withLogo ? lineLogoPrice(line) : 0)));
}

function letterPriceLine(line: B2BLetterLine, products: B2BProductLine[]) {
  const productId = line.style === "vorm" ? "chocolade-vormletter" : "chocoladeletter";
  const choice = line.style === "vorm" ? "" : line.size === "groot" ? "Groot" : "Klein";
  return products.find(product => product.productId === productId && product.choice === choice && product.withLogo === Boolean(line.withLogo));
}

function serializeOrderText(lines: B2BProductLine[], otherText: string, deliveryLine = "") {
  const orderLines = lines
    .filter((line) => line.quantity > 0 && lineDescription(line))
    .map((line) => `${line.quantity} × ${lineDescription(line)} · ${money(moneyNumber(line.unitPriceEx))} p.s. ex btw · ${money(roundCents(line.quantity * moneyNumber(line.unitPriceEx)))}${line.withLogo ? ` · logo ${money(lineLogoPrice(line))} p.s. ex btw inbegrepen` : ""}`);
  if (deliveryLine) orderLines.push(deliveryLine);

  return [
    ...(orderLines.length ? [PRODUCT_SECTION_HEADING, ...orderLines] : []),
    ...(otherText.trim() ? [OTHER_ORDER_HEADING, otherText.trim()] : []),
  ].join("\n");
}

function matchCatalogDescription(description: string) {
  const withLogo = / · eigen logo$/i.test(description);
  const choiceMetadata = readCombinationChoice(description);
  const cleanDescription = stripCombinationChocolate(description).replace(/ · eigen logo$/i, "").replace(/^(Klein Sintpakket · (?:Met|Zonder) amandel) · letter [A-Z]$/i, "$1");
  const letter = cleanDescription.match(/^Chocolade spuitletters · spuitletter [A-Z] (klein|groot) · /i);
  if (letter) return { product: catalogProduct("chocoladeletter")!, choice: letter[1].toLowerCase() === "groot" ? "Groot" : "Klein", withLogo };
  if (/^Chocolade vormletter S · vormletter S groot · /i.test(cleanDescription)) return { product: catalogProduct("chocolade-vormletter")!, choice: "", withLogo };
  for (const product of PRODUCT_CATALOG) {
    for (const choice of productHasLetterChoice(product) ? productChoiceCandidates(product) : choicesForProduct(product)) {
      const label = visibleChoiceLabel(product, choice);
      const candidate = `${product.name}${label && label !== "Standaard" ? ` · ${label}` : ""}`;
      const legacyCandidate = productHasLetterChoice(product) ? `${product.name} · ${choice}` : "";
      const descriptions = [candidate];
      if (legacyCandidate) descriptions.push(legacyCandidate);
      if (!choice) descriptions.push(`${product.name} · Standaard`);
      if (product.logoPlacement) descriptions.push(...descriptions.map(description => `${description} · logo op ${product.logoPlacement}`));
      if (descriptions.includes(cleanDescription)) return {
        product,
        choice,
        withLogo: withLogo && productSupportsLogo(product, choice),
        ...(combinationProduct(product.id) ? { letterChocolate: choiceMetadata.chocolate, packageLetter: choiceMetadata.letter } : {}),
      };
    }
  }
  return null;
}

function parseOrderText(value: string, preservePrices = false): { productLines: B2BProductLine[]; otherText: string; originalProductTotal: number; delivery: ReturnType<typeof splitBusinessDeliveryPrice>["charge"] } {
  const { text, charge } = splitBusinessDeliveryPrice(value);
  value = text;
  if (value !== PRODUCT_SECTION_HEADING && !value.startsWith(`${PRODUCT_SECTION_HEADING}\n`)) {
    const editable = editableFolderOrderText(value);
    if (editable) return parseOrderText(editable, true);
    return { productLines: [] as B2BProductLine[], otherText: value, originalProductTotal: 0, delivery: null };
  }

  const [productPart, ...otherParts] = value.split(`\n${OTHER_ORDER_HEADING}\n`);
  const unparsedRows: string[] = [];
  const savedProductLines = productPart.split("\n").slice(1).flatMap((row, index) => {
    const match = row.match(/^(\d+) × (.+) · €\s?([\d.,]+) p\.s\. ex btw · €\s?[\d.,]+(?: · logo €\s?([\d.,]+) p\.s\. ex btw inbegrepen)?$/);
    if (!match) {
      if (row.trim()) unparsedRows.push(row);
      return [];
    }
    const catalogMatch = matchCatalogDescription(match[2]);
    return [{
      id: `saved-product-${index}`,
      productId: catalogMatch?.product.id || CUSTOM_PRODUCT_ID,
      choice: catalogMatch?.choice || "",
      description: catalogMatch?.product.name || match[2].replace(/ · eigen logo$/i, ""),
      quantity: Number(match[1]),
      unitPriceEx: decimalInput(moneyNumber(match[3])),
      manualPrice: true,
      withLogo: Boolean(match[4] || catalogMatch?.withLogo || / · eigen logo$/i.test(match[2])),
      logoUnitPriceEx: match[4] ? decimalInput(moneyNumber(match[4])) : / · eigen logo$/i.test(match[2]) ? decimalInput(productLogoPrice(false)) : undefined,
      letterChocolate: catalogMatch && "letterChocolate" in catalogMatch ? catalogMatch.letterChocolate : "",
      packageLetter: catalogMatch && "packageLetter" in catalogMatch ? catalogMatch.packageLetter : "",
    }];
  });
  const quantities = productQuantities(savedProductLines);
  const productLines = savedProductLines.map((line) => {
    if (preservePrices) return line;
    const automaticPrice = automaticPriceBreakdown(line, quantities);
    if (!automaticPrice) return line;
    const storedPrice = moneyNumber(line.unitPriceEx);
    const previousAutomaticPrice = roundCents(
      automaticPrice.basePrice + automaticPrice.logoSurcharge
    );
    const isAutomaticPrice =
      Math.abs(storedPrice - previousAutomaticPrice) < 0.011 ||
      Math.abs(storedPrice - automaticPrice.unitPrice) < 0.011;
    return isAutomaticPrice ? {
      ...line,
      unitPriceEx: decimalInput(automaticPrice.unitPrice),
      manualPrice: false,
    } : line;
  });

  return {
    productLines,
    delivery: charge,
    originalProductTotal: productLinesTotal(savedProductLines),
    otherText: [...unparsedRows, otherParts.join(`\n${OTHER_ORDER_HEADING}\n`)].filter(Boolean).join("\n"),
  };
}

function compactOrderText(value: string) {
  const parsed = parseOrderText(value);
  if (parsed.productLines.length === 0) return value;
  return [
    ...parsed.productLines.map((line) => `${line.quantity}× ${lineDescription(line)} · ${money(moneyNumber(line.unitPriceEx))} p.s.`),
    ...(parsed.delivery ? [`Bezorgkosten · ${money(parsed.delivery.amountIncl)} incl. btw${parsed.delivery.pricing.postcode ? ` · postcode ${parsed.delivery.pricing.postcode}` : ""}`] : []),
    parsed.otherText,
  ].filter(Boolean).join("\n");
}

function usesManualTotal(order: SinterklaasB2BOrder | null | undefined) {
  if (!order?.totalExVat) return false;
  const parsed = parseOrderText(order.orderText);
  if (parsed.productLines.length === 0) return true;
  const savedTotal = moneyNumber(order.totalExVat);
  const calculatedTotal = roundCents(productLinesTotal(parsed.productLines) + (parsed.delivery?.amountEx || 0));
  return Math.abs(savedTotal - calculatedTotal) > 0.011 &&
    Math.abs(savedTotal - parsed.originalProductTotal - (parsed.delivery?.amountEx || 0)) > 0.011;
}

function effectiveOrderTotal(order: SinterklaasB2BOrder) {
  const savedTotal = moneyNumber(order.totalExVat);
  const parsed = parseOrderText(order.orderText);
  const calculatedTotal = roundCents(productLinesTotal(parsed.productLines) + (parsed.delivery?.amountEx || 0));
  if (!order.totalExVat.trim() && parsed.productLines.length > 0) {
    return calculatedTotal;
  }
  if (
    parsed.productLines.length > 0 &&
    Math.abs(savedTotal - parsed.originalProductTotal - (parsed.delivery?.amountEx || 0)) < 0.011
  ) {
    return calculatedTotal;
  }
  return savedTotal;
}

function withProductLogo(line: B2BProductLine, requested: boolean) {
  const withLogo = requested;
  const delta = Number(withLogo) - Number(line.withLogo);
  return {
    ...line,
    withLogo,
    logoUnitPriceEx: line.logoUnitPriceEx ?? (requested ? decimalInput(defaultLogoPrice(line)) : undefined),
    // A manually agreed unit price already includes the previous logo choice.
    // Change only the logo amount; keep the agreed base price intact.
    ...(line.manualPrice && delta ? { unitPriceEx: decimalInput(Math.max(0, moneyNumber(line.unitPriceEx) + delta * lineLogoPrice(line))) } : {}),
  };
}

function syncLetterProductLines(productLines: B2BProductLine[], letterLines: B2BLetterLine[]) {
  letterLines = letterLines.filter(line => !b2bLetterInPackage(line));
  const unrelated = productLines.filter(line => line.productId !== "chocoladeletter" && line.productId !== "chocolade-vormletter");
  const groups = [
    { productId: "chocoladeletter", choice: "Klein", matches: (line: B2BLetterLine) => line.style === "spuit" && line.size === "klein" },
    { productId: "chocoladeletter", choice: "Groot", matches: (line: B2BLetterLine) => line.style === "spuit" && line.size === "groot" },
    { productId: "chocolade-vormletter", choice: "", matches: (line: B2BLetterLine) => line.style === "vorm" },
  ];
  const letterPrices = groups.flatMap(group => [false, true].flatMap(withLogo => {
    const quantity = letterLines.filter(line => group.matches(line) && Boolean(line.withLogo) === withLogo).reduce((sum, line) => sum + line.quantity, 0);
    if (quantity < 1) return [];
    const candidates = productLines.filter(line => line.productId === group.productId && line.choice === group.choice);
    const existing = candidates.find(line => line.withLogo === withLogo) || candidates[0];
    const base = withProductLogo(existing || newProductLine(group.productId), withLogo);
    return [{ ...base, id: `letter-price-${group.productId}-${group.choice}-${withLogo ? "logo" : "plain"}`, choice: group.choice, quantity }];
  }));
  return repriceProductLines([...letterPrices, ...unrelated]);
}

function todayIso(now = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Amsterdam", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

function currentYear() {
  return String(new Date().getFullYear());
}

function currentBusinessWeek(now = new Date()) {
  const localDate = new Intl.DateTimeFormat("sv-SE", {timeZone:"Europe/Amsterdam",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
  return Number(isoWeekFromDate(localDate).split("-W")[1]);
}

function OverviewIcon({kind}:{kind:"upload"|"refresh"}) {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{kind==="upload"?<><path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/></>:<><path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-1l2 3M4 15l2 3a7 7 0 0 0 12-1"/></>}</svg>;
}

function yearFromDate(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(0, 4) : currentYear();
}

function isoWeekBounds(value: string) {
  const match = value.match(/^(\d{4})-W(\d{2})$/);
  if (!match) return null;

  const year = Number(match[1]);
  const week = Number(match[2]);
  if (week < 1 || week > 53) return null;

  const januaryFourth = new Date(Date.UTC(year, 0, 4));
  const januaryFourthDay = januaryFourth.getUTCDay() || 7;
  const monday = new Date(
    Date.UTC(year, 0, 4 - januaryFourthDay + 1 + (week - 1) * 7)
  );
  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  return {
    start: monday.toISOString().slice(0, 10),
    end: sunday.toISOString().slice(0, 10),
  };
}

function isoWeekFromDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";
  const date = new Date(`${value}T00:00:00Z`);
  const thursday = new Date(date);
  const day = thursday.getUTCDay() || 7;
  thursday.setUTCDate(thursday.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const week = Math.ceil(
    ((thursday.getTime() - yearStart.getTime()) / 86400000 + 1) / 7
  );
  return `${thursday.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

function addDays(date: string, days: number) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + days);
  return next.toISOString().slice(0, 10);
}

function createFormState(): B2BFormState {
  return {
    customerName: "",
    contactName: "",
    customerEmail: "",
    phone: "",
    deliveryWindowType: "date",
    deliveryDate: "",
    deliveryDateEnd: "",
    deliveryWeek: "",
    productionDate: "",
    department: "chocolade",
    orderText: "",
    letterOrderText: "",
    letterGroup: null,
    letterLines: [],
    logo: "",
    packaging: "",
    importantNotes: "",
    priceAgreement: "",
    totalExVat: "",
    deliveryMethod: "",
    deliveryAddress: "",
    deliveryPricing: { postcode: "", mode: "automatic", manualIncl: "" },
    invoiceInfo: "",
    paymentMethod: "invoice",
    status: "aanvraag",
    textInstructions: "",
    productLines: [],
  };
}

function packagingLogoNotes(form: Pick<B2BFormState, "packaging" | "logo">) {
  const packaging = packagingWithoutGiftWrap(form.packaging);
  const logo = form.logo.trim();
  const generatedLogo = /^(?:ja|eigen logo volgens orderregels|\d+ letters met bedrijfslogo; \d+ zonder logo\. Zie verdeling per bedrijf\.)$/i.test(logo);
  if (!logo || generatedLogo || packaging.trim() === logo) return packaging;
  return packaging ? `${packaging}\n${logo}` : logo;
}

function formStateFromOrder(order: SinterklaasB2BOrder | null | undefined, season: BusinessSeason = "sint") {
  if (!order) return { ...createFormState(), department: season === "kerst" ? "bakkerij" as const : "chocolade" as const };
  const parsedOrder = parseOrderText(order.orderText);
  const letterLines = order.letterLines.map(line => ({
    ...line, withLogo: b2bLetterHasLogo(order, line),
    ...(line.style === "vorm" ? { size: "groot" as const } : {}),
  }));
  // Earlier general logo agreements used the old folder surcharge.
  if (order.logo?.trim() && letterLines.some(line => line.withLogo) && !parsedOrder.productLines.some(line => line.withLogo)) {
    parsedOrder.productLines = parsedOrder.productLines.map(line => ["chocoladeletter", "chocolade-vormletter"].includes(line.productId) && line.logoUnitPriceEx === undefined ? { ...line, logoUnitPriceEx: decimalInput(productLogoPrice(false)) } : line);
  }
  const productLines = letterLines.length && !parseLetterGroup(order.letterOrderText) ? syncLetterProductLines(parsedOrder.productLines, letterLines) : parsedOrder.productLines;

  return {
    customerName: order.customerName,
    contactName: order.contactName,
    customerEmail: order.customerEmail,
    phone: order.phone,
    deliveryWindowType: order.deliveryWindowType,
    deliveryDate: order.deliveryDate,
    deliveryDateEnd: order.deliveryDateEnd,
    deliveryWeek: order.deliveryWeek,
    productionDate: order.productionDate,
    department: order.department,
    orderText: parsedOrder.otherText,
    letterOrderText: order.letterOrderText,
    letterGroup: parseLetterGroup(order.letterOrderText),
    letterLines,
    logo: order.logo,
    packaging: order.packaging,
    importantNotes: order.importantNotes,
    priceAgreement: order.priceAgreement,
    totalExVat: usesManualTotal(order) ? order.totalExVat : money(effectiveOrderTotal(order)),
    deliveryMethod: order.deliveryMethod,
    deliveryAddress: order.deliveryAddress === businessPickupAddress(order.deliveryMethod) ? "" : order.deliveryAddress,
    deliveryPricing: parsedOrder.delivery?.pricing || { postcode: "", mode: "unpriced" as const, manualIncl: "" },
    invoiceInfo: order.invoiceInfo,
    paymentMethod: order.paymentMethod || "invoice",
    status: order.status,
    textInstructions: order.textInstructions,
    productLines,
  };
}

function formatDate(date: string) {
  if (!date) return "geen datum";
  const parsed = parseBusinessDate(date);
  if (!parsed) return date;

  return new Intl.DateTimeFormat("nl-NL", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
    timeZone: "UTC",
  }).format(parsed);
}

function deliveryWindowLabel(order: Pick<SinterklaasB2BOrder, "deliveryWindowType" | "deliveryDate" | "deliveryDateEnd" | "deliveryWeek" | "sourceDeliveryDate">) {
  if (!parseBusinessDate(order.deliveryDate) && order.sourceDeliveryDate) return order.sourceDeliveryDate;
  if (order.deliveryWindowType === "week" && order.deliveryWeek) {
    const week = Number(order.deliveryWeek.slice(-2));
    return `Week ${week}`;
  }
  if (
    order.deliveryWindowType === "range" &&
    order.deliveryDate &&
    order.deliveryDateEnd
  ) {
    return `${formatDate(order.deliveryDate)} t/m ${formatDate(order.deliveryDateEnd)}`;
  }
  return formatDate(order.deliveryDate);
}

function compactDeliveryWindow(order: Pick<SinterklaasB2BOrder, "deliveryWindowType" | "deliveryDate" | "deliveryDateEnd" | "deliveryWeek" | "sourceDeliveryDate">) {
  const start = parseBusinessDate(order.deliveryDate);
  if (!start) return order.sourceDeliveryDate || order.deliveryDate || "In overleg";
  if (order.deliveryWindowType === "week") return deliveryWindowLabel(order);
  if (order.deliveryWindowType === "range" && order.deliveryDateEnd) {
    const end = parseBusinessDate(order.deliveryDateEnd);
    if (!end) return deliveryWindowLabel(order);
    const short = (date: Date) => new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "short", timeZone: "UTC" }).format(date);
    return order.deliveryDate.slice(0, 7) === order.deliveryDateEnd.slice(0, 7)
      ? `${start.getUTCDate()}–${short(end)}`
      : `${short(start)} – ${short(end)}`;
  }
  return new Intl.DateTimeFormat("nl-NL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(start);
}

function formatDateTime(value: string) {
  if (!value) return "";
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return value;

  return new Intl.DateTimeFormat("nl-NL", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(parsed);
}

function normalizeHeader(value: unknown) {
  return String(value || "")
    .toLocaleLowerCase("nl-NL")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function textFromCell(value: unknown) {
  if (typeof value === "boolean") return value ? "Ja" : "";
  if (typeof value === "number") return String(value);
  return String(value || "").trim();
}

function boolFromCell(value: unknown) {
  if (typeof value === "boolean") return value;
  const normalized = textFromCell(value).toLocaleLowerCase("nl-NL");
  return ["ja", "x", "✓", "true", "1", "klaar"].includes(normalized);
}

function sheetYear(sheetName: string) {
  const match = sheetName.match(/20\d{2}/);
  return match ? match[0] : currentYear();
}

function excelDateToIso(
  value: unknown,
  XLSX: typeof import("xlsx"),
  fallbackYear: string
) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }

  if (typeof value === "number" && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed?.y && parsed?.m && parsed?.d) {
      return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(
        parsed.d
      ).padStart(2, "0")}`;
    }
  }

  const text = textFromCell(value);
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) return text;

  const nlMatch = text.match(/^(\d{1,2})[-/](\d{1,2})(?:[-/](\d{2,4}))?$/);
  if (nlMatch) {
    const year =
      nlMatch[3]?.length === 4
        ? nlMatch[3]
        : nlMatch[3]?.length === 2
          ? `20${nlMatch[3]}`
          : fallbackYear;
    return `${year}-${nlMatch[2].padStart(2, "0")}-${nlMatch[1].padStart(
      2,
      "0"
    )}`;
  }

  return "";
}

function findColumn(headers: string[], patterns: RegExp[]) {
  return headers.findIndex((header) =>
    patterns.some((pattern) => pattern.test(header))
  );
}

function monthKey(date: string) {
  if (!parseBusinessDate(date)) return "zonder-datum";
  return date.slice(0, 7);
}

function monthLabel(key: string) {
  const parsed = parseBusinessDate(`${key}-01`);
  if (!parsed) return "Zonder datum";

  return new Intl.DateTimeFormat("nl-NL", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

function compareOrdersByDeliveryDate(
  a: SinterklaasB2BOrder,
  b: SinterklaasB2BOrder
) {
  if (!a.deliveryDate && b.deliveryDate) return 1;
  if (a.deliveryDate && !b.deliveryDate) return -1;

  return (
    a.deliveryDate.localeCompare(b.deliveryDate) ||
    a.customerName.localeCompare(b.customerName)
  );
}

function groupByMonth(orders: SinterklaasB2BOrder[]) {
  const groups = new Map<string, SinterklaasB2BOrder[]>();

  [...orders].sort(compareOrdersByDeliveryDate).forEach((order) => {
    const key = monthKey(order.deliveryDate);
    groups.set(key, [...(groups.get(key) || []), order]);
  });

  return Array.from(groups.entries()).sort(([a], [b]) => {
    if (a === "zonder-datum") return 1;
    if (b === "zonder-datum") return -1;
    return a.localeCompare(b);
  });
}

type OrderTimelineItem =
  | { kind: "month"; key: string; count: number }
  | { kind: "order"; key: string; order: SinterklaasB2BOrder }
  | { kind: "today"; key: "today" };

function orderTimeline(orders: SinterklaasB2BOrder[], today: string, year: string): OrderTimelineItem[] {
  const groups = groupByMonth(orders);
  const items: OrderTimelineItem[] = [];
  let needsToday = year === today.slice(0, 4) && groups.some(([key]) => key !== "zonder-datum");
  const addToday = () => { items.push({ kind: "today", key: "today" }); needsToday = false; };
  for (const [key, group] of groups) {
    // Put the marker outside another month's heading, and before undated orders.
    if (needsToday && (key === "zonder-datum" || key > today.slice(0, 7))) addToday();
    items.push({ kind: "month", key, count: group.length });
    for (const order of group) {
      if (needsToday && order.deliveryDate >= today) addToday();
      items.push({ kind: "order", key: order.id, order });
    }
  }
  if (needsToday) addToday();
  return items;
}

function updateOrderList(
  orders: SinterklaasB2BOrder[],
  nextOrder: SinterklaasB2BOrder
) {
  const previous=orders.find(order=>order.id===nextOrder.id);
  const updated={...nextOrder,
    invoiceViaApp:nextOrder.invoiceViaApp??previous?.invoiceViaApp,
    appInvoiceState:nextOrder.appInvoiceState??previous?.appInvoiceState,
    logoAttachmentCount:nextOrder.logoAttachmentCount??previous?.logoAttachmentCount,
    logoPrintComplete:nextOrder.logoPrintComplete??previous?.logoPrintComplete,
  };
  return [updated, ...orders.filter((order) => order.id !== nextOrder.id)].sort(
    compareOrdersByDeliveryDate
  );
}

function dueSoon(order: SinterklaasB2BOrder) {
  if (
    order.deliveryWindowType !== "date" ||
    !order.deliveryDate ||
    order.status !== "akkoord" ||
    order.delivered ||
    order.cancelled
  ) return false;
  const today = new Date(`${todayIso()}T12:00:00`).getTime();
  const delivery = new Date(`${order.deliveryDate}T12:00:00`).getTime();
  const days = Math.round((delivery - today) / 86400000);
  return days >= 0 && days <= 2;
}

function orderMade(order: SinterklaasB2BOrder) {
  if (!order.productionDone) return false;
  const letters = b2bProductionLetters(order);
  const separateLetterProduction = letters.packageQuantity > 0 || order.department === "beide" || order.department === "bakkerij";
  return !separateLetterProduction || letters.requiredQuantity === 0 || order.letterProductionDone || Boolean(order.productionChecklistReady);
}

function workOverviewEntry(order: SinterklaasB2BOrder): WorkOverviewEntry {
  const parsed = parseOrderText(order.orderText), made = orderMade(order);
  return { order, made, hasLetters: b2bProductionLetters(order).requiredQuantity > 0,
    lettersMade: made || order.letterProductionDone || Boolean(order.productionChecklistReady),
    data: buildB2BOrderPrintData(order, {
      delivery: compactDeliveryWindow(order),
      productLines: parsed.productLines.map(line => ({ productId: line.productId, quantity: line.quantity, description: lineDescription(line) })),
      otherText: parsed.otherText,
    }),
  };
}

export function matchesB2BStatusFilter(order: SinterklaasB2BOrder, filter: string) {
  if (!filter) return true;
  if (filter === "facturatie-via-app") return order.invoiceViaApp === true;
  if (order.cancelled) return false;
  const active = order.status === "akkoord" && !order.id.startsWith("historie-");
  switch (filter) {
    case "op-factuur": return active && b2bNeedsInvoice(order);
    case "al-betaald": return active && Boolean(order.paidInStore);
    case "webshop": return active && Boolean(order.fromWebshop);
    case "nog-betalen-in-winkel": return active && b2bNeedsStorePayment(order);
    case "nog-invoeren": return order.status === "akkoord" && b2bNeedsEntry(order);
    default: return order.status === filter;
  }
}

function orderWarnings(order: SinterklaasB2BOrder) {
  if (order.status !== "akkoord" || order.cancelled || order.delivered || (order.deliveryDate && order.deliveryDate < addDays(todayIso(), -7))) return [];
  const production = b2bProductionLetters(order);
  return [
    production.issues.length > 0 && "Letterkeuze bij combinatieproduct controleren",
    order.department !== "bakkerij" && production.requiredQuantity === 0 && "Letterregels nog uitsplitsen",
  ].filter((warning): warning is string => Boolean(warning));
}

async function parseB2BExcel(file: File, season: BusinessSeason) {
  const XLSX = await import("xlsx");
  const workbook = XLSX.read(await file.arrayBuffer(), {
    type: "array",
    cellDates: false,
  });
  const parsedOrders: B2BFormState[] = [];

  workbook.SheetNames.filter((sheetName) => /sint/i.test(sheetName)).forEach(
    (sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        blankrows: false,
        defval: "",
      });

      if (rows.length < 2) return;

      const headers = rows[0].map(normalizeHeader);
      const fallbackYear = sheetYear(sheetName);
      const seasonIndex =
        headers[0] === "" && /sintkerst/i.test(sheetName) ? 0 : -1;
      const dateIndex = findColumn(headers, [/^datum$/, /leverdatum/]);
      const customerIndex = findColumn(headers, [/klantnaam/]);
      const chocolateIndex = findColumn(headers, [/choco/, /chocolade/]);
      const orderIndex = findColumn(headers, [/bestelling/]);
      const logoFlagIndex = findColumn(headers, [/logo op product/, /^logo$/]);
      const packagingIndex = findColumn(headers, [/verpakken/, /verpakking/]);
      const notesIndex = findColumn(headers, [/opmerking/, /belangrijk/]);
      const priceIndex = findColumn(headers, [/afgesproken prijs/, /prijs ex/]);
      const deliveryIndex = findColumn(headers, [
        /^levering$/,
        /bezorgen afhalen/,
        /bezorging/,
        /levering ophalen/,
      ]);
      const totalIndex = findColumn(headers, [/totaalprijs/, /tot prijs/]);
      const addressIndex = findColumn(headers, [/bezorg adres/, /^bezorgen$/]);
      const invoiceIndex = findColumn(headers, [/factuur/, /betaalgegevens/]);
      const enteredIndex = findColumn(headers, [/ingevoerd/]);
      const doneIndex = findColumn(headers, [/^af$/, /gemaakt/, /klaar/]);

      rows.slice(1).forEach((row) => {
        if (!Array.isArray(row)) return;
        if (seasonIndex >= 0 && !new RegExp(season, "i").test(textFromCell(row[seasonIndex]))) {
          return;
        }

        const customerName = textFromCell(row[customerIndex]);
        const orderText = textFromCell(row[orderIndex]);
        if (!customerName || !orderText) return;

        const deliveryDate = excelDateToIso(row[dateIndex], XLSX, fallbackYear);
        const chocolateValue = textFromCell(row[chocolateIndex]).toLocaleLowerCase(
          "nl-NL"
        );
        const department: SinterklaasB2BOrder["department"] =
          chocolateValue.includes("gedeelt")
            ? "beide"
            : chocolateValue.includes("nee")
              ? "bakkerij"
              : "chocolade";
        const logo = [
          boolFromCell(row[logoFlagIndex]) ? "Logo op product" : "",
          logoFlagIndex >= 0 && !boolFromCell(row[logoFlagIndex])
            ? textFromCell(row[logoFlagIndex])
            : "",
        ]
          .filter(Boolean)
          .join(" - ");

        parsedOrders.push({
          ...createFormState(),
          customerName,
          deliveryDate,
          productionDate: "",
          department,
          orderText,
          logo,
          packaging: textFromCell(row[packagingIndex]),
          importantNotes: textFromCell(row[notesIndex]),
          priceAgreement: textFromCell(row[priceIndex]),
          totalExVat: textFromCell(row[totalIndex]),
          deliveryMethod: textFromCell(row[deliveryIndex]),
          deliveryAddress: textFromCell(row[addressIndex]),
          invoiceInfo: textFromCell(row[invoiceIndex]),
          status: deliveryDate ? "akkoord" : "aanvraag",
        });

        const last = parsedOrders[parsedOrders.length - 1];
        if (enteredIndex >= 0 && boolFromCell(row[enteredIndex])) {
          last.importantNotes = [last.importantNotes, "In Excel: ingevoerd"]
            .filter(Boolean)
            .join("\n");
        }
        if (doneIndex >= 0 && boolFromCell(row[doneIndex])) {
          last.importantNotes = [last.importantNotes, "In Excel: af/klaar"]
            .filter(Boolean)
            .join("\n");
        }
      });
    }
  );

  return parsedOrders;
}

export function B2BOrderForm({
  initialOrder,
  season,
  onSaved,
  onCancel,
  saveOrder = saveB2BOrder,
  seasonYear = currentYear(),
}: Readonly<{
  initialOrder?: SinterklaasB2BOrder | null;
  season: BusinessSeason;
  onSaved: (order: SinterklaasB2BOrder) => void;
  onCancel: () => void;
  saveOrder?: typeof saveB2BOrder;
  seasonYear?: string;
}>) {
  const [form, setForm] = useState<B2BFormState>(() =>
    formStateFromOrder(initialOrder, season)
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [manualTotal, setManualTotal] = useState(() => usesManualTotal(initialOrder));
  const [manualLogoBaseline, setManualLogoBaseline] = useState(() => initialOrder ? logoTotal(parseOrderText(initialOrder.orderText).productLines) : 0);
  const [manualDeliveryBaseline, setManualDeliveryBaseline] = useState(() => initialOrder ? parseOrderText(initialOrder.orderText).delivery?.amountEx || 0 : 0);
  const [basePriceInputs, setBasePriceInputs] = useState<Record<string, string>>({});
  const [builderOpen, setBuilderOpen] = useState(() => !initialOrder || !formStateFromOrder(initialOrder, season).productLines.length);
  const [productDraft, setProductDraft] = useState<B2BProductLine>(emptyProductDraft);
  const [letterDraft, setLetterDraft] = useState<LetterDraft>(emptyLetterDraft);
  const [addFeedback, setAddFeedback] = useState("");
  const [step, setStep] = useState(1);
  const [productTab, setProductTab] = useState("choose");
  const formRef = useRef<HTMLFormElement>(null);

  const draftKey = `strik-b2b-order-draft-v1-${initialOrder?.id || `new-${season}-${seasonYear}`}`;
  const [draftReady, setDraftReady] = useState(false);
  const [draftNotice, setDraftNotice] = useState("");
  const messageRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const heading = formRef.current?.querySelector<HTMLElement>(`[data-form-step="${step}"] h2`);
    heading?.focus({ preventScroll: true });
    formRef.current?.scrollIntoView({ block: "start" });
  }, [step]);

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(draftKey);
      const draft = stored ? JSON.parse(stored) : null;
      const outdatedFolderDraft = initialOrder && editableFolderOrderText(initialOrder.orderText) && draft?.productFormatVersion !== 1;
      const changedOrder = initialOrder && draft?.orderRevision !== undefined && draft.orderRevision !== initialOrder.updatedAt;
      if (draft?.form && (outdatedFolderDraft || changedOrder)) {
        setDraftNotice("De opgeslagen bestelling is opnieuw geladen, inclusief producten. Een ouder reserveconcept is niet overgenomen.");
      } else if (draft?.form && typeof draft.form.customerName === "string" && Array.isArray(draft.form.productLines) && Array.isArray(draft.form.letterLines)) {
        const letterLines = draft.form.letterLines.map((line: B2BLetterLine) => ({ ...line, withLogo: b2bLetterHasLogo(draft.form, line) }));
        setForm({ ...formStateFromOrder(initialOrder, season), ...draft.form, letterLines, letterGroup: parseLetterGroup(draft.form.letterOrderText || ""),
          productLines: letterLines.length && !parseLetterGroup(draft.form.letterOrderText || "") ? syncLetterProductLines(draft.form.productLines, letterLines) : draft.form.productLines,
        });
        setManualTotal(Boolean(draft.manualTotal));
        setManualLogoBaseline(typeof draft.manualLogoBaseline === "number" ? draft.manualLogoBaseline : logoTotal(draft.form.productLines));
        setManualDeliveryBaseline(typeof draft.manualDeliveryBaseline === "number" ? draft.manualDeliveryBaseline : 0);
        if (draft.selectionVersion === 2 && draft.productDraft) setProductDraft(draft.productDraft);
        if (draft.selectionVersion === 2 && draft.letterDraft) setLetterDraft(draft.letterDraft);
        setDraftNotice("Je niet-opgeslagen invoer is teruggezet. Controleer deze en druk op Opslaan.");
      }
    } catch {
      setDraftNotice("Een eerder concept kon niet worden teruggezet.");
    }
    setDraftReady(true);
  }, [draftKey, initialOrder, season]);

  useEffect(() => {
    if (!draftReady || form.letterGroup && validateLetterGroup(form.letterGroup)) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify({ form, manualTotal, manualLogoBaseline, manualDeliveryBaseline, productDraft, letterDraft, selectionVersion: 2, productFormatVersion: 1, orderRevision: initialOrder?.updatedAt || "" }));
    } catch {
      setDraftNotice("Dit tabblad kan geen reserveconcept bewaren. Houd het formulier open totdat opslaan is gelukt.");
    }
  }, [draftKey, draftReady, form, manualTotal, manualLogoBaseline, manualDeliveryBaseline, productDraft, letterDraft, initialOrder?.updatedAt]);

  useEffect(() => {
    if (message) {
      messageRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
      messageRef.current?.focus();
    }
  }, [message]);

  function setField<K extends keyof B2BFormState>(key: K, value: B2BFormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updatePackagingLogoNotes(value: string) {
    // Keep logo selection separate from the note: packaging instructions alone
    // must never enable logos or change their price on legacy orders.
    setForm(current => ({
      ...current,
      packaging: withIndividualGiftWrap(value, hasIndividualGiftWrap(current.packaging) || hasIndividualGiftWrap(value)),
      logo: current.logo.trim() ? "Eigen logo volgens orderregels" : "",
    }));
  }

  function updateLetterGroup(group: LetterOrderGroup) {
    setForm(current => ({ ...current, letterGroup: group, ...letterGroupOrderFields(group, current) }));
  }

  function updateLetterLine(id: string, patch: Partial<B2BLetterLine>) {
    setForm((current) => {
      const letterLines = current.letterLines.map((line) => {
        if (line.id !== id) return line;
        const next = { ...line, ...patch };
        if (next.style === "vorm") {
          next.size = "groot";
          if (!B2B_VORM_LETTERS.includes(next.letter)) next.letter = "S";
        }
        return next;
      });
      return {
        ...current,
        letterLines,
        productLines: syncLetterProductLines(current.productLines, letterLines),
      };
    });
  }

  function setLetterLines(letterLines: B2BLetterLine[]) {
    setForm((current) => ({
      ...current,
      letterLines,
      productLines: syncLetterProductLines(current.productLines, letterLines),
    }));
  }

  function setProductLines(productLines: B2BProductLine[]) {
    setField("productLines", repriceProductLines(productLines));
  }

  function updateProductLine(id: string, patch: Partial<B2BProductLine>) {
    if (patch.manualPrice === false) {
      setBasePriceInputs(current => { const next = { ...current }; delete next[id]; return next; });
    }
    setForm((current) => ({
      ...current,
      productLines: repriceProductLines(current.productLines.map((line) =>
        line.id === id ? (patch.withLogo === undefined ? { ...line, ...patch } : withProductLogo({ ...line, ...patch, withLogo: line.withLogo }, patch.withLogo)) : line
      )),
    }));
  }

  function editLogoPrice(line: B2BProductLine, value: string) {
    updateProductLine(line.id, withLogoPrice(line, value));
  }

  function logoPriceInput(line: B2BProductLine, label: string, grouped = false) {
    return <label className={styles.logoPrice}><span>Logo / stuk excl. btw</span><input aria-label={`Logokosten ${label}`} type="text" inputMode="decimal" value={line.logoPriceDraft ?? line.logoUnitPriceEx ?? decimalInput(lineLogoPrice(line))} onChange={event => editLogoPrice(line, event.target.value)} aria-invalid={!validLogoPrice(line)}/>{grouped && <small>Voor deze soort en dit formaat.</small>}</label>;
  }

  function editBasePrice(line: B2BProductLine, value: string) {
    setBasePriceInputs(current => ({ ...current, [line.id]: value }));
    const base = Number(value.replace(",", "."));
    if (value.trim() && Number.isFinite(base) && base >= 0) {
      updateProductLine(line.id, { unitPriceEx: decimalInput(base + (line.withLogo ? lineLogoPrice(line) : 0)), manualPrice: true });
    }
  }

  function finishBasePrice(id: string) {
    setBasePriceInputs(current => {
      const value = current[id];
      if (value !== undefined && (!value.trim() || !Number.isFinite(Number(value.replace(",", "."))) || Number(value.replace(",", ".")) < 0)) return current;
      const next = { ...current }; delete next[id]; return next;
    });
  }

  function applyLogoToAll(withLogo: boolean) {
    setForm(current => {
      const letterLines = current.letterLines.map(line => ({ ...line, withLogo }));
      const productLines = current.productLines.map(line => withProductLogo(line, withLogo));
      return { ...current, letterLines, productLines: syncLetterProductLines(productLines, letterLines) };
    });
    setAddFeedback(withLogo ? "Logo aangezet bij alle bestelregels. Je kunt het hieronder per regel weer uitzetten." : "Logo uitgezet bij alle bestelregels.");
  }

  function updateProductDraft(patch: Partial<B2BProductLine>) {
    setProductDraft((current) => {
      const priced = patch.logoPriceDraft === undefined ? current : withLogoPrice(current, patch.logoPriceDraft);
      const next = patch.withLogo === undefined ? { ...priced, ...patch } : withProductLogo({ ...priced, ...patch, withLogo: current.withLogo }, patch.withLogo);
      const product = catalogProduct(next.productId);
      if (product && !productSupportsLogo(product, next.choice)) Object.assign(next, withProductLogo(next, false));
      if (!product || !validProductChoice(product, next.choice)) return { ...next, unitPriceEx: next.manualPrice ? next.unitPriceEx : "" };
      return repriceProductLines([next])[0];
    });
    setAddFeedback("");
  }

  function addProductToOrder() {
    const product = catalogProduct(productDraft.productId);
    if (!productDraft.productId) {
      setAddFeedback("Kies eerst een product.");
      return;
    }
    if (product && !validProductChoice(product, productDraft.choice)) {
      setAddFeedback("Kies eerst een variant.");
      return;
    }
    if (product && combinationProduct(product.id) && (!productDraft.letterChocolate || product.id === "klein-sintpakket" && !productDraft.packageLetter)) {
      setAddFeedback("Kies de letter en chocoladesmaak van het pakket."); return;
    }
    if (!Number.isInteger(productDraft.quantity) || productDraft.quantity < 1 || productDraft.quantity > 10000) {
      setAddFeedback("Vul een aantal tussen 1 en 10.000 in.");
      return;
    }
    if (!productDraft.unitPriceEx.trim() || !Number.isFinite(Number(productDraft.unitPriceEx.replace(",", "."))) || Number(productDraft.unitPriceEx.replace(",", ".")) < 0) {
      setAddFeedback("Vul een geldige prijs in.");
      return;
    }
    if (!validLogoPrice(productDraft)) { setAddFeedback("Vul geldige logokosten in (0 of meer, maximaal 2 decimalen)."); return; }
    const description = lineDescription(productDraft);
    if (!description) {
      setAddFeedback("Vul eerst een omschrijving in.");
      return;
    }

    const lineToAdd = {
      ...productDraft,
      id: `product-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      quantity: Math.max(1, Math.min(10000, productDraft.quantity || 1)),
    };
    setForm((current) => {
      const matchingIndex = current.productLines.findIndex((line) =>
        line.productId === lineToAdd.productId &&
        line.choice === lineToAdd.choice &&
        (line.letterChocolate || "") === (lineToAdd.letterChocolate || "") &&
        (line.packageLetter || "") === (lineToAdd.packageLetter || "") &&
        line.description.trim() === lineToAdd.description.trim() &&
        line.withLogo === lineToAdd.withLogo &&
        lineLogoPrice(line) === lineLogoPrice(lineToAdd) &&
        line.manualPrice === lineToAdd.manualPrice &&
        moneyNumber(line.unitPriceEx) === moneyNumber(lineToAdd.unitPriceEx)
      );
      const productLines = matchingIndex >= 0
        ? current.productLines.map((line, index) => index === matchingIndex
          ? { ...line, quantity: line.quantity + lineToAdd.quantity }
          : line)
        : [...current.productLines, lineToAdd];
      return { ...current, productLines: repriceProductLines(productLines) };
    });
    setAddFeedback(`Toegevoegd: ${lineToAdd.quantity}× ${description}`);
    setProductDraft(emptyProductDraft());
    setBuilderOpen(false);
  }

  function updateLetterDraft(patch: Partial<LetterDraft>) {
    setLetterDraft((current) => {
      const next = { ...current, ...patch };
      if (patch.style !== undefined && patch.style !== current.style) {
        if (next.style === "vorm" && !B2B_VORM_LETTERS.includes(next.letter)) next.letter = "";
        if (next.style === "vorm" && next.size !== "groot") next.size = "";
      }
      return next;
    });
    setAddFeedback("");
  }

  function addLetterToOrder() {
    const { chocolate, style, size } = letterDraft;
    if (!chocolate || !style || !size || !(style === "vorm" ? B2B_VORM_LETTERS : B2B_SPUIT_LETTERS).includes(letterDraft.letter)) {
      setAddFeedback("Kies eerst letter, smaak, soort en formaat.");
      return;
    }
    if (!Number.isInteger(letterDraft.quantity) || letterDraft.quantity < 1 || letterDraft.quantity > 10000) {
      setAddFeedback("Vul een aantal tussen 1 en 10.000 in.");
      return;
    }
    if (letterDraft.includedInPackage && !form.productLines.some(line => line.productId === "sint-pakket-op-maat")) {
      setAddFeedback("Voeg eerst het Sint pakket op maat toe."); return;
    }
    const { includedInPackage, ...letterFields } = letterDraft;
    const lineToAdd: B2BLetterLine = {
      ...letterFields,
      chocolate,
      style,
      size,
      id: `${includedInPackage ? B2B_PACKAGE_LETTER_PREFIX : ""}b2b-letter-${crypto.randomUUID()}`,
      letter: letterDraft.letter,
      quantity: letterDraft.quantity,
      decoration: b2bLetterDecoration(letterDraft),
    };
    setForm((current) => {
      const matchingIndex = current.letterLines.findIndex((line) =>
        b2bLetterInPackage(line) === b2bLetterInPackage(lineToAdd) &&
        line.letter === lineToAdd.letter &&
        line.chocolate === lineToAdd.chocolate &&
        line.style === lineToAdd.style &&
        line.size === lineToAdd.size &&
        Boolean(line.withLogo) === Boolean(lineToAdd.withLogo) &&
        b2bLetterDecoration(line) === b2bLetterDecoration(lineToAdd) &&
        JSON.stringify([...line.exceptions].sort()) === JSON.stringify([...lineToAdd.exceptions].sort())
      );
      const letterLines = matchingIndex >= 0
        ? current.letterLines.map((line, index) => index === matchingIndex
          ? { ...line, quantity: line.quantity + lineToAdd.quantity }
          : line)
        : [...current.letterLines, lineToAdd];
      return {
        ...current,
        letterLines,
        productLines: syncLetterProductLines(current.productLines, letterLines),
      };
    });
    setAddFeedback(`Toegevoegd: ${b2bLetterLineLabel(lineToAdd)}`);
    setLetterDraft(emptyLetterDraft());
    setBuilderOpen(false);
  }

  const groupTotals = form.letterGroup ? groupLetterTotals(form.letterGroup) : null;
  const calculatedTotalEx = productLinesTotal(form.productLines);
  const calculatedTotalIncl = productLinesTotalIncl(form.productLines);
  const logosEx = logoTotal(form.productLines);
  const logosCount = form.productLines.filter(line => line.withLogo).reduce((sum, line) => sum + line.quantity, 0);
  const productsEx = roundCents(calculatedTotalEx - logosEx);
  const delivery = businessDeliveryQuote(form.deliveryPricing, form.deliveryMethod, form.deliveryAddress);
  const deliveryEx = delivery.amountEx || 0;
  const deliveryIncl = delivery.amountIncl || 0;
  // An agreed product price remains intact; adding/removing logos always adjusts
  // its payable total rather than silently disappearing into a fixed override.
  const total = manualTotal ? roundCents(moneyNumber(form.totalExVat) + logosEx - manualLogoBaseline + deliveryEx - manualDeliveryBaseline) : roundCents(calculatedTotalEx + deliveryEx);
  const totalIncl = manualTotal ? roundCents((total - deliveryEx) * 1.09 + deliveryIncl) : roundCents(calculatedTotalIncl + deliveryIncl);
  const displayedTotalEx = form.productLines.length || manualTotal || deliveryEx ? decimalInput(total) : "";
  const draftProduct = catalogProduct(productDraft.productId);
  const draftChoices = draftProduct ? choicesForProduct(draftProduct) : [];
  const extraDataCount = [
    form.orderText,
    packagingLogoNotes(form),
    form.textInstructions,
    form.importantNotes,
    form.invoiceInfo,
  ].filter((value) => value.trim()).length;

  async function submitOrder(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step < 3) { goToStep(step + 1); return; }
    setMessage("");
    if (saving) return;
    const invalid = Array.from(event.currentTarget.elements).find((element) =>
      (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement) &&
      !element.hasAttribute("data-order-draft") && !element.validity.valid
    ) as HTMLInputElement | undefined;
    if (invalid) {
      invalid.closest("details")?.setAttribute("open", "");
      const invalidStep = invalid.closest<HTMLElement>("[data-form-step]")?.dataset.formStep;
      if (invalidStep) setStep(Number(invalidStep));
      const label = invalid.getAttribute("aria-label") || invalid.getAttribute("placeholder") || invalid.closest("label")?.textContent?.trim() || "invoerveld";
      setMessage(`Controleer ${label}: ${invalid.validationMessage}`);
      return;
    }

    const group = form.letterGroup;
    if (group && validateLetterGroup(group)) {
      setStep(2); setMessage(validateLetterGroup(group)); return;
    }
    if (group && !letterGroupMatchesOrder(group, { letterLines: form.letterLines, logo: form.logo })) {
      setMessage("De letterregels wijken af van de bedrijfsverdeling. Herstel de aantallen en logo’s voordat je opslaat.");
      return;
    }
    if (form.productLines.some(line => !validLogoPrice(line))) { setStep(2); setMessage("Vul geldige logokosten in (0 of meer, maximaal 2 decimalen)."); return; }
    if (hasInvalidBasePrice()) {
      setStep(2);
      setMessage("Vul een geldige stukprijs in.");
      return;
    }
    if (delivery.active && form.deliveryPricing.mode !== "unpriced" && delivery.amountIncl === null) {
      setStep(1);
      setMessage("Vul een geldige bezorgpostcode in of geef handmatig de bezorgkosten op (inclusief btw, ook € 0 is mogelijk).");
      return;
    }
    if (form.letterLines.some(b2bLetterInPackage) && !form.productLines.some(line => line.productId === "sint-pakket-op-maat")) {
      setStep(2); setMessage("Er staan nog letters in een pakket. Voeg het Sint pakket op maat toe of verwijder deze inbegrepen letters."); return;
    }
    const { productLines, deliveryPricing, letterGroup: _letterGroup, ...storedForm } = form;
    const hasOtherProducts = productLines.some(line => !["chocoladeletter", "chocolade-vormletter"].includes(line.productId));
    // Stafwerk stays a bakery package in the WordPress order contract.
    // Its chocolate staff is derived separately by b2bProductionLetters.
    const hasPackageLetters = productLines.some(line => combinationProduct(line.productId));
    const department = form.letterLines.length || hasPackageLetters ? hasOtherProducts ? "beide" : "chocolade" : hasOtherProducts ? "bakkerij" : form.department;
    void _letterGroup;
    const productText = serializeOrderText(productLines, form.orderText);
    const orderText = serializeOrderText(productLines, form.orderText, businessDeliveryLine(deliveryPricing, form.deliveryMethod, form.deliveryAddress));

    if (!form.customerName.trim()) {
      setMessage("Vul minimaal de klantnaam in.");
      return;
    }
    if (
      form.deliveryWindowType === "range" &&
      (!form.deliveryDate || !form.deliveryDateEnd)
    ) {
      setMessage("Vul voor de gewenste periode een begin- en einddatum in.");
      return;
    }
    if (
      form.deliveryWindowType === "range" &&
      form.deliveryDateEnd < form.deliveryDate
    ) {
      setMessage("De einddatum moet op of na de begindatum liggen.");
      return;
    }
    if (form.deliveryWindowType === "week" && !form.deliveryWeek) {
      setMessage("Kies de gewenste leverweek.");
      return;
    }
    if (form.status === "akkoord" && (!form.deliveryDate || !productText.trim())) {
      setMessage("Voor definitief zijn een bestelling en een leverdatum, leverperiode of leverweek nodig. Voeg gekozen producten eerst toe met + Product toevoegen of + Letter toevoegen.");
      return;
    }
    const combinationDetails = b2bProductionLetters({ id: initialOrder?.id || "new", orderText, letterLines: form.letterLines, logo: form.logo });
    if (form.status === "akkoord" && combinationDetails.issues.length) {
      setStep(2); setMessage("Vul bij ieder combinatieproduct de letter en chocoladesmaak in voordat je de bestelling definitief maakt."); return;
    }
    if (form.letterLines.some((line) => !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 10000)) {
      setMessage("Vul per letterregel een aantal tussen 1 en 10.000 in.");
      return;
    }

    setSaving(true);
    try {
      const saved = await saveOrder({
        id: initialOrder?.id,
        ...storedForm,
        deliveryAddress: form.deliveryAddress.trim() || businessPickupAddress(form.deliveryMethod),
        department,
        customerName: form.customerName.trim(),
        orderText,
        totalExVat: manualTotal || productLines.length > 0 || delivery.active && delivery.amountIncl !== null ? money(total) : "",
        logo: productLines.some((line) => line.withLogo) && !form.logo.trim()
          ? "Eigen logo volgens orderregels"
          : !productLines.some(line => line.withLogo) && form.logo === "Eigen logo volgens orderregels" ? "" : form.logo,
        ...(initialOrder ? {} : {
          entered: false,
          productionScheduled: false,
          logoChecked: false,
          packagingChecked: false,
          textChecked: false,
        }),
        ...(initialOrder && (initialOrder.logo !== form.logo || JSON.stringify(initialOrder.letterLines.map(line => [line.id, line.withLogo])) !== JSON.stringify(form.letterLines.map(line => [line.id, line.withLogo])) || JSON.stringify(parseOrderText(initialOrder.orderText).productLines.map(line => [line.productId, line.choice, line.withLogo, line.quantity])) !== JSON.stringify(productLines.map(line => [line.productId, line.choice, line.withLogo, line.quantity]))) ? { logoChecked: false } : {}),
        ...(initialOrder?.packaging !== form.packaging ? { packagingChecked: false } : {}),
        ...(initialOrder?.textInstructions !== form.textInstructions ? { textChecked: false } : {}),
        ...(initialOrder && (JSON.stringify(b2bProductionLetters(initialOrder).lines) !== JSON.stringify(combinationDetails.lines) || initialOrder.department !== department) ? { letterProductionDone: false, ...(department === "chocolade" ? { productionDone: false, productionDoneAt: "" } : {}) } : {}),
        ...(initialOrder && (
          initialOrder.deliveryWindowType !== form.deliveryWindowType ||
          initialOrder.deliveryDate !== form.deliveryDate ||
          initialOrder.deliveryDateEnd !== form.deliveryDateEnd ||
          initialOrder.deliveryWeek !== form.deliveryWeek
        ) ? { productionScheduled: false } : {}),
        year:
          form.deliveryWindowType === "week" && form.deliveryWeek
            ? form.deliveryWeek.slice(0, 4)
            : form.deliveryDate
              ? yearFromDate(form.deliveryDate)
              : initialOrder?.year || seasonYear,
        season: initialOrder?.season || season,
        source: initialOrder?.source || "handmatig",
        sourceSheet: initialOrder?.sourceSheet || "",
      });
      try { sessionStorage.removeItem(draftKey); } catch { /* The order is saved even if browser storage is unavailable. */ }
      onSaved(saved);
    } catch (error) {
      setMessage(
        error instanceof TypeError ? "Geen verbinding met de opslag. Controleer je internetverbinding en probeer opnieuw." : error instanceof Error ? error.message : "B2B-bestelling opslaan is mislukt."
      );
    } finally {
      setSaving(false);
    }
  }

  function hasInvalidBasePrice() {
    return form.productLines.some(line => {
      const value = basePriceInputs[line.id];
      return value !== undefined && (!value.trim() || !Number.isFinite(Number(value.replace(",", "."))) || Number(value.replace(",", ".")) < 0);
    });
  }

  function goToStep(next: number) {
    if (saving) return;
    setMessage("");
    if (next > 2 && form.letterGroup && validateLetterGroup(form.letterGroup)) { setStep(2); setMessage(validateLetterGroup(form.letterGroup)); return; }
    if (next > 1) {
      if (!form.customerName.trim()) { setStep(1); setMessage("Vul minimaal de klantnaam in."); return; }
      const invalid = formRef.current?.querySelector<HTMLInputElement>('[data-form-step="1"] input:invalid');
      if (invalid) { setStep(1); setMessage(`Controleer ${invalid.getAttribute("aria-label") || invalid.closest("label")?.textContent}: ${invalid.validationMessage}`); return; }
      if (form.deliveryWindowType === "range" && (!form.deliveryDate || !form.deliveryDateEnd || form.deliveryDateEnd < form.deliveryDate)) { setStep(1); setMessage("Vul een geldige begin- en einddatum voor de leverperiode in."); return; }
      if (form.deliveryWindowType === "week" && !form.deliveryWeek) { setStep(1); setMessage("Kies de gewenste leverweek."); return; }
      if (delivery.active && form.deliveryPricing.mode !== "unpriced" && delivery.amountIncl === null) { setStep(1); setMessage("Vul een geldige bezorgpostcode in of geef handmatig de bezorgkosten inclusief btw op."); return; }
    }
    if (next === 3 && form.status === "akkoord" && b2bProductionLetters({ id: initialOrder?.id || "new", orderText: serializeOrderText(form.productLines, form.orderText), letterLines: form.letterLines, logo: form.logo }).issues.length) { setStep(2); setMessage("Kies de chocoladesmaak bij de combinatieproducten."); return; }
    if (next === 3 && form.productLines.some(line => !validLogoPrice(line))) { setStep(2); setMessage("Vul geldige logokosten in (0 of meer, maximaal 2 decimalen)."); return; }
    if (next === 3 && hasInvalidBasePrice()) { setStep(2); setMessage("Vul een geldige stukprijs in."); return; }
    setStep(next);
  }

  function textField(key: "customerName" | "contactName" | "customerEmail" | "phone" | "deliveryMethod" | "logo" | "packaging" | "textInstructions" | "priceAgreement", label: string, type = "text") {
    return <label className={styles.field}>{label}<input aria-label={label} type={type} value={form[key]} onChange={event => setField(key, event.target.value)} /></label>;
  }

  function renderOrderItems(editable: boolean) {
    const productRows = form.productLines.filter(line => !["chocoladeletter", "chocolade-vormletter"].includes(line.productId) || !form.letterLines.length);
    const looseLetters = form.letterLines.filter(line => !b2bLetterInPackage(line));
    const packageLetters = form.letterLines.filter(b2bLetterInPackage);
    const count = looseLetters.length + productRows.length;
    if (!count && !packageLetters.length && editable) return null;
    return <div className={styles.cart} aria-label={editable ? "Bestelling aanpassen" : "Bestelling controleren"}>
      <div className={styles.cartHead}><h3>{count ? `Bestelling · ${count} ${count === 1 ? "regel" : "regels"}` : "Jouw bestelling"}</h3><span>{form.productLines.reduce((sum, line) => sum + line.quantity, 0)} artikelen</span></div>
      {count > 0 && <div className={styles.cartColumns} aria-hidden="true"><span>Artikel</span><span>Aantal</span><span>Prijs / stuk<br/><small>excl. btw en logo</small></span><span>Logo<br/><small>tarief per stuk excl. btw</small></span><span>Regeltotaal<br/><small>excl. btw</small></span><span/></div>}
      {looseLetters.map((line, index) => {
        const price = letterPriceLine(line, form.productLines);
        const base = price ? unitPriceWithoutLogo(price) : 0;
        const logo = line.withLogo && price ? roundCents(line.quantity * lineLogoPrice(price)) : 0;
        const amount = roundCents(line.quantity * base + logo);
        return <div key={line.id} className={styles.cartRow} data-order-item="letter" data-item-id={line.id}>
          <div className={styles.cartArticle}><span className={styles.letterMark}>{line.letter}</span><div><strong>{line.style === "vorm" ? "Vormletter" : "Spuitletter"} {line.letter}</strong><p>{line.chocolate === "melk" ? "Melk" : line.chocolate === "puur" ? "Puur" : "Wit"} · {line.size === "groot" ? "Groot" : "Klein"}</p>{line.exceptions.length > 0 && <div className={styles.itemTags}>{line.exceptions.map(exception => <span key={exception} data-exception={exception}>{exception === "vegan" && <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M19 4C10 4 5 8 5 15c0 3 2 5 5 5 7 0 9-7 9-16Z"/><path d="M6 18c3-4 6-6 10-9"/></svg>}{B2B_LETTER_EXCEPTIONS.find(item => item.id === exception)?.label || exception}</span>)}</div>}{editable ? <label className={styles.decorationField}>Decoratie<input aria-label={`Decoratie letterregel ${index + 1}: ${line.letter}`} maxLength={240} placeholder="Bijv. blauwe balletjes" value={line.decoration || ""} onChange={event => updateLetterLine(line.id, { decoration: event.target.value })}/></label> : line.decoration && <p className={styles.decorationNote}>Decoratie · {line.decoration}</p>}</div></div>
          <div className={styles.cartQuantity}>{editable ? <label><span>Aantal</span><input aria-label={`Aantal letterregel ${index + 1}: ${line.letter}`} type="number" min="1" max="10000" value={line.quantity} onChange={event => updateLetterLine(line.id, { quantity: Math.max(1, Number(event.target.value) || 1) })}/></label> : <strong>{line.quantity}×</strong>}</div>
          <div className={styles.cartUnit}><span>Prijs / stuk</span><strong>{money(base)}</strong><small>{price?.manualPrice ? "Prijsafspraak" : "Folderprijs"}</small></div>
          <div className={styles.cartLogo}>{editable ? <label data-selected={Boolean(line.withLogo)}><input type="checkbox" aria-label={`Logo op letterregel ${index + 1}: ${line.letter} · ${line.chocolate} · ${line.size}`} checked={Boolean(line.withLogo)} onChange={event => updateLetterLine(line.id, { withLogo: event.target.checked })}/><span>{line.withLogo ? "Met logo" : "Zonder logo"}<small>{line.withLogo ? `+ ${money(logo)}` : "+ € 0,00"}</small></span></label> : <span>{line.withLogo ? `Met logo · + ${money(logo)}` : "Zonder logo"}</span>}{editable && line.withLogo && price && logoPriceInput(price, `letterregel ${index + 1}: ${line.letter}`, true)}</div>
          <div className={styles.cartAmount}><span>Regeltotaal</span><strong>{money(amount)}</strong><small>{line.quantity} × {money(base)}{logo > 0 ? ` + ${money(logo)} logo` : ""}</small></div>
          {editable && <button type="button" aria-label={`Letterregel ${index + 1} verwijderen`} className={styles.removeItem} onClick={() => setLetterLines(form.letterLines.filter(item => item.id !== line.id))}>×</button>}
        </div>;
      })}
      {productRows.map(line => {
        const product = catalogProduct(line.productId);
        const base = unitPriceWithoutLogo(line);
        const logo = line.withLogo ? roundCents(line.quantity * lineLogoPrice(line)) : 0;
        const title = lineDescription({...line, withLogo: false});
        return <div key={line.id} className={styles.cartRow} data-order-item="product" data-item-id={line.id}>
          <div className={styles.cartArticle}><div><strong><B2BProductText text={title}/></strong>{product && productHasLetterChoice(product) && editable && <label className={styles.packageLetterField}><span>Letter</span><select aria-label={`Letter in ${title}`} value={productLetterChoice(product, line.choice)} onChange={event => updateProductLine(line.id, { choice: productChoiceWithLetter(product, line.choice, event.target.value) })}>{PACKAGE_LETTERS.map(letter => <option key={letter} value={letter}>{letter}</option>)}</select></label>}{product && combinationProduct(product.id) && editable && <div className={styles.packageFields}>
            {product.id === "klein-sintpakket" && <label className={styles.packageLetterField}><span>Letter in pakket</span><select aria-label={`Letter in ${title}`} value={line.packageLetter || ""} onChange={event => updateProductLine(line.id, { packageLetter: event.target.value })}><option value="" disabled>Kies letter</option>{PACKAGE_LETTERS.map(letter => <option key={letter} value={letter}>{letter}</option>)}</select></label>}
            <label className={styles.packageLetterField}><span>Chocolade in pakket</span><select aria-label={`Chocolade in ${title}`} data-incomplete={!line.letterChocolate || undefined} value={line.letterChocolate || ""} onChange={event => updateProductLine(line.id, { letterChocolate: event.target.value as B2BLetterLine["chocolate"] })}><option value="" disabled>Kies smaak</option><option value="melk">Melk</option><option value="puur">Puur</option><option value="wit">Wit</option></select></label>
          </div>}</div></div>
          <div className={styles.cartQuantity}>{editable ? <label><span>Aantal</span><input aria-label={`Aantal ${title}`} type="number" min="1" max="10000" value={line.quantity} onChange={event => updateProductLine(line.id, { quantity: Math.max(1, Number(event.target.value) || 1) })}/></label> : <strong>{line.quantity}×</strong>}</div>
          <div className={styles.cartUnit}>{editable ? <label><span>Prijs / stuk excl. logo</span><input aria-label={`Prijs ${title}`} type="text" inputMode="decimal" value={basePriceInputs[line.id] ?? decimalInput(base)} onChange={event => editBasePrice(line, event.target.value)} onBlur={() => finishBasePrice(line.id)}/></label> : <strong>{money(base)}</strong>}{line.manualPrice && product && !product.manualPriceOnly && editable && <button type="button" className={styles.priceReset} onClick={() => updateProductLine(line.id, { manualPrice: false })}>Folderprijs gebruiken</button>}</div>
          <div className={styles.cartLogo}>
            {editable ? <label data-selected={line.withLogo}><input aria-label={`Logo op ${title}`} type="checkbox" checked={line.withLogo} onChange={event => updateProductLine(line.id, { withLogo: event.target.checked })}/><span>{line.withLogo ? "Met logo" : "Zonder logo"}<small>{line.withLogo ? `+ ${money(logo)}` : "+ € 0,00"}</small></span></label> : <span>{line.withLogo ? `Met logo · + ${money(logo)}` : "Zonder logo"}</span> }
            {editable && line.withLogo && logoPriceInput(line, title)}
            {!editable && line.withLogo && <small>{money(lineLogoPrice(line))} per stuk excl. btw</small>}
            {line.withLogo && product?.logoPlacement && <small>Logo op {product.logoPlacement}</small>}
          </div>
          <div className={styles.cartAmount}><span>Regeltotaal</span><strong>{money(roundCents(line.quantity * base + logo))}</strong><small>{line.quantity} × {money(base)}{logo > 0 ? ` + ${money(logo)} logo` : ""}</small></div>
          {editable && <button type="button" aria-label={`${title} verwijderen`} className={styles.removeItem} onClick={() => setProductLines(form.productLines.filter(item => item.id !== line.id))}>×</button>}
        </div>;
      })}
      {packageLetters.length > 0 && <details className={styles.extra}>
        <summary>Letters in pakketten · inbegrepen in de pakketprijs</summary>
        <p>Deze letters gaan mee in de productieplanning. Ze tellen niet als losse bestelartikelen.</p>
        {packageLetters.map((line, index) => <div key={line.id} data-order-item="package-letter">
          <B2BLetterLineBadges lines={[line]} />
          {editable && <><label className={styles.field}>Aantal in pakketten<input aria-label={`Aantal pakketletters ${index + 1}`} type="number" min="1" max="10000" value={line.quantity} onChange={event => updateLetterLine(line.id, {quantity: Math.max(1, Number(event.target.value) || 1)})}/></label>
          <button type="button" onClick={() => setLetterLines(form.letterLines.filter(item => item.id !== line.id))}>Pakketletterregel {index + 1} verwijderen</button></>}
        </div>)}
      </details>}
      {!count && <p className={styles.cartEmpty}>Voeg chocoladeletters of andere producten toe met de knoppen hieronder.</p>}
      {count > 0 && <div className={styles.cartFoot}><span>Artikelprijzen hierboven zijn excl. btw</span><div><strong>{money(calculatedTotalEx)} excl. btw</strong><span>{money(calculatedTotalIncl)} incl. btw</span></div></div>}
    </div>;
  }

  const hasDelivery = delivery.active;
  const hasPickup = /afhal|afhaal|ophal/i.test(form.deliveryMethod);
  const steps = ["Klant & levering", "Producten", "Controleren"];

  return (
    <form ref={formRef} onSubmit={submitOrder} noValidate aria-busy={saving} className={styles.form}>
      <nav className={styles.steps} aria-label="Bestelling invoeren">
        {steps.map((label, index) => <button type="button" key={label} className={styles.step} aria-current={step === index + 1 ? "step" : undefined} onClick={() => goToStep(index + 1)} disabled={saving}>
          <span className={styles.stepNumber}>{step > index + 1 ? "✓" : index + 1}</span><span>{label}</span>
        </button>)}
      </nav>
      <div className={styles.formGrid}>
        <section data-form-step="1" hidden={step !== 1} className={styles.formPanel}>
          <h2 tabIndex={-1}>Klant & levering</h2>

          {initialOrder?.folderQuote && <details className={styles.notice}>
            <summary>Ontvangen via de folder · {initialOrder.folderQuote.reference}</summary>
            <p>{initialOrder.folderQuote.mailSentAt ? "Interne e-mailmelding verstuurd." : "De aanvraag is opgeslagen; controleer de interne e-mailmelding."}</p>
            <pre className="whitespace-pre-wrap break-words font-sans">{initialOrder.folderQuote.quoteText}</pre>
          </details>}
          <div className={styles.fieldGrid}>
            {textField("customerName", "Bedrijfsnaam / klantnaam *")}
            {textField("contactName", "Contactpersoon")}
            {textField("customerEmail", "E-mailadres", "email")}
            {textField("phone", "Telefoonnummer", "tel")}
          </div>
          <hr className={styles.rule} />
          <p className={styles.field}>Hoe ontvangt de klant de bestelling?</p>
          <div className={styles.segments}>
            <button type="button" aria-pressed={hasPickup} onClick={() => { if (!hasPickup) setForm(current => ({ ...current, deliveryMethod: "Afhalen bij Strik", deliveryAddress: "" })); }}>Afhalen</button>
            <button type="button" aria-pressed={hasDelivery} onClick={() => setForm(current => ({ ...current, deliveryMethod: "Bezorgen", deliveryAddress: hasPickup ? "" : current.deliveryAddress, deliveryPricing: current.deliveryPricing.mode === "unpriced" ? { ...current.deliveryPricing, mode: "automatic" } : current.deliveryPricing }))}>Bezorgen</button>
          </div>
          <div className={styles.fieldGrid}>
            {hasPickup ? <label className={styles.field}>Afhaallocatie<select aria-label="Afhaallocatie" value={form.deliveryMethod} onChange={event => { const method = event.target.value; setForm(current => ({ ...current, deliveryMethod: method, deliveryAddress: "" })); }}><option value="Afhalen bij Strik">Locatie nog afspreken</option>{BUSINESS_PICKUP_LOCATIONS.map(location => <option key={location.id} value={businessPickupLabel(location.id)}>{location.label}</option>)}{form.deliveryMethod !== "Afhalen bij Strik" && !BUSINESS_PICKUP_LOCATIONS.some(location => businessPickupLabel(location.id) === form.deliveryMethod) && <option value={form.deliveryMethod}>{form.deliveryMethod}</option>}</select></label> : hasDelivery || form.deliveryMethod ? textField("deliveryMethod", "Bezorgafspraak") : null}
            <label className={styles.field}>Levermoment
              <select value={form.deliveryWindowType} onChange={event => {
                const deliveryWindowType = event.target.value as B2BFormState["deliveryWindowType"];
                setForm(current => {
                  if (deliveryWindowType === "week") {
                    const deliveryWeek = current.deliveryWeek || isoWeekFromDate(current.deliveryDate);
                    const bounds = isoWeekBounds(deliveryWeek);
                    return { ...current, deliveryWindowType, deliveryWeek, deliveryDate: bounds?.start || "", deliveryDateEnd: bounds?.end || "", productionDate: "" };
                  }
                  return { ...current, deliveryWindowType, deliveryDateEnd: deliveryWindowType === "range" ? current.deliveryDateEnd || current.deliveryDate : "", deliveryWeek: "", productionDate: "" };
                });
              }}>
                <option value="date">Vaste datum</option><option value="range">Tussen twee data</option><option value="week">Hele week</option>
              </select>
            </label>
            {form.deliveryWindowType === "week" ? <label className={styles.field}>Gewenste leverweek
              <input type="week" aria-label="Gewenste leverweek" value={form.deliveryWeek} onChange={event => {
                const deliveryWeek = event.target.value, bounds = isoWeekBounds(deliveryWeek);
                setForm(current => ({ ...current, deliveryWeek, deliveryDate: bounds?.start || "", deliveryDateEnd: bounds?.end || "", productionDate: "" }));
              }} />
            </label> : <label className={styles.field}>{form.deliveryWindowType === "range" ? "Van" : "Gewenste datum"}
              <input type="date" aria-label={form.deliveryWindowType === "range" ? "Begin gewenste leverperiode" : "Vaste leverdatum"} value={form.deliveryDate} onChange={event => setForm(current => ({ ...current, deliveryDate: event.target.value, productionDate: "" }))} />
            </label>}
            {form.deliveryWindowType === "range" && <label className={styles.field}>Tot en met
              <input type="date" aria-label="Einde gewenste leverperiode" min={form.deliveryDate || undefined} value={form.deliveryDateEnd} onChange={event => setForm(current => ({ ...current, deliveryDateEnd: event.target.value, productionDate: "" }))} />
            </label>}
            {(hasDelivery || form.deliveryAddress) && <label className={`${styles.field} ${styles.fullWidth}`}>{hasPickup ? "Afhaaladres" : "Bezorgadres"}
              <textarea rows={3} value={form.deliveryAddress} onChange={event => setField("deliveryAddress", event.target.value)} />
            </label>}
          </div>
          {hasDelivery && <div className={styles.deliveryPricing} aria-label="Bezorgkosten instellen">
            <div className={styles.deliveryPricingHead}><h3>Bezorgkosten</h3><span>{form.deliveryPricing.mode === "manual" ? "Handmatig aangepast" : form.deliveryPricing.mode === "unpriced" ? "Nog niet ingesteld" : "Op basis van postcode"}</span></div>
            <div className={styles.fieldGrid}>
              <label className={styles.field}>Postcode bezorging<input aria-label="Postcode bezorging" autoComplete="off" placeholder="Bijv. 6511 AB" value={form.deliveryPricing.postcode || businessAddressPostcode(form.deliveryAddress)} onChange={event => setField("deliveryPricing", { ...form.deliveryPricing, postcode: event.target.value, mode: form.deliveryPricing.mode === "unpriced" ? "automatic" : form.deliveryPricing.mode })}/><small>De vier cijfers zijn voldoende.</small></label>
              <label className={styles.field}>Bezorgkosten incl. btw<input aria-label="Bezorgkosten incl. btw" inputMode="decimal" placeholder="Vul postcode of bedrag in" value={form.deliveryPricing.mode === "manual" ? form.deliveryPricing.manualIncl : delivery.amountIncl === null ? "" : decimalInput(delivery.amountIncl)} onChange={event => setField("deliveryPricing", { ...form.deliveryPricing, mode: "manual", manualIncl: event.target.value })}/><small>{delivery.amountEx === null ? "Bedrag is inclusief 9% btw." : `${money(delivery.amountEx)} excl. btw · ${money(delivery.amountIncl!)} incl. btw`}</small></label>
            </div>
            <p>{form.deliveryPricing.mode === "unpriced" ? "Bij deze bestaande bestelling zijn nog geen bezorgkosten ingesteld. De oorspronkelijke prijs blijft behouden totdat je een tarief kiest." : form.deliveryPricing.mode === "manual" ? `Je eigen bedrag wordt gebruikt.${delivery.rate ? ` Postcodetarief: ${money(delivery.rate.amountIncl)} incl. btw (${delivery.rate.label}).` : ""}` : delivery.rate ? `${delivery.rate.label === "Standaardtarief" ? "Standaardtarief buiten de genoemde postcodegebieden" : `Tarief voor postcode ${delivery.rate.label}`}. Je kunt het bedrag hierboven aanpassen.` : "Vul de bezorgpostcode in voor het standaardbedrag, of geef zelf een bedrag op."}</p>
            {form.deliveryPricing.mode !== "automatic" && <button type="button" className={styles.priceReset} onClick={() => setField("deliveryPricing", { ...form.deliveryPricing, mode: "automatic", manualIncl: "" })}>Postcodetarief gebruiken</button>}
          </div>}

        </section>

        <section data-form-step="2" hidden={step !== 2} className={styles.formPanel}>
          <h2 tabIndex={-1}>De bestelling</h2>

          {form.letterGroup ? <GroupedLetterEditor group={form.letterGroup} disabled={saving} onChange={updateLetterGroup} /> : renderOrderItems(true)}

          {addFeedback && <p role="status" className={addFeedback.startsWith("Toegevoegd") || addFeedback.startsWith("Logo ") ? styles.notice : styles.error}>{addFeedback}</p>}
          {!form.letterGroup && <>
          {!builderOpen && <div className={styles.addProductBar}><button type="button" className={styles.button} aria-expanded={builderOpen} onClick={() => setBuilderOpen(true)}>+ Artikel toevoegen</button></div>}
          <div className={styles.builderPanel} hidden={!builderOpen}>
            <div className={styles.builderHeading}><h3>Artikel toevoegen</h3><button type="button" className={styles.quiet} onClick={() => setBuilderOpen(false)}>Sluiten</button></div>
            <label className={styles.field}>Product<select aria-label="Product" value={productTab === "letters" ? "letters" : productTab === "products" ? productDraft.productId : ""} onChange={event => {
              const productId = event.target.value;
              if (productId === "letters") { setProductTab("letters"); return; }
              const nextProduct = catalogProduct(productId), choices = nextProduct ? choicesForProduct(nextProduct) : [];
              setProductTab("products");
              updateProductDraft({ productId, choice: choices.length === 1 ? choices[0] : "__unset__", description: nextProduct?.name || "", unitPriceEx: "", quantity: 1, manualPrice: !nextProduct || Boolean(nextProduct.manualPriceOnly), withLogo: false, logoUnitPriceEx: undefined, logoPriceDraft: undefined, letterChocolate: "", packageLetter: "" });
            }}>
              <option value="" disabled>Kies een artikel</option>
              {season !== "kerst" && <option value="letters">{form.productLines.some(line => line.productId === "sint-pakket-op-maat") ? "Chocoladeletters · los of in pakket" : "Losse chocoladeletters"}</option>}
              {MANUAL_PRODUCT_CATALOG.filter(item => initialOrder?.season === "sint-kerst" || item.id.startsWith("kerst-") === (season === "kerst")).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              <option value={CUSTOM_PRODUCT_ID}>Ander product</option>
            </select></label>
          <div hidden={productTab !== "letters"}>
            <div className={styles.productBuilder}>
              {form.productLines.some(line => line.productId === "sint-pakket-op-maat") && <label className={`${styles.field} ${styles.fullWidth}`}><span><input type="checkbox" aria-label="Letters inbegrepen in pakketprijs" checked={Boolean(letterDraft.includedInPackage)} onChange={event => updateLetterDraft({ includedInPackage: event.target.checked })}/> Deze letters zitten in het pakket · prijs inbegrepen</span></label>}
              <label className={styles.field}>Letter<select aria-label="Letter" value={letterDraft.letter} onChange={event => updateLetterDraft({ letter: event.target.value })}>
                <option value="" disabled>Kies letter</option>{(letterDraft.style === "vorm" ? B2B_VORM_LETTERS : B2B_SPUIT_LETTERS).map(letter => <option key={letter} value={letter}>{letter}</option>)}
              </select></label>
              <label className={styles.field}>Chocolade<select aria-label="Chocolade" value={letterDraft.chocolate} onChange={event => updateLetterDraft({ chocolate: event.target.value as B2BLetterLine["chocolate"] })}>
                <option value="" disabled>Kies smaak</option><option value="melk">Melk</option><option value="puur">Puur</option><option value="wit">Wit</option>
              </select></label>
              <label className={styles.field}>Soort<select aria-label="Soort" value={letterDraft.style} onChange={event => updateLetterDraft({ style: event.target.value as B2BLetterLine["style"] })}>
                <option value="" disabled>Kies soort</option><option value="spuit">Spuit</option><option value="vorm">Vorm (S of Q)</option>
              </select></label>
              <label className={styles.field}>Formaat<select aria-label="Formaat" value={letterDraft.size} onChange={event => updateLetterDraft({ size: event.target.value as B2BLetterLine["size"] })}>
                <option value="" disabled>Kies formaat</option><option value="groot">Groot</option>{letterDraft.style !== "vorm" && <option value="klein">Klein</option>}
              </select></label>
              <label className={styles.field}>Aantal<input data-order-draft aria-label="Aantal letters" type="number" min="1" max="10000" value={letterDraft.quantity || ""} onChange={event => updateLetterDraft({ quantity: Number(event.target.value) })} /></label>
              <label className={styles.logoChoice}><input aria-label="Eigen logo op deze letters" type="checkbox" checked={Boolean(letterDraft.withLogo)} onChange={event => updateLetterDraft({ withLogo: event.target.checked })} /><span>Eigen logo op deze letters<small>+ {money(0.5)} per letter excl. btw · hieronder aanpasbaar</small></span></label>
              <details className={styles.letterExtras}><summary>Bijzondere wensen</summary>              <fieldset className={styles.exceptions}><legend>Bijzondere wensen</legend><div>{B2B_LETTER_EXCEPTIONS.map(({ id, label }) => <label key={id}><input type="checkbox" checked={letterDraft.exceptions.includes(id)} onChange={event => updateLetterDraft({ exceptions: event.target.checked ? [...letterDraft.exceptions, id] : letterDraft.exceptions.filter(value => value !== id) })} />{label}</label>)}</div></fieldset></details>
              <label className={`${styles.field} ${styles.fullWidth}`}>Decoratie (optioneel)<input aria-label="Decoratie op deze letters" maxLength={240} placeholder="Bijv. blauwe balletjes in plaats van rood" value={letterDraft.decoration || ""} onChange={event => updateLetterDraft({ decoration: event.target.value })}/></label>
              <div className={styles.addLine}><button type="button" className={styles.button} onClick={addLetterToOrder}>+ Letter toevoegen</button></div>
            </div>
          </div>
          <div hidden={productTab !== "products" || !productDraft.productId}>
            <div className={styles.productBuilder}>
              {productDraft.productId === CUSTOM_PRODUCT_ID ? <label className={`${styles.field} ${styles.fullWidth}`}>Omschrijving<input value={productDraft.description} onChange={event => updateProductDraft({ description: event.target.value })} /></label> : <label className={`${styles.field} ${styles.fullWidth}`}>Variant<select disabled={!productDraft.productId} value={draftProduct ? productVariantChoice(draftProduct, productDraft.choice) : productDraft.choice} onChange={event => updateProductDraft({ choice: draftProduct && productHasLetterChoice(draftProduct) ? productChoiceWithLetter(draftProduct, event.target.value, productLetterChoice(draftProduct, productDraft.choice)) : event.target.value })}>
                <option value="__unset__" disabled>Kies variant</option>{draftChoices.map(choice => <option key={choice} value={choice}>{internalChoiceLabel(draftProduct!, choice)}</option>)}
              </select></label>}
              {draftProduct && productHasLetterChoice(draftProduct) && <label className={styles.field}>Letter bij speculaasbrok<select aria-label="Letter bij speculaasbrok" disabled={productDraft.choice === "__unset__"} value={productLetterChoice(draftProduct, productDraft.choice)} onChange={event => updateProductDraft({ choice: productChoiceWithLetter(draftProduct, productDraft.choice, event.target.value) })}>{PACKAGE_LETTERS.map(letter => <option key={letter} value={letter}>{letter}</option>)}</select></label>}
              {draftProduct && combinationProduct(draftProduct.id) && <>
                {draftProduct.id === "klein-sintpakket" && <label className={styles.field}>Letter in pakket<select aria-label="Letter in pakket" value={productDraft.packageLetter || ""} onChange={event => updateProductDraft({ packageLetter: event.target.value })}><option value="" disabled>Kies letter</option>{PACKAGE_LETTERS.map(letter => <option key={letter} value={letter}>{letter}</option>)}</select></label>}
                <label className={styles.field}>Chocolade in pakket<select aria-label="Chocolade in pakket" value={productDraft.letterChocolate || ""} onChange={event => updateProductDraft({ letterChocolate: event.target.value as B2BLetterLine["chocolate"] })}><option value="" disabled>Kies smaak</option><option value="melk">Melk</option><option value="puur">Puur</option><option value="wit">Wit</option></select></label>
                <p className={styles.combinationHint}>De letter gaat mee in de letterplanning. Het pakket blijft één bestelartikel.</p>
              </>}
              <label className={styles.field}>Aantal<input data-order-draft aria-label="Aantal producten" type="number" min="1" max="10000" value={productDraft.quantity || ""} onChange={event => updateProductDraft({ quantity: Number(event.target.value) })} /></label>
              {draftProduct?.manualPriceOnly ? <label className={styles.field}>Afgesproken pakketprijs excl. btw<input aria-label="Afgesproken pakketprijs excl. btw" data-order-draft type="number" min="0" step="0.01" value={productDraft.unitPriceEx} onChange={event => updateProductDraft({unitPriceEx: event.target.value, manualPrice: true})}/><small>Vaste prijs voor de complete inhoud, inclusief afgesproken verpakking. Beschrijf hieronder de inhoud en uitzonderingen.</small></label> : <details className={styles.letterExtras}><summary>Prijs aanpassen{productDraft.unitPriceEx ? ` · € ${productDraft.unitPriceEx.replace(".", ",")} excl. btw` : ""}</summary>              <label className={styles.field}>Prijs p.s. excl. btw<input data-order-draft type="number" min="0" step="0.01" value={productDraft.unitPriceEx} onChange={event => updateProductDraft({ unitPriceEx: event.target.value, manualPrice: true })} />{productDraft.withLogo && <small>Dit bedrag is inclusief het gekozen logo.</small>}</label></details>}
              {productDraft.productId && <div><label className={styles.field}><span><input type="checkbox" aria-label="Eigen logo op dit product" checked={productDraft.withLogo} onChange={event => updateProductDraft({ withLogo: event.target.checked })} /> Eigen logo · + {money(lineLogoPrice(productDraft))} p.s. excl. btw</span>{draftProduct?.logoPlacement && <small>Logo op {draftProduct.logoPlacement}</small>}</label>{productDraft.withLogo && <label className={styles.field}>Logokosten per stuk excl. btw<input data-order-draft aria-label="Logokosten nieuw product" inputMode="decimal" value={productDraft.logoPriceDraft ?? productDraft.logoUnitPriceEx ?? decimalInput(lineLogoPrice(productDraft))} onChange={event => updateProductDraft({logoPriceDraft: event.target.value})} aria-invalid={!validLogoPrice(productDraft)}/></label>}</div>}
              <div className={styles.addLine}><button type="button" className={styles.button} onClick={addProductToOrder}>+ Product toevoegen</button></div>
            </div>
          </div>
          </div>
          {form.letterLines.some(line => !b2bLetterInPackage(line)) && <details className={styles.priceAgreements}><summary>Prijsafspraak voor chocoladeletters aanpassen</summary><p>Deze stukprijs geldt voor de letterregels met dezelfde soort, hetzelfde formaat en dezelfde logo-keuze. Logokosten komen daar apart bij.</p>{form.productLines.filter(line => ["chocoladeletter", "chocolade-vormletter"].includes(line.productId)).map(line => <label key={line.id} className={styles.priceAgreementField}><span>{lineDescription(line)} · {line.quantity} stuks<br/><small>Prijs per stuk excl. logo en btw</small></span><input aria-label={`Prijs ${lineDescription(line)}`} type="text" inputMode="decimal" value={basePriceInputs[line.id] ?? decimalInput(unitPriceWithoutLogo(line))} onChange={event => editBasePrice(line, event.target.value)} onBlur={() => finishBasePrice(line.id)}/><button type="button" className={styles.priceReset} onClick={() => updateProductLine(line.id, { manualPrice: false })}>Folderprijs</button></label>)}</details>}
          </>}
          {form.letterOrderText && !form.letterGroup && <details className={styles.extra}><summary>Oude vrije letteromschrijving</summary><p className="whitespace-pre-wrap">{form.letterOrderText}</p></details>}
          <label className={styles.giftWrapChoice}>
            <input
              type="checkbox"
              checked={hasIndividualGiftWrap(form.packaging)}
              onChange={event => setField("packaging", withIndividualGiftWrap(form.packaging, event.target.checked))}
            />
            <span>Alles apart in cadeaupapier<small>Hele bestelling · inpakkosten via prijsafspraak</small></span>
          </label>
          <details className={`${styles.extra} ${styles.orderNotes}`}>
            <summary>Afspraken & notities{extraDataCount ? ` · ${extraDataCount} ingevuld` : ""}</summary>
          {form.productLines.length > 0 && <div className={styles.cartBulk}><span>Logo’s in één keer instellen:</span><button type="button" onClick={() => applyLogoToAll(true)}>Logo bij alle artikelen</button><button type="button" onClick={() => applyLogoToAll(false)}>Alle logo’s uit</button></div>}
            <div className={styles.fieldGrid}>
              <label className={`${styles.field} ${styles.fullWidth}`}>Afspraken voor de klant<textarea rows={2} value={form.orderText} onChange={event => setField("orderText", event.target.value)} /><small>Worden opgenomen in de bestelling en klantbevestiging.</small></label>
              <label className={`${styles.field} ${styles.fullWidth}`}>Interne notitie<textarea rows={2} value={form.importantNotes} onChange={event => setField("importantNotes", event.target.value)} /><small>Alleen voor het team. Alleen deze notitie wijzigen verstuurt geen nieuwe bestelmail.</small></label>
              <label className={`${styles.field} ${styles.fullWidth}`}>Notities verpakking/logo<textarea rows={2} value={packagingLogoNotes(form)} onChange={event => updatePackagingLogoNotes(event.target.value)} /></label>
              {textField("textInstructions", "Tekst op product / kaartje")}
              <label className={styles.field}>Betaalwijze<select value={form.paymentMethod} onChange={event => setField("paymentMethod", event.target.value as "invoice" | "store")}><option value="invoice">Op factuur</option><option value="store">In de winkel betalen</option></select></label>
              <label className={`${styles.field} ${styles.fullWidth}`}>Factuuradres, referentie of inkoopnummer<textarea rows={2} value={form.invoiceInfo} onChange={event => setField("invoiceInfo", event.target.value)} /></label>
            </div>
          </details>
        </section>

        <section data-form-step="3" hidden={step !== 3} className={styles.formPanel}>
          <h2 tabIndex={-1}>Controleer de bestelling</h2>
          <p className={styles.panelIntro}>Klant, inhoud en afspraken samen vóór het opslaan.</p>
          {[
            ["Klant", form.customerName], ["Contactpersoon", form.contactName], ["E-mailadres", form.customerEmail], ["Telefoon", form.phone],
            ["Levering", form.deliveryMethod], ["Levermoment", deliveryWindowLabel(form)], [hasPickup ? "Afhaaladres" : "Bezorgadres", form.deliveryAddress],
            ["Bezorgkosten", hasDelivery ? delivery.amountIncl === null ? "Nog niet ingesteld · controleer de bezorgafspraak" : `${money(deliveryIncl)} incl. btw (${money(deliveryEx)} excl. btw) · ${form.deliveryPricing.mode === "manual" ? "handmatig" : "postcodetarief"}${delivery.postcode ? ` · ${delivery.postcode}` : ""}` : ""],
            ["Fase", { aanvraag: "Aanvraag", offerte: "Offerte", akkoord: "Definitief · klant heeft akkoord gegeven", afgewezen: "Niet doorgegaan" }[form.status]],
          ].filter(([, value]) => value).map(([label, value]) => <div key={label} className={styles.reviewRow}><span>{label}</span><span>{value}</span></div>)}
          {form.letterGroup ? <GroupedLetterBreakdown group={form.letterGroup} matches={letterGroupMatchesOrder(form.letterGroup, form)} /> : renderOrderItems(false)}
          {hasIndividualGiftWrap(form.packaging) && <div className={styles.reviewRow}><span>Verpakking</span><span>{INDIVIDUAL_GIFT_WRAP}</span></div>}
          {[["Aanvullende afspraken", form.orderText], ["Notities verpakking/logo", packagingLogoNotes(form)], ["Tekst", form.textInstructions], ["Prijsafspraak", form.priceAgreement], ["Interne opmerkingen", form.importantNotes], ["Factuurgegevens", form.invoiceInfo], ["Betaalwijze", form.paymentMethod === "store" ? "In de winkel betalen" : "Op factuur"]].filter(([, value]) => value).map(([label, value]) => <div key={label} className={styles.reviewRow}><span>{label}</span><span>{value}</span></div>)}
          <p className={styles.reviewNote}>{form.status === "akkoord" ? "Na opslaan kun je de klant een definitieve bevestiging mailen. De interne back-up gaat automatisch naar info@strik-patisserie.nl." : "Deze bestelling is nog niet definitief. Je kunt de fase later aanpassen."}</p>
        </section>

        <div className={styles.summaryColumn}><aside className={styles.summary}>
          <h2>Deze bestelling</h2>
          <div className={styles.summaryPair}><small>Klant</small><strong>{form.customerName || "Nog in te vullen"}</strong></div>
          <div className={styles.summaryPair}><small>Levering</small><strong>{form.deliveryMethod || "Nog af te spreken"}</strong><br />{deliveryWindowLabel(form)}</div>
          <div className={styles.summaryPair}><small>Bestelregels</small>{groupTotals ? `${groupTotals.quantity} grote vormletters Q · ${groupTotals.logos} met logo` : form.productLines.length ? `${form.letterLines.length + form.productLines.filter(line => !["chocoladeletter", "chocolade-vormletter"].includes(line.productId) || !form.letterLines.length).length} regels · ${form.productLines.reduce((n, line) => n + line.quantity, 0)} artikelen` : "Nog geen producten"}</div>
          <label className={styles.field}>Fase<select value={form.status} onChange={event => setField("status", event.target.value as B2BFormState["status"])}>
            <option value="aanvraag">Aanvraag</option><option value="offerte">Offerte</option><option value="akkoord">Definitief · akkoord klant</option><option value="afgewezen">Niet doorgegaan</option>
          </select></label>
          <div className={styles.total}>
            <h3>{form.letterGroup ? "Verkoopprijs" : "Prijsopbouw"} <small>excl. btw</small></h3>
            <details className={styles.priceDetails}><summary>Prijsopbouw bekijken</summary>            {!form.letterGroup && <dl className={styles.priceBreakdown}><div><dt>Producten</dt><dd>{money(productsEx)}</dd></div><div data-price-part="logos"><dt>Logo’s{logosCount > 0 && <small>{logosCount} artikelen · tarief per regel</small>}</dt><dd>{money(logosEx)}</dd></div>{hasDelivery && <div data-price-part="delivery"><dt>Bezorgkosten<small>{delivery.amountIncl === null ? "Nog niet ingesteld" : `${money(deliveryIncl)} incl. btw`}</small></dt><dd>{delivery.amountEx === null ? "—" : money(deliveryEx)}</dd></div>}{manualTotal && <div><dt>Prijsafspraak</dt><dd>{money(roundCents(total - calculatedTotalEx - deliveryEx))}</dd></div>}</dl>}</details>
            <div className={styles.payableTotal}><span>Totaal excl. btw</span><strong>{form.letterGroup && !manualTotal ? "Nog niet afgesproken" : money(total)}</strong></div>
            {(!form.letterGroup || manualTotal) && <div className={styles.inclusiveTotal} data-price-part="inclusive-total"><span>Totaal incl. 9% btw</span><strong>{money(totalIncl)}</strong><small>{hasDelivery && delivery.amountIncl === null ? "Bezorgkosten nog niet afzonderlijk vastgelegd." : hasDelivery ? "Inclusief bezorgkosten en eventuele prijsafspraken." : manualTotal || form.productLines.some(line => line.manualPrice) ? "Inclusief eventuele prijsafspraken" : "Vergelijk met de folderprijs incl. btw."}</small></div>}
            <details className={styles.totalAgreement}><summary>Totaalafspraak aanpassen</summary>
              <div className={styles.agreedTotalEditor}>
                <label className={styles.field}><span>Afgesproken totaal excl. btw</span><input aria-label="Afgesproken totaal excl. btw" value={displayedTotalEx} onChange={event => { setManualTotal(true); setManualLogoBaseline(logosEx); setManualDeliveryBaseline(deliveryEx); setField("totalExVat", event.target.value); }} placeholder="Automatisch" /></label>
                <details className={styles.priceNote}>
                  <summary aria-label="Toelichting prijsafspraak" title={form.priceAgreement ? "Toelichting bekijken of wijzigen" : "Toelichting toevoegen"} data-has-note={Boolean(form.priceAgreement.trim()) || undefined}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 8h8M8 12h5"/></svg>
                  </summary>
                  <label className={styles.field}>Toelichting prijsafspraak<textarea rows={3} value={form.priceAgreement} onChange={event => setField("priceAgreement", event.target.value)} /></label>
                </details>
              </div>
              <p>Dit totaal bevat de huidige logo’s en bezorgkosten. Latere wijzigingen daarin worden bij het totaal verrekend.</p>{manualTotal && <button type="button" onClick={() => setManualTotal(false)}>Gebruik berekend totaal</button>}
            </details>
          </div>
        </aside></div>
        <div className={styles.feedback}>
          {draftNotice && <p role="status" className={styles.notice}>{draftNotice}</p>}
          {message && <p ref={messageRef} tabIndex={-1} role="alert" className={styles.error}>{message} Je invoer blijft bewaard.</p>}
        </div>
        <footer className={styles.formBottom}>
          <p>{step === 1 ? "* Vul minimaal de klantnaam in" : step === 2 ? "Controleer de artikelen, logo’s en totaalprijs." : "Je kunt alles nog aanpassen."}</p>
          <div className={styles.bottomActions}>
            <button type="button" disabled={saving} className={styles.quiet} onClick={step === 1 ? onCancel : () => goToStep(step - 1)}>{step === 1 ? "Annuleren" : "Vorige stap"}</button>
            {step === 3 ? <button key="save" type="submit" disabled={saving || !draftReady} className={styles.primary}>
              {saving ? "Opslaan…" : initialOrder ? "Wijziging opslaan" : "Bestelling opslaan"}
            </button> : <button key="next" type="button" disabled={saving || !draftReady} onClick={event => { event.preventDefault(); goToStep(step + 1); }} className={styles.primary}>
              {step === 1 ? "Verder naar producten →" : "Bestelling controleren →"}
            </button>}
          </div>
        </footer>
      </div>
    </form>
  );
}

function B2BOrderEditor({ order, season, seasonYear, onClose, onSaved }: Readonly<{
  order: SinterklaasB2BOrder | null;
  season: BusinessSeason;
  seasonYear: string;
  onClose: () => void;
  onSaved: (order: SinterklaasB2BOrder) => void;
}>) {
  return <>
    <header className={styles.header}>
      <div><p className={styles.eyebrow}>{seasonLabel(order?.season || season)} · B2B</p><h1>{order ? "Bestelling wijzigen" : "Nieuwe bestelling"}</h1><p className={styles.subtitle}>Klant en levering, de producten en daarna de laatste controle.</p></div>
      <button type="button" className={styles.quiet} onClick={onClose}>← Besteloverzicht</button>
    </header>
    <B2BOrderForm key={order?.id || "new-order"} initialOrder={order} season={season} seasonYear={seasonYear} onSaved={onSaved} onCancel={onClose} />
  </>;
}

function orderedLogoQuantity(order: SinterklaasB2BOrder, products: B2BProductLine[]) {
  const hasLooseLetters = order.letterLines.some(line => !b2bLetterInPackage(line));
  const letterCount = b2bLetterTotal(order.letterLines.filter(line => b2bLetterHasLogo(order, line)));
  const productCount = products.reduce((sum, line) => {
    const isLetterPrice = line.productId === "chocoladeletter" || line.productId === "chocolade-vormletter";
    if (!line.withLogo || (hasLooseLetters && isLetterPrice)) return sum;
    return sum + line.quantity;
  }, 0);
  const count = letterCount + productCount;
  return count || (logoOrderRequested(order) ? null : 0);
}

function B2BOrderRow({ order, updatingId, onToggle, onEdit, onDelete, onRetryConfirmation, onCustomerConfirmation, onQuotation, onApprove, onLogoCount, onEntryHelp, onInvoice }: Readonly<{
  order: SinterklaasB2BOrder;
  updatingId: string;
  onToggle: (order: SinterklaasB2BOrder, key: B2BProgressField) => void;
  onEntryHelp: (order: SinterklaasB2BOrder) => void;
  onInvoice?: (order: SinterklaasB2BOrder) => void;
  onEdit: (order: SinterklaasB2BOrder) => void;
  onDelete: (order: SinterklaasB2BOrder) => void;
  onRetryConfirmation: (order: SinterklaasB2BOrder) => void;
  onCustomerConfirmation: (order: SinterklaasB2BOrder) => void;
  onQuotation: (order: SinterklaasB2BOrder) => void;
  onApprove: (order: SinterklaasB2BOrder) => void;
  onLogoCount: (id:string,count:number,printComplete?:boolean) => void;
}>) {
  const [expandedStage, setExpandedStage] = useState<"active" | "complete" | null>(null);
  const group = parseLetterGroup(order.letterOrderText);
  const groupMatches = group ? letterGroupMatchesOrder(group, order) : false;
  const parsedOrder = parseOrderText(order.orderText);
  const priceBreakdowns = linePriceBreakdowns(parsedOrder.productLines);
  const orderTotal = effectiveOrderTotal(order);
  const archived = order.id.startsWith("historie-");
  const completed = order.delivered && !order.cancelled;
  const made = orderMade(order) && !order.cancelled;
  const stage = completed && made ? "complete" : "active";
  const expanded = expandedStage === stage;
  const toggleExpanded = () => setExpandedStage(expanded ? null : stage);
  const compact = stage === "complete" && !expanded;
  const deliveryDateHint = !parseBusinessDate(order.deliveryDate)
    ? order.sourceDeliveryDate ? "Historische notatie" : order.deliveryDate ? "Datum controleren" : "Nog af te spreken"
    : order.deliveryWindowType === "date" ? "Vaste datum" : order.deliveryWindowType === "week" ? "Leverweek" : "Gewenste periode";
  const warnings = orderWarnings(order);
  const entrySource = b2bEntrySource(order);
  const badge = appInvoiceBadge(order);
  const invoiceStatus = badge && <span className={styles.invoiceStatus} data-tone={badge.tone}>{badge.label}</span>;
  const decoratedLetters = order.letterLines.filter(line => b2bLetterDecoration(line));
  const decoratedQuantity = b2bLetterTotal(decoratedLetters);
  const decoratedLogoQuantity = b2bLetterTotal(decoratedLetters.filter(line => b2bLetterHasLogo(order, line)));
  const confirmationNeedsAttention = order.status === "akkoord" && (!order.confirmationEmailedAt || Boolean(order.confirmationEmailError)) && Boolean(order.deliveryDate) && order.deliveryDate >= todayIso() && !archived;
  const folderProductsText = order.orderText.match(/(?:GEKOZEN SINTERKLAASPRODUCTEN|LOSSE KERSTCADEAUS|KERSTPAKKET OP MAAT)\s+([\s\S]*?)(?:PRIJSINDICATIE|GEWENSTE LEVERING|WENSEN|$)/i)?.[1]?.trim();
  const orderSummary = group && groupMatches
    ? groupLetterSummary(group)
    : parsedOrder.productLines.length > 0
    ? parsedOrder.productLines.map(line => `${line.quantity}× ${lineDescription(line)}`).join(" · ")
    : order.letterLines.length > 0 ? (["spuit", "vorm"] as const).flatMap(style => { const count = b2bLetterTotal(order.letterLines.filter(line => line.style === style)); return count ? [`${count}× ${style === "spuit" ? "Chocolade spuitletters" : "Chocolade vormletter S"}`] : []; }).join(" · ") : folderProductsText || compactOrderText(order.orderText);
  const statusLabel = order.cancelled ? "Geannuleerd" : { aanvraag: "Aanvraag", offerte: "Offerte", akkoord: "Definitief", afgewezen: "Niet doorgegaan" }[order.status];
  const extraLines = [
    order.logo && `Logo: ${order.logo}`, order.textInstructions && `Tekst: ${order.textInstructions}`,
    order.packaging && `Verpakken: ${order.packaging}`, order.importantNotes && `Intern: ${order.importantNotes}`,
    order.priceAgreement && `Prijsafspraak: ${order.priceAgreement}`, order.deliveryAddress && order.deliveryAddress !== businessPickupAddress(order.deliveryMethod) && `${/afhal/i.test(order.deliveryMethod) ? "Afhaaladres" : "Bezorgadres"}: ${order.deliveryAddress}`,
  ].filter(Boolean);

  return <article className={`${styles.order} ${order.cancelled ? styles.archived : ""} ${completed ? styles.completedOrder : ""}`}>
    {compact ? <button type="button" className={styles.completedSummary} aria-label={`Details ${order.customerName}${badge ? `, ${badge.label}` : ""}`} aria-expanded={false} onClick={toggleExpanded}>
      <span className={styles.completedDate} title={deliveryDateHint}>{compactDeliveryWindow(order)}</span>
      <span className={styles.completedCustomer} title={order.customerName}><span aria-label="Gemaakt en geleverd" role="img">✓</span> {order.customerName}</span>
      <span className={styles.completedContents}>{invoiceStatus}<span className={styles.completedProducts} title={orderSummary}>{orderSummary || "Geen productsamenvatting"}</span></span>
      <span aria-hidden="true">⌄</span>
    </button> : <div className={styles.orderMain} data-expanded={expanded||undefined}>
      <div className={styles.date}>{compactDeliveryWindow(order)}<small>{deliveryDateHint}</small>{dueSoon(order) && <small className={styles.warning}>Binnen 2 dagen</small>}</div>
      <div className={styles.customer}>
        <h3 className={styles.customerHeading}>
          {made && <span className={styles.madeCheck} role="img" aria-label="Gemaakt" title="Gemaakt"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg></span>}
          <span className={styles.customerName}>{order.customerName}</span>{!archived&&(logoOrderRequested(order)||expanded)&&<OrderLogos orderId={order.id} year={order.year} customer={order.customerName} orderedQuantity={orderedLogoQuantity(order, parsedOrder.productLines)} printComplete={order.logoPrintComplete} missing={logoOrderRequested(order)&&order.logoAttachmentCount===0} onCountChange={(count,printed)=>onLogoCount(order.id,count,printed)}/>}</h3>
        <p className={styles.orderProduct}><B2BProductText text={orderSummary || "Bestelling nog invullen"} /></p>
        {decoratedQuantity > 0 && <button
          type="button"
          className={styles.decorationSummary}
          aria-label={`Letterdetails ${order.customerName}`}
          aria-expanded={expanded}
          onClick={toggleExpanded}
        >
          <span>{decoratedQuantity} {decoratedQuantity === 1 ? "letter" : "letters"}{decoratedLogoQuantity > 0 && ` · ${decoratedLogoQuantity === decoratedQuantity ? "met logo" : `${decoratedLogoQuantity} met logo`}`} · decoratie-opmerking</span>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={expanded ? "m6 15 6-6 6 6" : "m6 9 6 6 6-6"} /></svg>
        </button>}
        {hasIndividualGiftWrap(order.packaging) && <p className={styles.giftWrapFlag}>Apart in cadeaupapier</p>}
        <p className={styles.delivery}>{order.deliveryMethod || "Levering nog afspreken"}{order.season === "sint-kerst" ? " · Sint & Kerst" : ""}</p>
        {!archived&&!order.cancelled&&logoOrderRequested(order)&&order.logoAttachmentCount===0&&<p className={styles.warning} style={{color:"#b23827"}}>! Nog geen logo geüpload — controleer</p>}
        {order.reminderEmailError && <p className={styles.warning}>! Interne controlewaarschuwing niet bevestigd</p>}
        {(warnings.length > 0 || confirmationNeedsAttention) && <p className={styles.warning}>! {confirmationNeedsAttention ? "Controleer interne back-up" : warnings[0]}{warnings.length > 1 ? ` · +${warnings.length - 1}` : ""}</p>}
      </div>
      <div className={styles.rowStatus}>
        {completed && <span className={`${styles.status} ${styles.completionStatus}`}>✓ Geleverd</span>}
        {order.productionChecklistReady && !made && !order.cancelled && <span className={styles.status} style={{background:"#dcebd8",color:"#24551d"}}>✓ Letters klaar</span>}
        <span className={styles.status} data-status={order.cancelled ? "geannuleerd" : order.status}>{statusLabel}</span>
        {!archived && !order.cancelled && (order.status === "aanvraag" || order.status === "offerte") && <button type="button" className={styles.approveLink} aria-label={`Aanvraag goedkeuren van ${order.customerName}`} onClick={() => onApprove(order)}>Goedkeuren →</button>}
        {invoiceStatus}
        {!order.invoiceViaApp && order.status === "akkoord" && !order.cancelled && <p className={styles.next} style={!b2bNeedsEntry(order) ? { color: "#52725c" } : undefined}>{entrySource ? `✓ ${entrySource}` : order.entered ? "✓ Ingevoerd" : "! Nog invoeren"}</p>}
        {order.confirmationMail?.customer?.sentAt && <p className={`${styles.next} ${customerConfirmationSent(order) ? styles.sent : ""}`}>{customerConfirmationSent(order) ? "✓ Klant gemaild" : "Klant heeft vorige versie"}</p>}
        {customerConfirmationNeedsUpdate(order) && <button type="button" className={styles.mailLink} onClick={() => onCustomerConfirmation(order)}>Wijziging mailen…</button>}
        {canMailQuotation(order) && <button type="button" className={styles.mailLink} onClick={() => onQuotation(order)}>{customerQuotationSent(order) ? "✓ Klantmail bekijken" : `${order.status === "offerte" ? "Offerte" : "Aanvraag"} mailen…`}</button>}
      </div>
      <div className={styles.amount}>{order.totalExVat.trim() || priceBreakdowns.length > 0 ? <>{money(orderTotal)}<small>excl. btw</small></> : "—"}
        {!archived && !order.invoiceViaApp && (order.status === "akkoord" || order.paymentMethod === "store") && !order.cancelled && <span className={styles.paymentStatus} data-paid={order.paidInStore || undefined}>{`${order.paidInStore ? "✓ " : ""}${b2bPaymentLabel(order)}`}</span>}
      </div>
      <div className={styles.rowActions}>
        {!archived && <button type="button" className={styles.rowButton} onClick={() => onEntryHelp(order)} aria-label={`Invoerhulpje voor ${order.customerName}`}>Invoerhulpje</button>}
        {!archived && onInvoice && <button type="button" className={styles.rowButton} onClick={() => onInvoice(order)}>Facturatie</button>}
        <OrderPrintMenu invoiceOrderId={onInvoice ? order.id : undefined} data={buildB2BOrderPrintData(order, {
          delivery: compactDeliveryWindow(order),
          productLines: parsedOrder.productLines.map(line => ({
            productId: line.productId, quantity: line.quantity, description: lineDescription(line),
          })),
          otherText: parsedOrder.otherText,
        })}/>
        {!archived && <button type="button" onClick={() => onEdit(order)} className={styles.rowButton}>Wijzig</button>}
        <button type="button" aria-label={`Details ${order.customerName}`} aria-expanded={expanded} onClick={toggleExpanded} className={styles.chevron}>{expanded ? "⌃" : "⌄"}</button>
      </div>
    </div>}
    {expanded && <div className={styles.detail}>
      {group && <GroupedLetterBreakdown group={group} matches={groupMatches} />}
      <div className={styles.detailGrid}>
        <section>
          <h3>Bestelling</h3>
          {order.letterLines.some(line => !b2bLetterInPackage(line)) && <B2BLetterLineBadges lines={order.letterLines.filter(line => !b2bLetterInPackage(line))} />}
          <p style={{ marginTop: order.letterLines.length ? 12 : 0 }}><B2BProductText text={compactOrderText(order.orderText)} /></p>
          {order.letterLines.some(b2bLetterInPackage) && <details><summary>Inbegrepen letters voor productie</summary><div><B2BLetterLineBadges lines={order.letterLines.filter(b2bLetterInPackage)} /><p>Onderdeel van de pakketten; geen losse bestelartikelen.</p></div></details>}
          {order.letterOrderText && !group && <details><summary>Vrije letteromschrijving</summary><div><p>{order.letterOrderText}</p></div></details>}
          {extraLines.length > 0 && <details><summary>Extra afspraken</summary><div><p>{extraLines.join("\n")}</p></div></details>}
          {priceBreakdowns.length > 0 && <details><summary>Prijsspecificatie · {money(orderTotal)} excl. btw</summary><div>
            {priceBreakdowns.map(price => <div key={price.line.id} className={styles.priceLine}>
              <strong>{price.line.quantity}× <B2BProductText text={lineDescription(price.line)} /></strong>
              <p>{price.automatic ? `Staffel ${money(price.basePrice)}${price.optionSurcharge > 0 ? ` + optie ${money(price.optionSurcharge)}` : ""}${price.logoSurcharge > 0 ? ` + logo ${money(price.logoSurcharge)}` : ""} = ${money(price.unitPrice)} p.s.` : `Afgesproken stukprijs ${money(price.unitPrice)}`}</p>
              <p>{money(price.line.quantity * price.unitPrice)} excl. btw</p>
            </div>)}
            {parsedOrder.delivery && <div className={styles.priceLine}><strong>Bezorgkosten{parsedOrder.delivery.pricing.postcode ? ` · ${parsedOrder.delivery.pricing.postcode}` : ""}</strong><p>{money(parsedOrder.delivery.amountEx)} excl. btw · {money(parsedOrder.delivery.amountIncl)} incl. btw · {parsedOrder.delivery.pricing.mode === "manual" ? "handmatig aangepast" : "postcodetarief"}</p></div>}
          </div></details>}
        </section>
        <section>
          <h3>Contact & afhandeling</h3>
          <p className={styles.contact}>{[order.contactName, order.customerEmail, order.phone, order.deliveryAddress].filter(Boolean).join("\n") || "Geen aanvullende contactgegevens"}</p>
          {order.folderQuote && <p className={styles.contact} style={{ marginTop: 10 }}>Via folder · {order.folderQuote.reference}{!order.folderQuote.mailSentAt ? " · Controleer e-mailmelding" : ""}</p>}
          {warnings.length > 0 && <p className={styles.warning}>{warnings.join(" · ")}</p>}
          {confirmationNeedsAttention && <p className={styles.warning}>{order.confirmationEmailError || "Interne back-up nog niet bevestigd."}</p>}
          {order.confirmationEmailedAt && <p className={styles.contact} style={{ marginTop: 8 }}>Interne back-up: {formatDateTime(order.confirmationEmailedAt)}</p>}
          {order.confirmationMail?.customer?.sentAt && <p className={styles.contact}>Klantbevestiging: {formatDateTime(order.confirmationMail.customer.sentAt)}</p>}
          {order.quotationMail?.customer?.sentAt && <p className={styles.contact}>Aanvraag / offerte gemaild: {formatDateTime(order.quotationMail.customer.sentAt)}{customerQuotationSent(order) ? "" : " · inhoud inmiddels gewijzigd"}</p>}
          {order.reminderEmailError && <p className={styles.warning}>{order.reminderEmailError}</p>}
          {order.reminderEmailedAt && <p className={styles.contact}>Reminder: {formatDateTime(order.reminderEmailedAt)}</p>}
          {order.invoiceInfo && <details><summary>Factuurgegevens</summary><div><p>{order.invoiceInfo}</p></div></details>}
          {archived ? <p className={styles.contact}>Archief · alleen lezen</p> : order.status === "akkoord" && <div className={styles.checks}>
            {([
              ...(!order.invoiceViaApp ? [["fromWebshop", "Komt via webshop"] as const] : []),
              ...(!entrySource ? [["entered", "In Bake-it ingevoerd"] as const] : []),
              ["productionDone", "Gemaakt"],
              ["delivered", "Geleverd"],
            ] as const).map(([key, label]) => <label key={key}><input type="checkbox" checked={key === "productionDone" ? made : order[key]} disabled={updatingId.startsWith(`${order.id}-`)} onChange={() => onToggle(order, key)} />{label}</label>)}
          </div>}
          {!archived && !order.invoiceViaApp && entrySource && <p className={styles.contact}>{entrySource} · aparte invoer in Bake-it vervalt.</p>}
          {!archived && !order.invoiceViaApp && order.status === "akkoord" && !order.cancelled && <fieldset className={styles.paymentChoice} disabled={updatingId.startsWith(`${order.id}-`)}>
            <legend>Betaling</legend>
            <div>
              <label><input type="checkbox" checked={!order.paidInStore} onChange={() => onToggle(order, "paidInStore")} />{b2bStorePayment(order) ? "Nog betalen in winkel" : "Op factuur"}</label>
              <label><input type="checkbox" checked={order.paidInStore} onChange={() => onToggle(order, "paidInStore")} />Al betaald</label>
            </div>
            <small>{b2bPaymentHint(order)}</small>
          </fieldset>}
        </section>
      </div>
      {!archived && <div className={styles.detailTools}>
        <button type="button" className={styles.button} onClick={() => onEdit(order)}>Bestelling wijzigen</button>
        {canMailQuotation(order) && <button type="button" className={styles.button} onClick={() => onQuotation(order)}>{customerQuotationSent(order) ? "Klantmail bekijken" : `${order.status === "offerte" ? "Offerte" : "Aanvraag"} mailen…`}</button>}
        {order.status === "akkoord" && !order.cancelled && <button type="button" className={styles.button} onClick={() => onCustomerConfirmation(order)}>{customerConfirmationSent(order) ? "Klantbevestiging bekijken" : customerConfirmationNeedsUpdate(order) ? "Gewijzigde bevestiging mailen…" : "Klantbevestiging mailen…"}</button>}
        {confirmationNeedsAttention && <button type="button" className={styles.button} disabled={updatingId === `${order.id}-confirmation`} onClick={() => onRetryConfirmation(order)}>Back-up opnieuw proberen</button>}
        <button type="button" className={`${styles.quiet} ${styles.danger}`} disabled={updatingId === `${order.id}-delete`} onClick={() => onDelete(order)}>Verwijderen…</button>
      </div>}
    </div>}
  </article>;
}

export default function SinterklaasB2BClient({ season = "sint", canViewProduction = false, canInvoice = false, canViewNewsletter = false, initialSearch = "", initialYear }: Readonly<{ season?: BusinessSeason; canViewProduction?: boolean; canInvoice?: boolean; canViewNewsletter?: boolean; initialSearch?: string; initialYear?: string }>) {
  const excelInput=useRef<HTMLInputElement>(null);
  const [year, setYear] = useState(() => initialYear || currentYear());
  const [today, setToday] = useState(todayIso);
  useEffect(() => {
    const refreshToday = () => setToday(todayIso());
    const timer = setInterval(refreshToday, 60000);
    window.addEventListener("focus", refreshToday);
    return () => { clearInterval(timer); window.removeEventListener("focus", refreshToday); };
  }, []);
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("");
  const [orders, setOrders] = useState<SinterklaasB2BOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saveNotice, setSaveNotice] = useState("");
  const [syncError, setSyncError] = useState("");
  const [updatingId, setUpdatingId] = useState("");
  const [importPreview, setImportPreview] = useState<B2BFormState[]>([]);
  const [importing, setImporting] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<SinterklaasB2BOrder | null>(
    null
  );
  const [invoiceTarget, setInvoiceTarget] = useState<SinterklaasB2BOrder | null>(null);
  const [entryHelpTarget, setEntryHelpTarget] = useState<SinterklaasB2BOrder | null>(null);
  const [confirmationTarget, setConfirmationTarget] = useState<SinterklaasB2BOrder | null>(null);
  const [confirmationIsUpdate, setConfirmationIsUpdate] = useState(false);
  const [quotationTarget, setQuotationTarget] = useState<SinterklaasB2BOrder | null>(null);
  const [approvalTarget, setApprovalTarget] = useState<SinterklaasB2BOrder | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SinterklaasB2BOrder | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteReasonNote, setDeleteReasonNote] = useState("");
  const [productionTotalsOpen, setProductionTotalsOpen] = useState(false);
  const [workOverviewOpen, setWorkOverviewOpen] = useState(false);
  const [distributionOpen, setDistributionOpen] = useState(false);

  useEffect(() => {
    if (!formOpen) return;
    const returnToOverview = (event: Event) => {
      event.preventDefault();
      setFormOpen(false);
      setEditingOrder(null);
    };
    window.addEventListener(B2B_ORDER_BACK_EVENT, returnToOverview);
    return () => window.removeEventListener(B2B_ORDER_BACK_EVENT, returnToOverview);
  }, [formOpen]);

  async function loadOrders(nextYear = year) {
    setLoading(true);
    setError("");
    setSyncError("");
    try {
      setOrders((await fetchB2BOrders(nextYear)).filter(order => orderBelongsToSeason(order, season)));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "B2B-bestellingen ophalen is mislukt."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOrders(year);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, season]);

  useEffect(() => {
    // Keep the shared production checkboxes current without interrupting an
    // order form, confirmation dialog, import or an in-flight status update.
    if (loading || formOpen || updatingId || importing || confirmationTarget || quotationTarget || approvalTarget || deleteTarget) return;
    let active = true, pending = false;
    async function refreshProgress() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const current = (await fetchB2BOrders(year)).filter(order => orderBelongsToSeason(order, season));
        if (active) { setOrders(current); setSyncError(""); }
      } catch {
        if (active) setSyncError("Automatisch verversen is mislukt. De productievoortgang kan verouderd zijn.");
      } finally { pending = false; }
    }
    const timer = setInterval(() => void refreshProgress(), 15000);
    window.addEventListener("focus", refreshProgress);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus", refreshProgress); };
  }, [year, season, loading, formOpen, updatingId, importing, confirmationTarget, quotationTarget, approvalTarget, deleteTarget]);

  const visibleOrders = useMemo(() => {
    const term = search.trim().toLocaleLowerCase("nl-NL");
    return orders.filter((order) =>
      matchesB2BStatusFilter(order, statusFilter) && (!term || [
        order.customerName,
        order.orderText,
        order.letterOrderText,
        order.letterLines.map(b2bLetterLineLabel).join(" "),
        order.deliveryDate,
        order.sourceDeliveryDate,
        order.deliveryDateEnd,
        order.deliveryWeek,
        deliveryWindowLabel(order),
        order.deliveryMethod,
        order.department,
      ]
        .join(" ")
        .toLocaleLowerCase("nl-NL")
        .includes(term))
    );
  }, [orders, search, statusFilter]);
  const forecastOrders = useMemo(
    () =>
      orders.filter(
        (order) => !order.cancelled && order.status !== "afgewezen"
      ),
    [orders]
  );
  const expectedRevenue = useMemo(
    () =>
      roundCents(
        forecastOrders.reduce(
          (total, order) => total + effectiveOrderTotal(order),
          0
        )
      ),
    [forecastOrders]
  );
  async function toggleStatus(
    order: SinterklaasB2BOrder,
    key: B2BProgressField
  ) {
    if (order.status !== "akkoord") return;
    const value = !(key === "productionDone" ? orderMade(order) : order[key]);
    const timestampKey =
      key === "productionDone"
        ? "productionDoneAt"
        : key === "delivered"
          ? "deliveredAt"
          : null;
    setUpdatingId(`${order.id}-${key}`);
    setError("");
    try {
      const saved = await updateB2BOrder(order.id, {
        [key]: value,
        ...(timestampKey ? { [timestampKey]: value ? new Date().toISOString() : "" } : {}),
        // One completion action covers both parts of combination orders.
        ...(key === "productionDone" && b2bProductionLetters(order).requiredQuantity > 0 ? { letterProductionDone: value } : {}),
        // Reopening an older packed order must also restore its production demand.
        ...(key === "productionDone" && !value && order.packed ? { packed: false, packedAt: "" } : {}),
      });
      if ((key === "paidInStore" || key === "fromWebshop") && Boolean(saved[key]) !== value) throw new Error("De afhandeling is niet opgeslagen. Ververs de lijst en probeer het opnieuw.");
      setOrders((current) => updateOrderList(current, saved));
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Status bijwerken is mislukt."
      );
    } finally {
      setUpdatingId("");
    }
  }

  function openNewOrderDialog() {
    setSaveNotice("");
    setEditingOrder(null);
    setFormOpen(true);
  }

  function openEditOrderDialog(order: SinterklaasB2BOrder) {
    setSaveNotice("");
    setEditingOrder(order);
    setFormOpen(true);
  }

  function closeOrderDialog() {
    setFormOpen(false);
    setEditingOrder(null);
  }

  function handleSavedOrder(order: SinterklaasB2BOrder) {
    setSaveNotice(`Bestelling voor ${order.customerName} is opgeslagen.`);
    setOrders((current) => updateOrderList(current, order));
    if (order.status === "akkoord" && order.confirmationEmailError) setError(order.confirmationEmailError);
    const offerConfirmation = shouldOfferCustomerConfirmation(order, editingOrder);
    closeOrderDialog();
    if (offerConfirmation) {
      setConfirmationIsUpdate(editingOrder?.status === "akkoord");
      setConfirmationTarget(order);
    }
  }

  async function approveOrder(order: SinterklaasB2BOrder) {
    setUpdatingId(`${order.id}-approval`);
    setError("");
    try {
      // A status-only patch preserves the saved products, quoted price and
      // original inquiry. The existing server flow sends the internal backup.
      const saved = await updateB2BOrder(order.id, { status: "akkoord" });
      setOrders(current => updateOrderList(current, saved));
      setApprovalTarget(null);
      setSaveNotice(`Bestelling voor ${saved.customerName} is definitief.`);
      if (saved.confirmationEmailError) setError(saved.confirmationEmailError);
      setConfirmationIsUpdate(false);
      setConfirmationTarget(saved);
    } finally {
      setUpdatingId("");
    }
  }

  async function resendConfirmation(order: SinterklaasB2BOrder) {
    setUpdatingId(`${order.id}-confirmation`);
    setError("");
    try {
      const saved = await retryB2BConfirmation(order.id);
      setOrders((current) => updateOrderList(current, saved));
      if (saved.confirmationEmailError) setError(saved.confirmationEmailError);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : "Bevestigingsmail opnieuw versturen is mislukt.");
    } finally {
      setUpdatingId("");
    }
  }

  async function deleteOrder(order: SinterklaasB2BOrder) {
    if (!deleteReason || (deleteReason === "anders" && !deleteReasonNote.trim())) return;
    setUpdatingId(`${order.id}-delete`);
    setError("");
    try {
      await deleteB2BOrder(order.id, deleteReason, deleteReasonNote.trim());
      setOrders((current) => current.filter((item) => item.id !== order.id));
      setDeleteTarget(null);
      setDeleteReason("");
      setDeleteReasonNote("");
    } catch (deleteError) {
      setError(
        deleteError instanceof Error
          ? deleteError.message
          : "B2B-bestelling verwijderen is mislukt."
      );
    } finally {
      setUpdatingId("");
    }
  }

  async function handleExcelFile(file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      const parsed = await parseB2BExcel(file, season);
      setImportPreview(parsed.slice(0, 300));
      if (parsed.length < 1) {
        setError(`Geen ${seasonLabel(season)} B2B-rijen gevonden in dit bestand.`);
      }
    } catch (parseError) {
      setError(
        parseError instanceof Error
          ? parseError.message
          : "Excelbestand lezen is mislukt."
      );
    }
  }

  async function saveImportPreview() {
    if (importPreview.length < 1) return;
    setImporting(true);
    setError("");

    try {
      const savedOrders: SinterklaasB2BOrder[] = [];
      for (const order of importPreview) {
        const saved = await saveB2BOrder({
          ...order,
          customerName: order.customerName.trim(),
          orderText: order.orderText.trim(),
          year: order.deliveryDate ? yearFromDate(order.deliveryDate) : year,
          season,
          source: "excel",
          sourceSheet: "Excel import",
        });
        savedOrders.push(saved);
      }
      setOrders((current) =>
        savedOrders.reduce(
          (list, saved) => updateOrderList(list, saved),
          current
        )
      );
      setImportPreview([]);
    } catch (importError) {
      setError(
        importError instanceof Error
          ? importError.message
          : "Excelimport opslaan is mislukt."
      );
    } finally {
      setImporting(false);
    }
  }

  const timeline = orderTimeline(visibleOrders, today, year);
  const colors = businessSeasonColors[season];
  const finalCount = forecastOrders.filter(order => order.status === "akkoord").length;
  const requestCount = forecastOrders.filter(order => order.status === "aanvraag").length;
  const quoteCount = forecastOrders.filter(order => order.status === "offerte").length;
  const pendingEntryCount = forecastOrders.filter(order => order.status === "akkoord" && b2bNeedsEntry(order)).length;
  const productionTotals = useMemo(() => buildProductionTotals(orders, season, year), [orders, season, year]);

  return (
    <><div className={styles.page} style={{ "--b2b-accent": colors.accent, "--b2b-pale": colors.pale, "--b2b-season-border": colors.border } as CSSProperties}>
      <nav className={`${styles.topbar} ${styles.overviewTopbar}`} aria-label="B2B seizoen">
        <h1 className={styles.overviewTitle}>B2B-bestellingen</h1>
        <div className={styles.seasons}>{(["sint", "kerst"] as const).map(key => <Link key={key} href={businessSeasons[key].orders} aria-current={key === season ? "page" : undefined}>{businessSeasons[key].shortName}</Link>)}</div>
        <span className={styles.currentWeek} title="Huidige week in Nederland">Nu · week {currentBusinessWeek()}</span>
        {canViewNewsletter && <Link className={styles.newsletter} href={businessSeasons[season].mailing}>Nieuwsbrief →</Link>}
        {!formOpen&&<button type="button" className={styles.primary} onClick={openNewOrderDialog}>+ Nieuwe bestelling</button>}
      </nav>
      {saveNotice && <p role="status" className={styles.notice}>{saveNotice}<button type="button" aria-label="Melding sluiten" onClick={() => setSaveNotice("")} style={{ marginLeft: "auto" }}>×</button></p>}
      {(error || syncError) && <p role="alert" className={styles.error}>{error || syncError}</p>}
      {formOpen ? <B2BOrderEditor order={editingOrder} season={season} seasonYear={year} onClose={closeOrderDialog} onSaved={handleSavedOrder} /> : <>
        <div className={styles.overviewToolbar}>
          <div className={styles.overviewFilterRow}>
            <div className={styles.overviewControls}>
              <input aria-label="Zoek klant of product" placeholder="Zoek klant, datum of product" value={search} onChange={event => setSearch(event.target.value)} className={styles.search} />
              <select aria-label="Filter status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
                <option value="">Alle statussen</option><option value="aanvraag">Aanvraag</option><option value="offerte">Offerte</option><option value="akkoord">Definitief</option><option value="nog-invoeren">Nog invoeren</option><option value="op-factuur">Op factuur</option><option value="facturatie-via-app">Facturatie via app</option><option value="al-betaald">Al betaald</option><option value="webshop">Via webshop</option><option value="nog-betalen-in-winkel">Nog betalen in winkel</option><option value="afgewezen">Niet doorgegaan</option>
              </select>
              <select aria-label="Besteljaar" value={year} onChange={event => setYear(event.target.value)}>
                {Array.from({ length: Math.max(Number(currentYear()), Number(initialYear) || 0) - 2018 }, (_, index) => String(Math.max(Number(currentYear()), Number(initialYear) || 0) - index)).map(optionYear => <option key={optionYear} value={optionYear}>{optionYear}</option>)}
              </select>
              <button type="button" className={styles.overviewIconButton} aria-label="Bestellingen verversen" title="Verversen" data-loading={loading||undefined} disabled={loading} onClick={() => void loadOrders(year)}><OverviewIcon kind="refresh"/></button>
              <button type="button" className={styles.overviewIconButton} aria-label="Excel importeren" title="Excel importeren" disabled={importing} onClick={()=>excelInput.current?.click()}><OverviewIcon kind="upload"/></button>
              <input ref={excelInput} type="file" accept=".xlsx,.xls" hidden aria-label="Excelbestand kiezen" onChange={event => {void handleExcelFile(event.target.files?.[0]);event.target.value="";}} />
            </div>
            <div className={styles.overviewStats} aria-label="Besteloverzicht">
              <span title="Verwachte omzet excl. btw">Verwacht <b>{money(expectedRevenue)}</b></span>
              {requestCount>0&&<span><b>{requestCount}</b> {requestCount===1?"aanvraag":"aanvragen"}</span>}
              {quoteCount>0&&<span><b>{quoteCount}</b> {quoteCount===1?"offerte":"offertes"}</span>}
              <div className={styles.finalOverview} aria-label="Definitief en nog invoeren">
                <button type="button" aria-pressed={statusFilter==="akkoord"} title="Toon definitieve bestellingen" onClick={()=>setStatusFilter(current=>current==="akkoord"?"":"akkoord")}><b>{finalCount}</b> definitief</button>
                <button type="button" className={styles.pendingEntry} data-pending={pendingEntryCount>0||undefined} aria-pressed={statusFilter==="nog-invoeren"} disabled={!pendingEntryCount} title="Toon bestellingen die nog ingevoerd moeten worden" onClick={()=>setStatusFilter(current=>current==="nog-invoeren"?"":"nog-invoeren")}><b>{pendingEntryCount}</b> nog invoeren</button>
              </div>
            </div>
          </div>
          <div className={styles.overviewActions} role="group" aria-label="Printen en productie">
            <button type="button" className={styles.productionTotalsButton} onClick={() => setWorkOverviewOpen(true)}>Werkoverzicht (PDF)</button>
            <button type="button" className={styles.productionTotalsButton} onClick={() => setDistributionOpen(true)}>Print verdeellijst</button>
            {canViewProduction && <a className={styles.productionTotalsButton} href={`/bakkerij/productie/feestdagen/onderdelen?year=${year}`}>Productie per afdeling</a>}
            {canViewProduction && <button type="button" className={styles.productionTotalsButton} disabled={loading} onClick={() => setProductionTotalsOpen(true)}>Productie opteller</button>}
          </div>
        </div>
        {importPreview.length > 0 && <section className={styles.import}>
          <div className={styles.header}><h2>Import klaar: {importPreview.length} regels</h2><button type="button" disabled={importing} onClick={() => void saveImportPreview()} className={styles.primary}>{importing ? "Opslaan…" : "Import opslaan"}</button><button type="button" disabled={importing} onClick={() => setImportPreview([])} className={styles.quiet}>Annuleren</button></div>
          {importPreview.slice(0, 8).map((order, index) => <p key={`${order.customerName}-${index}`}>{formatDate(order.deliveryDate)} · {order.customerName} · {order.orderText.slice(0, 110)}</p>)}
        </section>}
        <section className={styles.list} aria-label={`${seasonLabel(season)} bestellingen`}>
          <div className={styles.columns}><span>Levering</span><span>Klant & bestelling</span><span>Status</span><span>Totaal ex. btw</span><span /></div>
          {loading ? <p className={styles.empty} role="status">Bestellingen laden…</p> : timeline.map(item => {
            if (item.kind === "month") return <div key={`month-${item.key}`} className={styles.month}><h2>{monthLabel(item.key)}</h2><span>{item.count} {item.count === 1 ? "bestelling" : "bestellingen"}</span></div>;
            if (item.kind === "today") return <div key="today" className={styles.todayMarker} role="separator" aria-label={`Vandaag · ${formatDate(today)}`}><span>Vandaag · {new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${today}T12:00:00Z`))}</span></div>;
            const order = item.order;
            return <B2BOrderRow key={order.id} onLogoCount={(id,count,printed)=>setOrders(current=>current.map(item=>item.id===id?{...item,logoAttachmentCount:count,...(printed!==undefined?{logoPrintComplete:printed}:{})}:item))} order={order} updatingId={updatingId} onToggle={toggleStatus} onEdit={openEditOrderDialog}
              onDelete={nextOrder => { setError(""); setDeleteTarget(nextOrder); setDeleteReason(""); setDeleteReasonNote(""); }}
              onRetryConfirmation={nextOrder => void resendConfirmation(nextOrder)} onCustomerConfirmation={nextOrder => { setConfirmationIsUpdate(customerConfirmationNeedsUpdate(nextOrder)); setConfirmationTarget(nextOrder); }} onQuotation={setQuotationTarget} onApprove={setApprovalTarget} onEntryHelp={setEntryHelpTarget} onInvoice={canInvoice ? setInvoiceTarget : undefined} />;
          })}
          {!loading && visibleOrders.length < 1 && <p className={styles.empty}>Geen B2B-bestellingen gevonden.</p>}
        </section>
        <div className={styles.listFooter}><span>{visibleOrders.length} {visibleOrders.length === 1 ? "bestelling" : "bestellingen"} · bedragen excl. btw</span><span>Open een rij voor letterregels, contact en afhandeling.</span></div>
      </>}
      </div>
      {workOverviewOpen && <B2BWorkOverview key={year} year={year} buildEntry={workOverviewEntry} onClose={() => setWorkOverviewOpen(false)} />}
      {distributionOpen && <B2BDistributionList key={year} year={year} buildEntry={workOverviewEntry} onClose={() => setDistributionOpen(false)} />}
      {canViewProduction && productionTotalsOpen && <B2BProductionTotals key={`${season}:${year}`} onRefresh={() => void loadOrders(year)} totals={productionTotals} season={season} year={year} loading={loading} onClose={() => setProductionTotalsOpen(false)} />}
      {invoiceTarget && <B2BInvoice key={invoiceTarget.id} orderId={invoiceTarget.id} onClose={() => { setInvoiceTarget(null); void loadOrders(year); }} />}
      {entryHelpTarget && <B2BEntryHelp key={entryHelpTarget.id} orderId={entryHelpTarget.id} invoiceViaApp={entryHelpTarget.invoiceViaApp === true} canInvoice={canInvoice} onClose={() => setEntryHelpTarget(null)} />}
      {confirmationTarget && <B2BConfirmationDialog key={confirmationTarget.id} order={confirmationTarget} updatedOrder={confirmationIsUpdate} onClose={() => setConfirmationTarget(null)} onEdit={nextOrder => { setConfirmationTarget(null); openEditOrderDialog(nextOrder); }} onUpdated={nextOrder => { setOrders(current => updateOrderList(current, nextOrder)); setSaveNotice(customerConfirmationSent(nextOrder) ? `Klantbevestiging voor ${nextOrder.customerName} verstuurd.` : `Mailstatus voor ${nextOrder.customerName} bijgewerkt.`); }}/>}
      {quotationTarget && <B2BConfirmationDialog key={`quotation-${quotationTarget.id}`} mode="quotation" order={quotationTarget} onClose={() => setQuotationTarget(null)} onEdit={nextOrder => { setQuotationTarget(null); openEditOrderDialog(nextOrder); }} onUpdated={nextOrder => { setOrders(current => updateOrderList(current, nextOrder)); setSaveNotice(customerQuotationSent(nextOrder) ? `${nextOrder.status === "offerte" ? "Offerte" : "Aanvraag"} voor ${nextOrder.customerName} verstuurd.` : `Mailstatus voor ${nextOrder.customerName} bijgewerkt.`); }}/>}
      {approvalTarget && <B2BApprovalDialog key={approvalTarget.id} order={approvalTarget} productText={nextOrder => compactOrderText(nextOrder.orderText)} totalLabel={nextOrder => money(effectiveOrderTotal(nextOrder))} onClose={() => setApprovalTarget(null)} onEdit={nextOrder => { setApprovalTarget(null); openEditOrderDialog(nextOrder); }} onApprove={approveOrder} />}
      {deleteTarget && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#1a1815]/50 p-4" role="dialog" aria-modal="true" aria-label="Bestelling verwijderen">
        <div className="w-full max-w-lg space-y-3 border border-[#e4ded5] bg-white p-4 shadow-2xl">
          <h2 className="text-lg font-black">Bestelling van {deleteTarget.customerName} verwijderen?</h2>
          <p className="text-sm text-[#6b645b]">{deleteTarget.status === "akkoord" ? "Deze definitieve bestelling wordt verwijderd. Info@strik-patisserie.nl ontvangt eerst een waarschuwing; de klant krijgt geen mail." : "Deze aanvraag wordt verwijderd; de klant krijgt geen mail."}</p>
          <label className="grid gap-1 text-sm font-bold">Reden
            <select value={deleteReason} onChange={(event) => setDeleteReason(event.target.value)} className="h-10 border border-[#e4ded5] bg-white px-2">
              <option value="">Kies een reden</option>
              <option value="geannuleerd_door_klant">Geannuleerd door klant</option>
              <option value="verkeerd_ingevoerd">Verkeerd ingevoerd</option>
              <option value="anders">Anders</option>
            </select>
          </label>
          {deleteReason === "anders" && <label className="grid gap-1 text-sm font-bold">Toelichting
            <textarea value={deleteReasonNote} onChange={(event) => setDeleteReasonNote(event.target.value)} rows={2} className="border border-[#e4ded5] p-2" />
          </label>}
          {error && <p className="border border-[#f1b8a8] bg-[#fff4ef] p-2 text-sm font-bold text-[#9a3412]">{error}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDeleteTarget(null)} className="h-9 border border-[#e4ded5] px-3 text-sm font-bold">Terug</button>
            <button type="button" disabled={!deleteReason || (deleteReason === "anders" && !deleteReasonNote.trim()) || updatingId === `${deleteTarget.id}-delete`} onClick={() => void deleteOrder(deleteTarget)} className="h-9 bg-[#9a3412] px-3 text-sm font-black text-white disabled:opacity-50">{updatingId === `${deleteTarget.id}-delete` ? "Verwijderen..." : "Definitief verwijderen"}</button>
          </div>
        </div>
      </div>}
    </>
  );
}
