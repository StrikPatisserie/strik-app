const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function loader(mocks={},globals={}){
 const cache=new Map();
 function load(file){
  file=path.resolve(file);if(cache.has(file))return cache.get(file);
  const exports={};cache.set(file,exports);
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  vm.runInNewContext(code,{exports,require:name=>{
   if(Object.hasOwn(mocks,name))return mocks[name];if(name==='server-only')return {};
   if(name.startsWith('.')||name.startsWith('@/')){const target=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name);return load([target,target+'.ts',target+'.tsx'].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile()));}
   return require(name);
  },URL,Response,Request,TextEncoder,Date,Intl,Map,Set,AbortSignal,structuredClone,process,...globals});
  return exports;
 }
 return load;
}
const base='app/management/urencontrole/',load=loader();
const rules=load(base+'correctionRules.ts'),types=load(base+'reviewTypes.ts'),source=load(base+'reviewSource.ts');
const {correctionRevision}=load(base+'correctionRevision.ts');
const {createCorrectionService}=load(base+'correctionServer.ts');
const employee='11111111-1111-4111-8111-111111111111',department='22222222-2222-4222-8222-222222222222',shiftId='33333333-3333-4333-8333-333333333333',actor='44444444-4444-4444-8444-444444444444',intentId='55555555-5555-4555-8555-555555555555';
const clock='2026-11-02T12:00:00Z';
const rawShift=(extra={})=>({ShiftId:shiftId,EmployeeId:employee,EmployeeName:'Fictieve collega',DepartmentId:department,DepartmentName:'Testwinkel',StartDateTime:'2026-10-05T07:50:00+02:00',EndDateTime:'2026-10-05T17:09:00+02:00',BreakCode:'',BreakCodeHours:0,ShiftHours:559/60,Comments:'  Oorspronkelijke notitie  ',Comments2:null,IsProductive:true,PlanStatusCodeId:3,IsAvailable:false,IsExchange:false,ShiftActivityId:null,ShiftActivities:[],Tasks:[],...extra});
const rawZeroBreak={Code:'0',Hours:0,MinimumHours:999,Disabled:false,OverridenByWageRateTypeConfig:false,SubBreakConfigs:[]};
const rawBreaks=[rawZeroBreak,{Code:'1',Hours:.25,MinimumHours:6,Disabled:false,OverridenByWageRateTypeConfig:false,SubBreakConfigs:[]},{Code:'2',Hours:.5,MinimumHours:8,Disabled:false,OverridenByWageRateTypeConfig:false,SubBreakConfigs:[]}];
const options=rules.breakOptions(rawBreaks);
function normalized(raw){const item=source.normalizeReviewShift(raw,department,0);item.sourceRevision=correctionRevision(raw);return item;}
function fixture(settings={}){
 let raw=rawShift(settings.raw),enabled=true,storeReady=true;
 const attempts=[],records=new Map(),transitions=[];
 const planned=normalized(rawShift({ShiftId:'66666666-6666-4666-8666-666666666666',StartDateTime:'2026-10-05T08:00:00+02:00',EndDateTime:'2026-10-05T17:00:00+02:00',ShiftHours:9,Comments:'',PlanStatusCodeId:2}));
 const getContext=()=>{const before=normalized(raw);return {raw:structuredClone(raw),before,options:settings.options||options,dataset:{month:'2026-10',generatedAt:clock,sourceVersion:'test',departments:[{id:department,name:'Testwinkel'}],actual:[before,...(settings.others||[])],planned:[planned],coverage:{actual:[department],planned:[department]},checks:[]},complete:settings.complete!==false};};
 const reference={shiftId,departmentId:department,date:'2026-10-05',reviewMonth:'2026-10',revision:normalized(raw).sourceRevision};
 const store={
  ready:async()=>storeReady,
  create:async r=>{if(settings.archiveFails)throw Error('archive unavailable');const saved=structuredClone(r);if(settings.jsonbOrder)saved.payload=Object.fromEntries(Object.entries(saved.payload).reverse());records.set(r.id,saved);transitions.push('prepared');},
  get:async id=>structuredClone(records.get(id)||null),
  claim:async(id,who)=>{const r=records.get(id);if(!r||r.actorId!==who)throw Error('wrong actor');if(r.state!=='prepared')return {record:structuredClone(r),acquired:false};if([...records.values()].some(x=>(x.reference.shiftId===r.reference.shiftId||x.before.employeeId===r.before.employeeId)&&['applying','unknown'].includes(x.state)))throw Error('already locked');r.state='applying';transitions.push('applying');return {record:structuredClone(r),acquired:true};},
  finish:async(id,state,message,observed,expectedState='applying',checkedBy)=>{const r=records.get(id);assert.equal(r.state,expectedState);r.checkedBy=checkedBy;r.state=state;r.message=message;r.observed=observed;transitions.push(state);},
  history:async()=>[],
 };
 const deps={read:async ref=>{if(ref.revision==='verify'&&settings.verifyFails)throw Error('read failed');return getContext();},day:async(_,date)=>({state:settings.closedDate===date?'closed':settings.dayState||'open',httpStatus:settings.dayState==='unknown'?401:undefined,message:'test',employeeApprovalIsNotManagerApproval:true}),store,enabled:()=>enabled,now:()=>Date.parse(clock),id:()=>intentId,write:async payload=>{
  attempts.push(structuredClone(payload));if(settings.timeout)throw Error('timeout');
  if(settings.responseFalse)return [{Success:false,Message:'private upstream text'}];
  if(!settings.ignoreWrite){const ms=value=>Number(value.match(/Date\((-?\d+)(?:[+-]\d{4})?\)/)[1]);const code=payload.BreakCode||'2';const option=options.find(x=>x.code===code);raw={...raw,StartDateTime:new Date(ms(payload.StartTime)).toISOString(),EndDateTime:new Date(ms(payload.EndTime)).toISOString(),BreakCode:code,BreakCodeHours:option.minutes/60,ShiftHours:(ms(payload.EndTime)-ms(payload.StartTime))/3600000-option.minutes/60};}
  if(settings.commentLoss)raw.Comments='';if(settings.timeoutAfterWrite)throw Error('timeout after processing');
  return settings.malformedResponse?null:[{Success:true}];
 }};
 const service=createCorrectionService(deps);
 return {service,reference,attempts,records,transitions,getContext,setRaw:extra=>{raw={...raw,...extra};},disable:()=>{enabled=false;},noStore:()=>{storeReady=false;},deps};
}
const draft=(extra={})=>({start:'2026-10-05T08:00',end:'2026-10-05T17:00',breakCode:'2',reason:'Afronding en pauze gecontroleerd',mode:'manual',...extra});

test('preparation archives the immutable original and never writes to Tamigo',async()=>{
 const f=fixture(),original=JSON.stringify(f.getContext().before);
 const preview=await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
 assert.equal(preview.id,intentId);assert.equal(preview.after.netMinutes,510);assert.equal(preview.deltaMinutes,-49);assert.equal(f.attempts.length,0);
 assert.equal(JSON.stringify(f.records.get(intentId).before),original);assert.equal(f.records.get(intentId).before.comments[0],'  Oorspronkelijke notitie  ');
});
test('confirmation updates exactly one actual shift and only reports success after readback',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
 const result=await f.service.commit(actor,intentId,true);
 assert.equal(result.state,'applied');assert.equal(f.attempts.length,1);assert.equal(f.attempts[0].ShiftId,shiftId);assert.equal(f.attempts[0].EmployeeId,employee);
 assert.equal(f.attempts[0].Comment,'  Oorspronkelijke notitie  ');assert.equal(f.attempts[0].BreakCode,'2');
 assert(!Object.hasOwn(f.attempts[0],'ShiftHours'));assert.equal(f.attempts[0].DepartmentId,department);assert.equal(f.attempts[0].PlanStatusCode,3);
 assert.deepEqual(f.transitions,['prepared','applying','applied']);assert.equal(f.records.get(intentId).before.start.raw,'2026-10-05T07:50:00+02:00');
});
test('double clicks, concurrent requests and later retries submit only once',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
 await Promise.all([f.service.commit(actor,intentId,true),f.service.commit(actor,intentId,true)]);
 await f.service.commit(actor,intentId,true);assert.equal(f.attempts.length,1);
});
test('only the preparing manager can confirm; explicit confirmation and expiry are enforced',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
 await assert.rejects(()=>f.service.commit(employee,intentId,true),/controlesessie/);
 await assert.rejects(()=>f.service.commit(actor,intentId,false),/Bevestig/);
 f.records.get(intentId).expiresAt='2026-01-01T00:00:00Z';await assert.rejects(()=>f.service.commit(actor,intentId,true),/verlopen/);assert.equal(f.attempts.length,0);
});
test('missing day access, closed days, disabled writes and missing archive all block preparation',async()=>{
 for(const settings of [{dayState:'unknown'},{dayState:'closed'},{complete:false}]){const f=fixture(settings);const result=await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);assert.equal(result.id,null);assert(result.blockers.length);assert.equal(f.attempts.length,0);}
 for(const setting of ['disable','noStore']){const f=fixture();f[setting]();const result=await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);assert.equal(result.id,null);assert(result.blockers.length);}
});
test('archive failure prevents all writes',async()=>{
 const f=fixture({archiveFails:true});await assert.rejects(()=>f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG));assert.equal(f.attempts.length,0);
});
test('source access failure during preparation is a known non-submission, not an uncertain correction',async()=>{
 for(const status of [401,403,502]){
  const f=fixture();f.deps.read=async()=>{throw Error('private upstream reply');};
  const factory=loader({'../../tamigoApi':{getTamigoStatusCode:()=>status}})(base+'correctionServer.ts').createCorrectionService;
  await assert.rejects(()=>factory(f.deps).prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG),error=>{
   assert.equal(error.status,503);assert.match(error.message,/geen correctie verstuurd/);assert.match(error.message,/ongewijzigd/);
   assert(!error.message.includes('private upstream'));if(status!==502)assert.match(error.message,new RegExp(`HTTP ${status}`));return true;
  });
  assert.equal(f.attempts.length,0);assert.equal(f.records.size,0);
 }
});
test('day access guidance survives into the blocked confirmation without weakening the gate',async()=>{
 const f=fixture();f.deps.day=async()=>({state:'unknown',httpStatus:401,message:'De applicatiekoppeling heeft geen toegang. Laat Tamigo de authenticatie bevestigen.',employeeApprovalIsNotManagerApproval:true});
 const result=await createCorrectionService(f.deps).prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
 assert.equal(result.id,null);assert(result.blockers.some(message=>message.includes('Laat Tamigo de authenticatie bevestigen')));
 assert.equal(f.attempts.length,0);assert.equal(f.records.size,0);
});
test('source changes between preview and confirmation stop the correction without writing',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);f.setRaw({Comments:'Later aangepast in Tamigo'});
 const result=await f.service.commit(actor,intentId,true);assert.equal(result.state,'rejected');assert.equal(f.attempts.length,0);
});
test('a day closed after preparation is rechecked before writing',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);f.deps.day=async()=>({state:'closed'});
 assert.equal((await f.service.commit(actor,intentId,true)).state,'rejected');assert.equal(f.attempts.length,0);
});
test('a timeout is uncertain and cannot trigger an automatic resend',async()=>{
 const f=fixture({timeout:true});await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
 assert.equal((await f.service.commit(actor,intentId,true)).state,'unknown');await f.service.commit(actor,intentId,true);assert.equal(f.attempts.length,1);
});
test('HTTP 200, unreadable replies, missing readback and unexpected comment loss are not success',async()=>{
 for(const settings of [{ignoreWrite:true},{malformedResponse:true},{verifyFails:true},{commentLoss:true}]){const f=fixture(settings);await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);const result=await f.service.commit(actor,intentId,true);assert.equal(result.state,'unknown');assert.equal(f.attempts.length,1);}
});
test('an explicit rejection is only released after the unchanged source is read back',async()=>{
 const f=fixture({responseFalse:true});await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);const result=await f.service.commit(actor,intentId,true);assert.equal(result.state,'rejected');assert(!result.message.includes('private upstream'));
});
test('server recomputes proposals instead of trusting amounts supplied by the browser',async()=>{
 const f=fixture();const preview=await f.service.prepare(actor,f.reference,draft({mode:'proposal'}),types.DEFAULT_REVIEW_CONFIG);assert.equal(preview.id,intentId);assert.equal(f.records.get(intentId).rules.fullDayMinutes,480);
 const changed=fixture();await assert.rejects(()=>changed.service.prepare(actor,changed.reference,draft({mode:'proposal',end:'2026-10-05T16:00'}),types.DEFAULT_REVIEW_CONFIG),/voorstel/);
});
test('explicit no-break comments remain unchanged and a proposal retains zero pause',async()=>{
 const f=fixture({raw:{Comments:'Geen pauze want druk'}});
 const result=await f.service.prepare(actor,f.reference,draft({mode:'proposal',breakCode:'0'}),types.DEFAULT_REVIEW_CONFIG);
 assert.equal(result.after.breakMinutes,0);assert.equal(result.before.comments[0],'Geen pauze want druk');
});
test('extra comments, activities, absence, closed source and unknown fields cannot be silently lost',async()=>{
 for(const raw of [{Comments2:'Extra notitie'},{ShiftActivities:[{id:'test'}]},{Tasks:[{}]},{CompetencyId:employee},{IsProductive:false,ShiftActivityName:'Ziek'},{PlanStatusCodeId:5},{IsExchange:undefined}]){
  const f=fixture({raw});const result=await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);assert.equal(result.id,null);assert(result.blockers.length);
 }
});
test('overlap across locations and incomplete neighbouring shifts block a correction',async()=>{
 for(const other of [normalized(rawShift({ShiftId:employee,DepartmentId:actor,StartDateTime:'2026-10-05T16:30:00+02:00',EndDateTime:'2026-10-05T18:00:00+02:00'})),normalized(rawShift({ShiftId:employee,EndDateTime:null}))]){
  const f=fixture({others:[other]});const result=await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);assert.equal(result.id,null);assert(result.blockers.some(x=>/overlap|andere dienst/.test(x)));
 }
});
test('overnight edits keep both dates and check both open timesheet days',async()=>{
 const f=fixture({raw:{StartDateTime:'2026-10-05T22:00:00+02:00',EndDateTime:'2026-10-06T06:12:00+02:00',ShiftHours:8.2},closedDate:'2026-10-06'});
 const preview=await f.service.prepare(actor,f.reference,draft({start:'2026-10-05T22:00',end:'2026-10-06T06:00',breakCode:'0'}),types.DEFAULT_REVIEW_CONFIG);
 assert.equal(preview.after.netMinutes,480);assert.equal(preview.id,null);assert(preview.blockers.some(x=>x.includes('2026-10-06')));
});
test('manual missing-end correction keeps the unknown original end and original net',async()=>{
 const f=fixture({raw:{EndDateTime:null,ShiftHours:null}});const result=await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);assert.equal(result.before.end.iso,null);assert.equal(result.originalNetMinutes,null);assert.equal(result.after.netMinutes,510);
});
test('pause codes obey Tamigo thresholds and are deducted exactly once',()=>{
 const before=normalized(rawShift());assert.equal(rules.correctionValues(draft(),before,options).netMinutes,510);
 assert.throws(()=>rules.correctionValues(draft({end:'2026-10-05T15:00'}),before,options),/pauzecode/);
 assert.throws(()=>rules.correctionValues(draft({breakCode:'made-up'}),before,options),/pauzecode/);
 const unsafe=rules.breakOptions([{...rawBreaks[0],SubBreakConfigs:[{}]},{...rawBreaks[1],OverridenByWageRateTypeConfig:true}]);assert.equal(unsafe.length,1);
});
test('manual date errors, backwards times, other dates and ambiguous wintertime are rejected',()=>{
 const before=normalized(rawShift());for(const d of [{start:'2026-10-04T08:00'},{end:'2026-10-05T07:00'},{end:'2026-10-07T08:00'},{start:'2026-02-30T08:00'}])assert.throws(()=>rules.correctionValues(draft(d),before,options));
 const winter=normalized(rawShift({StartDateTime:'2026-10-25T00:00:00+02:00',EndDateTime:'2026-10-25T04:00:00+01:00'}));assert.throws(()=>rules.correctionValues(draft({start:'2026-10-25T02:15',end:'2026-10-25T04:00',breakCode:'0'}),winter,options),/dubbelzinnig/);
 const spring=normalized(rawShift({StartDateTime:'2026-03-29T00:00:00+01:00',EndDateTime:'2026-03-29T08:00:00+02:00'}));assert.equal(rules.correctionValues(draft({start:'2026-03-29T00:00',end:'2026-03-29T08:00',breakCode:'0'}),spring,options).netMinutes,420);
});
test('reference revisions cover operational changes, not employee names or payroll fields',()=>{
 const raw=rawShift();assert.equal(correctionRevision(raw),correctionRevision({...raw,EmployeeName:'Andere schrijfwijze',WageSystemKey:'not-for-the-app'}));assert.notEqual(correctionRevision(raw),correctionRevision({...raw,IsExchange:true}));assert.notEqual(correctionRevision(raw),correctionRevision({...raw,Comments2:'extra'}));
 assert.throws(()=>rules.correctionReference({shiftId:'name'}));assert.throws(()=>rules.correctionDraft(draft({reason:' '})));
});
function routeFixture(profile){
 const calls=[];
 const route=loader({'@/app/lib/auth/session':{getCurrentProfile:async()=>profile},'@/app/lib/auth/access':load('app/lib/auth/access.ts'),'@/app/tamigoApi':{tamigoHoursWritesEnabled:()=>false,fetchTamigoHoursReviewSource:async()=>{calls.push('read');return rawBreaks;}},'@/app/management/urencontrole/correctionServer':{corrections:{prepare:async()=>{calls.push('prepare');return {};},commit:async()=>{calls.push('commit');return {};}}},'@/app/management/urencontrole/correctionStorage':{correctionStore:{ready:async()=>false,history:async(...args)=>{calls.push(['history',...args]);return [];}}}})('app/api/tamigo-hours-review/corrections/route.ts');
 return {route,calls};
}
const request=(body,extra={})=>new Request('https://example.test/api/tamigo-hours-review/corrections',{method:'POST',headers:{origin:'https://example.test','Content-Type':'application/json',...extra},body:JSON.stringify(body)});
test('correction API denies staff and inactive managers before reading or writing personnel data',async()=>{
 for(const profile of [null,{active:false,role:'admin'},{active:true,role:'winkel',permissions:{'app.all':true}},{active:true,role:'bakkerij',permissions:{'management.view':true}}]){
  const {route,calls}=routeFixture(profile);assert.equal((await route.POST(request({action:'prepare'}))).status,403);assert.equal((await route.GET(new Request('https://example.test/api/tamigo-hours-review/corrections?shift='+shiftId))).status,403);assert.equal(calls.length,0);
 }
});
test('correction API requires same-origin JSON, rejects oversized input and never accepts direct shift writes',async()=>{
 const {route,calls}=routeFixture({id:actor,active:true,role:'manager'});
 for(const headers of [{origin:'https://external.test'},{origin:''},{'sec-fetch-site':'cross-site'}])assert.equal((await route.POST(request({action:'commit',id:intentId},headers))).status,403);
 assert.equal((await route.POST(request({action:'commit'},{'Content-Type':'text/plain'}))).status,415);
 assert.equal((await route.POST(request({action:'prepare',data:'x'.repeat(20000)}))).status,413);
 assert.equal((await route.POST(request({action:'update',ShiftId:shiftId}))).status,400);assert.equal(calls.length,0);
 const answer=await route.GET(new Request('https://example.test/api/tamigo-hours-review/corrections?shift='+shiftId));assert.match(answer.headers.get('Cache-Control'),/no-store/);assert.equal((await answer.json()).enabled,false);
});
test('write adapter is explicitly gated and sends one synchronous v2 import POST without retries',async()=>{
 const calls=[],env={TAMIGO_API_KEY:'fixture-token'};
 const api=loader({}, {process:{env},fetch:async(url,options)=>{calls.push({url:String(url),...options});return Response.json([{Success:true}]);}})('app/tamigoApi.ts');
 const payload=rules.updatePayload(rawShift(),normalized(rawShift()),rules.correctionValues(draft(),normalized(rawShift()),options));
 await assert.rejects(()=>api.updateTamigoActualShift(payload));assert.equal(calls.length,0);
 env.TAMIGO_HOURS_WRITE_ENABLED='1';await api.updateTamigoActualShift(payload);assert.equal(calls.length,1);assert.equal(calls[0].method,'POST');const url=new URL(calls[0].url);assert(url.pathname.endsWith('/v2/Shifts/Import'));assert.equal(url.searchParams.get('validateConfiguredWarnings'),'true');assert.equal(url.searchParams.get('runInBackground'),'false');const body=JSON.parse(calls[0].body);assert.equal(body.length,1);assert.equal(body[0].Comment,'  Oorspronkelijke notitie  ');assert.equal(body[0].PlanStatusCode,3);assert.equal(body[0].PlanStatus,'actual');
});
test('an uncertain applied request can be reconciled by reading only, with no resend',async()=>{
 const f=fixture({timeoutAfterWrite:true});await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
 assert.equal((await f.service.commit(actor,intentId,true)).state,'unknown');
 assert.equal((await f.service.reconcile(employee,intentId)).state,'applied');assert.equal(f.attempts.length,1);assert.equal(f.records.get(intentId).checkedBy,employee);
});
test('an uncertain unchanged result stays locked, including when a different correction is prepared',async()=>{
 const f=fixture({timeout:true});await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);await f.service.commit(actor,intentId,true);
 assert.equal((await f.service.reconcile(actor,intentId)).state,'unknown');
 f.deps.id=()=>employee;await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);await assert.rejects(()=>f.service.commit(actor,employee,true),/locked/);assert.equal(f.attempts.length,1);
});
test('disabling the gate after preview still prevents a write',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);f.disable();await assert.rejects(()=>f.service.commit(actor,intentId,true),/ingeschakeld/);assert.equal(f.attempts.length,0);
});
test('single-shift test release blocks every other shift before login or import',async()=>{
 const calls=[],env={TAMIGO_API_KEY:'fixture-token',TAMIGO_HOURS_WRITE_ENABLED:'0',TAMIGO_HOURS_TEST_SHIFT_ID:shiftId};
 const api=loader({}, {process:{env},fetch:async(url,options)=>{calls.push({url:String(url),...options});return Response.json([{Success:true}]);}})('app/tamigoApi.ts');
 const payload=rules.updatePayload(rawShift(),normalized(rawShift()),rules.correctionValues(draft({breakCode:'0'}),normalized(rawShift()),options));
 assert.equal(api.tamigoHoursWritesEnabled(),false);assert.equal(api.tamigoHoursWritesEnabled(shiftId),true);assert.equal(api.tamigoHoursWritesEnabled(actor),false);
 await assert.rejects(()=>api.updateTamigoActualShift({...payload,ShiftId:actor}),/niet ingeschakeld/);assert.equal(calls.length,0);
 await api.updateTamigoActualShift(payload);assert.equal(calls.length,1);
 for(const invalid of ['', '*', 'undefined', '00000000-0000-0000-0000-000000000000']){env.TAMIGO_HOURS_TEST_SHIFT_ID=invalid;assert.equal(api.tamigoHoursWritesEnabled(invalid),false);}
});
test('the test gate uses the source shift and is rechecked against the saved original at confirmation',async()=>{
 const f=fixture(),checked=[];f.deps.enabled=id=>{checked.push(id);return id===shiftId;};
 const preview=await f.service.prepare(actor,f.reference,draft({breakCode:'0'}),types.DEFAULT_REVIEW_CONFIG);assert.equal(preview.id,intentId);
 assert.equal((await f.service.commit(actor,intentId,true)).state,'applied');assert(checked.length>=3);assert(checked.every(id=>id===shiftId));
 const denied=fixture();denied.deps.enabled=id=>id===actor;assert.equal((await denied.service.prepare(actor,denied.reference,draft(),types.DEFAULT_REVIEW_CONFIG)).id,null);assert.equal(denied.attempts.length,0);
});
function contextReader(settings={}){
 const calls=[],raw=rawShift(settings.raw),other='77777777-7777-4777-8777-777777777777';
 const reader=loader({'../../tamigoApi':{fetchTamigoHoursReviewSource:async input=>{
  calls.push(input);
  if(input.kind==='departments')return [{DepartmentId:department,Name:'Testwinkel'},{DepartmentId:other,Name:'Testafdeling'}];
  if(input.kind==='breakcodes')return rawBreaks;
  if(settings.missingDepartment&&input.departmentId===other)throw Error('Forbidden');
  return [{...raw,...settings.updatedRaw,...(settings.conflicting&&input.departmentId===other?{Comments:'Tegenstrijdige versie'}:{})},...(!settings.unknownStatus?[]:[{...raw,ShiftId:other,PlanStatusCodeId:999}]),{...raw,ShiftId:actor,PlanStatusCodeId:4},{...raw,ShiftId:employee,PlanStatusCodeId:6}];
 }}})(base+'correctionContext.ts');
 return {read:reader.readCorrectionContext,calls,reference:{shiftId,departmentId:department,date:'2026-10-05',reviewMonth:'2026-10',revision:normalized(raw).sourceRevision}};
}
test('fresh correction context deduplicates department references and excludes clock/original copies',async()=>{
 const f=contextReader();const context=await f.read(f.reference);assert.equal(context.before.id,shiftId);assert.equal(context.dataset.actual.length,1);assert.equal(context.before.sourceDepartments.length,2);assert.equal(context.complete,true);
 const reads=f.calls.filter(x=>x.kind==='shifts');assert.equal(reads.length,2);assert.equal(reads[0].from,'2026-10-04');assert.equal(reads[0].to,'2026-10-07');
});
test('fresh correction context rejects conflicting copies and marks partial access explicitly',async()=>{
 const conflicting=contextReader({conflicting:true});await assert.rejects(()=>conflicting.read(conflicting.reference),/tegenstrijdige/);
 for(const setting of [{missingDepartment:true},{unknownStatus:true}]){const f=contextReader(setting);assert.equal((await f.read(f.reference)).complete,false);}
});
test('only internal readback skips the old revision; a browser cannot request that bypass',async()=>{
 const f=contextReader();await assert.rejects(()=>f.read({...f.reference,revision:'a'.repeat(64)}),/gewijzigd/);
 assert.equal((await f.read({...f.reference,revision:'verify'})).before.id,shiftId);assert.throws(()=>rules.correctionReference({...f.reference,revision:'verify'}));
});
test('401 request rejection and 403 missing permission are only released after unchanged independent readback',async()=>{
 for(const status of [401,403]){
  const f=fixture();
  const factory=loader({'../../tamigoApi':{getTamigoStatusCode:()=>status}})(base+'correctionServer.ts').createCorrectionService;
  f.deps.write=async payload=>{f.attempts.push(payload);throw Error('Private upstream reply');};
  const service=factory(f.deps);await service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
  const result=await service.commit(actor,intentId,true);
  assert.equal(result.state,'rejected');assert.match(result.message,new RegExp(`HTTP ${status}`));
  assert.match(result.message,status===401?/aanvraaginhoud en veldformaten/:/schrijfrechten/);
  assert(!result.message.includes('Private upstream'));assert.equal(f.attempts.length,1);
 }
});
test('write timestamps include the Amsterdam offset for each side of a DST boundary',()=>{
 const raw=rawShift({StartDateTime:'2026-03-29T00:00:00+01:00',EndDateTime:'2026-03-29T08:00:00+02:00',ShiftHours:7});
 const before=normalized(raw),after=rules.correctionValues(draft({start:'2026-03-29T00:00',end:'2026-03-29T08:00',breakCode:'0'}),before,options);
 const payload=rules.updatePayload(raw,before,after);assert(payload.StartTime.endsWith('+0100)/'));assert(payload.EndTime.endsWith('+0200)/'));
 assert.equal(load(base+'reviewTime.ts').parseTime(payload.StartTime).iso,after.start);assert.equal(load(base+'reviewTime.ts').parseTime(payload.EndTime).iso,after.end);
});
test('JSONB key ordering does not create a false source-change conflict',async()=>{
 const f=fixture({jsonbOrder:true});await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);assert.equal((await f.service.commit(actor,intentId,true)).state,'applied');assert.equal(f.attempts.length,1);
});
test('v2 import cannot create a detached extra service or replace an ambiguous incomplete original',async()=>{
 const f=fixture();const preview=await f.service.prepare(actor,f.reference,draft({start:'2026-10-05T18:00',end:'2026-10-05T20:00',breakCode:'0'}),types.DEFAULT_REVIEW_CONFIG);assert.equal(preview.id,null);assert.match(preview.blockers.join(' '),/overlappen/);
 const missing=fixture({raw:{EndDateTime:null,ShiftHours:null}});assert.equal((await missing.service.prepare(actor,missing.reference,draft(),types.DEFAULT_REVIEW_CONFIG)).id,null);
});
test('explicit code 0 without a length preserves no break while actual shift identity stays fixed',()=>{
 const raw=rawShift({ShiftActivityId:undefined});const before=normalized(raw),after=rules.correctionValues(draft({start:'2026-10-05T08:00',end:'2026-10-05T10:00',breakCode:'0'}),before,options),payload=rules.updatePayload(raw,before,after);
 assert.equal(payload.BreakCode,'0');assert.equal(Object.hasOwn(payload,'BreakCodeLength'),false);assert.equal(payload.ShiftActivityId,null);assert.equal(payload.PlanStatusCode,3);assert.equal(payload.PlanStatus,'actual');assert.equal(payload.DepartmentId,department);assert.equal(payload.EmployeeId,employee);
});
test('changed planning or sibling actual services block the commit before import',async()=>{
 for(const field of ['planned','actual']){
  const settings={others:[]},f=fixture(settings);await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
  if(field==='planned')f.getContext().dataset.planned[0].comments[0]='Gewijzigd rooster';
  else settings.others.push(normalized(rawShift({ShiftId:actor,StartDateTime:'2026-10-05T18:00:00+02:00',EndDateTime:'2026-10-05T19:00:00+02:00',ShiftHours:1,Comments:''})));
  assert.equal((await f.service.commit(actor,intentId,true)).state,'rejected');assert.equal(f.attempts.length,0);
 }
});
test('only an exact replacement is accepted when Tamigo assigns a new shift ID; old and new together stay uncertain',async()=>{
 for(const oldRemains of [false,true]){
  const settings={others:[]},f=fixture(settings),original=f.getContext().before;await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
  const write=f.deps.write;f.deps.write=async payload=>{const result=await write(payload);f.setRaw({ShiftId:actor});if(oldRemains)settings.others.push(original);return result;};
  assert.equal((await f.service.commit(actor,intentId,true)).state,oldRemains?'unknown':'applied');assert.equal(f.attempts.length,1);
 }
});
test('unexpected planning edits, extra services or incomplete readback never count as an applied import',async()=>{
 for(const change of ['planning','extra','coverage']){
  const settings={others:[]},f=fixture(settings);await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
  const write=f.deps.write;f.deps.write=async payload=>{const result=await write(payload);if(change==='planning')f.getContext().dataset.planned[0].comments[0]='Onverwacht gewijzigd';if(change==='extra')settings.others.push(normalized(rawShift({ShiftId:actor,StartDateTime:'2026-10-05T18:00:00+02:00',EndDateTime:'2026-10-05T19:00:00+02:00',ShiftHours:1,Comments:''})));if(change==='coverage')settings.complete=false;return result;};
  assert.equal((await f.service.commit(actor,intentId,true)).state,'unknown');assert.equal(f.attempts.length,1);
 }
});
test('import response arrays require every reported result to succeed, and old object responses are not treated as success',async()=>{
 const {importResponseSuccess}=load(base+'importVerification.ts');
 assert.equal(importResponseSuccess([{Success:true}]),true);assert.equal(importResponseSuccess([{Success:true},{Success:false}]),false);
 for(const response of [[],{Success:true},null,[{}]])assert.equal(importResponseSuccess(response),null);
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);f.deps.write=async()=>[{Success:true},{Success:false}];assert.equal((await f.service.commit(actor,intentId,true)).state,'rejected');
});
test('legacy PUT previews cannot be imported without a fresh source review',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);delete f.records.get(intentId).payload.PlanStatusCode;delete f.records.get(intentId).verification;
 assert.equal((await f.service.commit(actor,intentId,true)).state,'rejected');assert.equal(f.attempts.length,0);
});
test('a second shift of the same employee stays locked after an uncertain import',async()=>{
 const f=fixture({timeout:true});await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);await f.service.commit(actor,intentId,true);
 f.setRaw({ShiftId:actor});f.deps.id=()=>employee;const next={...f.reference,shiftId:actor,revision:f.getContext().before.sourceRevision};await f.service.prepare(actor,next,draft(),types.DEFAULT_REVIEW_CONFIG);
 await assert.rejects(()=>f.service.commit(actor,employee,true),/locked/);assert.equal(f.attempts.length,1);
});
test('real context reader can resolve a unique new shift ID only during internal exact-value verification',async()=>{
 const settings={},f=contextReader(settings),after=rules.correctionValues(draft(),normalized(rawShift()),options);
 settings.updatedRaw={ShiftId:intentId,StartDateTime:after.start,EndDateTime:after.end,BreakCode:'2',BreakCodeHours:.5,ShiftHours:8.5};
 await assert.rejects(()=>f.read({...f.reference,revision:'verify'}),/niet teruggevonden/);
 const current=await f.read({...f.reference,revision:'verify',verifyEmployeeId:employee,verifyAfter:after});assert.equal(current.before.id,intentId);assert.equal(current.raw.ShiftId,intentId);assert.equal(current.dataset.actual.length,1);
});
test('verification hashes survive JSONB persistence alongside the original review rules',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft({mode:'proposal'}),types.DEFAULT_REVIEW_CONFIG);let stored;
 const adapter=loader({'../../lib/supabase/admin':{createAdminClient:()=>({from:()=>({insert:async row=>{stored=structuredClone(row);return {error:null};},select:()=>({eq:()=>({maybeSingle:async()=>({data:stored,error:null})})})})})}})(base+'correctionStorage.ts').correctionStore;
 const original=f.records.get(intentId);await adapter.create(original);assert.equal(stored.rules_snapshot.format,'v2-import-verification');assert.equal(stored.rules_snapshot.verification.planned.length,1);
 const reread=await adapter.get(intentId);assert.deepEqual(reread.verification,original.verification);assert.equal(reread.rules.fullDayMinutes,480);
});
test('employee history keeps an older uncertain correction visible after the service ID changes',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
 const original=f.records.get(intentId),row={id:original.id,actor_id:actor,reference:original.reference,before_snapshot:original.before,after_values:original.after,update_payload:original.payload,state:'unknown',created_at:original.createdAt,rules_snapshot:{format:'v2-import-verification',config:null,verification:original.verification}};
 const calls=[];
 const adapter=loader({'../../lib/supabase/admin':{createAdminClient:()=>({from:()=>{let active=false;const q={select:()=>q,or:filter=>{calls.push(filter);return q;},eq:()=>q,in:()=>{active=true;return q;},order:()=>q,limit:async()=>({data:active?[row]:[],error:null})};return q;}})}})(base+'correctionStorage.ts').correctionStore;
 const history=await adapter.history(employee,employee);assert.equal(history.length,1);assert.equal(history[0].id,intentId);assert(calls.every(filter=>filter.includes('before_snapshot->>employeeId.ilike.')));
 const denied=routeFixture({id:actor,active:true,role:'manager'});assert.equal((await denied.route.GET(new Request('https://example.test/api/tamigo-hours-review/corrections?shift='+shiftId+'&employee=bad-filter'))).status,400);
});

test('zero pause requires the configured active zero-minute code',async()=>{
 for(const extra of [{},{Code:'X'},{Hours:.5},{Disabled:true},{OverridenByWageRateTypeConfig:true},{SubBreakConfigs:[{}]}]){
  const available=Object.keys(extra).length?rules.breakOptions([{...rawZeroBreak,...extra},...rawBreaks.slice(1)]):rules.breakOptions(rawBreaks.slice(1));
  assert(!available.some(x=>x.code==='0'));
  const f=fixture({options:available}),p=await f.service.prepare(actor,f.reference,draft({breakCode:''}),types.DEFAULT_REVIEW_CONFIG);
  assert.equal(p.id,null);assert.match(p.blockers.join(' '),/pauzecode 0/);assert.equal(f.attempts.length,0);
 }
 assert.throws(()=>rules.breakOptions([rawZeroBreak,rawZeroBreak]),/dubbele/);
 const zero=options.find(x=>x.code==='0');assert.equal(zero.minimumMinutes,0);assert.equal(zero.minutes,0);assert(!options.some(x=>x.code===''));
});
test('time-only corrections preserve zero, fifteen and thirty minutes for start and end separately',async()=>{
 for(const [code,minutes] of [['',0],['0',0],['1',15],['2',30]])for(const changed of ['start','end']){
  const f=fixture({raw:{BreakCode:code,BreakCodeHours:minutes/60,ShiftHours:(559-minutes)/60}});
  const selected=code||'0';
  const values=draft({start:'2026-10-05T07:50',end:'2026-10-05T17:09',breakCode:selected,[changed]:changed==='start'?'2026-10-05T08:00':'2026-10-05T17:00'});
  const preview=await f.service.prepare(actor,f.reference,values,types.DEFAULT_REVIEW_CONFIG);assert.equal(preview.after.breakMinutes,minutes);
  assert.equal(preview.id,intentId);assert.equal((await f.service.commit(actor,intentId,true)).state,'applied');assert.equal(f.attempts.length,1);
  assert.equal(f.getContext().before.breakMinutes,minutes);assert.equal(f.attempts[0].BreakCode,selected);assert.equal(Object.hasOwn(f.attempts[0],'BreakCodeLength'),false);
  const unchanged=changed==='start'?'end':'start';assert.equal(f.getContext().before[unchanged].iso,preview.before[unchanged].iso);
 }
});
test('an explicitly selected change from thirty minutes to no pause sends code 0 and adds thirty net minutes',async()=>{
 const f=fixture({raw:{BreakCode:'2',BreakCodeHours:.5,ShiftHours:529/60}});
 const preview=await f.service.prepare(actor,f.reference,draft({start:'2026-10-05T07:50',end:'2026-10-05T17:09',breakCode:'0'}),types.DEFAULT_REVIEW_CONFIG);
 assert.equal(preview.id,intentId);assert.equal(preview.deltaMinutes,30);assert.equal((await f.service.commit(actor,intentId,true)).state,'applied');assert.equal(f.attempts[0].BreakCode,'0');
});
test('an earlier uncertain zero-pause import stays locked when Tamigo added thirty minutes',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);
 const archived=f.records.get(intentId);archived.after=rules.correctionValues(draft({breakCode:'0'}),archived.before,options);archived.payload=rules.updatePayload(f.getContext().raw,archived.before,archived.after);archived.state='unknown';
 f.setRaw({StartDateTime:archived.after.start,EndDateTime:archived.after.end,BreakCode:'2',BreakCodeHours:.5,ShiftHours:8.5});
 assert.equal((await f.service.reconcile(actor,intentId)).state,'unknown');assert.equal((await f.service.commit(actor,intentId,true)).state,'unknown');assert.equal(f.records.get(intentId).state,'unknown');assert.equal(f.attempts.length,0);
});
test('legacy null and length payloads cannot be committed after the explicit-code update',async()=>{
 for(const explicitZero of [true,false]){
  const f=fixture();await f.service.prepare(actor,f.reference,draft({breakCode:'0'}),types.DEFAULT_REVIEW_CONFIG);
  const archived=f.records.get(intentId);archived.payload.BreakCode=null;if(explicitZero)archived.payload.BreakCodeLength=0;
  const result=await f.service.commit(actor,intentId,true);assert.equal(result.state,'rejected');assert.equal(f.attempts.length,0);
 }
});
test('zero code configuration is revalidated before committing',async()=>{
 const settings={},f=fixture(settings);await f.service.prepare(actor,f.reference,draft({breakCode:'0'}),types.DEFAULT_REVIEW_CONFIG);
 settings.options=rules.breakOptions(rawBreaks.slice(1));assert.equal((await f.service.commit(actor,intentId,true)).state,'rejected');assert.equal(f.attempts.length,0);
});
test('write transport accepts string codes 0, 1 and 2 but rejects automatic calculation and length overrides',async()=>{
 const calls=[],env={TAMIGO_API_KEY:'fixture-token',TAMIGO_HOURS_WRITE_ENABLED:'1'};
 const api=loader({}, {process:{env},fetch:async(url,options)=>{calls.push({url:String(url),...options});return Response.json([{Success:true}]);}})('app/tamigoApi.ts');
 const before=normalized(rawShift()),payload=rules.updatePayload(rawShift(),before,rules.correctionValues(draft({breakCode:'0'}),before,options));
 for(const code of [null,undefined,'',' ',0])await assert.rejects(()=>api.updateTamigoActualShift({...payload,BreakCode:code}),/pauze/);
 for(const code of ['0','1','2'])for(const length of [null,'0',-1,0,30])await assert.rejects(()=>api.updateTamigoActualShift({...payload,BreakCode:code,BreakCodeLength:length}),/pauze/);
 assert.equal(calls.length,0);
 for(const code of ['0','1','2'])await api.updateTamigoActualShift({...payload,BreakCode:code});
 assert.equal(calls.length,3);assert.deepEqual(calls.map(x=>JSON.parse(x.body)[0].BreakCode),['0','1','2']);
 for(const call of calls){const sent=JSON.parse(call.body);assert.equal(Object.hasOwn(sent[0],'BreakCodeLength'),false);assert.equal(sent[0].PlanStatus,'actual');}
});
test('an automatic break added after code 0 is uncertain and cannot be resent',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft({breakCode:'0'}),types.DEFAULT_REVIEW_CONFIG);
 const write=f.deps.write;f.deps.write=async p=>{const result=await write(p);f.setRaw({BreakCode:'2',BreakCodeHours:.5,ShiftHours:8.5});return result;};
 assert.equal((await f.service.commit(actor,intentId,true)).state,'unknown');assert.equal((await f.service.commit(actor,intentId,true)).state,'unknown');assert.equal(f.attempts.length,1);
});
 test('legacy numeric-only import intent is rejected before transport',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);delete f.records.get(intentId).payload.PlanStatus;assert.equal((await f.service.commit(actor,intentId,true)).state,'rejected');assert.equal(f.attempts.length,0);
 });
 test('an automatically added break never counts as the requested successful correction',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);const originalWrite=f.deps.write;f.deps.write=async p=>{const response=await originalWrite(p);f.setRaw({BreakCode:'1',BreakCodeHours:.25,ShiftHours:8.75});return response;};assert.equal((await f.service.commit(actor,intentId,true)).state,'unknown');assert.equal(f.attempts.length,1);
 });

test('overview audit is date-scoped, omits internal payloads and reports incomplete history explicitly',async()=>{
 const f=fixture();await f.service.prepare(actor,f.reference,draft(),types.DEFAULT_REVIEW_CONFIG);const r=f.records.get(intentId),calls=[];
 const row={id:r.id,actor_id:actor,shift_id:r.reference.shiftId,reference:r.reference,before_snapshot:r.before,after_values:r.after,observed_snapshot:{id:'replacement'},state:'applied',created_at:r.createdAt,finished_at:null,reason:r.reason,result_message:'Verified',update_payload:{secret:'not-for-summary'}};
 let count=1,error=null;const adapter=loader({'../../lib/supabase/admin':{createAdminClient:()=>({from:table=>{if(table==='profiles')return {select:()=>({in:async()=>({data:[{id:actor,full_name:'Fictieve beheerder'}],error:null})})};const q={};for(const method of ['select','in','gte','lt','order'])q[method]=(...args)=>{calls.push([method,...args]);return q;};q.limit=async()=>({data:[row],error,count});return q;}})}})(base+'correctionStorage.ts');
 const result=await adapter.correctionAuditOverview('2026-09-26','2026-10-26');assert.equal(result.available,true);assert.equal(result.corrections[0].actorName,'Fictieve beheerder');assert.equal(result.corrections[0].observedShiftId,'replacement');assert(!('update_payload' in result.corrections[0]));assert(!('comments' in result.corrections[0].before));assert(calls.some(c=>c[0]==='gte'&&c[1]==='reference->>date'&&c[2]==='2026-09-26'));assert(calls.some(c=>c[0]==='lt'&&c[2]==='2026-10-26'));
 count=1001;assert.equal((await adapter.correctionAuditOverview('2026-09-26','2026-10-26')).available,false);count=1;error={message:'failure'};assert.equal((await adapter.correctionAuditOverview('2026-09-26','2026-10-26')).available,false);
});


test('location switch can resolve an existing overlap while preserving the other shift and planning',async()=>{
 const other=normalized(rawShift({ShiftId:employee,DepartmentId:actor,StartDateTime:'2026-10-05T07:45:00+02:00',EndDateTime:'2026-10-05T12:00:00+02:00',ShiftHours:4.25}));
 const f=fixture({others:[other]}),before=JSON.stringify(f.getContext());
 const preview=await f.service.prepare(actor,f.reference,draft({start:'2026-10-05T12:15',end:'2026-10-05T17:15',breakCode:'0',reason:'Na locatieoverstap gestart om 12:15'}),types.DEFAULT_REVIEW_CONFIG);
 assert.equal(preview.blockers.length,0);assert.equal(preview.after.netMinutes,300);
 assert.equal(await f.service.commit(actor,preview.id,true).then(r=>r.state),'applied');
 assert.equal(f.attempts.length,1);assert.equal(f.attempts[0].BreakCode,'0');
 assert.equal(JSON.stringify(f.getContext().dataset.actual[1]),JSON.stringify(JSON.parse(before).dataset.actual[1]));
 assert.equal(JSON.stringify(f.getContext().dataset.planned),JSON.stringify(JSON.parse(before).dataset.planned));
});
test('location switch rejects remaining overlap but allows adjacent services',async()=>{
 for(const end of ['12:15','12:16']){
  const other=normalized(rawShift({ShiftId:employee,DepartmentId:actor,StartDateTime:'2026-10-05T07:45:00+02:00',EndDateTime:`2026-10-05T${end}:00+02:00`}));
  const f=fixture({others:[other]});const preview=await f.service.prepare(actor,f.reference,draft({start:'2026-10-05T12:15',breakCode:'0'}),types.DEFAULT_REVIEW_CONFIG);
  assert.equal(preview.blockers.some(x=>x.includes('overlapt')),end==='12:16');assert.equal(f.attempts.length,0);
 }
});
test('resolved overlap is rechecked if a neighbouring service changes before confirmation',async()=>{
 const others=[normalized(rawShift({ShiftId:employee,DepartmentId:actor,StartDateTime:'2026-10-05T07:45:00+02:00',EndDateTime:'2026-10-05T12:00:00+02:00'}))];
 const f=fixture({others});const preview=await f.service.prepare(actor,f.reference,draft({start:'2026-10-05T12:15',breakCode:'0'}),types.DEFAULT_REVIEW_CONFIG);
 others[0]=normalized(rawShift({ShiftId:employee,DepartmentId:actor,EndDateTime:'2026-10-05T12:30:00+02:00'}));
 assert.equal((await f.service.commit(actor,preview.id,true)).state,'rejected');assert.equal(f.attempts.length,0);
});

function creationFixture(settings={}){
 const common=fixture(settings), actual=[], attempts=[];
 let plannedRaw=rawShift({PlanStatusCodeId:2,StartDateTime:'2026-10-27T06:00:00+01:00',EndDateTime:'2026-10-27T12:00:00+01:00',ShiftHours:6,...settings.planned});
 const getContext=(ref={})=>{
  const planned=normalized(plannedRaw),matches=ref.revision==='verify'&&ref.verifyAfter?actual.filter(item=>rules.sameValues(normalized(item),ref.verifyAfter)):[];
  const raw=matches.length===1?matches[0]:plannedRaw,before=normalized(raw);
  return {raw:structuredClone(raw),before,options:settings.options||options,complete:settings.complete!==false,dataset:{month:'2026-11',generatedAt:clock,sourceVersion:'test',departments:[{id:department,name:'Testwinkel'}],planned:[planned],actual:actual.map(normalized),coverage:{actual:[department],planned:[department]},checks:[]}};
 };
 const reference={shiftId,departmentId:department,date:'2026-10-27',reviewMonth:'2026-11',revision:normalized(plannedRaw).sourceRevision,operation:'create'};
 const newDraft={start:'2026-10-27T06:00',end:'2026-10-27T12:00',breakCode:'0',reason:'Vergeten uren; gewerkte dienst gecontroleerd',mode:'proposal'};
 const deps={...common.deps,read:async ref=>{if(settings.readFails&&ref.revision==='verify')throw Error('read failed');return getContext(ref);},write:async payload=>{
  attempts.push(structuredClone(payload));
  if(settings.timeout)throw Error('timeout');
  if(settings.rejected)return [{Success:false}];
  const ms=value=>Number(value.match(/Date\((-?\d+)(?:[+-]\d{4})?\)/)[1]);
  const pause=options.find(o=>o.code===payload.BreakCode);
  if(!settings.ignoreWrite)actual.push({...plannedRaw,ShiftId:actor,PlanStatusCodeId:3,StartDateTime:new Date(ms(payload.StartTime)).toISOString(),EndDateTime:new Date(ms(payload.EndTime)).toISOString(),BreakCode:payload.BreakCode,BreakCodeHours:pause.minutes/60,ShiftHours:(ms(payload.EndTime)-ms(payload.StartTime))/3600000-pause.minutes/60,...settings.observed});
  if(settings.doubleWrite)actual.push({...actual[0],ShiftId:employee});
  if(settings.changePlanning)plannedRaw.Comments='Extern gewijzigd';
  if(settings.timeoutAfterWrite)throw Error('timeout after write');
  return [{Success:true}];
 }};
 return {...common,deps,service:createCorrectionService(deps),reference,draft:newDraft,getContext,attempts,actual,setPlanning:extra=>{plannedRaw={...plannedRaw,...extra};}};
}
test('missing hours can be prepared from October in the November payroll period, without treating roster as actual',async()=>{
 const f=creationFixture(),preview=await f.service.prepare(actor,f.reference,f.draft,types.DEFAULT_REVIEW_CONFIG);
 assert.equal(preview.id,intentId);assert.equal(preview.operation,'create');assert.equal(preview.originalNetMinutes,null);assert.equal(preview.deltaMinutes,null);assert.equal(preview.after.netMinutes,360);
 const record=f.records.get(intentId);assert.equal(record.before.planStatusCode,'2');assert.equal(record.reference.operation,'create');assert.equal(Object.hasOwn(record.payload,'ShiftId'),false);assert.equal(record.payload.PlanStatus,'actual');assert.equal(record.payload.BreakCode,'0');assert.equal(f.attempts.length,0);
 assert.throws(()=>rules.correctionReference({...f.reference,date:'2026-10-24'}));assert.throws(()=>rules.correctionReference({...f.reference,operation:'delete'}));
});
test('creating missing hours preserves planning and writes once even after double confirmation',async()=>{
 const f=creationFixture(),planning=JSON.stringify(f.getContext().dataset.planned);
 await f.service.prepare(actor,f.reference,f.draft,types.DEFAULT_REVIEW_CONFIG);
 const results=await Promise.all([f.service.commit(actor,intentId,true),f.service.commit(actor,intentId,true)]);
 assert(results.some(r=>r.state==='applied'));assert.equal(f.attempts.length,1);assert.equal(f.actual.length,1);assert.equal(f.records.get(intentId).observed.id,actor);assert.equal(JSON.stringify(f.getContext().dataset.planned),planning);
 await f.service.commit(actor,intentId,true);assert.equal(f.attempts.length,1);
 await assert.rejects(()=>f.service.prepare(actor,f.reference,f.draft,types.DEFAULT_REVIEW_CONFIG),/ontbreken niet eenduidig/);
});
test('missing hours creation is blocked for present actuals, draft planning and unsupported source details',async()=>{
 for(const setting of [{planned:{PlanStatusCodeId:1}},{planned:{Tasks:[{x:1}]}},{planned:{IsAvailable:true}},{planned:{EmployeeId:null}},{complete:false},{dayState:'closed'},{dayState:'unknown'}]){
  const f=creationFixture(setting);let blocked=false;
  try{const preview=await f.service.prepare(actor,f.reference,f.draft,types.DEFAULT_REVIEW_CONFIG);blocked=preview.id===null;}catch{blocked=true;}
  assert.equal(blocked,true,JSON.stringify(setting));assert.equal(f.attempts.length,0);
 }
 const f=creationFixture();f.actual.push({...f.getContext().raw,ShiftId:actor,PlanStatusCodeId:3,DepartmentId:'77777777-7777-4777-8777-777777777777'});
 await assert.rejects(()=>f.service.prepare(actor,f.reference,f.draft,types.DEFAULT_REVIEW_CONFIG));assert.equal(f.attempts.length,0);
});
test('creation refuses late actual entries, roster edits and neighbouring changes before confirmation',async()=>{
 for(const change of ['actual','planning','neighbour']){
  const f=creationFixture();await f.service.prepare(actor,f.reference,f.draft,types.DEFAULT_REVIEW_CONFIG);
  if(change==='planning')f.setPlanning({Comments:'Wijziging na controle'});
  else f.actual.push({...f.getContext().raw,ShiftId:actor,PlanStatusCodeId:3,...(change==='neighbour'?{StartDateTime:'2026-10-27T13:00:00+01:00',EndDateTime:'2026-10-27T14:00:00+01:00',ShiftHours:1}:{})});
  assert.equal((await f.service.commit(actor,intentId,true)).state,'rejected');assert.equal(f.attempts.length,0);
 }
});
test('creation validates manual times against all actual hours and recomputes claimed proposals',async()=>{
 const f=creationFixture();f.actual.push({...f.getContext().raw,ShiftId:actor,PlanStatusCodeId:3,StartDateTime:'2026-10-27T13:00:00+01:00',EndDateTime:'2026-10-27T14:00:00+01:00',ShiftHours:1});
 const blocked=await f.service.prepare(actor,f.reference,{...f.draft,mode:'manual',end:'2026-10-27T13:30'},types.DEFAULT_REVIEW_CONFIG);assert.equal(blocked.id,null);assert(blocked.blockers.some(s=>s.includes('overlapt')));
 const fresh=creationFixture();await assert.rejects(()=>fresh.service.prepare(actor,fresh.reference,{...fresh.draft,end:'2026-10-27T11:00'},types.DEFAULT_REVIEW_CONFIG),/voorstel/);
});
test('only independent exact creation readback permits success; timeout never retries',async()=>{
 for(const settings of [{ignoreWrite:true},{doubleWrite:true},{readFails:true},{changePlanning:true},{observed:{Comments:'lost'}},{observed:{BreakCode:'2',BreakCodeHours:.5,ShiftHours:5.5}},{observed:{IsApprovedByEmployee:true}}]){
  const f=creationFixture(settings);await f.service.prepare(actor,f.reference,f.draft,types.DEFAULT_REVIEW_CONFIG);
  assert.equal((await f.service.commit(actor,intentId,true)).state,'unknown',JSON.stringify(settings));assert.equal(f.attempts.length,1);
 }
 const f=creationFixture({timeoutAfterWrite:true});await f.service.prepare(actor,f.reference,f.draft,types.DEFAULT_REVIEW_CONFIG);assert.equal((await f.service.commit(actor,intentId,true)).state,'unknown');assert.equal((await f.service.reconcile(actor,intentId)).state,'applied');assert.equal(f.attempts.length,1);
 const rejected=creationFixture({rejected:true});await rejected.service.prepare(actor,rejected.reference,rejected.draft,types.DEFAULT_REVIEW_CONFIG);assert.equal((await rejected.service.commit(actor,intentId,true)).state,'rejected');assert.equal(rejected.actual.length,0);
});
test('new actual adapter omits planned ID, requires full release and sends no retry',async()=>{
 const calls=[],env={TAMIGO_API_KEY:'fixture-token',TAMIGO_HOURS_TEST_SHIFT_ID:shiftId};
 const api=loader({}, {process:{env},fetch:async(url,options)=>{calls.push({url:String(url),...options});return Response.json([{Success:true}]);}})('app/tamigoApi.ts');
 const f=creationFixture(),ctx=f.getContext(),payload=rules.createPayload(ctx.raw,ctx.before,rules.correctionValues(f.draft,ctx.before,options));
 await assert.rejects(()=>api.createTamigoActualShift(payload),/ingeschakeld/);assert.equal(calls.length,0);
 env.TAMIGO_HOURS_WRITE_ENABLED='1';await assert.rejects(()=>api.createTamigoActualShift({...payload,ShiftId:shiftId}),/dienst-ID/);
 for(const code of ['',null])await assert.rejects(()=>api.createTamigoActualShift({...payload,BreakCode:code}),/pauzecode/);
 await api.createTamigoActualShift(payload);assert.equal(calls.length,1);const sent=JSON.parse(calls[0].body);assert.equal(sent.length,1);assert.equal(Object.hasOwn(sent[0],'ShiftId'),false);assert.equal(sent[0].PlanStatus,'actual');assert.equal(sent[0].BreakCode,'0');
});
test('creation context reads planned source, and verifies a new unique actual without losing planning',async()=>{
 const raw=rawShift({PlanStatusCodeId:2}),after=rules.correctionValues(draft({breakCode:'0'}),normalized(raw),options);let actual=[];
 const reader=loader({'../../tamigoApi':{fetchTamigoHoursReviewSource:async input=>input.kind==='departments'?[{DepartmentId:department,Name:'Testwinkel'}]:input.kind==='breakcodes'?rawBreaks:[raw,...actual]}})(base+'correctionContext.ts').readCorrectionContext;
 const ref={shiftId,departmentId:department,date:'2026-10-05',reviewMonth:'2026-10',revision:normalized(raw).sourceRevision,operation:'create'};
 const before=await reader(ref);assert.equal(before.before.planStatusCode,'2');assert.equal(before.dataset.actual.length,0);
 actual=[{...raw,ShiftId:actor,PlanStatusCodeId:3,StartDateTime:after.start,EndDateTime:after.end,BreakCode:'0',ShiftHours:9}];
 const read=await reader({...ref,revision:'verify',verifyEmployeeId:employee,verifyAfter:after});assert.equal(read.before.id,actor);assert.equal(read.dataset.planned[0].id,shiftId);assert.equal(read.dataset.actual.length,1);assert.equal(read.raw.PlanStatusCodeId,3);
 actual=[{...actual[0],ShiftId:shiftId}];
 const shared=await reader({...ref,operation:undefined,revision:normalized(actual[0]).sourceRevision});assert.equal(shared.before.planStatusCode,'3');assert.equal(shared.raw.PlanStatusCodeId,3);
});
