import { editableFolderOrderText } from '../../lib/businessFolderOrderText';
import { businessDeliveryWindow } from '../../lib/businessOrderDeliveries';
import { orderBelongsToSeason, type BusinessSeason } from '../../lib/businessSeasons';
import { DEPARTMENTS, addDays, type DepartmentId, type Item } from '../planning';
import type { SinterklaasB2BOrder } from '../../sinterklaas/types';

export type Component = { id:string; name:string; unit:'gram'|'stuks'; departmentId:DepartmentId; method:'make'|'buy'|'letters'; itemId?:string; aliases?:string[] };
export type Part = { componentId:string; amount:number; portion:string };
export type Composition = { parts:Part[]; complete:boolean; daysBefore:number; readyDate?:string };
export type ComponentSettings = { revision:number; templates:Record<string,Composition>; orders:Record<string,Composition> };
export const emptyComponentSettings = ():ComponentSettings => ({revision:0,templates:{},orders:{}});
const c=(id:string,name:string,unit:Component['unit']='stuks',departmentId:DepartmentId='bak',method:Component['method']='make',aliases?:string[]):Component=>({id,name,unit,departmentId,method,aliases});
export const BASE_COMPONENTS:Component[] = [
 c('filled-speculaas','Gevuld speculaas','gram'),
 c('pop-plain','Kleine speculaaspop · zonder amandel'), c('pop-almond','Kleine speculaaspop · met amandel'), c('pop-review','Kleine speculaaspop · amandelkeuze controleren'),
 c('brok-plain','Speculaasbrok · zonder amandel','stuks','bak','make',['Speculaasbrok naturel']),c('brok-almond','Speculaasbrok · met amandel','stuks','bak','make',['Speculaasbrok met amandel']),
 c('speculaas-staff','Gevuld-speculaasstafje (Stafwerk)'),c('marzipan-staff','Marsepeinstafje (Stafwerk)','stuks','chocolade'),
 c('speculaas-stick','Gevulde speculaasstaaf','stuks','bak','make',['Speculaasstaaf']),c('almond-stick','Gevulde amandelstaaf'),c('almond-letter','Amandelletter'),
 c('spice-cake','Speculaas kruidcake'),
 c('natural-nuts','Naturel kruidnoten','gram','bak','buy'),c('choco-nuts','Chocolade kruidnoten','gram','chocolade','buy'),
 c('mini-letters','Massieve chocolade-Sinterklaaslettertjes · puur/wit/melk','gram','chocolade','buy'),
 c('sint-chocolate','Gesorteerde Sint-chocolade','gram','chocolade'),c('marzipan-potatoes','Marsepein aardappeltjes','gram','chocolade'),
 c('borstplaat','Roomborstplaat','stuks','chocolade'),
 c('letter-small','Kleine spuitletters · zie letterplanning','stuks','chocolade','letters'),c('letter-large','Grote spuitletters · zie letterplanning','stuks','chocolade','letters'),
 c('letter-other','Chocoladeletters · zie letterplanning','stuks','chocolade','letters'),c('choco-staff','Chocoladestafjes · zie letterplanning','stuks','chocolade','letters'),
 c('choco-wreath','Chocolade kerstkransen · zie letterplanning','stuks','chocolade','letters'),
];
// Bites and portions use the same filled-speculaas bake; cutting stays on each allocation.
const part=(componentId:string,amount=1,portion=''):Part=>({componentId,amount,portion});
const normalize=(v:string)=>v.normalize('NFKC').toLocaleLowerCase('nl-NL').replace(/\s+/g,' ').trim();
export const descriptionKey=(v:string)=>normalize(v.replace(/ · eigen logo/gi,'').replace(/ · (?:letter [A-Z]|chocolade (?:melk|wit|puur))(?= · |$)/gi,''));
export function componentCatalog(items:Item[]):Component[] {
 const base=BASE_COMPONENTS.map(component=>{
  const aliases=[component.name,...component.aliases||[]].map(normalize);
  const matches=items.filter(item=>item.kind!=='activity'&&!item.productionBlocked&&item.departmentId===component.departmentId&&aliases.includes(normalize(item.name))&&compatible(component.unit,item.unit));
  return {...component,...(matches.length===1?{itemId:matches[0].id}:{})};
 });
 const linked=new Set(base.flatMap(c=>c.itemId?[c.itemId]:[]));
 return [...base,...items.filter(i=>!linked.has(i.id)&&i.kind!=='activity'&&!i.productionBlocked&&['gram','kg','stuks'].includes(i.unit)).map(i=>({...c(`item:${i.id}`,i.name,i.unit==='stuks'?'stuks':'gram',i.departmentId),itemId:i.id}))];
}
export function compatible(unit:string,target:string){return unit==='gram'?target==='gram'||target==='kg':target==='stuks';}
export function displayAmount(amount:number,unit:string){return `${new Intl.NumberFormat('nl-NL',{maximumFractionDigits:3}).format(unit==='gram'?amount/1000:amount)} ${unit==='gram'?'kg':unit}`;}
export function defaultComposition(description:string):Composition {
 const name=descriptionKey(description), standard=(parts:Part[],complete=true):Composition=>({parts,complete,daysBefore:1});
 if(/^chocolade (spuitletters|vormletter)/.test(name))return standard([part('letter-other')]);
 if(/^chocolade kerstkrans · \d+ gram/.test(name))return standard([part('choco-wreath')]);
 const small=name.match(/^klein sintpakket · (zonder|met) amandel$/);
 if(small)return standard([part(small[1]==='met'?'pop-almond':'pop-plain'),part('filled-speculaas',150,'Portie 150 g'),part('letter-small')]);
 const brok=name.match(/^speculaasbrok met letter · speculaasbrok (zonder|met) amandel · (kleine|grote) spuitletter$/);
 if(brok)return standard([part(brok[1]==='met'?'brok-almond':'brok-plain'),part(brok[2]==='kleine'?'letter-small':'letter-large')]);
 if(/^stafwerk(?: pakket)?(?: · (standaard|logo op het marsepeinen stafje))?$/.test(name))return standard([part('speculaas-staff'),part('marzipan-staff'),part('choco-staff')]);
 if(/^staaf stoomboot(?: · standaard)?$/.test(name))return standard([part('speculaas-stick'),part('almond-stick')]);
 if(/^speculaas bites snackbox(?: · standaard)?$/.test(name))return standard([part('filled-speculaas',400,'Snackbox 400 g · ca. 28 bites')]);
 if(/^speculaas kruidcake(?: · standaard)?$/.test(name))return standard([part('spice-cake')]);
 const plak=name.match(/^speculaasplak \(met gedicht\) · (zonder|met) amandel(?: · met gedicht \(\+ € 2\))?$/);
 if(plak)return standard([part(plak[1]==='met'?'brok-almond':'brok-plain')]);
 const stick=name.match(/^amandelletter & gevulde staven · (gevulde speculaasstaaf|gevulde amandelstaaf|amandelletter · standaard s \/ andere letter op aanvraag)$/);
 if(stick)return standard([part(stick[1].includes('speculaas')?'speculaas-stick':stick[1].includes('staaf')?'almond-stick':'almond-letter')]);
 if(name.startsWith('strik duo · ')){
  const choices=name.slice(12).split(' + ');
  const options:Record<string,Part>={
   'chocolade kruidnoten · ca. 250 g':part('choco-nuts',250,'Zakje 250 g'), 'naturel kruidnoten · ca. 200 g':part('natural-nuts',200,'Zakje 200 g'),
   'speculaasbites · ca. 200 g':part('filled-speculaas',200,'Zakje bites 200 g'), 'gesorteerde sint-chocolade · ca. 200 g':part('sint-chocolate',200,'Zakje 200 g'),
   'marsepein aardappeltjes · ca. 275 g':part('marzipan-potatoes',275,'Zakje 275 g'),'roomborstplaat · ca. 8 rondjes':part('borstplaat',8,'8 rondjes per zakje'),
  };
  return standard(choices.flatMap(choice=>options[choice]?[options[choice]]:[]),choices.length===2&&choices.every(choice=>!!options[choice]));
 }
 return standard([],false);
}
export type SourceRow={key:string;templateKey:string;orderId:string;customer:string;description:string;quantity:number;date:string;end:string;packaging:string;note:string;composition:Composition;signature:string;made:boolean;packed:boolean;letterDone:boolean};
export type Demand={key:string;rowKey:string;orderId:string;customer:string;product:string;portion:string;packages:number;amount:number;readyDate:string;date:string;end:string;signature:string;externallyDone:boolean};
export type DemandGroup={component:Component;demands:Demand[];amount:number};
export type DemandResult={rows:SourceRow[];groups:DemandGroup[];issues:{orderId:string;customer:string;message:string}[]};
function operationalText(text:string){return text.replace(/[^\n]*€[^\n]*/g,'').replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,'').trim().slice(0,2500);}
export function sourceRows(order:SinterklaasB2BOrder):{rows:{description:string;quantity:number}[];issue:boolean;note:string} {
 const text=(editableFolderOrderText(order.orderText)||order.orderText||'').replace(/\r\n?/g,'\n');
 let body=text.split('\nOVERIGE ORDERAFSPRAKEN')[0], issue=false;
 if(text.startsWith('BEDRIJF EN CONTACT\n')){
  const section=text.match(/\n(?:GEKOZEN SINTERKLAASPRODUCTEN|LOSSE KERSTCADEAUS)\n([\s\S]*?)\nPRIJSINDICATIE\n/);
  if(!section)return {rows:[],issue:true,note:''};body=section[1];
 }else if(!text.startsWith('PRODUCTEN EN PRIJS\n')&&!/^\d+\s*[x×]\s/.test(text.trim()))return {rows:[],issue:!order.letterLines?.length,note:''};
 const rows=[];
 for(const line of body.split('\n').map(s=>s.trim()).filter(Boolean)){
  if(line==='PRODUCTEN EN PRIJS'||/^€/.test(line))continue;
  const match=line.match(/^(\d+)\s*[×x]\s*(.+?)(?: · €[\s\S]*)?$/);
  if(!match){issue=true;continue;}
  if(/^(?:Bezorgkosten|Bezorgtoeslag|Verzendkosten|Cadeaupapier|Sint-tasje of diamantzak)\b/i.test(match[2]))continue;
  if(!Number.isSafeInteger(Number(match[1]))||Number(match[1])<1){issue=true;continue;}
  rows.push({description:match[2],quantity:Number(match[1])});
 }
 return {rows,issue,note:operationalText([text.split('\nOVERIGE ORDERAFSPRAKEN')[1]||'',order.importantNotes||''].filter(Boolean).join('\n'))};
}
export function buildComponentDemand(orders:SinterklaasB2BOrder[],settings:ComponentSettings,catalog:Component[],year:string,season:BusinessSeason|'all'='all'):DemandResult {
 const rows:SourceRow[]=[],issues:DemandResult['issues']=[],groups=new Map<string,DemandGroup>(),byId=new Map(catalog.map(c=>[c.id,c]));
 for(const order of orders.filter(o=>o.year===year&&(season==='all'||orderBelongsToSeason(o,season))&&o.status==='akkoord'&&!o.cancelled&&!o.delivered&&!o.id.startsWith('historie-'))){
  const parsed=sourceRows(order),window=businessDeliveryWindow(order as unknown as Record<string,unknown>),duplicates=new Map<string,number>();
  if(parsed.issue)issues.push({orderId:order.id,customer:order.customerName,message:'Niet alle bestelregels herkend; controleer de samenstelling.'});
  for(const source of parsed.rows){
   const templateKey=descriptionKey(source.description),identity=normalize(source.description),occurrence=duplicates.get(identity)||0;duplicates.set(identity,occurrence+1);
   const key=JSON.stringify([order.id,identity,occurrence]);
   const configured=settings.orders[key]||settings.templates[templateKey];
   let composition=configured||defaultComposition(source.description);
   // Dietary substitutions are never silently merged into the standard recipe.
   if(!configured&&/\b(vegan|glutenvrij|notenvrij|lactosevrij)\b/i.test(source.description))composition={...composition,parts:[],complete:false};
   const signature=JSON.stringify([source.quantity,source.description,window,composition,order.productionDone,order.packed,parsed.note]);
   const row:SourceRow={...source,key,templateKey,orderId:order.id,customer:order.customerName,date:window?.start||'',end:window?.end||'',packaging:operationalText(order.packaging||''),note:parsed.note,composition,signature,made:order.productionDone,packed:order.packed,letterDone:order.letterProductionDone};rows.push(row);
   if(!composition.complete)issues.push({orderId:order.id,customer:order.customerName,message:`Samenstelling controleren: ${source.description}`});
   composition.parts.forEach((p,index)=>{
    const component=byId.get(p.componentId);
    if(!component){issues.push({orderId:order.id,customer:order.customerName,message:`Onderdeel ontbreekt: ${p.componentId}`});return;}
    const readyDate=composition.readyDate||(row.date?addDays(row.date,-composition.daysBefore):'');
    const demand:Demand={key:JSON.stringify([key,p.componentId,index]),rowKey:key,orderId:order.id,customer:order.customerName,product:source.description,portion:p.portion,packages:source.quantity,amount:source.quantity*p.amount,readyDate,date:row.date,end:row.end,signature,externallyDone:order.productionDone||order.packed||(component.method==='letters'&&order.letterProductionDone)};
    const group=groups.get(component.id)||{component,demands:[],amount:0};group.amount+=demand.amount;group.demands.push(demand);groups.set(component.id,group);
   });
  }
 }
 rows.sort((a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||a.customer.localeCompare(b.customer,'nl'));
 return {rows,issues,groups:[...groups.values()].map(g=>({...g,demands:g.demands.sort((a,b)=>(a.readyDate||'9999').localeCompare(b.readyDate||'9999')||a.customer.localeCompare(b.customer,'nl'))})).sort((a,b)=>a.component.name.localeCompare(b.component.name,'nl'))};
}
export function validateComposition(raw:unknown,catalog:Component[],template=false):Composition {
 const r=raw as Composition;
 if(!r||!Array.isArray(r.parts)||r.parts.length>50||typeof r.complete!=='boolean'||!Number.isInteger(r.daysBefore)||r.daysBefore<0||r.daysBefore>30)throw Error('Controleer de samenstelling en het aantal dagen vóór levering.');
 if(r.complete&&!r.parts.length)throw Error('Voeg eerst de onderdelen toe.');
 if(r.readyDate){addDays(r.readyDate,0);if(template)throw Error('Een vaste datum kan alleen bij deze bestelling worden bewaard.');}
 const ids=new Set(catalog.map(c=>c.id));
 if(r.parts.some(p=>!p||!ids.has(p.componentId)||!Number.isFinite(p.amount)||p.amount<=0||p.amount>1000000||typeof p.portion!=='string'||p.portion.length>180))throw Error('Controleer alle onderdelen, hoeveelheden en porties.');
 return {parts:r.parts.map(p=>({componentId:p.componentId,amount:p.amount,portion:p.portion.trim()})),complete:r.complete,daysBefore:r.daysBefore,...(r.readyDate?{readyDate:r.readyDate}:{})};
}
export const departmentName=(id:DepartmentId)=>DEPARTMENTS.find(d=>d.id===id)?.name||id;
