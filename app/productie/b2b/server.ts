import 'server-only';
import { readOperational } from '../operationalStore.server';
import { readDocument, ProductionStoreError } from '../documents.server';
import { syncRecipeCatalog } from '../workspaceData';
import type { PreviewState } from '../planning';
import type { RecepturenData } from '../../bakkerij/recepturen/recepturenApi';
import { loadProductionB2BOrders } from '../../sinterklaas/sinterklaasServerApi';
import { buildComponentDemand, componentCatalog, emptyComponentSettings, type ComponentSettings } from './components';
import { componentProgress } from './planning';
import type { BusinessSeason } from '../../lib/businessSeasons';
export const COMPONENT_SETTINGS_KEY='b2b_production_components_v1';
export async function loadComponentContext(year:string,season:BusinessSeason|'all') {
 const [orders,settings,planner,recipes]=await Promise.all([loadProductionB2BOrders(year),readOperational<ComponentSettings>(COMPONENT_SETTINGS_KEY,emptyComponentSettings()),readDocument<PreviewState>('planner'),readDocument<RecepturenData>('recipes')]);
 if(!planner||!recipes)throw new ProductionStoreError('De productieopslag is nog niet ingericht.');
 if(!Number.isSafeInteger(settings.revision)||!settings.templates||!settings.orders)throw new ProductionStoreError('De samenstellingen kunnen niet worden gelezen.');
 const state=syncRecipeCatalog(planner.data,recipes.data),catalog=componentCatalog(state.items),demand=buildComponentDemand(orders,settings,catalog,year,season);
 return {settings,planner,recipes,state,catalog,demand};
}
export function componentResponse(ctx:Awaited<ReturnType<typeof loadComponentContext>>) {
 return {revision:ctx.settings.revision,plannerRevision:ctx.planner.revision,catalog:ctx.catalog,
  items:ctx.state.items.filter(i=>i.kind!=='activity'&&!i.productionBlocked).map(({id,name,unit,departmentId,recipeId})=>({id,name,unit,departmentId,hasRecipe:!!recipeId})),
  ...ctx.demand,groups:ctx.demand.groups.map(g=>({...g,progress:componentProgress(g,ctx.state)})),
  generatedAt:new Date().toISOString()};
}
