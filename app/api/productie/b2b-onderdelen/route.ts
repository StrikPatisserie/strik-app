import { getCurrentProfile } from '@/app/lib/auth/session';
import { canAccessLogistiek, canManageProduction } from '@/app/lib/auth/access';
import { productionDepartments } from '@/app/productie/access';
import { loadComponentContext, componentResponse, COMPONENT_SETTINGS_KEY } from '@/app/productie/b2b/server';
import { validateComposition } from '@/app/productie/b2b/components';
import { planComponents, demandVersion, type PlanComponentsCommand } from '@/app/productie/b2b/planning';
import { saveOperational } from '@/app/productie/operationalStore.server';
import { saveRecipePlanDocument, ProductionStoreError } from '@/app/productie/documents.server';
import { recipeViews, validWorkspace } from '@/app/productie/workspaceData';
export const dynamic='force-dynamic';
export const maxDuration=60;
const headers={'Cache-Control':'private, no-store',Vary:'Cookie'};
const fail=(message:string,status=400)=>Response.json({message},{status,headers});
function context(request:Request){const q=new URL(request.url).searchParams,year=q.get('year')||'',season=q.get('season')||'all';if(!/^20\d{2}$/.test(year)||!['sint','kerst','all'].includes(season))throw Error('Kies een geldig jaar en seizoen.');return {year,season:season as 'sint'|'kerst'|'all'};}
export async function GET(request:Request){
 const profile=await getCurrentProfile();if(!profile?.active||(!canAccessLogistiek(profile)&&!productionDepartments(profile).length))return fail('Geen toegang.',403);
 try {const {year,season}=context(request),ctx=await loadComponentContext(year,season);return Response.json({...componentResponse(ctx),departments:productionDepartments(profile),canConfigure:canManageProduction(profile)||canAccessLogistiek(profile)},{headers});}
 catch(e){return fail(e instanceof Error?e.message:'Laden mislukt.',503);}
}
export async function POST(request:Request){
 const profile=await getCurrentProfile();if(!profile?.active||(!canAccessLogistiek(profile)&&!productionDepartments(profile).length))return fail('Geen toegang.',403);
 if(request.headers.get('origin')!==new URL(request.url).origin)return fail('Ongeldige herkomst.',403);
 try {
  const text=await request.text();if(text.length>60000)return fail('De invoer is te groot.',413);
  const input=JSON.parse(text),{year,season}=context(request),ctx=await loadComponentContext(year,season);
  if(input.kind==='composition'){
   if(!canManageProduction(profile)&&!canAccessLogistiek(profile))return fail('Alleen beheer kan samenstellingen wijzigen.',403);
   if(input.revision!==ctx.settings.revision)return fail('De samenstellingen zijn gewijzigd. Ververs eerst.',409);
   const row=ctx.demand.rows.find(r=>r.key===input.rowKey);
   if(!row||row.signature!==input.signature)return fail('De bestelling is gewijzigd. Ververs eerst.',409);
   if(input.scope!=='order'&&input.scope!=='template')return fail('Kies waar de samenstelling moet gelden.');
   const composition=validateComposition(input.composition,ctx.catalog,input.scope==='template');
   const next={...ctx.settings,revision:ctx.settings.revision+1};
   if(input.scope==='template')next.templates={...next.templates,[row.templateKey]:composition};else next.orders={...next.orders,[row.key]:composition};
   await saveOperational(COMPONENT_SETTINGS_KEY,ctx.settings.revision,next,profile.id);
   return Response.json({saved:true},{headers});
  }
  if(input.kind==='plan'){
   const command=input.command as PlanComponentsCommand,group=ctx.demand.groups.find(g=>g.component.id===command?.componentId);
   if(!group)return fail('Deze productvraag bestaat niet meer.',409);
   if(!productionDepartments(profile).includes(group.component.departmentId))return fail('Je kunt alleen je eigen afdeling inplannen.',403);
   if(!Array.isArray(command.keys)||command.keys.some(k=>typeof k!=='string'))return fail('Kies de bestellingen.');
   const old=ctx.state.tasks.find(t=>t.b2bDemand?.operationId===command.operationId);
   if(old)return Response.json({saved:true,taskId:old.id},{headers});
   if(input.revision!==ctx.settings.revision||command.version!==demandVersion(group,ctx.state,command.keys))return fail('De vraag of planning is gewijzigd. Ververs eerst.',409);
   const result=planComponents(ctx.state,recipeViews(ctx.recipes.data),group,command);
   if(!validWorkspace(result.state,recipeViews(ctx.recipes.data)))return fail('Controleer het productieonderdeel en de hoeveelheid.');
   await saveRecipePlanDocument(ctx.planner.revision,ctx.recipes.revision,result.state,profile.id);
   return Response.json({saved:true,taskId:result.task.id},{headers});
  }
  return fail('Onbekende actie.');
 }catch(e){return fail(e instanceof Error?e.message:'Opslaan mislukt.',e instanceof ProductionStoreError?e.status:400);}
}
