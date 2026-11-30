const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function loader(overrides={}){const cache={};function load(file){file=path.resolve(file);if(cache[file])return cache[file];const exports=cache[file]={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,Date,Intl,Map,Set,URL,URLSearchParams,Response,Request,AbortSignal,structuredClone,crypto:require('node:crypto').webcrypto,process:{env:{}},require(n){if(n in overrides)return overrides[n];if(n==='server-only')return {};if(n.endsWith('.css'))return {default:{}};if(n.startsWith('.')||n.startsWith('@/')){const p=n.startsWith('@/')?path.resolve(n.slice(2)):path.resolve(path.dirname(file),n);for(const ext of ['.ts','.tsx'])if(fs.existsSync(p+ext))return load(p+ext);}return require(n);}});return exports;}return load;}
const load=loader(),m=load('app/productie/b2b/components.ts'),p=load('app/productie/b2b/planning.ts'),api=load('app/sinterklaas/sinterklaasApi.ts');
const order=(values={})=>api.normalizeB2BOrder({id:'a',year:'2026',season:'sint',status:'akkoord',customerName:'GEA',deliveryWindowType:'date',deliveryDate:'2026-12-01',orderText:'PRODUCTEN EN PRIJS\n80 × Klein Sintpakket · Met amandel · letter G · chocolade melk · € 19,75 p.s. ex btw · € 1.580,00',...values});
const catalog=m.componentCatalog([]),settings=m.emptyComponentSettings(),build=(orders,config=settings)=>m.buildComponentDemand(orders,config,catalog,'2026');
const state=()=>({version:1,items:[{id:'filled',name:'Gevuld speculaas',unit:'kg',departmentId:'bak',kind:'component',stock:0,stockKnown:false,note:''}],tasks:[]});
const group=(r)=>r.groups.find(g=>g.component.id==='filled-speculaas');
const command=(g,s,values={})=>({operationId:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',componentId:g.component.id,keys:g.demands.map(d=>d.key),date:'2026-11-30',itemId:'filled',version:p.demandVersion(g,s,g.demands.map(d=>d.key)),...values});
test('80 packages expose 12 kg filled speculaas and retain 80 portions + pop variant + letter routing',()=>{
 const r=build([order()]),g=group(r);assert.equal(g.amount,12000);assert.equal(g.demands[0].portion,'Portie 150 g');assert.equal(g.demands[0].packages,80);assert.equal(g.demands[0].readyDate,'2026-11-30');assert.equal(r.groups.find(g=>g.component.id==='pop-almond').amount,80);assert.equal(r.groups.find(g=>g.component.id==='letter-small').component.method,'letters');assert.equal(r.issues.length,0);assert(!JSON.stringify(r).includes('19,75'));
});
test('bites and portions aggregate in kg but preserve individual cutting instructions',()=>{
 const r=build([order(),order({id:'b',customerName:'Bites',orderText:'PRODUCTEN EN PRIJS\n5 × Speculaas bites Snackbox · € 10,00 p.s. ex btw'})]),g=group(r);assert.equal(g.amount,14000);assert.equal(g.demands.length,2);assert(g.demands.some(d=>d.portion.includes('28 bites')));
});
test('DUO equal components count twice; weights retained; unknown 2/3-brok remains a control point',()=>{
 const g=group(build([order({orderText:'PRODUCTEN EN PRIJS\n5 × Strik DUO · Speculaasbites · ca. 200 g + Speculaasbites · ca. 200 g'})]));assert.equal(g.amount,2000);assert.equal(g.demands.length,2);
 assert.equal(build([order({orderText:'PRODUCTEN EN PRIJS\n3 × Strik DUO · Speculaasbrokstukken · ca. ⅔ brok + Speculaasbites · ca. 200 g'})]).issues.length,1);
});
test('almond variants stay separate and dietary changes never receive a standard recipe',()=>{
 const r=build([order(),order({id:'b',orderText:order().orderText.replace('Met amandel','Zonder amandel')}),order({id:'c',orderText:order().orderText.replace('Met amandel','glutenvrij')})]);assert(r.groups.some(g=>g.component.id==='pop-plain'));assert(r.groups.some(g=>g.component.id==='pop-almond'));assert.equal(r.issues.length,1);assert.equal(group(r).amount,24000);
});
test('legacy folder rows without a line total are read without leaking contact data or prices',()=>{
 const r=build([order({orderText:'BEDRIJF EN CONTACT\nE-mail: secret@example.com\n\nGEKOZEN SINTERKLAASPRODUCTEN\n6 × Stafwerk pakket · Standaard\n  € 16,95 p.s. excl. btw · € 101,70 totaal excl. btw\n\nPRIJSINDICATIE\n€ 101,70'})]);assert.equal(r.groups.length,3);assert.equal(r.groups[0].amount,6);assert(!JSON.stringify(r).includes('secret@'));assert(!JSON.stringify(r).includes('16,95'));
});
test('unknown custom package is visible; saved per-order composition handles GEA without changing others',()=>{
 const o=order({orderText:'PRODUCTEN EN PRIJS\n80 × Sint pakket op maat · Aangepast pakket'}),other=order({id:'other',orderText:o.orderText});const r=build([o,other]);assert.equal(r.issues.length,2);assert.equal(r.groups.length,0);
 const config={...settings,orders:{[r.rows.find(r=>r.orderId==='a').key]:{parts:[{componentId:'filled-speculaas',amount:150,portion:'Portie 150 g'}],complete:false,daysBefore:1}}};const next=build([o,other],config);assert.equal(group(next).amount,12000);assert.equal(next.issues.length,2);
});
test('shared standard is reusable across years, order override takes precedence, unknown item rejected',()=>{
 const r=build([order()]),t=r.rows[0].templateKey;const c={parts:[{componentId:'filled-speculaas',amount:200,portion:'200 g'}],complete:true,daysBefore:2};const cfg={...settings,templates:{[t]:c}};assert.equal(group(build([order()],cfg)).amount,16000);const next=m.buildComponentDemand([order({year:'2027',deliveryDate:'2027-12-01'})],cfg,catalog,'2027');assert.equal(group(next).amount,16000);
 assert.throws(()=>m.validateComposition({...c,parts:[{componentId:'missing',amount:2,portion:''}]},catalog));assert.throws(()=>m.validateComposition({...c,readyDate:'2026-02-30'},catalog));assert.throws(()=>m.validateComposition({...c,daysBefore:31},catalog));assert.throws(()=>m.validateComposition({...c,readyDate:'2026-12-01'},catalog,true));
});
test('unconfirmed/cancelled/delivered/other-year orders excluded; whole-order made is respected, letters-only made leaves baking open',()=>{
 const r=build([order({letterProductionDone:true}),order({id:'done',productionDone:true}),...['offerte','aanvraag','afgewezen'].map((status,i)=>order({id:`status${i}`,status})),order({id:'cancel',cancelled:true}),order({id:'delivered',delivered:true}),order({id:'old',year:'2025'})]);assert.equal(r.rows.length,2);const g=group(r),progress=p.componentProgress(g,state());assert.equal(progress[g.demands.find(d=>d.orderId==='a').key].remaining,12000);assert.equal(progress[g.demands.find(d=>d.orderId==='done').key].made,12000);
});
test('date range earliest deadline and missing date remain explicit',()=>{
 const r=build([order({deliveryWindowType:'week',deliveryWeek:'2026-W49'}),order({id:'b',deliveryDate:''})]);assert.equal(r.rows[0].date,'2026-11-30');assert.equal(group(r).demands[0].readyDate,'2026-11-29');assert.equal(group(r).demands[1].readyDate,'');
});
test('planning is in kg, linked to exact orders, no duplication on retry, output and reopening propagate',()=>{
 const g=group(build([order()])),s=state(),cmd=command(g,s),result=p.planComponents(s,[],g,cmd);assert.equal(result.task.quantity,12);assert.equal(result.task.b2bDemand.allocations[0].amount,12000);assert(result.task.note.includes('80 × Portie 150 g'));assert.equal(result.state.tasks.length,2);assert.equal(p.planComponents(result.state,[],g,cmd).state.tasks.length,2);
 let progress=p.componentProgress(g,result.state)[g.demands[0].key];assert.equal(progress.planned,12000);assert.equal(progress.remaining,0);
 result.task.status='done';result.task.completedQuantity=10;progress=p.componentProgress(g,result.state)[g.demands[0].key];assert.equal(progress.made,10000);assert.equal(progress.remaining,2000);
 result.task.status='planned';progress=p.componentProgress(g,result.state)[g.demands[0].key];assert.equal(progress.made,0);assert.equal(progress.planned,12000);
});
test('order increase adds only extra demand, cancellation cannot fund another customer; stale plan rejected',()=>{
 const g=group(build([order()])),s=state(),cmd=command(g,s),result=p.planComponents(s,[],g,cmd);
 const changed=group(build([order({orderText:order().orderText.replace('80 ×','100 ×')})]));const progress=p.componentProgress(changed,result.state)[changed.demands[0].key];assert.equal(progress.remaining,3000);assert(progress.warnings.some(w=>w.includes('gewijzigd')));
 assert.throws(()=>p.planComponents(result.state,[],changed,{...cmd,operationId:'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'}),/gewijzigd/);
 const other=group(build([order({id:'new'})]));assert.equal(p.componentProgress(other,result.state)[other.demands[0].key].remaining,12000);
});
test('cannot plan beyond deadline, without date, in wrong units, or external letter production',()=>{
 const g=group(build([order()])),s=state();assert.throws(()=>p.planComponents(s,[],g,command(g,s,{date:'2026-12-01'})),/uiterlijk/);
 const noDate=group(build([order({deliveryDate:''})]));assert.throws(()=>p.planComponents(s,[],noDate,command(noDate,s)),/datum/);
 s.items[0].unit='stuks';assert.throws(()=>p.planComponents(s,[],g,command(g,s)),/eenheid/);
 const letter=build([order()]).groups.find(g=>g.component.method==='letters');assert.throws(()=>p.planComponents(state(),[],letter,command(letter,state())),/letterplanning/);
});
test('removal releases demand, unlinked manual tasks do not count, and moved-late tasks warn',()=>{
 const g=group(build([order()])),s=state(),result=p.planComponents(s,[],g,command(g,s));result.task.date='2026-12-02';assert(p.componentProgress(g,result.state)[g.demands[0].key].warnings.some(w=>w.includes('ná')));
 const manual={...result.task,id:'manual',b2bDemand:undefined};assert.equal(p.componentProgress(g,{...result.state,tasks:[manual]})[g.demands[0].key].remaining,12000);
});
test('API rejects unauthenticated/unauthorized and foreign-origin writes before reading orders',async()=>{
 const route=loader({'@/app/lib/auth/session':{getCurrentProfile:async()=>null}})('app/api/productie/b2b-onderdelen/route.ts');assert.equal((await route.GET(new Request('https://app.test/api?year=2026'))).status,403);
 const profile={active:true,id:'admin',role:'admin',permissions:{}};
 const auth=loader({'@/app/lib/auth/session':{getCurrentProfile:async()=>profile}})('app/api/productie/b2b-onderdelen/route.ts');assert.equal((await auth.POST(new Request('https://app.test/api?year=2026',{method:'POST',headers:{origin:'https://evil.test'},body:'{}'}))).status,403);
});
test('a finished preparation step does not complete the bake; saved workspace is valid',()=>{
 const g=group(build([order()])),s=state(),result=p.planComponents(s,[],g,command(g,s));
 const workspace=load('app/productie/workspaceData.ts');assert(workspace.validWorkspace(result.state,[]));
 const prep=result.state.tasks.find(t=>t.id!==result.task.id);prep.status='done';prep.completedQuantity=12;
 assert.equal(p.componentProgress(g,result.state)[g.demands[0].key].made,0);
 result.task.status='done';result.task.completedQuantity=12;
 assert(workspace.validWorkspace(result.state,[]));assert.equal(p.componentProgress(g,result.state)[g.demands[0].key].made,12000);
 result.task.b2bDemand.allocations[0].amount=-1;assert(!workspace.validWorkspace(result.state,[]));
});
test('metadata survives a recipe-plan refresh and cannot be forged via generic workspace edits',()=>{
 const s=state();s.items[0].productionSteps=['Afwerken'];
 const g=group(build([order()])),result=p.planComponents(s,[],g,command(g,s));
 const recipe=load('app/productie/recipePlanning.ts');
 const next=recipe.refreshRecipePlan(result.state,[],result.task.id,{task:{...result.task,b2bDemand:undefined},amount:14,amountMode:'quantity'});
 assert.deepEqual(next.tasks.find(t=>t.id===result.task.id).b2bDemand,result.task.b2bDemand);
 const guard=load('app/productie/workCommands.ts');const forged=structuredClone(next);forged.tasks[0].b2bDemand.allocations[0].amount=1;
 assert.throws(()=>guard.assertWorkUnchanged(next,forged),/koppeling/);
});
test('catalog maps an existing filled-speculaas item once so edits keep the same aggregation',()=>{
 const c=m.componentCatalog(state().items);assert.equal(c.find(c=>c.id==='filled-speculaas').itemId,'filled');assert(!c.some(c=>c.id==='item:filled'));assert.equal(m.componentCatalog([{...state().items[0],departmentId:'dessert'}]).find(c=>c.id==='filled-speculaas').itemId,undefined);
 const legacy=order({orderText:'BEDRIJF EN CONTACT\nE-mail: secret@example.com\n\nGEKOZEN SINTERKLAASPRODUCTEN\n6 × Stafwerk pakket · Standaard\n  € 16,95 p.s. excl. btw\n\nPRIJSINDICATIE\n€ 101,70'});assert.equal(build([legacy]).groups.length,3);
});
test('API saves compositions with revision checks; planning commits the current document revisions',async()=>{
 const s=state(),r=build([order()]),g=group(r),ctx={settings,planner:{revision:7},recipes:{revision:8,data:{recipes:[],ingredients:[]}},state:s,catalog,demand:r};let saved=[];
 const route=loader({
  '@/app/lib/auth/session':{getCurrentProfile:async()=>({id:'admin',active:true,role:'admin',permissions:{}})},
  '@/app/productie/b2b/server':{loadComponentContext:async()=>ctx,componentResponse:()=>({}),COMPONENT_SETTINGS_KEY:'test'},
  '@/app/productie/operationalStore.server':{saveOperational:async(...args)=>{saved.push(args);}},
  '@/app/productie/documents.server':{saveRecipePlanDocument:async(...args)=>{saved.push(args);},ProductionStoreError:class extends Error{}},
 })('app/api/productie/b2b-onderdelen/route.ts');
 const post=body=>route.POST(new Request('https://app.test/api?year=2026',{method:'POST',headers:{origin:'https://app.test'},body:JSON.stringify(body)}));
 assert.equal((await post({kind:'composition',rowKey:r.rows[0].key,signature:r.rows[0].signature,revision:9,scope:'order',composition:r.rows[0].composition})).status,409);assert.equal(saved.length,0);
 assert.equal((await post({kind:'composition',rowKey:r.rows[0].key,signature:r.rows[0].signature,revision:0,scope:'order',composition:r.rows[0].composition})).status,200);assert.equal(saved[0][1],0);assert.equal(saved[0][2].revision,1);
 assert.equal((await post({kind:'plan',revision:0,command:command(g,s)})).status,200);assert.equal(saved[1][0],7);assert.equal(saved[1][1],8);assert.equal(saved[1][2].tasks.length,2);
});
