import { addItem, buildProductionStage, productionRoute, convertRecipeQuantity, type PreviewState, type Task, type DemoRecipe } from '../planning';
import { buildRecipePlan } from '../recipePlanning';
import { compatible, displayAmount, type DemandGroup } from './components';
export type B2BDemandAllocation={operationId:string;componentId:string;itemId:string;unit:string;allocations:{key:string;orderId:string;amount:number;signature:string}[]};
export type DemandProgress={amount:number;made:number;planned:number;remaining:number;tasks:{id:string;date:string;status:string;amount:number;url:string}[];warnings:string[]};
const round=(v:number)=>Math.round(v*1000000)/1000000;
export function componentProgress(group:DemandGroup,state:Pick<PreviewState,'tasks'|'items'>):Record<string,DemandProgress> {
 const result:Record<string,DemandProgress>={};
 for(const d of group.demands)result[d.key]={amount:d.amount,made:d.externallyDone?d.amount:0,planned:0,remaining:d.externallyDone?0:d.amount,tasks:[],warnings:[]};
 for(const task of state.tasks.filter(t=>t.b2bDemand?.componentId===group.component.id).sort((a,b)=>Number(b.status==='done')-Number(a.status==='done'))){
  const source=task.b2bDemand!,item=state.items.find(i=>i.id===task.itemId);
  const validItem=task.itemId===source.itemId&&item?.unit===source.unit&&compatible(group.component.unit,source.unit);
  let available=validItem?convertRecipeQuantity(task.status==='done'?task.completedQuantity??task.quantity:task.quantity,source.unit as 'gram',group.component.unit):0;
  for(const allocation of source.allocations){
   const share=Math.min(available,allocation.amount);available=Math.max(0,available-allocation.amount);
   const d=group.demands.find(d=>d.key===allocation.key),p=result[allocation.key];if(!d||!p)continue;
   const covered=Math.min(p.remaining,share);
   if(task.status==='done')p.made=round(p.made+covered);else p.planned=round(p.planned+covered);
   p.remaining=round(Math.max(0,p.amount-p.made-p.planned));
   p.tasks.push({id:task.id,date:task.date,status:task.status,amount:share,url:`/bakkerij/productie?view=planning&date=${task.date}&department=${task.departmentId}&task=${encodeURIComponent(task.id)}`});
   if(!validItem)p.warnings.push('Het geplande product of de eenheid is gewijzigd; controleer de koppeling.');
   if(allocation.signature!==d.signature)p.warnings.push('Bestelling of samenstelling gewijzigd; controleer de bestaande planning.');
   if(d.readyDate&&task.date>d.readyDate)p.warnings.push('Productie staat ná de benodigde datum.');
   if(task.status==='blocked')p.warnings.push('Productie is geblokkeerd.');
  }
 }
 return result;
}
export function demandVersion(group:DemandGroup,state:Pick<PreviewState,'tasks'|'items'>,keys:string[]){
 const progress=componentProgress(group,state);
 return JSON.stringify(group.demands.filter(d=>keys.includes(d.key)).map(d=>[d.key,d.signature,progress[d.key]]));
}
export type PlanComponentsCommand={operationId:string;componentId:string;keys:string[];version:string;date:string;itemId?:string};
export function planComponents(state:PreviewState,recipes:DemoRecipe[],group:DemandGroup,command:PlanComponentsCommand):{state:PreviewState;task:Task} {
 if(!/^[0-9a-f-]{36}$/i.test(command.operationId)||!Array.isArray(command.keys)||!command.keys.length||new Set(command.keys).size!==command.keys.length||command.keys.length>500)throw Error('Kies de bestellingen die je samen wilt maken.');
 const previous=state.tasks.find(t=>t.b2bDemand?.operationId===command.operationId);
 if(previous)return {state,task:previous};
 if(state.removedTasks?.some(r=>r.task.b2bDemand?.operationId===command.operationId))throw Error('Deze productie is verwijderd. Ververs voordat je opnieuw inplant.');
 if(group.component.method!=='make')throw Error('Dit onderdeel loopt via inkoop of de bestaande letterplanning.');
 if(command.version!==demandVersion(group,state,command.keys))throw Error('De bestellingen of planning zijn gewijzigd. Ververs en controleer de aantallen.');
 const progress=componentProgress(group,state),demands=group.demands.filter(d=>command.keys.includes(d.key));
 if(demands.length!==command.keys.length||demands.some(d=>!d.readyDate||command.date>d.readyDate))throw Error('Kies een productiedag uiterlijk op de benodigde datum. Vul een ontbrekende datum eerst aan bij de samenstelling.');
 const allocations=demands.filter(d=>progress[d.key].remaining>0).map(d=>({key:d.key,orderId:d.orderId,amount:progress[d.key].remaining,signature:d.signature}));
 const amount=round(allocations.reduce((n,a)=>n+a.amount,0));if(!(amount>0))throw Error('Deze hoeveelheid is al ingepland of gemaakt.');
 let next=state,item=state.items.find(i=>i.id===command.itemId);
 if(command.itemId&&!item)throw Error('Het gekozen product bestaat niet meer.');
 if(!item){
  const id=`b2b-component:${group.component.id}`,existing=state.items.find(i=>i.id===id);
  if(existing)item=existing;
  else {item={id,name:group.component.name,unit:group.component.unit==='gram'?'kg':'stuks',kind:'component',departmentId:group.component.departmentId,note:'',stock:0,stockKnown:false};next=addItem(state,item);}
 }
 if(item.productionBlocked||item.kind==='activity'||!compatible(group.component.unit,item.unit)||item.departmentId!==group.component.departmentId)throw Error('Kies een product met de juiste eenheid en afdeling.');
 const quantity=convertRecipeQuantity(amount,group.component.unit,item.unit),id=`b2b:${command.operationId}`;
 const note=demands.filter(d=>progress[d.key].remaining>0).map(d=>`${d.customer}: ${displayAmount(progress[d.key].remaining,group.component.unit)}${d.portion?` · ${d.packages} × ${d.portion}`:''} · levering ${d.date}${d.end!==d.date?` t/m ${d.end}`:''}`).join('\n');
 if(note.length>1900)throw Error('Selecteer minder bestellingen om de verdeling leesbaar te houden.');
 const deadline=demands.map(d=>d.readyDate).sort()[0];
 next=buildRecipePlan(next,recipes,{task:{id,itemId:item.id,departmentId:group.component.departmentId,date:command.date,operation:'Produceren',status:'planned',note,source:'order',batchId:`batch:${id}`,recordsOutput:true,dueDate:deadline,b2bDemand:{operationId:command.operationId,componentId:group.component.id,itemId:item.id,unit:item.unit,allocations}},amount:quantity,amountMode:'quantity'});
 let task=next.tasks.find(t=>t.id===id)!;
 const route=productionRoute(item,task);
 // Plan the complete operation, not just dough preparation. Only its final
 // step carries demand credit; finishing the first step is not a finished bake.
 if(route&&task.productionStage){
  for(const [index,stepId] of route.steps.entries()){
   if(index===0)continue;
   const stepIdValue=`${id}:step:${index}`;
   next=buildProductionStage(next,{...task,id:stepIdValue,quantity,date:command.date,operation:stepId,productionStage:{stepId,steps:[...route.steps],sources:[{taskId:task.id,quantity}]}});
   task=next.tasks.find(t=>t.id===stepIdValue)!;
  }
 }
 task={...task,b2bDemand:{operationId:command.operationId,componentId:group.component.id,itemId:item.id,unit:item.unit,allocations}};
 next={...next,tasks:next.tasks.map(t=>t.id===task.id?task:t)};
 return {state:next,task};
}
