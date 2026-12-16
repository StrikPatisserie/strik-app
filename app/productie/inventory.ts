import {addDays,mondayOf,weekNumber,productionUnit,type Item,type PreviewState} from "./planning";
import type {LogisticsBatch, LogisticsReceiptLine} from "../bakkerij/logistiek/logisticsTypes";
import { internalShopName } from "../bakkerij/logistiek/receiptDelivery";
import { STOL_ARTICLE, stolSubcode } from "./christmasStollen";
export const CHRISTMAS_ROBIJN_START = "2026-12-09";
export type DispatchDay={date:string;importedAt:string;lines:{article:string;description:string;quantity:number;subcodes?:Record<string,number>;subcodeSizes?:Record<string,string>;christmasByStore?:Record<string,number>}[];unknownLines:number};
export type InventoryCount={id:string;itemId:string;unit:string;date:string;quantity:number;who:string;actorId:string;at:string;stockUse?:{taskId:string;countedQuantity:number;quantity:number}};
export type InventoryLink={itemId:string;article:string;factor:number;leadDays:number;unit:string};
export type InventoryState={revision:number;counts:InventoryCount[];links:InventoryLink[];actions:string[]};
export const INVENTORY_KEY="production_inventory_v1";
export const DISPATCH_PREFIX="production_dispatch_v1_";
export const emptyInventory=():InventoryState=>({revision:0,counts:[],links:[],actions:[]});
export const articleKey=(value:string)=>value.trim().toUpperCase().replace(/\s+/g,"");
const round=(n:number)=>Math.round(n*1000000)/1000000;
const validDate=(date:string)=>{addDays(date,0);return date;};

// Some PDF pages were imported twice on one receipt, once with printed
// article numbers and once without. Match ordered runs of distinct products.
// A single repeated item or an identical line on another receipt is valid.
function dispatchReceiptLines(lines: LogisticsReceiptLine[]) {
  if (!lines.some(line => !line.articleNumber) || !lines.some(line => line.articleNumber)) return lines;
  const keys = lines.map(line => JSON.stringify([line.description.trim().toLowerCase(), line.quantity.trim(), line.unitPrice ?? null]));
  const numberedPositions = new Map<string, number[]>();
  lines.forEach((line, index) => {
    if (!line.articleNumber) return;
    const positions = numberedPositions.get(keys[index]) || [];
    positions.push(index);
    numberedPositions.set(keys[index], positions);
  });
  const paired = new Set<number>();
  const copies = new Set<number>();
  const sameProduct = (copy: LogisticsReceiptLine, numbered: LogisticsReceiptLine) =>
    !copy.catalogArticleNumber || copy.catalogArticleNumber === (numbered.catalogArticleNumber || numbered.articleNumber);
  for (let index = 0; index < lines.length; index++) {
    if (lines[index].articleNumber) continue;
    let bestStart = 0;
    let bestLength = 0;
    for (const start of numberedPositions.get(keys[index]) || []) {
      let length = 0;
      let distinct = false;
      while (index + length < lines.length && !lines[index + length].articleNumber &&
             lines[start + length]?.articleNumber && !paired.has(start + length) &&
             keys[index + length] === keys[start + length] && sameProduct(lines[index + length], lines[start + length])) {
        if (keys[index + length] !== keys[index]) distinct = true;
        length++;
      }
      if (distinct && length > bestLength) {
        bestStart = start;
        bestLength = length;
      }
    }
    for (let offset = 0; offset < bestLength; offset++) {
      copies.add(index + offset);
      paired.add(bestStart + offset);
    }
    if (bestLength) index += bestLength - 1;
  }
  return lines.filter((_, index) => !copies.has(index));
}

export function dispatchDay(batch:LogisticsBatch, sizeFor?: (article:string, description:string)=>string|undefined):DispatchDay|null{
 if(batch.status!=="definitief")return null;
 validDate(batch.date);
 const lines=new Map<string,DispatchDay["lines"][number]>(),seen=new Set<string>();let unknownLines=0;
 for(const receipt of batch.receipts){
  const identity=receipt.receiptNumber||receipt.id;
  if(!identity||seen.has(identity))continue;seen.add(identity);
  for(const line of dispatchReceiptLines(receipt.lines)){
   const key = articleKey(line.catalogArticleNumber || line.articleNumber || "");
   // Keep size-specific cake lines together even if no catalog lookup was saved.
   const article = key.match(/^((?:20|25|30)\d{3}|155830)\.[A-Z0-9]{1,8}$/)?.[1] ?? key;
   const raw=line.quantity.trim().replace(/\s/g,"");
   // Parser quantities use a decimal comma; do not guess at ambiguous 1.000.
   const value=/^-?\d+(?:[.,]\d+)?$/.test(raw)&&!/^\d{1,3}(?:\.\d{3})+$/.test(raw)?Number(raw.replace(",",".")):NaN;
   if(!article||!Number.isFinite(value)||Math.abs(value)>1000000){unknownLines++;continue;}
   const previous = lines.get(article);
   const total = previous ?? { article, description: "", quantity: 0 };
   if (article === "10829" && batch.date >= CHRISTMAS_ROBIJN_START && batch.date <= "2026-12-31") {
     // From the changeover date all 10829 deliveries are Kerst Robijn, including older printed names.
     total.christmasByStore ??= {};
     const destination = internalShopName(receipt.customer) ?? "Overige leveringen";
     total.christmasByStore[destination] = round((total.christmasByStore[destination] ?? 0) + value);
   }
   // Bake-it prints article.subcode. The PDF importer keeps the suffix in the note.
   const printed = line.articleNumber?.trim().toUpperCase().match(/^([A-Z0-9]+)\.([A-Z0-9]{1,8})$/);
   const noted = line.note?.match(/\bsubcode\s*[:#-]?\s*([A-Z0-9]{1,8})\b/i)?.[1].toUpperCase();
   const suffix = printed?.[2] ?? noted;
   const conflict = printed && noted && printed[2] !== noted && !(article === STOL_ARTICLE && noted === "95" && printed[2].startsWith(noted));
   const subcode = conflict ? undefined : article === STOL_ARTICLE ? stolSubcode(line.description, suffix) : suffix;
   const parent = printed?.[1] ?? line.articleNumber?.trim().toUpperCase() ?? (article === STOL_ARTICLE ? article : undefined);
   if (subcode && parent === article && (!previous || previous.subcodes)) {
     total.subcodes ??= {};
     total.subcodes[subcode] = round((total.subcodes[subcode] ?? 0) + value);
     const size = parent && sizeFor?.(parent, line.description);
     if (size) {
       total.subcodeSizes ??= {};
       const seenSize = total.subcodeSizes[subcode];
       total.subcodeSizes[subcode] = seenSize && seenSize !== size ? "conflict" : size;
     }
   } else {
     delete total.subcodeSizes;
     // Keep a breakdown only if every contributing row identifies its variant.
     delete total.subcodes;
   }
   total.description = line.description.slice(0, 240);
   total.quantity = round(total.quantity + value);
   lines.set(article, total);
  }
 }
 return{date:batch.date,importedAt:batch.importedAt,lines:[...lines.values()].sort((a,b)=>a.article.localeCompare(b.article)),unknownLines};
}
export function mergeDispatchDays(current:DispatchDay[],incoming:DispatchDay[]){
 const days=new Map(current.map(day=>[day.date,day]));
 for(const day of incoming){const old=days.get(day.date);if(!old||day.importedAt>=old.importedAt)days.set(day.date,day);}
 return [...days.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
export function dispatchDaysFromBatches(batches:LogisticsBatch[], sizeFor?: Parameters<typeof dispatchDay>[1]){
 const days:DispatchDay[]=[];for(const batch of batches){const day=dispatchDay(batch, sizeFor);if(day)days.push(day);}return mergeDispatchDays([],days);
}
export type InventoryCommand={kind:"count";date:string;who:string;entries:{itemId:string;quantity:number}[]}|{kind:"link";itemId:string;article:string;factor:number;leadDays:number};
export function applyInventory(state:InventoryState,command:InventoryCommand,items:Item[],actorId:string,actionId:string,now:string,today:string):InventoryState{
 if(state.actions.includes(actionId))return state;
 const itemFor=(id:string)=>{const item=items.find(i=>i.id===id&&i.kind!=="activity");if(!item)throw Error("Kies een bestaand voorraadproduct.");return item;};
 let counts=state.counts,links=state.links;
 if(command.kind==="count"){
  validDate(command.date);if(command.date>today||command.date<"2020-01-01")throw Error("Kies een geldige teldag, uiterlijk vandaag.");
  if(typeof command.who!=="string"||command.who.trim().length<2||command.who.length>80)throw Error("Vul je naam in.");
  if(!Array.isArray(command.entries)||!command.entries.length||command.entries.length>500||new Set(command.entries.map(e=>e.itemId)).size!==command.entries.length)throw Error("Controleer de telregels.");
  const entries=command.entries.map(entry=>{const item=itemFor(entry.itemId);if(!Number.isFinite(entry.quantity)||entry.quantity<0||entry.quantity>1000000)throw Error("Vul een voorraad tussen 0 en 1.000.000 in.");return{id:`${actionId}:${item.id}`,itemId:item.id,quantity:entry.quantity,unit:item.unit,date:command.date,who:command.who.trim(),actorId,at:now};});
  counts=[...state.counts,...entries];
 }else if(command.kind==="link"){
  const item=itemFor(command.itemId);if(typeof command.article!=="string"||command.article.length>100||!Number.isFinite(command.factor)||command.factor<=0||command.factor>1000000||!Number.isInteger(command.leadDays)||command.leadDays<0||command.leadDays>60)throw Error("Controleer artikel, omrekenfactor en productiedagen vooraf.");
  const article=articleKey(command.article);
  // One stock source per article: two products must not both deduct the same sale.
  if(article&&links.some(link=>link.article===article&&link.itemId!==item.id))throw Error("Dit artikel is al aan een ander voorraadproduct gekoppeld.");
  links=[...links.filter(link=>link.itemId!==item.id),{itemId:item.id,unit:item.unit,article,factor:command.factor,leadDays:command.leadDays}];
 }else throw Error("Onbekende voorraadactie.");
 return{revision:state.revision+1,counts,links,actions:[...state.actions.slice(-999),actionId]};
}
function productionRows(planner:PreviewState,item:Item){
 const seen=new Set<string>();return planner.tasks.filter(task=>{
  if(task.itemId!==item.id||!task.recordsOutput||task.status!=="done"||task.stockFulfillmentId||seen.has(task.batchId))return false;seen.add(task.batchId);return true;
 }).map(task=>{
  const completion=planner.productionWork?.completions?.[task.id], at=completion?.at;
  const date=completion?.productionDate ?? (at?amsterdamDate(at):task.date);
  // A backdated entry has no known time within that day. A physical count on
  // that day already covers its production, regardless of when it was entered.
  return{date,quantity:task.completedQuantity??task.quantity,at:at&&date===amsterdamDate(at)?at:undefined};
 });
}
/** Completing a consuming batch uses its explicit material reservation once.
 * Same-product follow-up steps transfer a party without creating another stock use. */
function materialConsumptionRows(planner:PreviewState,item:Item){
 const tasks=new Map(planner.tasks.map(task=>[task.id,task]));
 const uses=new Map<string,{date:string;quantity:number;at?:string}>();
 for(const consumer of planner.tasks){
  if(consumer.status!=="done" || consumer.stockFulfillmentId || consumer.itemId===item.id)continue;
  for(const [sourceId,quantity] of Object.entries(consumer.materialNeeds||{})){
   const source=tasks.get(sourceId);
   if(!source || source.itemId!==item.id || !source.recordsOutput || source.stockFulfillmentId)continue;
   const completion=planner.productionWork?.completions?.[consumer.id],at=completion?.at;
   const date=completion?.productionDate ?? (at?amsterdamDate(at):consumer.date);
   const key=`${consumer.batchId}:${sourceId}`,previous=uses.get(key);
   if(!previous || quantity>previous.quantity)uses.set(key,{date,quantity,at:at&&date===amsterdamDate(at)?at:undefined});
  }
 }
 return [...uses.values()];
}
function amsterdamDate(at:string){return new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Amsterdam",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(at));}
/** A stock use stores its physical count and resulting balance in the same
 * audited planner transaction as the completed task. No second write is needed. */
export function inventoryCounts(planner:PreviewState,state:InventoryState):InventoryCount[]{
 const checkpoints=Object.values(planner.productionWork?.stockFulfillments||{}).map(row=>({
  id:row.id,itemId:row.itemId,unit:row.unit,date:amsterdamDate(row.at),quantity:row.remainingQuantity,who:row.who,actorId:row.actorId!,at:row.at,
  stockUse:{taskId:row.taskId,countedQuantity:row.countedQuantity,quantity:row.quantity},
 }));
 return [...state.counts,...checkpoints];
}
export function inventoryOverview(planner:PreviewState,state:InventoryState,days:DispatchDay[],asOf:string){
 validDate(asOf);
 const closedThrough=days.filter(day=>day.date<=asOf).at(-1)?.date||asOf;
 const recentFrom=addDays(closedThrough,-27),observed=days.filter(day=>day.date>=recentFrom&&day.date<=closedThrough&&day.unknownLines===0),coverage=new Set(days.filter(day=>day.unknownLines===0).map(day=>day.date));
 const counts=inventoryCounts(planner,state);
 const checkpointOrder=new Map((planner.productionWork?.history||[]).map((row,index)=>[row.id,index]));
 const rows=planner.items.filter(item=>item.kind!=="activity"&&!item.id.startsWith("wedding:")).map(item=>{
  // An ordinary count describes the end of its selected day, even if entered
  // later. A physical stock-use checkpoint describes its exact time that day.
  const count=counts.filter(row=>row.itemId===item.id&&row.unit===item.unit&&row.date<=asOf).reverse().sort((a,b)=>b.date.localeCompare(a.date)||Number(!!a.stockUse)-Number(!!b.stockUse)||b.at.localeCompare(a.at)||(checkpointOrder.get(b.id)??-1)-(checkpointOrder.get(a.id)??-1)).at(0);
  const link=state.links.find(row=>row.itemId===item.id&&row.unit===item.unit),production=productionRows(planner,item),consumption=materialConsumptionRows(planner,item);
  const through=[closedThrough,count?.date||"",...production.map(row=>row.date),...consumption.map(row=>row.date)].filter(date=>date<=asOf).sort().at(-1)||closedThrough;
  const latest=production.filter(row=>row.date<=asOf).sort((a,b)=>b.date.localeCompare(a.date)).at(0);
  const made=round(production.filter(row=>count&&row.date<=through&&(count.stockUse&&row.at?row.at>count.at:row.date>count.date)).reduce((total,row)=>total+row.quantity,0));
  const issued=count&&link?.article?round(days.filter(day=>day.date>count.date&&day.date<=through).reduce((total,day)=>total+(day.lines.find(line=>line.article===link.article)?.quantity||0)*link.factor,0)):null;
  const missing:string[]=[];
  if(count)for(let date=addDays(count.date,1);date<=through;date=addDays(date,1)){if(!coverage.has(date))missing.push(date);}
  const used=round(consumption.filter(row=>count&&row.date<=through&&(count.stockUse&&row.at?row.at>count.at:row.date>count.date)).reduce((total,row)=>total+row.quantity,0));
  const balance=count?round(count.quantity+made-(issued||0)-used):null;
  // Day totals cannot split dispatches before/after an intraday physical count.
  // Keep that snapshot visible; a later end-of-day count restores a forecast.
  const checkpoint=!!count?.stockUse;
  const known=!!count&&!checkpoint&&(count.date===through||!!link?.article&&missing.length===0);
  const recentQuantity=link?.article?observed.reduce((total,day)=>total+(day.lines.find(line=>line.article===link.article)?.quantity||0)*link.factor,0):0;
  // A full 28-day window is needed. Missing days are never invented as zero.
  const rate=observed.length===28&&recentQuantity>0?recentQuantity/28:null;
  const runOut=known&&balance!==null&&rate?addDays(through,Math.min(3650,Math.max(0,Math.floor(balance/rate)))):null;
  const productionDate=runOut&&link?addDays(runOut,-link.leadDays):null;
  return{itemId:item.id,name:item.name,unit:item.unit,displayUnit:productionUnit(item),kind:item.kind,departmentId:item.departmentId,through,count:count||null,latest:latest||null,made,issued,used,balance,known,checkpoint,missingDays:missing.length,link:link||null,productionWeek:productionDate?{date:productionDate,monday:mondayOf(productionDate),week:weekNumber(productionDate)}:null};
 });
 const articles=new Map<string,string>();for(const day of days)for(const line of day.lines)articles.set(line.article,line.description);
 return{asOf,rows,articles:[...articles].map(([article,description])=>({article,description})),sourceFrom:days[0]?.date||null,sourceUntil:days.filter(day=>day.date<=asOf).at(-1)?.date||null,forecastDays:observed.length,unknownLines:observed.reduce((n,day)=>n+day.unknownLines,0)};
}
