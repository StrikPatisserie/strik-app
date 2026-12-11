const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
function loader(file, stubs = {}, cache = {}, env = {}) {
  file = path.resolve(file); if (cache[file]) return cache[file];
  const exports = {}; cache[file] = exports;
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, URL, Request, Response, Buffer, Date: stubs.Date || Date, Intl, AbortSignal, structuredClone, setTimeout, process: { env }, fetch: stubs.fetch || fetch, require(name) {
    if (name in stubs) return stubs[name]; if (name === 'server-only') return {};
    if (name.startsWith('.')) return loader(path.resolve(path.dirname(file), name + '.ts'), stubs, cache, env);
    return require(name);
  } }, { filename: file }); return exports;
}
const m=loader('app/oliebollenshop/model.ts'), edits=loader('app/oliebollenshop/edits.ts'), mail=loader('app/oliebollenshop/mail.ts');
const config=m.emptyConfig(2026);
const input={name:'Testklant',phone:'0612345678',email:'test@example.invalid',slot:'after14',quantities:{naturel:5,rozijnen:5},bonusProductId:'naturel'};
const initial=source=>m.addOrder(m.emptyStore(2026,'lent'),input,config,{id:randomUUID(),mailId:randomUUID(),fingerprint:'original-receipt',source,at:'2026-12-10T09:00:00Z',actor:'Test'});
const update=(s,target=s,raw={...input,quantities:{naturel:20,rozijnen:5}},notify=false)=>edits.editedStates(s,target,s.orders[0].id,s.orders[0].revision,raw,notify,config,randomUUID(),'2026-12-10T10:00:00Z','Test');
test('online and store edits preserve identity and recompute paid/free quantities and reservations',()=>{
 for(const source of ['online','winkel']) {
  const s=initial(source), r=update(s), o=r.order;
  assert.equal(o.id,s.orders[0].id); assert.equal(o.number,s.orders[0].number); assert.equal(o.source,source);assert.equal(o.fingerprint,'original-receipt');
  assert.equal(o.totalCents,3750);assert.equal(o.lines[0].quantity,22);assert.equal(o.lines[0].freeQuantity,2);
  assert.equal(m.inventory(r.source,config.products).find(p=>p.id==='naturel').reserved,22);
  assert.equal(o.changeMailStatus,'none');assert.equal(o.detailsVersion,1);assert.equal(s.orders[0].totalCents,1500);
 }
});
test('moving an order to another day changes reservations, change mail and reminder day; extra stock stays on its own day', () => {
 const s=initial('online'); delete s.orders[0].pickupDate;
 const date='2026-12-29', old='2026-12-31';
 const moved=update(s,m.emptyStore(2026,'heyendaal'),{...input,pickupDate:date,slot:'after12'},true);
 assert.equal(m.storeForDate(moved.source,old).orders.filter(o=>!o.movedTo).length,0);
 assert.equal(m.storeForDate(moved.target,date).orders.length,1);
 assert(mail.changeMail(moved.order,moved.target).html.includes('29 december 2026'));
 assert.equal(update(moved.target,moved.target,{...input,slot:'after12',name:'Andere naam'}).order.pickupDate,date);
 const stock=m.applyCommand(moved.target,{kind:'extra',pickupDate:date,revision:moved.target.revision,quantities:{naturel:30}},config,randomUUID(),'2026-12-20T12:00:00Z','Test');
 assert.equal(m.storeForDate(stock,date).extra.naturel,30);
 assert.equal(m.storeForDate(stock,old).extra.naturel,undefined);
});
test('editing older afternoon orders preserves the agreed slot only on the original pickup day', () => {
 const source = initial('online'); const order = source.orders[0];
 order.pickupDate='2026-12-28';
 const edited = update(source,source,{...input,name:'Nieuwe naam'});
 assert.equal(edited.order.pickupHours,'Tussen 14:00 en 16:30');
 assert.throws(() => update(source,source,{...input,pickupDate:'2026-12-29'}), /tijdvak/);
 assert.equal(update(source,source,{...input,slot:'after12'}).order.pickupHours,'Vanaf 12:00 tot 16:30');
});
test('store move updates both lists, preserves receipt, and moving back creates one active order',()=>{
 const s=initial('online'), first=update(s,m.emptyStore(2026,'heyendaal'));
 assert.equal(first.source.orders[0].movedTo,'heyendaal');assert.equal(first.source.orders[0].fingerprint,'original-receipt');
 assert.equal(m.inventory(first.source,config.products).reduce((n,p)=>n+p.reserved,0),0);
 assert.equal(m.inventory(first.target,config.products).reduce((n,p)=>n+p.reserved,0),27);
 const second=update(first.target,first.source,{...input,slot:'10-12'});
 assert.equal(second.target.orders.length,1);assert.equal(second.target.orders[0].movedTo,undefined);assert.equal(second.source.orders[0].movedTo,'lent');
 assert.equal(second.target.orders[0].number,s.orders[0].number);
});
test('editing does not silently reprice an existing product, and new product uses configured price',()=>{
 const s=initial('winkel'), changed={...config,products:config.products.map(p=>({...p,priceCents:p.id==='naturel'?200:p.priceCents}))};
 const result=edits.editedStates(s,s,s.orders[0].id,1,{...input,quantities:{naturel:12,appelbeignet:2}},true,changed,randomUUID(),'2026-12-10T10:00:00Z','Test');
 assert.equal(result.order.lines[0].priceCents,150);assert.equal(result.order.totalCents,2370);
 assert.equal(result.order.changeMailStatus,'pending');
});
test('stale or closed orders and missing notification address cannot be edited',()=>{
 for(const status of ['collected','cancelled']){const s=initial('online');s.orders[0].status=status;assert.throws(()=>update(s),/open bestellingen/);}
 const s=initial('winkel');assert.throws(()=>edits.editedStates(s,s,s.orders[0].id,0,input,false,config,randomUUID(),'2026-12-10T10:00:00Z','Test'),/intussen gewijzigd/);
 assert.throws(()=>update(s,s,{...input,email:''},true),/e-mailadres/);
 assert.throws(()=>update(s,s,input),/geen wijzigingen/);
});
test('a changed order resets its reminder and the change mail clearly replaces the old receipt',()=>{
 const s=initial('online');s.orders[0].reminderStatus='sent';s.orders[0].reminderSentAt='2026-12-31T10:00:00Z';
 const r=update(s,s,{...input,slot:'10-12'},true), msg=mail.changeMail(r.order,r.source);
 assert.equal(r.order.reminderStatus,undefined);assert.equal(r.order.reminderSentAt,undefined);
 assert.match(msg.subject,/gewijzigd/);assert.match(msg.html,/vervangt je eerdere bevestiging/);assert.match(msg.html,/Tussen 10:00 en 12:00/);
});
class StorageError extends Error{constructor(status){super('Storage error');this.status=status;}}
function harness(options={}){
 const start=initial('online'), data=new Map([['oliebollen:orders:2026:lent',start]]), receipts=new Map(), calls=[];
 const stubs={
  '../lib/supabase/admin':{createAdminClient:()=>({rpc:async(_name,{p_documents})=>{
   if(options.beforeCommit) await options.beforeCommit(data,p_documents);
   for(const d of p_documents)if((data.get(d.key)?.revision||0)!==d.expected)return{error:{code:'40001'}};
   p_documents.forEach(d=>data.set(d.key,structuredClone(d.value)));
   if(options.afterCommit) await options.afterCommit(data,p_documents);
   return{error:null};
  }})},
  '../productie/documents.server':{ProductionStoreError:StorageError},
  '../productie/operationalStore.server':{
   readOperational:async(key,empty)=>structuredClone(data.get(key)||empty),
   saveOperational:async(key,revision,next)=>{await new Promise(r=>setTimeout(r,0));if((data.get(key)?.revision||0)!==revision)throw new StorageError(409);data.set(key,structuredClone(next));}
  },
  fetch:async(_url,init)=>{
   const p=JSON.parse(init.body);calls.push(p);
   assert([...data.values()].some(j=>j.id===p.id&&j.html===p.html&&j.email===p.email),'Mail consent and exact snapshot persisted before sending');
   if(receipts.has(p.id))assert.equal(receipts.get(p.id),JSON.stringify(p));else receipts.set(p.id,JSON.stringify(p));
   if(options.timeout&&calls.length===1)throw Error('Lost delivery receipt');
   return Response.json({sent:true});
  }
 };
 const api=loader('app/oliebollenshop/edits.server.ts',stubs,{}, {WORDPRESS_USERNAME:'test',WORDPRESS_APPLICATION_PASSWORD:'test'});
 const id=randomUUID();
 return{api,data,receipts,calls,id,start,edit:(notify=false,target='lent',raw={...input,quantities:{naturel:20}})=>api.editOrder(config,'lent',target,start.orders[0].id,1,raw,notify,id,'00000000-0000-4000-8000-000000000001','Test'),send:(target='lent')=>api.sendOrderChange(2026,target,start.orders[0].id,id)};
}
test('saving without consent never sends; retry preserves the order and rejects changed payload',async()=>{
 const h=harness();await h.edit();assert.equal(await h.send(),'none');assert.equal(h.calls.length,0);
 await h.edit();assert.equal(h.data.get('oliebollen:orders:2026:lent').orders[0].revision,2);
 await assert.rejects(h.edit(true),/andere wijziging/);
});
test('lost mail response and concurrent retries use one durable message',async()=>{
 const h=harness({timeout:true});await h.edit(true,'heyendaal');
 assert.equal(await h.send('heyendaal'),'failed');await Promise.all([h.send('heyendaal'),h.send('heyendaal')]);
 assert.equal(h.receipts.size,1);assert.equal(h.data.get('oliebollen:orders:2026:heyendaal').orders[0].changeMailStatus,'sent');
 assert.equal(h.calls[0].email,input.email);assert(h.calls[0].html.includes('Heyendaal'));
});
test('a concurrent pickup prevents an edit from overwriting the collected status',async()=>{
 let once=true;const h=harness({beforeCommit:data=>{if(once){once=false;const s=data.get('oliebollen:orders:2026:lent');s.revision++;s.orders[0].revision++;s.orders[0].status='collected';}}});
 await assert.rejects(h.edit(true),/open bestellingen/);assert.equal(h.calls.length,0);assert.equal(h.data.size,1);
});
test('network loss after atomic commit is safely recoverable without a second order or consent',async()=>{
 let once=true;const h=harness({afterCommit:()=>{if(once){once=false;throw Error('Response lost');}}});
 await assert.rejects(h.edit(true,'heyendaal'));await h.edit(true,'heyendaal');await h.send('heyendaal');
 assert.equal(h.receipts.size,1);assert.equal(h.data.get('oliebollen:orders:2026:heyendaal').orders.filter(o=>!o.movedTo).length,1);
});
test('changed configuration is rejected before saving an edit',async()=>{
 const h=harness();
 await assert.rejects(h.api.editOrder(config,'lent','lent',h.start.orders[0].id,1,{...input,name:'Andere naam'},false,randomUUID(),'00000000-0000-4000-8000-000000000001','Test',config.revision+1),/prijzen zijn intussen veranderd/);
 assert.equal(h.data.size,1);
});
function routeHarness(profile){
 const calls=[], sent=[];
 const api=loader('app/api/oliebollenshop/manage/route.ts',{
  '../../../lib/auth/session':{getCurrentProfile:async()=>profile},
  '../../../oliebollenshop/server':{readConfig:async()=>config, requestBody:r=>r.json(), json:Response.json, errorResponse:e=>Response.json({message:e.message},{status:e.status||500})},
  '../../../oliebollenshop/edits.server':{
   editOrder:async(...args)=>{calls.push(args);return {status:args[6]?'pending':'none',id:args[7],store:args[2],orderId:args[3]};},
   sendOrderChange:async(...args)=>{sent.push(args);return 'sent';}
  }
 });
 return{calls,sent,post:body=>api.POST(new Request('https://app.strik-patisserie.nl/api/oliebollenshop/manage',{method:'POST',headers:{'content-type':'application/json',origin:'https://app.strik-patisserie.nl'},body:JSON.stringify({action:'edit',year:2026,store:'lent',targetStore:'lent',orderId:'test',orderRevision:1,order:input,id:randomUUID(),configRevision:config.revision,...body})}))};
}
const staff={id:'staff',email:'strikpatisserielent@gmail.com',full_name:'Lent',active:true,role:'winkel',store:'lent',permissions:{}};
test('edit endpoint requires explicit mail choice and enforces source and destination store access',async()=>{
 for(const profile of [null,{...staff,active:false}]){const h=routeHarness(profile);assert.equal((await h.post({notify:false})).status,403);assert.equal(h.calls.length,0);}
 for(const notify of [undefined,null,'true']){const h=routeHarness(staff);assert.equal((await h.post({notify})).status,400);assert.equal(h.calls.length,0);}
 for(const change of [{store:'heyendaal'},{targetStore:'heyendaal'}]){const h=routeHarness(staff);assert.equal((await h.post({...change,notify:false})).status,403);assert.equal(h.calls.length,0);}
 const own=routeHarness(staff);assert.equal((await own.post({notify:false})).status,200);assert.equal(own.calls.length,1);assert.equal(own.sent.length,0);
 const manager=routeHarness({...staff,email:'roos@strik-patisserie.nl',role:'manager'});const response=await manager.post({targetStore:'heyendaal',notify:true});
 assert.equal(response.status,200);assert.equal(manager.sent.length,1);assert.equal(manager.sent[0][1],'heyendaal');assert.equal((await response.json()).changeMailStatus,'sent');
});
