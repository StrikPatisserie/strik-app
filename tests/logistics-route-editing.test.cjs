const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
function load(file, imports = {}, expose = '') {
 const exports = {};
 const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext(code+'\n'+expose,{exports,require:name=>name==='next/dynamic'?{default:()=>()=>null}:imports[name]||{},Date,Map,Set,URL,Intl,structuredClone});
 return exports;
}
const {createRouteSaveQueue}=load('app/bakkerij/logistiek/routeSaveQueue.ts');
const shopRoutes=load('app/bakkerij/logistiek/shopRoutes.ts');
const dashboard=load('app/bakkerij/logistiek/BakkerijLogistiekDashboard.tsx',{'./shopRoutes':shopRoutes,'./receiptDelivery':load('app/bakkerij/logistiek/receiptDelivery.ts'),'./roadRouting':load('app/bakkerij/logistiek/roadRouting.ts'),'./routeHistory':load('app/bakkerij/logistiek/routeHistory.ts')},'exports.print=routePrintTimeParts;exports.add=addRouteRoundAfter;exports.remove=deleteRouteRoundFromRounds;exports.plan=buildRouteRounds;exports.move=moveRouteStopInRounds;exports.reconcile=reconcileRouteDraftRounds;exports.serialize=serializeRouteRounds;exports.group=groupShopStops;exports.packaging=shopEmballageStop;');
const plain=value=>JSON.parse(JSON.stringify(value));
const gate=load('app/bakkerij/logistiek/BakkerijLogistiekDashboard.tsx',{},'exports.future=futurePlanGateMessage;').future;
test('future delivery routes remain visible before daily receipts arrive, only for their own date',()=>{
 const date={today:'2026-12-10',tomorrow:'2026-12-11',selectedDate:'2026-12-15',hour:10,minute:0};
 const stop={id:'milien',sourceId:'manual:milien',label:'Praktijk',detail:'1 vlaai',badges:[]};
 const draft={date:date.selectedDate,routes:[{stops:[stop]}]};
 assert.equal(gate(date,false,draft),null);
 assert(gate(date,false,{...draft,date:'2026-12-14'}));
 assert(gate(date,false,{...draft,excludedSourceIds:[stop.sourceId]}));
 assert(gate(date,false,{...draft,routes:[{stops:[]}]}));
 assert(gate(date,false,{...draft,routes:[{stops:[{...stop,sourceId:'shop:lent'}]}]}));
 assert(gate(date,false,null));
 assert.equal(gate(date,true,null),null);
});
const profile={pressure:'normaal'};
const round=(id,stops)=>({id,title:'Ronde 1',vehicle:'Bus B',departure:'08:05',stops,badge:'',tone:'',load:'',reason:''});
const arend={id:'arend',sourceId:'receipt:arend',learningKind:'receipt',label:'Gasterij de Arend',detail:'Gendt',badges:[]};
const lent=dashboard.packaging('lent');
const automatic=[round('bus-B-1',[arend,lent])];
test('New Year shop loads survive new receipt counts, without freezing B2B quantities',()=>{
 const date='2026-12-31', load='Oliebollen · 24 kratten · 14 met · 7 zonder · 3 beignets';
 const shop={...shopRoutes.oliebollenShopStop('lent'),detail:'Lent · 3 afhaal'};
 const source=[round('bus-B-1',[shop,arend])];
 const draft={date,routes:[round('bus-B-1',[{...shop,detail:'Lent · 2 afhaal · '+load},{...arend,detail:'Gendt · '+load}])],excludedSourceIds:[]};
 for(let i=0;i<2;i++){
   draft.routes=dashboard.serialize(dashboard.reconcile(draft,source,profile));
   const [pickup,delivery]=draft.routes[0].stops;
   assert.equal(pickup.detail,'Lent · 3 afhaal · '+load);
   assert.equal(dashboard.print(pickup).load,load);
   assert.equal(delivery.detail,arend.detail);
 }
 assert.equal(dashboard.reconcile({...draft,date:'2027-01-02'},source,profile)[0].stops[0].detail,shop.detail);
});
test('Gasterij de Arend stays after Emballage Lent after saving and reloading',()=>{
 const moved=dashboard.move(automatic,{sourceRouteId:'bus-B-1',targetRouteId:'bus-B-1',stopId:'arend',targetStopId: lent.id,position:'after'},profile);
 const draft={date:'2026-11-04',routes:dashboard.serialize(moved),excludedSourceIds:[]};
 for(let i=0;i<3;i++){
   const restored=dashboard.reconcile(draft,automatic,profile);
   assert.deepEqual(plain(restored[0].stops.map(s=>s.sourceId)),['shop:lent:emballage','receipt:arend']);
   draft.routes=dashboard.serialize(restored);
 }
});
test('manual position within another round survives reconciliation',()=>{
 const routes=[...automatic,round('bus-B-2',[])];
 const moved=dashboard.move(routes,{sourceRouteId:'bus-B-1',targetRouteId:'bus-B-2',stopId:'arend',position:'end'},profile);
 const restored=dashboard.reconcile({routes:dashboard.serialize(moved),excludedSourceIds:[]},routes,profile);
 assert.equal(restored[1].stops[0].sourceId,'receipt:arend');
 assert.equal(restored.flatMap(r=>r.stops).filter(s=>s.sourceId==='receipt:arend').length,1);
});
test('packaging pickups can be removed without returning after refresh',()=>{
 const draft={routes:[round('bus-B-1',[arend])],excludedSourceIds:['shop:lent:emballage']};
 assert.equal(dashboard.reconcile(draft,automatic,profile).flatMap(r=>r.stops).some(s=>s.sourceId==='shop:lent:emballage'),false);
});
test('every shop has one combined delivery and one optional packaging stop, weekdays and Saturday',()=>{
 for(const date of ['2026-11-04','2026-11-07','2026-11-08']){
  const rounds=dashboard.plan({date,isFuture:false},[],profile,null),stops=rounds.flatMap(r=>r.stops);
  for(const key of Object.keys(shopRoutes.shopRouteMeta)){
   const deliveries=stops.filter(s=>s.sourceId===`shop:${key}`),packaging=stops.filter(s=>s.sourceId===`shop:${key}:emballage`);
   assert.equal(deliveries.length,1,`${date} delivery ${key}`);assert.equal(packaging.length,1,`${date} packaging ${key}`);
   assert(packaging[0].badges.includes('indien tijd'));
  }
  assert(!stops.some(s=>/\bvers\b|\bhoudbaar\b/.test(s.label)));
  assert(!stops.some(s=>s.sourceId.endsWith(':shelf')));
 }
});
test('31 December has a fourth independent vehicle and keeps moved stops and departures after saving',async()=>{
 const date='2026-12-31';
 const automatic=dashboard.plan({date,isFuture:true},[],profile,null);
 assert.deepEqual([...new Set(automatic.map(route=>route.vehicle))],['Bus A','Bus B','Bus C','Bus D']);
 assert.equal(automatic.find(route=>route.id==='bus-D-1').departure,'vertrek 05:30');
 for(const otherDay of ['2026-12-30','2027-01-01','2027-12-31']){
  assert(!dashboard.plan({date:otherDay,isFuture:true},[],profile,null).some(route=>route.vehicle==='Bus D'));
 }
 const old=plain(automatic.filter(route=>route.vehicle!=='Bus D'));
 old[0].departure='vertrek 05:00';
 const upgraded=dashboard.reconcile({date,routes:old,excludedSourceIds:[]},automatic,profile);
 assert.deepEqual(plain(upgraded.slice(0,old.length).map(route=>route.stops)),old.map(route=>route.stops));
 assert.equal(upgraded[0].departure,'vertrek 05:00');
 const source=upgraded.find(route=>route.stops.some(stop=>stop.sourceId==='shop:heyendaalseweg'));
 const stop=source.stops.find(stop=>stop.sourceId==='shop:heyendaalseweg');
 const moved=dashboard.move(upgraded,{sourceRouteId:source.id,targetRouteId:'bus-D-1',stopId:stop.id,position:'end'},profile);
 const response=await apiHarness().post({date,routes:dashboard.serialize(moved),excludedSourceIds:[],learn:false});
 assert.equal(response.status,200);
 const restored=dashboard.reconcile((await response.json()).routeDraft,automatic,profile);
 assert.equal(restored.find(route=>route.vehicle==='Bus D').stops[0].sourceId,'shop:heyendaalseweg');
 assert.equal(restored.flatMap(route=>route.stops).filter(stop=>stop.sourceId==='shop:heyendaalseweg').length,1);
 assert.equal(restored.find(route=>route.vehicle==='Bus D').departure,'vertrek 05:30');
 assert.equal(shopRoutes.withNewYearExtraVehicle(date,restored),restored);
 const extra=dashboard.add(restored,'bus-D-1',profile).find(route=>route.id.startsWith('bus-D-extra-'));
 assert.equal(extra.vehicle,'Bus D');
 assert.equal(extra.departure,'na vorige ronde');
});
test('only 28–31 December get an oliebollen visit per shop, on C from the 29th, separate from delivery and packaging',()=>{
 for(const date of ['2026-12-27','2026-12-28','2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-12-28']){
  const routes=dashboard.plan({date,isFuture:true},[],profile,null);
  const stops=routes.flatMap(route=>route.stops);
  const active=date>='2026-12-28' && date<='2026-12-31';
  assert.equal(stops.filter(shopRoutes.isOliebollenShopStop).length,active?4:0,date);
  if(!active)continue;
  for(const [bus,keys] of [['A',['heyendaalseweg','daalseweg']],['B',['ziekerstraat','lent']]]){
   const run=routes.find(route=>route.id===(date==='2026-12-28'?'bus-'+bus+'-2':'bus-C-1'));
   for(const key of keys){
    const source='shop:'+key;
    const stop=run.stops.find(s=>s.sourceId===source+':oliebollen');
    const meta=shopRoutes.shopRouteMeta[key];
    assert.equal(stop.label,'Oliebollen · '+meta.shortLabel);
    assert.equal(stop.detail,meta.address);
    assert.equal(stop.learningTarget,meta.address);
    assert.deepEqual(plain(stop.badges),['winkel','oliebollen']);
    assert.equal(stops.filter(s=>s.sourceId===source).length,1);
    assert.equal(stops.filter(s=>s.sourceId===source+':emballage').length,1);
   }
  }
  assert.deepEqual(plain(shopRoutes.withOliebollenShopStops(date,routes)),plain(routes));
 }
});
test('existing routes keep their early departure and depot return, moved, repeated and excluded shop stops survive reload',async()=>{
 const date='2026-12-28';
 const auto=dashboard.plan({date,isFuture:true},[],profile,null);
 const earlier=plain(auto);
 for(const route of earlier)route.stops=route.stops.filter(s=>!shopRoutes.isOliebollenShopStop(s));
 const first=earlier.find(r=>r.id==='bus-A-1');
 first.departure='vertrek 06:30';
 first.stops.unshift({...arend,id:'gennep',sourceId:'receipt:gennep'}, {...arend,id:'malden',sourceId:'manual:malden'});
 const schedule=shopRoutes.withOliebollenShopStops(date,earlier);
 assert.deepEqual(plain(schedule.find(r=>r.id==='bus-A-1')),first);
 const moved=dashboard.move(schedule,{sourceRouteId:'bus-B-2',targetRouteId:'bus-A-2',stopId:'shop-lent-oliebollen',position:'end'},profile);
 const repeated=shopRoutes.oliebollenShopStop('lent','extra');
 moved.find(r=>r.id==='bus-B-1').stops.push(repeated);
 const excludedSourceIds=['shop:daalseweg:oliebollen'];
 for(const r of moved) r.stops=r.stops.filter(s=>!excludedSourceIds.includes(s.sourceId));
 const response=await apiHarness().post({date,routes:dashboard.serialize(moved),excludedSourceIds,learn:false});
 assert.equal(response.status,200);
 const saved=(await response.json()).routeDraft;
 saved.routes=shopRoutes.withOliebollenShopStops(date,saved.routes,saved.excludedSourceIds);
 const restored=dashboard.reconcile(saved,auto,profile);
 assert.equal(restored.find(r=>r.id==='bus-A-1').departure,'vertrek 06:30');
 const visits=restored.flatMap(r=>r.stops.filter(shopRoutes.isOliebollenShopStop).map(s=>[r.id,s.sourceId]));
 assert.equal(visits.length,4);
 assert(visits.some(([id,key])=>id==='bus-A-2' && key==='shop:lent:oliebollen'));
 assert(visits.some(([id,key])=>id==='bus-B-1' && key===repeated.sourceId));
 assert(!visits.some(([,key])=>excludedSourceIds.includes(key)));
});
test('the driver sees shop names and addresses from a previously saved final plan without a resave or product quantities',async()=>{
 const date='2026-12-28';
 const original={id:date,date,isFinal:true,updatedAt:'2026-12-27T18:00:00Z',routes:[
  {...round('bus-A-2',[]),vehicle:'Bus A',title:'Ronde 2',departure:'na ronde 1'},
  {...round('bus-B-2',[]),title:'Ronde 2',departure:'na ronde 1'},
  {...round('bus-B-3-extra-20',[shopRoutes.oliebollenShopStop('lent','again')]),title:'Ronde 3'}
 ]};
 const db={from(){return this},select(){return this},eq(){return this},maybeSingle(){return {data:{value:{drafts:[original]}}}}};
 const road=load('app/bakkerij/logistiek/roadRouting.ts');
 const storage=load('app/lib/bakeryLogisticsStorage.ts',{
  './supabase/admin':{createAdminClient:()=>db},
  '@/app/bakkerij/logistiek/roadRouting':road,
  '@/app/bakkerij/logistiek/shopRoutes':shopRoutes,
 });
 const {fromRound}=load('app/bezorgers/planning.ts',{
  '../bakkerij/logistiek/roadRouting':road,
  './ritmodel.mjs':await import('../app/bezorgers/ritmodel.mjs'),
 });
 const draft=await storage.getLogisticsRouteDraftForDate(date,true);
 const visits=draft.routes.flatMap(r=>fromRound(date,r).state.stops);
 assert.deepEqual(plain(visits.map(s=>s.place)),['hey','daal','ziek','lent','lent']);
 for(const stop of visits){
  assert.match(stop.custom.name,/^Oliebollen · [A-Za-z]+$/);
  assert(stop.custom.address);
  assert.equal(stop.custom.note,'');
 }
 assert.equal(original.routes[0].stops.length,0);
 assert.equal(draft.isFinal,true);
});
test('legacy fresh and shelf drafts become combined shop plus packaging without duplicating customers',()=>{
 const routes=dashboard.plan({date:'2026-11-04'},[],profile,null);
 const draft=plain(routes);
 draft[0].stops.push({id:'old-shelf',sourceId:'shop:heyendaalseweg:shelf',label:'Winkel Heyendaalseweg houdbaar',detail:'',badges:[]});
 const restored=dashboard.reconcile({routes:draft,excludedSourceIds:[]},routes,profile);
 assert(!restored.flatMap(r=>r.stops).some(s=>/houdbaar/.test(s.label)));
 assert.equal(restored.flatMap(r=>r.stops).filter(s=>s.sourceId==='shop:heyendaalseweg').length,1);
});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return{promise,resolve,reject};};
test('rapid saves serialize, coalesce pending concepts and ignore stale responses',async()=>{
 const q=createRouteSaveQueue(),gate=deferred(),writes=[];let active=0,maximum=0;
 const write=async(value,wait)=>{active++;maximum=Math.max(active,maximum);if(wait)await wait;writes.push(value);active--;return value;};
 const first=q.enqueue(()=>write('old',gate.promise));await Promise.resolve();
 const middle=q.enqueue(()=>write('middle'));const latest=q.enqueue(()=>write('latest'));
 assert.equal(first.isLatest(),false);gate.resolve();
 assert.equal(await first.promise,'old');assert.equal(await middle.promise,undefined);assert.equal(await latest.promise,'latest');
 assert.deepEqual(writes,['old','latest']);assert.equal(maximum,1);assert.equal(latest.isLatest(),true);
});
test('a failed write does not block the latest route; final saves are not coalesced',async()=>{
 const q=createRouteSaveQueue(),gate=deferred(),writes=[];
 const first=q.enqueue(async()=>{await gate.promise;throw Error('offline');});await Promise.resolve();
 const handled=first.promise.catch(e=>e.message);
 const final=q.enqueue(async()=>{writes.push('final');return true;},false);
 const latest=q.enqueue(async()=>{writes.push('newer concept');return true;});gate.resolve();
 assert.equal(await handled,'offline');assert.equal(await final.promise,true);assert.equal(await latest.promise,true);
 assert.deepEqual(writes,['final','newer concept']);
});
test('reset invalidates queued concepts and waits for in-flight writes before deleting',async()=>{
 const q=createRouteSaveQueue(),gate=deferred(),writes=[];
 const first=q.enqueue(async()=>{await gate.promise;writes.push('old');});await Promise.resolve();
 const pending=q.enqueue(async()=>writes.push('pending'));q.invalidate();gate.resolve();await q.settled();writes.push('reset');
 await first.promise;await pending.promise;assert.deepEqual(writes,['old','reset']);assert.equal(first.isLatest(),false);
});

// Execute the actual client save function with a controlled network and setters.
function saveHarness(pendingOliebollen=false) {
 const file='app/bakkerij/logistiek/BakkerijLogistiekDashboard.tsx',source=fs.readFileSync(file,'utf8');
 const ast=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);let node;
 function visit(n){if(ts.isFunctionDeclaration(n)&&n.name?.text==='saveRouteDraft')node=n;ts.forEachChild(n,visit);}visit(ast);
 const code=ts.transpileModule(source.slice(node.pos,node.end),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
 const calls=[],changes=[],requests=[],dateRef={current:{selectedDate:'2026-11-04'}},pending={current:''};
 const context={batchLoadState:'ready',activeBusinessData:{available:true},loadProfile:{deliveryReceipts:1,deliveryStops:1,largeReceipts:0,pastryUnits:0,criticalReceipts:0},selectedPlan:{date:'2026-11-04'},dateStateRef:dateRef,pendingRouteDateRef:pending,routeSaveQueueRef:{current:createRouteSaveQueue()},excludedRouteStopSourceIds:[],automaticRouteRounds:automatic,
 pendingOliebollen,serializeRouteRounds:dashboard.serialize,routeRoundsForPersistence:routes=>routes,getUploadTime:()=> '09:00',
 fetch:async(url,options)=>{const gate=deferred();requests.push({url,payload:JSON.parse(options.body),gate});return gate.promise;},
 setRouteSaveState:value=>calls.push(['state',value]),setRouteSaveMessage:value=>calls.push(['message',value]),setRouteDraft:value=>changes.push(value),setRouteLearning:value=>calls.push(['learning',value]),setRouteHasUnsavedChanges:value=>calls.push(['dirty',value]),};
 vm.runInNewContext(code+'\nthis.save=saveRouteDraft;',context);
 const respond=(index,ok=true)=>{const request=requests[index];request.gate.resolve({ok,json:async()=>({ok,routeDraft:{date:request.payload.date,routes:request.payload.routes,excludedSourceIds:request.payload.excludedSourceIds},message:'Netwerkfout'})});};
 return{save:context.save,requests,calls,changes,dateRef,pending,respond};
}
test('no incomplete route is saved while the oliebollen stops are loading',async()=>{
 const h=saveHarness(true);
 assert.equal(await h.save(automatic,false),false);
 assert.equal(h.requests.length,0);
 assert(h.calls.some(([type,message])=>type==='message' && message.includes('oliebollenleveringen')));
});
test('client ignores an old response while the newest manual move is still saving',async()=>{
 const h=saveHarness();const first=h.save(automatic,false);await Promise.resolve();
 const latestRoutes=[round('bus-B-1',[lent,arend])];const last=h.save(latestRoutes,false);
 h.respond(0);await first;assert.equal(h.changes.length,0);assert.equal(h.pending.current,'2026-11-04');
 await Promise.resolve();h.respond(1);assert.equal(await last,true);
 assert.deepEqual(plain(h.changes[0].routes[0].stops.map(s=>s.sourceId)),['shop:lent:emballage','receipt:arend']);
 assert.equal(h.pending.current,'');assert(!h.calls.some(([type])=>type==='learning'),'Concept saves do not replace route learning');
});
test('a failed save retains local edits and does not load the previous stored route',async()=>{
 const h=saveHarness();const save=h.save(automatic,false);await Promise.resolve();h.respond(0,false);
 assert.equal(await save,false);assert.equal(h.changes.length,0);assert(h.calls.some(([type,value])=>type==='dirty'&&value===true));
 assert.equal(h.pending.current,'2026-11-04');
});
test('a response for yesterday cannot overwrite the currently selected day',async()=>{
 const h=saveHarness();const save=h.save(automatic,false);await Promise.resolve();h.dateRef.current.selectedDate='2026-11-05';h.respond(0);
 assert.equal(await save,false);assert.equal(h.changes.length,0);assert.equal(h.pending.current,'');
});
function apiHarness(allowed=true) {
 const writes=[],observations=[];let learningReads=0;
 const api=load('app/api/bakkerij-logistiek/route-draft/route.ts',{
 '@/app/bakkerij/logistiek/routeHistory':load('app/bakkerij/logistiek/routeHistory.ts'),
 '@/app/bakkerij/logistiek/roadRouting':load('app/bakkerij/logistiek/roadRouting.ts'),
 'next/server':{NextResponse:{json:(data,init)=>Response.json(data,init)}},
 '@/app/lib/bakeryLogisticsAuth':{canAccessLogisticsRequest:async()=>allowed},
 '@/app/lib/bakeryLogisticsStorage':{
  upsertLogisticsRouteDraft:async draft=>writes.push(plain(draft)),
  upsertLogisticsRouteLearningObservation:async value=>observations.push(value),
  getLogisticsRouteLearning:async()=>{learningReads++;return{stops:[],pairs:[]};},
 },
 });
 return{writes,observations,learningReads:()=>learningReads,post:body=>api.POST(new Request('http://local/api/bakkerij-logistiek/route-draft',{method:'POST',body:JSON.stringify(body)}))};
}
test('route API preserves the manual order and excluded packaging without loading learning for each drag',async()=>{
 const h=apiHarness(),body={date:'2026-11-04',routes:[round('bus-B-1',[lent,arend])],excludedSourceIds:['shop:daalseweg:emballage'],learn:false};
 const response=await h.post(body);assert.equal(response.status,200);const data=await response.json();
 assert.deepEqual(data.routeDraft.routes[0].stops.map(s=>s.sourceId),['shop:lent:emballage','receipt:arend']);
 assert.deepEqual(data.routeDraft.excludedSourceIds,['shop:daalseweg:emballage']);assert.equal(h.learningReads(),0);assert.equal(h.writes.length,1);
 assert.equal(data.routeDraft.isFinal,false);
});
test('only an explicit final save updates route learning; unauthorized writes are blocked',async()=>{
 const h=apiHarness(),body={date:'2026-11-04',routes:automatic,baselineRoutes:automatic,learn:true};
 assert.equal((await h.post(body)).status,200);assert.equal(h.learningReads(),1);assert.equal(h.observations.length,1);assert.equal(h.writes[0].isFinal,true);
 const denied=apiHarness(false);assert.equal((await denied.post(body)).status,403);assert.equal(denied.writes.length,0);
});
test('verified road times survive route API save, reconciliation and a manual reorder',async()=>{
 const road=load('app/bakkerij/logistiek/roadRouting.ts');
 const location={id:'pdok-a',label:'Teststraat 1, Nijmegen',lat:51.8,lon:5.8};
 const manual={id:'manual-a',sourceId:'manual:manual-a',label:'Teststop',detail:location.label,badges:['handmatig'],location,serviceMinutes:8};
 const matrix={provider:'OSRM',calculatedAt:new Date().toISOString(),locations:{__depot:location,'manual-a':location},seconds:{[road.roadPair('__depot','manual-a')]:120,[road.roadPair('manual-a','__depot')]:180}};
 const route={...round('bus-B-1',[manual]),road:matrix};const h=apiHarness();
 const response=await h.post({date:'2026-11-05',routes:dashboard.serialize([route]),excludedSourceIds:[],learn:false});
 assert.equal(response.status,200);const saved=(await response.json()).routeDraft;
 const restored=dashboard.reconcile(saved,[round('bus-B-1',[])],profile);
 assert.equal(restored[0].stops[0].location.id,'pdok-a');assert.equal(restored[0].stops[0].serviceMinutes,8);
 assert.equal(road.roadLegMinutes(restored[0].road,'__depot','manual-a',undefined,restored[0].stops[0].location),2);
});

function resetHarness(confirmed) {
  const file = 'app/bakkerij/logistiek/BakkerijLogistiekDashboard.tsx';
  const source = fs.readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let node;
  function visit(value) {
    if (ts.isFunctionDeclaration(value) && value.name?.text === 'resetRouteDraft') node = value;
    ts.forEachChild(value, visit);
  }
  visit(ast);
  const code = ts.transpileModule(source.slice(node.pos, node.end), { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const events = [];
  const context = {
    window: { confirm: message => { events.push(['confirm', message]); return confirmed; } },
    routeSaveQueueRef: { current: { invalidate: () => events.push(['invalidate']), settled: async () => events.push(['settled']) } },
    pendingRouteDateRef: { current: '2026-11-12' },
    routeRounds: automatic,
    routeStopSourceKey: stop => stop.sourceId,
    selectedPlan: { date: '2026-11-12' },
    fetch: async (url, options) => {
      events.push(['request', url, JSON.parse(options.body)]);
      return { ok: true, json: async () => ({ ok: true, routeLearning: null }) };
    },
  };
  for (const name of ['setManualRouteRounds', 'setExcludedRouteStopSourceIds', 'setDeletedRouteStopSnapshot', 'setRoutesEdited', 'setRouteHasUnsavedChanges', 'setRouteDraft', 'setRouteSaveState', 'setRouteSaveMessage', 'setRouteLearning']) {
    context[name] = value => events.push([name, value]);
  }
  vm.runInNewContext(code + '\nthis.reset = resetRouteDraft;', context);
  return { reset: context.reset, events, pending: context.pendingRouteDateRef };
}

test('cancelling route recalculation leaves the route, pending saves and stored draft untouched', async () => {
  const harness = resetHarness(false);
  await harness.reset();
  assert.equal(harness.events.length, 1);
  assert.equal(harness.events[0][0], 'confirm');
  assert.match(harness.events[0][1], /Weet je zeker/);
  assert.equal(harness.pending.current, '2026-11-12');
});

test('confirming route recalculation performs exactly one reset after waiting for pending writes', async () => {
  const harness = resetHarness(true);
  await harness.reset();
  assert.deepEqual(harness.events.slice(0, 3).map(event => event[0]), ['confirm', 'invalidate', 'settled']);
  const requests = harness.events.filter(event => event[0] === 'request');
  assert.equal(requests.length, 1);
  assert.equal(requests[0][1], '/api/bakkerij-logistiek/route-draft');
  assert.deepEqual(plain(requests[0][2]), { date: '2026-11-12', reset: true });
  assert.ok(harness.events.some(event => event[0] === 'setRouteSaveMessage' && event[1].includes('automatische route actief')));
});


test('route action buttons are icon-only, retain accessible labels, and show success only after a confirmed save', () => {
 const {renderToStaticMarkup}=require('react-dom/server');
 const controls=load('app/bakkerij/logistiek/BakkerijLogistiekDashboard.tsx',{
  './roadRouting':load('app/bakkerij/logistiek/roadRouting.ts'),
  'react/jsx-runtime':require('react/jsx-runtime'),
  './Dagstart.module.css':{default:{routeAction:'routeAction'}},
 },'exports.saveButton=RouteConfirmButton;exports.resetButton=RouteRecalculateButton;');
 const render=state=>renderToStaticMarkup(controls.saveButton({state,disabled:state==='saving',onClick(){}}));
 assert.match(render('idle'),/aria-label="Route opslaan"/);
 assert.doesNotMatch(render('idle'),/data-saved/);
 assert.match(render('saving'),/aria-busy="true"/);
 assert.doesNotMatch(render('error'),/data-saved/);
 assert.match(render('saved'),/aria-label="Route opgeslagen"/);
 assert.match(render('saved'),/data-saved="true"/);
 assert.match(render('saved'),/role="status"/);
 const reset=renderToStaticMarkup(controls.resetButton({disabled:false,onClick(){}}));
 assert.match(reset,/aria-label="Herbereken automatisch"/);
 assert.doesNotMatch(reset,/>Herbereken</);
 assert.doesNotMatch(render('idle'),/>Route opslaan</);
});

test('final saves retain validated order-volume context for future comparable mornings',async()=>{
 const h=apiHarness();const volume={deliveryReceipts:8,deliveryStops:7,largeReceipts:2,pastryUnits:240,criticalReceipts:3};
 await h.post({date:'2026-11-26',routes:automatic,learn:true,load:volume});
 assert.deepEqual(plain(h.observations[0].load),volume);
 await h.post({date:'2026-11-26',routes:automatic,learn:true,load:{...volume,largeReceipts:-1}});
 assert.equal(h.observations[1].load,undefined);
});

test('the plus inserts an empty round directly after the chosen round of the same vehicle', () => {
 const first = round('bus-B-1', [arend]);
 const second = {...round('bus-B-2', [lent]), title:'Ronde 2'};
 const c = {...round('bus-C-special', [{...arend, id:'praktijk', sourceId:'receipt:praktijk'}]), vehicle:'Bus C', title:'Vlaaienroute'};
 const original = [first, c, second];
 const added = dashboard.add(original, first.id, profile);
 const middle = added[1];
 assert.deepEqual(plain(added.map(r => r.title)), ['Ronde 1','Tussenronde 1','Vlaaienroute','Ronde 2']);
 assert.deepEqual(plain(middle.stops), []);
 assert.equal(middle.vehicle, 'Bus B');
 assert.equal(added[0], first);
 assert.equal(added[3], second);
 const repeated = dashboard.add(added, first.id, profile);
 assert.deepEqual(plain(repeated.filter(r => r.vehicle === 'Bus B').map(r => r.title)), ['Ronde 1','Tussenronde 1','Tussenronde 2','Ronde 2']);
 assert.equal(repeated[2].id, middle.id);
 const restored = dashboard.reconcile({routes:dashboard.serialize(repeated)}, original, profile);
 assert.deepEqual(plain(restored.map(r=>r.id)), plain(repeated.map(r=>r.id)));
 const removed = dashboard.remove(restored, repeated[1].id, profile);
 assert.deepEqual(plain(removed.map(r=>r.title)), plain(added.map(r=>r.title)));
 assert.equal(dashboard.add(added, second.id, profile).at(-1).title, 'Ronde 3');
 const extraBus = dashboard.add(original, c.id, profile);
 assert.equal(extraBus[2].vehicle, 'Bus C');
 assert.equal(extraBus[2].title, 'Ronde 2');
 assert.equal(dashboard.remove(extraBus, extraBus[2].id, profile).length, original.length);
});
test('only the withdrawn provisional AH Gennep bon is omitted, without hiding the same number on another day or in the final import',()=>{
 const {summary}=load('app/bakkerij/logistiek/BakkerijLogistiekDashboard.tsx',{'./receiptDelivery':load('app/bakkerij/logistiek/receiptDelivery.ts')},'exports.summary=buildReceiptSummaries');
 const raw={id:'105',receiptNumber:'105',customer:'Albert Heijn Gennep',tags:['bezorgen'],fulfillment:'bezorgen',originalNotes:'Oliebollen gevuld per stuk',lines:[]};
 const batch={date:'2026-12-29',status:'prognose',receipts:[raw,{...raw,customer:'AH Malden'}]};
 assert.deepEqual(plain(summary({},batch).map(r=>r.customer)),['AH Malden']);
 assert.equal(summary({},{...batch,status:'definitief'}).length,2);
 assert.equal(summary({},{...batch,date:'2026-12-30'}).length,2);
});
test('old A/B and Gennep-only drafts move just the first oliebollen deliveries to C, once',()=>{
 const date='2026-12-29';
 const bon=(branch,id,round)=>({id,customer:'AH '+branch,fulfillment:'bezorgen',tags:[],lines:[],
  oliebollenRound:round,oliebollenLoad:'Oliebollen · ronde '+round+' · 1 krat'});
 const bus=shopRoutes.oliebollenRouteC(date,[bon('Malden','extra',2),bon('Gennep','gen',1),bon('Malden','mal',1)],true);
 assert.equal(bus.stops[1].sourceId,'receipt:mal');
 const [gen,mal,hey,daal,ziek,firstLent]=bus.stops;
 const pastry={...arend,sourceId:'receipt:102',label:'Albert Heijn Malden'};
 const pastryG={...arend,id:'105',sourceId:'receipt:105',label:'Albert Heijn Gennep'};
 const repeat=shopRoutes.oliebollenShopStop('lent','again');
 const extra={...arend,id:'extra',label:'AH Malden',sourceId:'receipt:extra'};
 const before={...mal,sourceId:'receipt:olie-2026-12-29-ah%20malden-1',id:'A-map-old'};
 const legacy=[round('bus-A-2',[before,hey,daal,pastry,repeat]),round('bus-B-2',[pastryG,lent,ziek,firstLent,extra])];
 for(const old of [
   [...legacy,round('bus-A-1',[{...gen,id:'B-map-old'}])],
   [...legacy,{...bus,stops:[{...gen,sourceId:'gennep:'+date}]}]
 ]){
  const updated=shopRoutes.withOliebollenRouteC(old,bus);
  assert.deepEqual(plain(updated.find(r=>r.id===bus.id).stops),plain(bus.stops));
  assert.deepEqual(plain(updated.filter(r=>r.id!==bus.id).flatMap(r=>r.stops)),plain([pastry,repeat,pastryG,lent,extra]));
  const again=shopRoutes.withOliebollenRouteC(updated,bus);
  assert.deepEqual(plain(again),plain(updated));
  const draft={date,routes:old,excludedSourceIds:[]};
  const reconciled=dashboard.reconcile(draft,[round('bus-A-2',[pastry]),round('bus-B-2',[pastryG,lent,extra]),bus],profile);
  assert.deepEqual(plain(reconciled.find(r=>r.id===bus.id).stops),plain(bus.stops));
  assert.equal(reconciled.flatMap(r=>r.stops).length,11);
 }
 const moved=[round('bus-A-1',[firstLent]),{...bus,stops:[gen,mal,daal,hey]}];
 const retained=shopRoutes.withOliebollenRouteC(moved,bus,[ziek.sourceId]);
 assert.deepEqual(plain(retained.map(r=>r.stops)),plain(moved.map(r=>r.stops)));
 const excluded=dashboard.reconcile({date,routes:legacy,excludedSourceIds:['gennep:'+date]},[bus],profile);
 assert.deepEqual(plain(excluded.find(r=>r.id===bus.id).stops),plain(bus.stops.slice(1)));
});
test('Bus C visits both AH stores then the four shops, with app forecasts or final receipts in the saved driver route',async()=>{
 const model=load('app/oliebollenshop/model.ts',{'../lettershop/shops':{LETTERSHOP_SHOPS:[]}});
 const business=load('app/oliebollenshop/business/rounds.ts',{'../model':model});
 const bonRules=load('app/oliebollenshop/business/bon.ts',{'./rounds':business});
 const dispatch=load('app/oliebollenshop/business/dispatch.ts',{'../model':model,'./rounds':business,'./bon':bonRules});
 const {fromRound,currentPlan}=load('app/bezorgers/planning.ts',{'../bakkerij/logistiek/roadRouting':load('app/bakkerij/logistiek/roadRouting.ts'),'./ritmodel.mjs':await import('../app/bezorgers/ritmodel.mjs')});
 let batch=null, book=business.emptyBook();
 const {driverRoutes}=load('app/bezorgers/gennep.server.ts',{
  '../bakkerij/logistiek/shopRoutes':shopRoutes, '../oliebollenshop/business/dispatch':dispatch,
  '../oliebollenshop/business/rounds':business, '../productie/operationalStore.server':{readOperational:async()=>book},
  '../lib/bakeryLogisticsStorage':{getLogisticsBatchForDate:async()=>batch,getLogisticsReceiptOverridesForDate:async()=>[]}
 });
 for (const date of ['2026-12-28','2027-01-01','2027-12-29']) {
  assert.equal(shopRoutes.oliebollenRouteC(date,[],true),null);
  assert.equal((await driverRoutes(date,null)).length,0);
 }
 for (const date of ['2026-12-29','2026-12-30','2026-12-31']) {
  const maldenRound={company:'AH Malden', date,deliveryAddress:'Winkelcentrum 19, 6581 BV Malden',round:1,
   forecast:{naturel:300,rozijnen:540,appelbeignet:270},forecastSupplies:{bags:2,sticks:2,sugar:0}};
  const malden=dispatch.dispatchRows([maldenRound],date);
  book={...business.emptyBook(),rounds:[maldenRound]};
  const raw={id:'105',receiptNumber:'105',address:'Wilheminaplein 4, 6591 GX, GENNEP',customer:'Albert Heijn Gennep',
   time:'Geen tijd',tags:['bezorgen'],fulfillment:'bezorgen',customerNote:'Oliebollen gevuld per stuk € 1.500\t540 90400.988',note:'',internalNote:'',route:'Check',lines:[]};
  batch=date.endsWith('29')?{date,status:'prognose',receipts:[raw]}:null;
  const plan=()=>dashboard.plan({date,isFuture:true,status:batch?.status},dispatch.mergeDispatch(batch?.receipts||[],malden,batch?.status==='definitief'),profile,null);
  function checkC(routes,final) {
   const c=routes.find(r=>r.id==='bus-C-1');
   assert.equal(c.vehicle,'Bus C');
   assert.match(c.departure,/08:00/);
   assert.deepEqual(plain(c.stops.map(s=>s.label)),['AH Gennep','AH Malden','Oliebollen · Heyendaal','Oliebollen · Daalseweg','Oliebollen · Ziekerstraat','Oliebollen · Lent']);
   assert.equal(routes.flatMap(r=>r.stops).filter(shopRoutes.isOliebollenShopStop).length,4);
   assert.equal(routes.flatMap(r=>r.stops).filter(s=>/Gennep/i.test(s.label)).length,1);
   const stop=c.stops[0],driver=fromRound(date,c);
   assert.equal(new Date(driver.plannedStart).toISOString(),date+'T07:00:00.000Z');
   assert.match(driver.initial[0].custom.address,/Wilhelminaplein 4/);
   assert.match(driver.initial[1].custom.address,/Winkelcentrum 19/);
   assert.match(driver.initial[1].custom.note,/2 dozen poedersuikerzakjes/);
   assert.equal(driver.initial.length,6);
   if(final) {
    assert.match(dashboard.print(stop).load,/420 naturel.*600 met rozijnen.*450 appelbeignets.*1 doos poedersuikerzakjes/);
    assert.match(driver.initial[0].custom.note,/600 met rozijnen/);
    assert.doesNotMatch(stop.detail,/540|volgen/);
   } else {
    assert.match(stop.detail,/Aantallen volgen/);
    assert.doesNotMatch(JSON.stringify(stop),/540|420|450|kratten/);
   }
   return driver;
  }
  function checkMalden(routes) {
   const stops=routes.flatMap(r=>r.stops).filter(s=>s.label==='AH Malden');
   assert.equal(stops.length,1);
   assert.match(dashboard.print(stops[0]).load,/17 kratten.*300 naturel.*540 met rozijnen.*270 appelbeignets.*2 dozen oliebolzakken.*2 dozen poedersuikerzakjes/);
  }
  checkC(await driverRoutes(date,null),false);
  const proposed=plan();
  checkMalden(proposed);
  const assigned=checkC(proposed,false);
  assigned.state.driver='C';
  const api=apiHarness();
  const result=await api.post({date,routes:dashboard.serialize(proposed),excludedSourceIds:[],learn:false});
  assert.equal(result.status,200);
  const draft=api.writes[0];
  checkC(await driverRoutes(date,draft),false);
  book=business.changeBook(business.emptyBook(),2026,{kind:'forecast',rows:[{company:'Ah Gennep',date,round:1,
    amounts:{naturel:401,rozijnen:590,appelbeignet:421},supplies:{sticks:1,sugar:0,bags:0}}]},'Test',date);
  const rows=dispatch.dispatchRows(book.rounds,date);
  book.rounds.push(maldenRound);
  const fromApp=dashboard.plan({date,isFuture:true,status:'prognose'},dispatch.mergeDispatch([],malden.concat(rows),false),profile,null);
  checkC(dashboard.reconcile(draft,fromApp,profile),true);
  checkC(await driverRoutes(date,draft),true);
  assert.match(fromApp.find(r=>r.vehicle==='Bus C').stops[0].detail,/PROGNOSE/);
  book={...business.emptyBook(),rounds:[maldenRound]};
  batch={date,status:'definitief',receipts:[{...raw,id:'200',receiptNumber:'200',lines:[
   {quantity:'600',description:'Oliebollen gevuld'},{quantity:'420',description:'Oliebollen naturel'},
   {quantity:'450',description:'Appelbeignets'},{quantity:'1',description:'Poedersuikerzakjes'}]}]};
  for (const routes of [plan(),dashboard.reconcile(draft,plan(),profile),await driverRoutes(date,draft)]) {
   checkMalden(routes);
   const actual=currentPlan(checkC(routes,true),assigned);
   assert.equal(actual.state.driver,'C');
   assert.match(actual.state.stops[0].custom.note,/600 met rozijnen/);
  }
 }
});
test('Gennep goes first without Bake-it, exactly once with the same bon, and survives a saved draft',()=>{
 const model=load('app/oliebollenshop/model.ts',{'../lettershop/shops':{LETTERSHOP_SHOPS:[]}});
 const business=load('app/oliebollenshop/business/rounds.ts',{'../model':model});
 const bonRules=load('app/oliebollenshop/business/bon.ts',{'./rounds':business});
 const {dispatchRows,mergeDispatch,packing}=load('app/oliebollenshop/business/dispatch.ts',{'../model':model,'./rounds':business,'./bon':bonRules});
 const date='2026-12-28', plan={date,isFuture:true};
 const company='Ah Gennep',amounts={naturel:400,rozijnen:500,appelbeignet:400};
 const input={date,company,before:'09:00',round:1,amounts,supplies:{bags:0,sugar:0,sticks:1}};
 const book=business.changeBook(business.emptyBook(),2026,{kind:'confirmed',rows:[input]},'Test',date);
 const rows=dispatchRows(book.rounds,date);
 assert.equal(rows.length,1);
 assert.equal(dispatchRows(book.rounds,'2026-12-29').length,0);
 assert.equal(dispatchRows([{...book.rounds[0],receipt:{amounts}}],date).length,0);
 assert.deepEqual(plain(packing('appelbeignet',400)),{full:4,rest:40,crates:5});
 const bon=mergeDispatch([],rows)[0];
 const imported={...bon,lines:bon.lines.slice(0,3),id:'bakeit',time:'',customer:'Albert Heijn Gennep',tags:['bezorgen'],oliebollenLoad:undefined};
 assert.equal(mergeDispatch([imported],[...rows,...rows]).length,2);
 const draft={date,routes:dashboard.serialize(dashboard.plan(plan,[],profile,null)),excludedSourceIds:[]};
 for(const existing of [[],[imported]]){
  const merged=mergeDispatch(existing,rows);
  assert.equal(merged.length,1);
  const routes=dashboard.plan(plan,merged,profile,null);
  for(const candidate of [routes,dashboard.reconcile(draft,routes,profile)]){
   assert.equal(candidate.flatMap(r=>r.stops).filter(s=>s.badges.includes('oliebollen') && s.learningKind==='receipt').length,1);
   assert.equal(candidate.flatMap(r=>r.stops).filter(shopRoutes.isOliebollenShopStop).length,4);
   const route=candidate.find(r=>r.id==='bus-A-1');
   assert.match(route.departure,/07:30/);
   const stop=route.stops[0],print=dashboard.print(stop);
   assert.match(print.time,/vóór 09:00/);
   assert.match(print.detail,/Wilhelminaplein 4/);
   assert.match(print.load,/21 kratten.*420 naturel.*540 met rozijnen.*450 appelbeignets.*1 doos poedersuikerzakjes/);
   assert.equal(stop.detail.match(/1 doos poedersuikerzakjes/g)?.length,1);
  }
 }
});
