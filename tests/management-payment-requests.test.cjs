const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function loader(mocks={},globals={}){const cache=new Map();function load(file){file=path.resolve(file);if(cache.has(file))return cache.get(file);const exports={};cache.set(file,exports);const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;vm.runInNewContext(code,{exports,require:name=>{if(Object.hasOwn(mocks,name))return mocks[name];if(name==='server-only')return{};if(name.startsWith('.')||name.startsWith('@/')){const p=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name);return load(fs.existsSync(p+'.ts')?p+'.ts':p+'.tsx');}return require(name);},Date,Intl,URL,Request,Response,AbortSignal,Buffer,process,structuredClone,...globals});return exports;}return load;}
const base='app/management/betaalverzoeken/',load=loader(),rules=load(base+'paymentRequests.ts'),{createPaymentService}=load(base+'paymentService.ts');
const id='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222';
const input={id,email:'klant@example.invalid',amount:'25,50',description:'Taart'};
function fixture(){let now=Date.parse('2026-10-29T08:00:00Z');const rows=new Map(),sent=[],links=[];const settings={};
 const store={async insert(values,actorId){if(rows.has(values.id))return{created:false,row:structuredClone(rows.get(values.id))};const row={...values,actor_id:actorId,created_at:new Date(now).toISOString(),sent_at:null,paid_at:null,checked_at:null,check_error:null,last_error:null,link_state:'creating',mollie_link_id:null,checkout_url:null,mode:null,customer_mail_id:'33333333-3333-4333-8333-333333333333',customer_mail_state:'pending',customer_mail_attempt_at:null,reminder_mail_id:'44444444-4444-4444-8444-444444444444',reminder_mail_state:'pending',reminder_mail_attempt_at:null,reminded_at:null,mail_version:2,settlement_method:null,manual_paid_by:null,manual_paid_note:null,link_archived_at:null,archive_error:null,customer_reminder_mail_id:'55555555-5555-4555-8555-555555555555',customer_reminder_mail_state:'pending',customer_reminder_mail_attempt_at:null,customer_reminder_requested_at:null,customer_reminder_requested_by:null,customer_reminder_sent_at:null,customer_reminder_due_at:null,followup_mail_id:'66666666-6666-4666-8666-666666666666',followup_mail_state:'pending',followup_mail_attempt_at:null,followup_sent_at:null};rows.set(values.id,row);return{created:true,row:structuredClone(row)};},async get(id){if(!rows.has(id))throw Error('not found');return structuredClone(rows.get(id));},async update(id,values){Object.assign(rows.get(id),values);return this.get(id);},async recordPaid(id,values){if(!rows.get(id).paid_at)return this.update(id,values);return this.get(id);},async claimMail(row,kind,at){const field=kind+'_mail_state',attempt=kind+'_mail_attempt_at',current=rows.get(row.id);if(current[field]!==row[field]||current.paid_at||current[field]==='sent'||current[field]==='sending'&&Date.parse(at)-Date.parse(current[attempt])<600000)return null;return this.update(row.id,{[field]:'sending',[attempt]:at});}};
 const deps={store,now:()=>now,async createLink(row){links.push(row.id);if(settings.linkFails)throw Error('timeout');return{mollie_link_id:'pl_Test123',checkout_url:'https://payment-links.mollie.com/payment/Test123',mode:'test'};},async archiveLink(){if(settings.archiveFails)throw Error('archive failed');settings.archived=(settings.archived||0)+1;},async readPaidAt(){if(settings.onRead)await settings.onRead();if(settings.readFails)throw Error('upstream failed');return settings.paidAt||null;},async send(row,kind){sent.push({id:row[kind+'_mail_id'],kind});if(settings.mailFails)throw Error('timeout after receipt');}};
 return{service:createPaymentService(deps),deps,store,rows,sent,links,settings,advance:days=>{now+=days*86400000;}};
}
test('amount validation uses exact cents, rejects malformed amounts and header-injected addresses',()=>{assert.equal(rules.parseAmount('25,50'),2550);assert.equal(rules.parseAmount('0.01'),1);for(const value of ['0','-1','1e3','1.234','1,2,3','100000.01'])assert.throws(()=>rules.parseAmount(value));assert.throws(()=>rules.paymentInput({...input,email:'x@example.invalid\nBcc:other@example.invalid'}));assert.equal(rules.paymentInput({...input,description:''}).description,'Betaalverzoek Strik Patisserie');});
test('double clicks and retries create and mail only one payment link',async()=>{const f=fixture();await Promise.all([f.service.create(actor,input),f.service.create(actor,input)]);await f.service.create(actor,input);assert.equal(f.links.length,1);assert.equal(f.sent.length,1);assert.equal(f.sent[0].kind,'customer');assert.equal((await f.store.get(id)).customer_mail_state,'sent');await assert.rejects(()=>f.service.create(actor,{...input,amount:'26'}));});
test('an unconfirmed link creation remains recorded and is never automatically recreated or mailed',async()=>{const f=fixture();f.settings.linkFails=true;const row=await f.service.create(actor,input);assert.equal(row.link_state,'uncertain');await f.service.create(actor,input);await f.service.process(id);assert.equal(f.links.length,1);assert.equal(f.sent.length,0);});
test('mail retry retains the same durable transport ID and never creates a second Mollie link',async()=>{const f=fixture();f.settings.mailFails=true;await f.service.create(actor,input);assert.equal((await f.store.get(id)).customer_mail_state,'failed');f.settings.mailFails=false;await f.service.process(id);assert.equal(f.links.length,1);assert.equal(f.sent.length,2);assert.equal(f.sent[0].id,f.sent[1].id);assert.equal((await f.store.get(id)).customer_mail_state,'sent');});
test('one internal warning is eligible at fourteen days since sending, never before or for paid requests',async()=>{const f=fixture();await f.service.create(actor,input);f.advance(13.999);await f.service.process(id);assert.equal(f.sent.length,1);f.advance(.001);await Promise.all([f.service.process(id),f.service.process(id)]);await f.service.process(id);assert.equal(f.sent.filter(mail=>mail.kind==='reminder').length,1);assert((await f.store.get(id)).reminded_at);const g=fixture();await g.service.create(actor,input);g.advance(15);g.settings.paidAt='2026-11-01T10:00:00Z';await g.service.process(id);assert.equal(g.sent.length,1);assert.equal((await g.store.get(id)).paid_at,g.settings.paidAt);});
test('a failed Mollie read never sends an overdue warning and leaves an explicit check error',async()=>{const f=fixture();await f.service.create(actor,input);f.advance(16);f.settings.readFails=true;await assert.rejects(()=>f.service.process(id));assert.equal(f.sent.length,1);assert((await f.store.get(id)).check_error);assert((await f.store.get(id)).checked_at);});
test('the customer mail has a branded payment button and internal warning links only to management',async()=>{const f=fixture();const row=await f.service.create(actor,{...input,description:'Taart <script>alert(1)</script>'});const customer=rules.paymentMail(row);assert(customer.html.includes('Veilig betalen'));assert(customer.html.includes('&lt;script&gt;'));assert(!customer.html.includes('<script>'));assert(customer.html.includes(row.checkout_url));const internal=rules.paymentMail(row,true);assert.match(internal.subject,/twee weken open/);assert(internal.html.includes('management/betaalverzoeken'));assert(!internal.html.includes(row.checkout_url));});
function apiRoutes(profile){let calls=0;const route=loader({'@/app/lib/auth/session':{getCurrentProfile:async()=>profile},'@/app/lib/auth/access':{hasFullAccess:p=>p?.active&&['admin','manager','management'].includes(p.role)},'@/app/management/betaalverzoeken/paymentServer':{paymentService:{create:async()=>{calls++;return{};}},paymentSummary:r=>r,paymentDb:()=>{throw Error('db should not run');},paymentStore:{}},'@/app/management/betaalverzoeken/paymentRequests':rules})('app/api/management-payment-requests/route.ts');return{route,count:()=>calls};}
test('only managers can read or send and create requires same origin and valid JSON',async()=>{for(const profile of [null,{active:true,role:'winkel'},{active:false,role:'manager'}]){const f=apiRoutes(profile);assert.equal((await f.route.GET(new Request('https://app.test/api/management-payment-requests'))).status,403);assert.equal((await f.route.POST(new Request('https://app.test/api/management-payment-requests',{method:'POST'}))).status,403);assert.equal(f.count(),0);}const f=apiRoutes({active:true,role:'manager'});const request=origin=>new Request('https://app.test/api/management-payment-requests',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({action:'create',...input})});assert.equal((await f.route.POST(request('https://bad.test'))).status,403);assert.equal((await f.route.POST(request('https://app.test'))).status,200);assert.equal(f.count(),1);});
test('webhook rejects a bad token and re-reads Mollie instead of trusting the reported paid status',async()=>{const ids=[];const route=loader({'@/app/management/betaalverzoeken/paymentServer':{validPaymentWebhook:(id,t)=>t==='valid',paymentService:{sync:async id=>ids.push(id)}},'@/app/management/betaalverzoeken/paymentRequests':rules})('app/api/management-payment-requests/webhook/route.ts');for(const token of ['invalid','valid']){const response=await route.POST(new Request(`https://app.test/api/management-payment-requests/webhook?request=${id}&token=${token}`,{method:'POST',body:JSON.stringify({paidAt:'forged'})}));assert.equal(response.status,token==='valid'?200:401);}assert.deepEqual(ids,[id]);});
test('cron does not process or send anything without its secret',async()=>{let calls=0;const route=loader({'@/app/management/betaalverzoeken/paymentServer':{processPaymentRequests:async()=>{calls++;return{checked:0,failed:0};}}},{process:{env:{CRON_SECRET:'test-secret'}}})('app/api/management-payment-requests/cron/route.ts');assert.equal((await route.GET(new Request('https://app.test/api/management-payment-requests/cron'))).status,403);assert.equal(calls,0);assert.equal((await route.GET(new Request('https://app.test/api/management-payment-requests/cron',{headers:{authorization:'Bearer test-secret'}}))).status,200);assert.equal(calls,1);});

test('payment link swap blocks in-flight, paid and unverified attempts and shows only the active total',async()=>{
 const f=fixture();await f.service.create(actor,input);const original=await f.store.get(id);
 let list={_embedded:{payments:[]},_links:{next:null}},archived=false;
 const server=loader({
  '../../lib/supabase/admin':{createAdminClient:()=>({})},
  '../../lib/supabase/config':{getSiteUrl:()=> 'https://app.test'},
  '../../lib/weddingServer':{},
  '../../api/bruidstaart-payment-request/mollieServer':{getMollieApiKey:()=> 'test_fixture'},
  './paymentService':{...load(base+'paymentService.ts'),createPaymentService:deps=>({deps})},
 },{fetch:async(url,options)=>{
  assert.equal(options.method,'GET');
  if(url.endsWith('/pl_Test123/payments?limit=250'))return Response.json(list);
  assert.match(url,/\/pl_Test123$/);
  return Response.json({id:'pl_Test123',mode:'test',amount:{currency:'EUR',value:'25.50'},reusable:false,paidAt:null,archived});
 }})(base+'paymentServer.ts');
 const deps=server.paymentService.deps;
 await assert.rejects(()=>deps.checkOriginal(original,true),/staat nog open/);
 for(const status of ['open','pending','authorized','paid','unknown']){
  list._embedded.payments=[{status}];
  await assert.rejects(()=>deps.checkOriginal(original,false),/loopt mogelijk/);
 }
 list._embedded.payments=[{status:'failed'},{status:'canceled'},{status:'expired'}];
 list._links.next={href:'more'};
 await assert.rejects(()=>deps.checkOriginal(original,false),/loopt mogelijk/);
 list._links.next=null;archived=true;
 assert.equal((await deps.checkOriginal(original,true)).archived,true);
 const interim={...original,fee_link_id:'pl_new',fee_checkout_url:'https://example.invalid/new'};
 assert.equal(server.paymentSummary(interim).checkout_url,null);
 const active={...interim,fee_applied_at:new Date().toISOString(),fee_cents:2500};
 assert.equal(server.paymentSummary(active).amount_cents,5050);
 assert.equal(server.paymentSummary(active).checkout_url,interim.fee_checkout_url);
 assert.equal(server.paymentSummary({...active,paid_at:new Date().toISOString()}).checkout_url,null);
});
test('real Mollie adapter validates identity, amount and checkout host and signs a request-scoped webhook',async()=>{
 const f=fixture();await f.service.create(actor,input);const row=await f.store.get(id);const calls=[],mails=[];
 let reply={id:'pl_Test123',mode:'test',amount:{currency:'EUR',value:'25.50'},reusable:false,paidAt:null,_links:{paymentLink:{href:'https://payment-links.mollie.com/payment/Test123'}}};
 const server=loader({
  '../../lib/supabase/admin':{createAdminClient:()=>({})},
  '../../lib/supabase/config':{getSiteUrl:()=> 'https://app.test'},
  '../../lib/weddingServer':{weddingWordPress:async(path,body)=>{mails.push(body);return{sent:true};}},
  '../../api/bruidstaart-payment-request/mollieServer':{getMollieApiKey:()=> 'test_fixture'},
  './paymentService':{createPaymentService:deps=>({deps})},
 },{fetch:async(url,options)=>{calls.push({url,options});return Response.json(reply);}})(base+'paymentServer.ts');
 const deps=server.paymentService.deps;
 const link=await deps.createLink(row);assert.equal(link.mollie_link_id,'pl_Test123');
 assert.equal(calls[0].options.headers['Idempotency-Key'],id);const body=JSON.parse(calls[0].options.body);assert.equal(body.reusable,false);assert.equal(body.amount.value,'25.50');
 const webhook=new URL(body.webhookUrl);assert.equal(webhook.pathname,'/api/management-payment-requests/webhook');assert(server.validPaymentWebhook(id,webhook.searchParams.get('token')));assert(!server.validPaymentWebhook(actor,webhook.searchParams.get('token')));
 reply={...reply,_links:{paymentLink:{href:'https://bad.example/payment'}}};await assert.rejects(()=>deps.createLink(row));
 reply={...reply,amount:{currency:'EUR',value:'25.51'}};await assert.rejects(()=>deps.readPaidAt(row));
 const paidAt=new Date(Date.now()-60000).toISOString();reply={...reply,amount:{currency:'EUR',value:'25.50'},paidAt};assert.equal(await deps.readPaidAt(row),paidAt);
 reply={...reply,paidAt:null,archived:true};await assert.rejects(()=>deps.readPaidAt(row));
 reply={...reply,archived:false,expiresAt:'2020-01-01T00:00:00Z'};await assert.rejects(()=>deps.readPaidAt(row));
 reply={...reply,archived:true};await deps.archiveLink(row);assert.equal(calls.at(-1).options.method,'PATCH');assert.deepEqual(JSON.parse(calls.at(-1).options.body),{archived:true});
 await deps.send(row,'customer');await deps.send(row,'reminder');await deps.send(row,'customer_reminder');await deps.send(row,'followup');assert.equal(mails[2].template,'CUSTOMER_REMINDER');assert.equal(mails[2].id,row.customer_reminder_mail_id);assert.equal(mails[3].template,'INTERNAL_CONFIRMATION');assert.equal(mails[3].id,row.followup_mail_id);assert.equal(mails[0].template,'CUSTOMER_CONFIRMATION');assert.equal(mails[0].id,row.customer_mail_id);assert.equal(mails[1].template,'INTERNAL_CONFIRMATION');assert.equal(mails[1].id,row.reminder_mail_id);assert.notEqual(mails[0].id,mails[1].id);
});
test('one click sends one customer reminder only after two weeks; follow-up is once after a full further week',async()=>{
 const f=fixture();await f.service.create(actor,input);f.advance(13.99);await assert.rejects(()=>f.service.remindCustomer(id,actor));assert.equal(f.sent.length,1);
 f.advance(.01);await Promise.all([f.service.remindCustomer(id,actor),f.service.remindCustomer(id,actor)]);await f.service.remindCustomer(id,actor);
 let row=await f.store.get(id);assert.equal(f.sent.filter(x=>x.kind==='customer_reminder').length,1);assert.equal(Date.parse(row.customer_reminder_due_at)-Date.parse(row.customer_reminder_sent_at),7*rules.DAY);assert.equal(row.customer_reminder_requested_by,actor);
 f.advance(6.999);await f.service.process(id);assert(!f.sent.some(x=>x.kind==='followup'));f.advance(.001);await Promise.all([f.service.process(id),f.service.process(id)]);await f.service.process(id);assert.equal(f.sent.filter(x=>x.kind==='followup').length,1);assert((await f.store.get(id)).followup_sent_at);
});
test('failed reminder uses its stable receipt on cron retry; no customer reminder happens without a click',async()=>{
 const f=fixture();await f.service.create(actor,input);f.advance(15);await f.service.process(id);assert(!f.sent.some(x=>x.kind==='customer_reminder'));
 f.settings.mailFails=true;await f.service.remindCustomer(id,actor);let row=await f.store.get(id);assert.equal(row.customer_reminder_mail_state,'failed');assert.equal(row.customer_reminder_due_at,null);
 f.settings.mailFails=false;await f.service.process(id);const reminders=f.sent.filter(x=>x.kind==='customer_reminder');assert.equal(reminders.length,2);assert.equal(reminders[0].id,reminders[1].id);row=await f.store.get(id);assert.equal(row.customer_reminder_mail_state,'sent');
});
test('bank and store payments are audited, close the link and stay paid on later syncs and cron runs',async()=>{
 for(const method of ['bank','store']){const f=fixture();await f.service.create(actor,input);const row=await f.service.markPaid(id,actor,method,'Kassabon 123');assert.equal(row.settlement_method,method);assert.equal(row.manual_paid_by,actor);assert.equal(row.manual_paid_note,'Kassabon 123');assert(row.paid_at&&row.link_archived_at);await f.service.sync(id);f.advance(30);await f.service.process(id);await f.service.remindCustomer(id,actor);assert.equal(f.sent.length,1);assert.equal((await f.store.get(id)).settlement_method,method);assert.equal(f.settings.archived,1);}
});
test('manual settlement survives a provider outage and archive errors retry without reminders',async()=>{
 const f=fixture();await f.service.create(actor,input);f.settings.readFails=true;f.settings.archiveFails=true;let row=await f.service.markPaid(id,actor,'bank','Ontvangen');assert(row.paid_at);assert(row.archive_error);assert.equal(row.link_archived_at,null);f.advance(30);await f.service.process(id);assert.equal(f.sent.length,1);f.settings.archiveFails=false;row=await f.service.process(id);assert(row.link_archived_at);assert.equal(row.archive_error,null);
});
test('an unpaid Mollie response cannot erase a concurrent manual payment',async()=>{
 const f=fixture();await f.service.create(actor,input);f.settings.onRead=()=>f.store.recordPaid(id,{paid_at:'2026-10-29T08:01:00Z',settlement_method:'bank',manual_paid_by:actor});await f.service.sync(id);const row=await f.store.get(id);assert(row.paid_at);assert.equal(row.settlement_method,'bank');
});
test('paid Mollie requests are not reclassified manually and no follow-up follows payment',async()=>{
 const f=fixture();await f.service.create(actor,input);f.advance(14);await f.service.remindCustomer(id,actor);f.settings.paidAt='2026-11-13T10:00:00Z';let row=await f.service.markPaid(id,actor,'store','');assert.equal(row.settlement_method,'mollie');assert.equal(row.manual_paid_by,null);f.advance(10);await f.service.process(id);assert(!f.sent.some(x=>x.kind==='followup'));
});
test('preview keeps original sent formatting; new mails are restrained, escaped and the reminder gives one week',async()=>{
 const f=fixture(),row=await f.service.create(actor,{...input,description:'<img src=x onerror=bad>'});const plain=rules.paymentMail(row);assert(!plain.html.includes('background:#294d39;color:#fffdf8'));assert(plain.html.includes('background:#ffffff'));assert(plain.html.includes('&lt;img'));assert(!plain.html.includes('<img'));
 const legacy=rules.paymentMail({...row,mail_version:1});assert(legacy.html.includes('font:30px Georgia,serif'));const reminder=rules.paymentMail(row,'customer_reminder');assert(reminder.html.includes('binnen één week'));assert(reminder.html.includes(row.checkout_url));const followup=rules.paymentMail(row,'followup');assert(followup.html.includes(row.recipient_email));assert(followup.html.includes('één week is verstreken'));assert(!followup.html.includes(row.checkout_url));
});
test('the one-week follow-up waits for an authoritative unpaid status and retries only its own receipt',async()=>{
 const f=fixture();await f.service.create(actor,input);f.advance(14);await f.service.remindCustomer(id,actor);f.advance(7);f.settings.readFails=true;await assert.rejects(()=>f.service.process(id));assert(!f.sent.some(x=>x.kind==='followup'));
 f.settings.readFails=false;f.settings.mailFails=true;await f.service.process(id);assert.equal((await f.store.get(id)).followup_mail_state,'failed');f.settings.mailFails=false;await f.service.process(id);const attempts=f.sent.filter(x=>x.kind==='followup');assert.equal(attempts.length,2);assert.equal(attempts[0].id,attempts[1].id);await f.service.process(id);assert.equal(f.sent.filter(x=>x.kind==='followup').length,2);
});
test('mail previews require management access, use the stored request and cause no mail or payment effect',async()=>{
 const f=fixture(),row=await f.service.create(actor,input);let reads=0;
 function route(profile){return loader({'@/app/lib/auth/session':{getCurrentProfile:async()=>profile},'@/app/lib/auth/access':{hasFullAccess:p=>p?.active&&p.role==='manager'},'@/app/management/betaalverzoeken/paymentServer':{paymentStore:{get:async requestId=>{assert.equal(requestId,id);reads++;return row;}},paymentService:{},paymentSummary:r=>r,paymentDb:()=>{throw Error('not used');}}})('app/api/management-payment-requests/route.ts');}
 const req=new Request(`https://app.test/api/management-payment-requests?id=${id}&mail=customer`);assert.equal((await route(null).GET(req)).status,403);assert.equal(reads,0);const response=await route({active:true,role:'manager'}).GET(req);assert.equal(response.status,200);assert.equal((await response.json()).recipient,row.recipient_email);assert.equal(reads,1);assert.equal(f.sent.length,1);
});
test('manual payment and customer reminder actions validate input and use the authenticated actor',async()=>{
 const calls=[],row={id,paid_at:'2026-10-29T09:00:00Z'};
 const route=loader({'@/app/lib/auth/session':{getCurrentProfile:async()=>({id:actor,active:true,role:'manager'})},'@/app/lib/auth/access':{hasFullAccess:()=>true},'@/app/management/betaalverzoeken/paymentServer':{paymentSummary:r=>r,paymentStore:{get:async()=>row},paymentService:{markPaid:async(...args)=>{calls.push(['paid',...args]);return row;},remindCustomer:async(...args)=>{calls.push(['remind',...args]);return row;}}}})('app/api/management-payment-requests/route.ts');
 const req=body=>new Request('https://app.test/api/management-payment-requests',{method:'POST',headers:{origin:'https://app.test','content-type':'application/json'},body:JSON.stringify({...body,id,actor_id:'forged'})});
 assert.equal((await route.POST(req({action:'mark_paid',method:'cash-other'}))).status,400);assert.equal(calls.length,0);
 assert.equal((await route.POST(req({action:'mark_paid',method:'bank',note:'Ontvangen'}))).status,200);assert.deepEqual(calls[0],['paid',id,actor,'bank','Ontvangen']);
 await route.POST(req({action:'remind_customer'}));assert.deepEqual(calls[1],['remind',id,actor]);
});
test('version-one payloads remain byte-identical to the original durable mail receipts',()=>{
 const row={id,recipient_email:'fixture@example.invalid',amount_cents:2550,description:'Test <&>',checkout_url:'https://payment-links.mollie.com/payment/Fixture',created_at:'2026-10-29T08:00:00.000Z',sent_at:'2026-10-29T08:05:00.000Z',mail_version:1};
 const digest=internal=>require('node:crypto').createHash('sha256').update(JSON.stringify(rules.paymentMail(row,internal))).digest('hex');
 assert.equal(digest(false),'7e614605a80ba9b282148a20e4916f2392a424b0ea5aa705fd52d37ec19b9c51');assert.equal(digest(true),'4c3f04aee597ed56baf0b964c8df6e81afa03f3c82988143ba38a57c946fbe00');
});
const schedule=load(base+'reminderSchedule.ts');
async function afterFirst(){
 const f=fixture();
 await f.service.create(actor,input);
 const saved=f.rows.get(id);
 Object.assign(saved,{fee_cents:0,fee_checkout_url:null,fee_link_id:null,fee_applied_at:null,fee_notice_received_on:null});
 for(const stage of ['second','third','fourth']){
  Object.assign(saved,{[stage+'_mail_state']:'pending',[stage+'_mail_id']:stage+'-receipt',[stage+'_sent_at']:null});
 }
 const claim=f.store.claimMail.bind(f.store);
 f.store.claimMail=async(row,kind,now,by,received)=>{
  const claimed=await claim(row,kind,now);
  if(!claimed||!by)return claimed;
  return f.store.update(id,{[kind+'_requested_by']:by,...kind==='fourth'?{fee_notice_received_on:received}:{}});
 };
 f.store.saveFeeStep=async(row,values)=>{
  assert.equal(saved.fourth_mail_state,'sending');
  assert.equal(saved.fourth_mail_attempt_at,row.fourth_mail_attempt_at);
  if(saved.paid_at&&!values.fee_link_id)return f.store.get(id);
  return f.store.update(id,values);
 };
 f.deps.checkOriginal=async()=>({paidAt:f.settings.paidAt||null,archived:!!f.settings.archived});
 f.deps.createLink=async(row,key)=>{
  assert.equal(key,saved.fourth_mail_id);
  assert.equal(row.amount_cents,5050);
  f.links.push(key);
  if(f.settings.linkFails)throw Error('timeout');
  return {mollie_link_id:'pl_New',mode:'test',checkout_url:'https://payment-links.mollie.com/payment/New'};
 };
 f.advance(14);await f.service.remindCustomer(id,actor);
 return f;
}
async function afterThird(){
 const f=await afterFirst();f.advance(7);await f.service.remindAgain(id,actor,'second');
 f.advance(7);await f.service.remindAgain(id,actor,'third');
 f.received=schedule.localDay(f.rows.get(id).third_sent_at);
 return f;
}
test('earlier reminders retain their full terms, require manager action, and cannot be skipped or repeated',async()=>{
 const f=await afterFirst();
 await assert.rejects(()=>f.service.remindAgain(id,actor,'second'));
 f.advance(7);
 await f.service.process(id);
 assert.equal(f.sent.filter(m=>m.kind==='second').length,0);
 await assert.rejects(()=>f.service.remindAgain(id,actor,'third'));
 await assert.rejects(()=>f.service.sendMail(id,'fourth'));
 await Promise.all([f.service.remindAgain(id,actor,'second'),f.service.remindAgain(id,actor,'second')]);
 const second=await f.store.get(id);
 assert.equal(second.second_requested_by,actor);
 assert.equal(second.fee_cents,0);
 assert.equal(f.sent.filter(m=>m.kind==='second').length,1);
 assert.match(rules.paymentMail(second,'second').html,/€ 25,00/);
 assert.equal(f.links.length,1);
 f.advance(6.999);
 await assert.rejects(()=>f.service.remindAgain(id,actor,'third'));
 f.advance(.001);
 const third=await f.service.remindAgain(id,actor,'third');
 assert.match(rules.paymentMail(third,'third').html,/14 dagen.*dag nadat je deze e-mail hebt ontvangen/);
 assert.equal(third.fee_cents,0);assert.equal(third.third_requested_by,actor);
 f.advance(40);
 await f.service.process(id);await f.service.remindAgain(id,actor,'third');
 assert.equal(f.sent.filter(m=>m.kind==='third').length,1);
 assert.equal(f.links.length,1);
});
test('14 full Amsterdam calendar days after receipt, including DST, holidays, weekend and additional days',()=>{
 assert.equal(schedule.lastFreeDay('2026-12-11'),'2026-12-28');
 assert.equal(schedule.lastFreeDay('2026-12-18'),'2027-01-04');
 assert.equal(schedule.lastFreeDay('2027-04-22'),'2027-05-10');
 assert.equal(schedule.lastFreeDay('2027-03-12'),'2027-03-30');
 assert.equal(schedule.lastFreeDay('2026-02-31'),null);
 const sent='2027-03-10T12:00Z';
 assert.equal(schedule.feeEligible(sent,'2027-03-12',Date.parse('2027-03-30T21:59:59Z')),false);
 assert.equal(schedule.feeEligible(sent,'2027-03-12',Date.parse('2027-03-30T22:00:00Z')),true);
 assert.equal(schedule.feeEligible(sent,'2027-03-09',Date.parse('2027-05-01')),false);
});
test('fourth charges 25 once via a new verified link, preserving earlier previews, even after mail failure',async()=>{
 const f=await afterThird();
 const original=rules.paymentMail(await f.store.get(id),'customer');
 f.advance(14);
 await assert.rejects(()=>f.service.remindAgain(id,actor,'fourth',f.received));
 f.advance(1);
 for(const d of [undefined,'2026-11-25','2026-11-27','nonsense'])await assert.rejects(()=>f.service.remindAgain(id,actor,'fourth',d));
 assert.equal(f.links.length,1);
 f.settings.mailFails=true;
 await Promise.all([1,2].map(()=>f.service.remindAgain(id,actor,'fourth',f.received)));
 const attempt=await f.store.get(id);
 assert.equal(attempt.fourth_mail_state,'failed');assert.equal(attempt.fee_cents,2500);
 assert.equal(attempt.amount_cents,2550);assert.equal(attempt.fee_notice_received_on,f.received);
 assert.equal(f.settings.archived,1);assert.equal(f.links.length,2);
 const preview=rules.paymentMail(attempt,'fourth');
 assert.match(preview.html,/50,50/);assert.match(preview.html,/25,50/);
 assert.ok(preview.html.includes(attempt.fee_checkout_url));assert.ok(!preview.html.includes(attempt.checkout_url));
 assert.equal(rules.paymentMail(attempt,'customer').html,original.html);
 f.settings.mailFails=false;await f.service.process(id);
 assert.equal(f.sent.filter(m=>m.kind==='fourth').length,1);
 await f.service.remindAgain(id,actor,'fourth',f.received);
 const row=await f.service.remindAgain(id,actor,'fourth',f.received);
 assert(row.fourth_sent_at);assert.equal(f.links.length,2);
 assert.equal(f.settings.archived,1);
 assert.deepEqual(f.sent.filter(m=>m.kind==='fourth').map(m=>m.id),['fourth-receipt','fourth-receipt']);
 assert.equal(rules.paymentMail(row,'fourth').html,preview.html);
 await assert.rejects(()=>f.service.markPaid(id,actor,'store','',2550));
 f.deps.archiveLink=async r=>{assert.equal(r.mollie_link_id,'pl_New');assert.equal(r.amount_cents,5050);};
 assert.equal((await f.service.markPaid(id,actor,'store','',5050)).settlement_method,'store');
});
test('a concurrent payment on the old link closes the unused replacement, sends nothing and adds no fee',async()=>{
 const f=await afterThird();f.advance(18);
 const create=f.deps.createLink;
 f.deps.createLink=async(...args)=>{f.settings.paidAt='2026-12-14T08:00:00Z';return create(...args);};
 f.deps.archiveLink=async row=>{assert.equal(row.mollie_link_id,'pl_New');};
 const row=await f.service.remindAgain(id,actor,'fourth',f.received);
 assert(row.paid_at&&row.unused_link_closed_at);
 assert.equal(row.fee_cents,0);assert(!f.sent.some(m=>m.kind==='fourth'));
});
test('failed archive or unconfirmed creation never sends a fee notice and only safe retries are allowed',async()=>{
 const f=await afterThird();f.advance(20);
 f.settings.archiveFails=true;
 let row=await f.service.remindAgain(id,actor,'fourth',f.received);
 assert.equal(row.fee_cents,0);assert(!row.fourth_sent_at);assert.equal(f.links.length,2);
 f.settings.archiveFails=false;
 row=await f.service.remindAgain(id,actor,'fourth',f.received);
 assert.equal(row.fee_cents,2500);assert(row.fourth_sent_at);assert.equal(f.links.length,2);
 const g=await afterThird();g.advance(20);g.settings.linkFails=true;
 await g.service.remindAgain(id,actor,'fourth',g.received);g.advance(1);
 const result=await g.service.remindAgain(id,actor,'fourth',g.received);
 assert.equal(g.links.length,2);assert.equal(result.fee_cents,0);assert(!g.settings.archived);assert(!result.fourth_sent_at);
});
test('already paid, failed provider verification, or active old payment stop escalation',async()=>{
 const f=await afterFirst();f.advance(9);f.settings.readFails=true;
 await assert.rejects(()=>f.service.remindAgain(id,actor,'second'));
 f.settings.readFails=false;f.settings.paidAt='2026-11-20T08:00:00Z';
 assert((await f.service.remindAgain(id,actor,'second')).paid_at);
 assert(!f.sent.some(m=>m.kind==='second'));
 const g=await afterThird();g.advance(18);
 g.deps.checkOriginal=async()=>{throw Error('pending payment');};
 const result=await g.service.remindAgain(id,actor,'fourth',g.received);
 assert.equal(result.fee_cents,0);assert.equal(g.links.length,1);assert(!g.settings.archived);assert(!result.fourth_sent_at);
});
test('new API requires an explicit stage, checks and actor, and ignores forged amounts',async()=>{
 const calls=[];
 const route=loader({'@/app/lib/auth/session':{getCurrentProfile:async()=>({id:actor})},'@/app/lib/auth/access':{hasFullAccess:()=>true},'@/app/management/betaalverzoeken/paymentServer':{paymentSummary:r=>r,paymentService:{remindAgain:async(...args)=>{calls.push(args);return {id};}}}})('app/api/management-payment-requests/route.ts');
 const req=data=>route.POST(new Request('https://app.test/api/management-payment-requests',{method:'POST',headers:{origin:'https://app.test','content-type':'application/json'},body:JSON.stringify({id,action:'remind_again',...data})}));
 for(const body of [{stage:'foo',noReply:true},{stage:'second'},{stage:'fourth',noReply:true},{stage:'fourth',confirmFee:true,received:'2026-11-26'}])assert.equal((await req(body)).status,400);
 assert.equal(calls.length,0);
 assert.equal((await req({stage:'fourth',noReply:true,confirmFee:true,received:'2026-11-26',amount:3,actor:'wrong'})).status,200);
 assert.deepEqual(calls,[[id,actor,'fourth','2026-11-26']]);
});
