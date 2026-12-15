import "server-only";
import { notFound } from "next/navigation";
import { requireCurrentProfile } from "@/app/lib/auth/session";
import { productionDepartments } from "@/app/productie/access";
import { readDocument } from "@/app/productie/documents.server";
import { readOperational } from "@/app/productie/operationalStore.server";
import { inventoryDispatchDays } from "@/app/productie/inventorySource.server";
import { emptyInventory, INVENTORY_KEY, inventoryCounts, inventoryOverview } from "@/app/productie/inventory";
import { recipeViews, syncRecipeCatalog, todayAmsterdam } from "@/app/productie/workspaceData";
import type { RecepturenData } from "@/app/bakkerij/recepturen/recepturenApi";
import type { PreviewState } from "@/app/productie/planning";
import { CAMPAIGN_END, CAMPAIGN_START, validCampaignDays, type CampaignReceipts } from "./campaignNeed";
import type { ProductionReading } from "./productionOverview";

import { matrixKey, type MatrixSnapshot } from "../../../management/kerstmatrix/matrix";
import type { OrderStand } from "./ordered";

async function christmasOrders(): Promise<OrderStand | null> {
  const delivery = "2026-12-24";
  const stand = await readOperational<MatrixSnapshot | null>(matrixKey(delivery), null);
  if (!stand || stand.delivery !== delivery) return null;
  return { printed: stand.printed, items: stand.items.filter(item => !/^bezorgkosten\b/i.test(item.name))
    .map(({ code, name, total }) => ({ code, name, total })) };
}

type ProductionSource = { orderStand: OrderStand | null; production: ProductionReading; campaignReceipts: CampaignReceipts; productionError?: string };

/** The authenticated overview reads the same recipes, output and stock
 * as the bakery. Missing source data stays unavailable, without sample totals. */
export async function christmasProductionSource(): Promise<ProductionSource> {
  if (!productionDepartments(await requireCurrentProfile()).length) notFound();
  const today = todayAmsterdam();
  const emptyPlanner: PreviewState = { version: 1, items: [], tasks: [] };
  const unavailable: ProductionSource = {
    orderStand: null,
    production: { mode: "live", items: [], recipes: [], overview: inventoryOverview(emptyPlanner, emptyInventory(), [], today) },
    campaignReceipts: { mode: "live", available: false, days: [] },
  };
  const [days, planner, recipes, inventory, orderStand] = await Promise.all([
    inventoryDispatchDays().catch(() => null),
    readDocument<PreviewState>("planner").catch(() => null),
    readDocument<RecepturenData>("recipes").catch(() => null),
    readOperational(INVENTORY_KEY, emptyInventory()).catch(() => null),
    christmasOrders().catch(() => null),
  ]);
  unavailable.orderStand = orderStand;
  const campaignDays = days?.filter(day => day.date >= CAMPAIGN_START && day.date <= CAMPAIGN_END);
  if (validCampaignDays(campaignDays)) {
    unavailable.campaignReceipts = { mode: "live", available: true, days: campaignDays, checkedAt: new Date().toISOString() };
  }
  try {
    if (!planner || !inventory) throw Error("Productiegegevens ontbreken.");
    const views = recipes ? recipeViews(recipes.data) : [];
    const state = recipes ? syncRecipeCatalog(planner.data, recipes.data, views) : planner.data;
    return {
      orderStand,
      production: { mode: "live", items: state.items, recipes: views, inventoryRevision: inventory.revision, history: inventoryCounts(state, inventory), overview: inventoryOverview(state, inventory, days || [], today) },
      campaignReceipts: unavailable.campaignReceipts,
      ...(days === null ? { productionError: "Productie ingelezen · bonnen zijn nog niet bereikbaar" } : {}),
    };
  } catch {
    return { ...unavailable, productionError: "Productiegegevens zijn nu niet bereikbaar. Probeer ‘Productie ophalen’." };
  }
}
