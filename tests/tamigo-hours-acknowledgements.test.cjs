const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function loader(mocks={},globals={}){
  const cache=new Map();
  function load(file){
    file=path.resolve(file);
    if(cache.has(file))return cache.get(file);
    const exports={};cache.set(file,exports);
    const source=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
    vm.runInNewContext(source,{exports,require:name=>{
      if(Object.hasOwn(mocks,name))return mocks[name];
      if(name==='server-only')return {};
      if(name.startsWith('.')||name.startsWith('@/')){
        const resolved=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name);
        return load([resolved,resolved+'.ts',resolved+'.tsx'].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile()));
      }
      return require(name);
    },URL,Response,Request,Date,Intl,Map,Set,AbortSignal,process,structuredClone,...globals});
    return exports;
  }
  return load;
}
const load=loader();
const base='app/management/urencontrole/';
const rules=load(base+'reviewRules.ts'),time=load(base+'reviewTime.ts'),source=load(base+'reviewSource.ts'),types=load(base+'reviewTypes.ts');
const instant=(clock,day='05')=>`2026-10-${day}T${clock}:00+02:00`;
function shift(id,start='08:00',end='16:00',options={}){
  const day=options.day||'05';
  return source.normalizeReviewShift({ShiftId:id,EmployeeId:'employee-1',EmployeeName:'Testpersoon',DepartmentId:'department-a',DepartmentName:'Winkel A',StartDateTime:start===null?null:start.includes('T')?start:instant(start,day),EndDateTime:end===null?null:end.includes('T')?end:instant(end,day),BreakCodeHours:0,Comments:'',Comments2:'',IsProductive:true,PlanStatusCodeId:id.startsWith('p')?2:3,...options},options.requestedDepartment||'department-a',0);
}
function dataset(planned,actual,options={}){return {month:'2026-10',generatedAt:'2026-11-02T12:00:00Z',sourceVersion:'test',departments:[{id:'department-a',name:'Winkel A'}],planned,actual,coverage:{planned:['department-a','department-b'],actual:['department-a','department-b']},checks:[],...options};}
function result(p,a,config=types.DEFAULT_REVIEW_CONFIG){return rules.buildHoursReview(dataset(p?[p]:[],a?[a]:[]),config).find(row=>row.actual);}
function flags(row,type){return row.flags.filter(flag=>flag.type===type);}
function times(row){return [time.formatTime(row.proposal?.start),time.formatTime(row.proposal?.end)];}


const acknowledgement=load(base+'reviewAcknowledgements.ts');
const presentation=load(base+'reviewPresentation.ts');
const revision=acknowledgement.reviewAcknowledgementRevision;
const mark=row=>({rowId:row.id,revision:revision(row),reviewedAt:'2026-11-30T12:00:00Z',actorName:'Beheerder'});
test('acknowledgement removes only the reviewed row from attention, retaining it in reviewed and all',()=>{
 const row=result(shift('p1'),shift('a1','07:50')),other=result(shift('p2'),shift('a2','07:50'));
 const records={available:true,records:[mark(row)]};
 const reviewedIds=new Set([row,other].filter(r=>acknowledgement.acknowledgementForRow(r,records)).map(r=>r.id));
 const snapshot=JSON.stringify([row,other]);const selected=presentation.selectReviewRows([row,other],{reviewedIds});
 assert.equal(selected.counts.attention,1);assert.equal(selected.counts.reviewed,1);assert.equal(selected.rows[0].id,other.id);
 assert.equal(presentation.selectReviewRows([row,other],{reviewedIds,view:'reviewed'}).rows[0].id,row.id);
 assert.equal(presentation.selectReviewRows([row,other],{reviewedIds,view:'all'}).rows.length,2);
 assert.equal(presentation.selectReviewRows([row,other],{reviewedIds:new Set()}).counts.attention,2);
 assert.equal(JSON.stringify([row,other]),snapshot);
});
test('changed times, pause, comments, planning, flags, proposal and overlap invalidate the mark',()=>{
 const row=result(shift('p1'),shift('a1','07:50'));const overview={available:true,records:[mark(row)]};
 const variants=[r=>r.actual.start.iso='2026-10-05T06:15:00Z',r=>r.actual.breakMinutes=15,r=>r.actual.comments[0]='nieuwe toelichting',r=>r.planned.end.iso='2026-10-05T15:00:00Z',r=>r.flags.push({type:'overlap',message:'nieuwe overlap'}),r=>r.proposal.end='2026-10-05T15:00:00Z',r=>r.overlaps=[{shift:shift('a2'),minutes:30,duplicate:false}]];
 for(const mutate of variants){const changed=structuredClone(row);mutate(changed);assert.equal(acknowledgement.acknowledgementForRow(changed,overview),null);}
 assert.equal(acknowledgement.acknowledgementForRow(row,{available:false,records:overview.records}),null);
 const stable=structuredClone(row);stable.flags.reverse();stable.actual.sourceRevision='new raw formatting';
 assert.equal(revision(stable),revision(row));
});
test('a planning-only row can be reviewed without creating actual hours; future, unknown employee and incomplete reads cannot',()=>{
 const data=dataset([shift('p1')],[]);const row=rules.buildHoursReview(data,types.DEFAULT_REVIEW_CONFIG)[0];
 assert.equal(row.actual,null);assert.equal(acknowledgement.canAcknowledgeRow(row,data),true);
 assert.equal(acknowledgement.canAcknowledgeRow(row,{...data,coverage:{planned:[],actual:[]}}),false);
 assert.equal(acknowledgement.canAcknowledgeRow({...row,status:'nog_gepland'},data),false);
 assert.equal(acknowledgement.canAcknowledgeRow({...row,planned:{...row.planned,employeeId:null}},data),false);
 assert.equal(acknowledgement.canAcknowledgeRow(row,{...data,correctionAudit:{available:false,corrections:[]}}),false);
});
function endpoint(overrides={}){
 const data=dataset([shift('p1')],[shift('a1','07:50')]);const row=rules.buildHoursReview(data,types.DEFAULT_REVIEW_CONFIG).find(r=>r.actual);
 const writes=[],undo=[],reads=[];
 const route=loader({
  '@/app/lib/auth/session':{getCurrentProfile:async()=>overrides.denied?null:{id:'manager',full_name:'Beheerder'}},
  '@/app/lib/auth/access':{hasFullAccess:p=>!!p},
  '@/app/management/urencontrole/reviewServer':{getTamigoHoursReviewMonth:async()=>{reads.push('read');return overrides.data||data;}},
  '@/app/management/urencontrole/correctionStorage':{correctionAuditOverview:async()=>({available:true,corrections:[]})},
  '@/app/management/urencontrole/acknowledgementStorage':{saveAcknowledgement:async(...args)=>{if(overrides.failSave)throw Error('private database error');writes.push(args);},revokeAcknowledgement:async(...args)=>undo.push(args)},
 },{TextEncoder})( 'app/api/tamigo-hours-review/acknowledgements/route.ts');
 const body={action:'acknowledge',rowId:row.id,revision:revision(row),month:'2026-10',period:'calendar',config:types.DEFAULT_REVIEW_CONFIG};
 const request=(b=body,headers={})=>new Request('https://app.example/api/tamigo-hours-review/acknowledgements',{method:'POST',headers:{origin:'https://app.example','content-type':'application/json',...headers},body:JSON.stringify(b)});
 return {route,body,request,writes,undo,reads};
}
test('server rereads exact source before saving manager and timestamp, with no Tamigo write path',async()=>{
 const f=endpoint();const response=await f.route.POST(f.request());assert.equal(response.status,200);
 assert.equal(f.reads.length,1);assert.equal(f.writes.length,1);const saved=(await response.json()).record;
 assert.equal(saved.actorName,'Beheerder');assert.equal(saved.revision,f.body.revision);assert(Number.isFinite(Date.parse(saved.reviewedAt)));
 const code=fs.readFileSync('app/api/tamigo-hours-review/acknowledgements/route.ts','utf8');assert(!code.includes('updateTamigoActualShift'));
});
test('stale source, missing permission, cross-origin and failed storage never report a saved mark',async()=>{
 for(const [options,bodyChange,headers,status] of [[{}, {revision:'old'}, {},409],[{denied:true},{},{},403],[{},{},{origin:'https://elsewhere.example'},403],[{failSave:true},{},{},503]]){
  const f=endpoint(options);const response=await f.route.POST(f.request({...f.body,...bodyChange},headers));assert.equal(response.status,status);assert.equal(f.writes.length,0);assert(!(await response.text()).includes('private database error'));
 }
});
test('undo targets the selected revision and timestamp without rereading or writing Tamigo',async()=>{
 const f=endpoint();const reviewedAt='2026-11-30T12:00:00Z';const response=await f.route.POST(f.request({...f.body,action:'undo',reviewedAt}));
 assert.equal(response.status,200);assert.equal(f.reads.length,0);assert.equal(f.writes.length,0);assert.deepEqual(f.undo[0],[f.body.rowId,f.body.revision,reviewedAt,'manager']);
});
