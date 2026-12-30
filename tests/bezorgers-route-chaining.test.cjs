const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');

const day='2026-12-31',now=Date.parse(day+'T08:00:00Z');
const drivers=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222'];
function run(bus,driver,state={}) {
 const stops=[{id:'winkel',place:'hey'}];
 return {id:day+'-'+bus,day,bus,title:bus,rev:0,plannedStart:now,initial:stops,
  state:{driver,start:0,stops,...state},events:[],afterPrevious:true,undo:null};
}
function load(file,imports,globals={}) {
 const exports={};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{exports,require:name=>imports[name]||{},Date,Map,Set,URL,Intl,structuredClone,...globals});
 return exports;
}
async function apiFor(runs,actor) {
 const model=await import('../app/bezorgers/ritmodel.mjs');
 const rounds=load('app/bezorgers/rondes.ts',{'./ritmodel.mjs':model});
 const db={from:()=>({select:()=>({
  eq:async()=>({data:runs.map(rit=>({rit})),error:null}),
  lt:()=>({order:()=>({limit:async()=>({data:[],error:null})})}),
 })})};
 class Clock extends Date {static now(){return now;}}
 const api=load('app/api/bezorgritten/route.ts',{
  'next/server':{NextResponse:{json:(body,{status=200,headers}={})=>new Response(JSON.stringify(body),{status,headers})}},
  '@/app/lib/auth/session':{getCurrentProfile:async()=>({id:actor,active:true,role:'bezorger'})},
  '@/app/lib/auth/access':{canAccessLogistiek:()=>false},
  '@/app/lib/bakeryLogisticsStorage':{getLogisticsRouteDraftForDate:async()=>({routes:runs.map(run=>({run}))})},
  '@/app/lib/supabase/admin':{createAdminClient:()=>db},
  '@/app/bezorgers/planning':{correctPendingClinicStops:run=>run,fromRound:(_day,round)=>round.run,currentPlan:(planned,saved)=>saved||planned},
  '@/app/bezorgers/gennep.server':{driverRoutes:async(_day,draft)=>draft.routes},
  '@/app/bezorgers/ritmodel.mjs':model,
  '@/app/bezorgers/rondes':rounds,
 },{Date:Clock});
 return api;
}
async function post(runs,actor,bus,kind) {
 const api=await apiFor(runs,actor);
 return api.POST(new Request('https://app.strik-patisserie.nl/api/bezorgritten?dag='+day,{
  method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({bus,rev:0,driveRev:0,event:{id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',at:now,kind}}),
 }));
}

test('the driver GET keeps other drivers’ stops private but supplies a safe predecessor lock',async()=>{
 const first=run('bus-D-1',drivers[0],{start:now-600000});
 first.state.stops[0].custom={name:'Other customer',address:'Private address'};
 const next=run('bus-D-extra-123',drivers[1]);
 const api=await apiFor([first,next],drivers[1]);
 const response=await api.GET(new Request('https://app.strik-patisserie.nl/api/bezorgritten?dag='+day));
 assert.equal(response.status,200);
 const data=await response.json();
 assert.deepEqual(data.runs.map(run=>run.bus),[next.bus]);
 assert.deepEqual(data.runs[0].predecessor,{bus:first.bus,title:first.title,returnedAt:0});
 assert(!JSON.stringify(data).includes('Private address'));
 assert(!JSON.stringify(data).includes(drivers[0]));
});

test('a different driver cannot start the next Oudjaarsdag vehicle round before its predecessor returns',async()=>{
 for(const vehicle of ['B','C','D']) {
  const first=run(`bus-${vehicle}-1`,drivers[0],{start:now-600000});
  const second=run(`bus-${vehicle}-extra-123`,drivers[1]);
  const response=await post([first,second],drivers[1],second.bus,'start');
  assert.equal(response.status,422);
  assert.match((await response.json()).error,/vorige ronde/);
 }
});

test('a previous return cannot be undone after another driver starts the next vehicle round',async()=>{
 for(const vehicle of ['B','C','D']) {
  const first=run(`bus-${vehicle}-1`,drivers[0],{start:now-1200000,returnedAt:now-600000});
  const second=run(`bus-${vehicle}-extra-123`,drivers[1],{start:now-300000});
  const response=await post([first,second],drivers[0],first.bus,'undo');
  assert.equal(response.status,422);
  assert.match((await response.json()).error,/volgende ronde/);
 }
});

test('reading the whole vehicle chain internally never authorizes writing another driver’s round',async()=>{
 const first=run('bus-D-1',drivers[0]);
 const response=await post([first],drivers[1],first.bus,'start');
 assert.equal(response.status,403);
});
