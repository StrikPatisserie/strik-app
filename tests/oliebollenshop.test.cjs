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
const m = loader('app/oliebollenshop/model.ts');
const access = loader('app/oliebollenshop/access.ts');
const auth = loader('app/lib/auth/access.ts');
const mail = loader('app/oliebollenshop/mail.ts');
const config = () => ({ ...m.emptyConfig(2026), enabled: true });
const input = (patch = {}) => ({ name: 'Sám Jansen', phone: '06 12345678', email: 'sam@example.invalid', quantities: { naturel: 5, rozijnen: 5, appelbeignet: 4 }, slot: '10-12', bonusProductId: 'rozijnen', ...patch });
function orderState(patch = {}) {
  return m.addOrder(m.emptyStore(2026, 'lent'), input(patch), config(), { id: randomUUID(), fingerprint: 'same', mailId: randomUUID(), actor: 'Test', source: 'online', at: '2026-12-29T12:00:00Z' });
}
const at = '2026-12-31T09:00:00Z';

test('business import, confirmations, extra rounds and partial receipts count each physical unit once', () => {
  const b = loader('app/oliebollenshop/business/rounds.ts');
  const amounts = n => ({ ...b.ZERO, naturel:n });
  const row = {company:' Filiaal Noord ', date:'2026-12-29', round:1, amounts:amounts(100)};
  const apply = (book,cmd) => b.changeBook(book,2026,cmd,'Bakker',at);
  const forecast = {kind:'forecast',rows:[row]};
  let book = apply(b.emptyBook(),forecast);
  const key = book.rounds[0].key;
  assert.equal(apply(book,forecast),book);
  assert.throws(()=>apply(book,{...forecast,rows:[row,row]}),/Dubbele/);
  assert.throws(()=>apply(book,{...forecast,rows:[row,{...row,round:2, date:'2026-12-32'}]}),/leverdatum/);
  assert.throws(()=>apply(book,{...forecast,rows:[{...row,amounts:amounts(-1)}]}),/aantal/);
  book = apply(book,{kind:'confirmed',rows:[{...row,amounts:amounts(120)},{...row,company:'filiaal noord',round:2,amounts:amounts(15)}]});
  assert.equal(book.rounds[0].forecast.naturel,100);
  assert.equal(book.rounds[1].company,book.rounds[0].company);
  assert.equal(b.sumAmounts(book.rounds.map(b.effective)).naturel,135);
  const delivery = {kind:'deliver',key,recipient:'Winkelchef',amounts:amounts(90),carryRemainder:true};
  book = apply(book,delivery);
  assert.equal(book.rounds.length,3);
  assert.equal(book.rounds[2].confirmed.naturel,30);
  assert.equal(b.sumAmounts(book.rounds.map(b.effective)).naturel,135);
  assert.equal(book.rounds[0].receipt.at,at);
  assert.throws(()=>apply(book,delivery),/al afgevinkt/);
  assert.throws(()=>apply(book,{...forecast,rows:[{...row,amounts:amounts(50)}]}),/afgevinkt/);
  const changedFollow = apply(book,{kind:'confirmed',rows:[{...row, round:3, amounts:amounts(50)}]});
  assert.throws(()=>apply(changedFollow,{kind:'reopen',key}),/vervolgronde/);
  book=apply(book,{kind:'reopen',key});
  assert.equal(book.rounds.length,2);
  assert.equal(book.rounds[0].previousReceipts[0].amounts.naturel,90);
  book=apply(book,{...delivery,carryRemainder:false,amounts:amounts(0)});
  assert.equal(b.sumAmounts(book.rounds.map(b.effective)).naturel,15);
});
test('business Excel accepts Dutch and Excel dates, enforces units and separates branches', async () => {
  const x = require('xlsx'), b = loader('app/oliebollenshop/business/sheets.ts');
  const sheet = values => ({Sheets:{Prognoses:x.utils.aoa_to_sheet(values)}});
  const headings=['Bedrijf','Datum','Naturel','Rozijnen','Appelbeignets'];
  const serial=(Date.UTC(2026,11,29)-Date.UTC(1899,11,30))/86400000;
  const rows=await b.planFromSheet(sheet([headings,['Filiaal A','28-12-2026',10,20,0],['Filiaal B',serial,0,9,3]]),'Prognoses',2026);
  assert.equal(rows[0].date,'2026-12-28'); assert.equal(rows[1].date,'2026-12-29'); assert.equal(rows[0].round,1);
  assert.equal(rows[1].amounts.appelbeignet,3);
  await assert.rejects(b.planFromSheet(sheet([headings,['Filiaal A',serial,'',2,1]]),'Prognoses',2026),/Regel 2/);
  await assert.rejects(b.planFromSheet(sheet([['Bedrijf','Datum']]),'Prognoses',2026),/kolom/);
});
test('business writes and direct URLs deny stores and reject stale edits before persisting', async () => {
  let profile = { active:true, role:'winkel', email:'winkel@example.invalid',permissions:{'bakkerij.view':true} };
  let reads=0, writes=0, saved;
  const api=loader('app/oliebollenshop/business/actions.ts',{
    'next/server':{after:()=>assert.fail('Do not notify for forecasts or rejected writes')},
    '../dayReport.server':{},
    '../../lib/auth/session':{getCurrentProfile:async()=>profile},
    '../../feestdagen/visibility.server':{getHolidaySelection:async()=>({ids:['oud-en-nieuw']})},
    '../../productie/documents.server':{ProductionStoreError:class extends Error{}},
    '../../productie/operationalStore.server':{
      readOperational:async(key,empty)=>{reads++;assert.equal(key,'oliebollen:b2b:2026');return saved || empty;},
      saveOperational:async(key,v,next)=>{writes++;saved=next;},
    },
  });
  const cmd={kind:'forecast',rows:[{company:'Filiaal',date:'2026-12-31',round:1,amounts:{naturel:10,rozijnen:0,appelbeignet:0}}]};
  assert.match((await api.saveRounds(2026,0,cmd)).error,/geen toegang/);assert.equal(reads,0);
  const url='/feestdagen/oud-en-nieuw/b2b';
  for(const p of [profile,{active:true,role:'admin',email:'strikpatisserielent@gmail.com'},{active:true,role:'logistiek'},{active:false,role:'manager'}]) assert.equal(auth.canAccessPath(p,url),false);
  for(const p of [{active:true,role:'manager'},{active:true,role:'bakkerij',email:'strikpatisserie1937@gmail.com'}]) assert.equal(auth.canAccessPath(p,url),true);
  profile={active:true,role:'bakkerij',email:'bakker@example.invalid',full_name:'Bakker'};
  assert.equal((await api.saveRounds(2026,0,cmd)).book.revision,1);
  assert.match((await api.saveRounds(2026,0,cmd)).error,/bijgewerkt/); assert.equal(writes,1);
});
test('only a persisted Gennep check-off schedules a delivery notice, independent of email outages', async () => {
  const pending=[], calls=[];
  let saved, offline=false;
  const api=loader('app/oliebollenshop/business/actions.ts',{
    'next/server':{after:fn=>{assert.ok(saved.rounds[0].receipt);pending.push(fn);}},
    '../dayReport.server':{sendDeliveryNotices:async(now,key)=>{calls.push(key);throw Error('offline');}},
    '../../lib/auth/session':{getCurrentProfile:async()=>({active:true,role:'manager',full_name:'Test'})},
    '../../feestdagen/visibility.server':{getHolidaySelection:async()=>({ids:['oud-en-nieuw']})},
    '../../productie/documents.server':{ProductionStoreError:class extends Error{}},
    '../../productie/operationalStore.server':{
      readOperational:async(key,empty)=>saved||empty,
      saveOperational:async(key,v,next)=>{if(offline)throw Error('offline');saved=next;},
    },
  });
  const amounts={naturel:3,rozijnen:4,appelbeignet:0};
  const rows=['AH Gennep','AH Malden'].map(company=>({company,date:'2026-12-28',round:1,amounts}));
  const rounds=(await api.saveRounds(2026,0,{kind:'confirmed',rows})).book.rounds;
  const cmd={kind:'deliver',key:rounds[0].key,amounts,recipient:'Winkelchef'};
  offline=true;
  assert.ok((await api.saveRounds(2026,1,cmd)).error);
  offline=false;
  assert.equal(pending.length,0);
  assert.equal((await api.saveRounds(2026,1,cmd)).book.revision,2);
  assert.ok((await api.saveRounds(2026,1,cmd)).error);
  assert.equal((await api.saveRounds(2026,2,{...cmd,key:rounds[1].key})).book.revision,3);
  assert.equal(pending.length,1);
  await pending[0]();
  assert.deepEqual(calls,[cmd.key]);
  assert.equal(saved.rounds[0].receipt.recipient,'Winkelchef');
  await api.saveRounds(2026,3,{kind:'reopen',key:cmd.key});
  assert.equal(pending.length,1);
});
test('mixed 5+5 produces 11, charges 10 and never discounts beignets', () => {
  const state = orderState(); const o = state.orders[0];
  assert.equal(o.totalCents, 2640); assert.equal(o.lines.find(l => l.productId === 'rozijnen').quantity, 6);
  assert.equal(o.lines.find(l => l.productId === 'appelbeignet').freeQuantity, 0);
  const twenty = m.pricedLines(input({ quantities: { naturel: 20, appelbeignet: 10 } }), config());
  assert.equal(twenty.filter(l => ['naturel', 'rozijnen'].includes(l.productId)).reduce((n, l) => n + l.quantity, 0), 22);
  assert.equal(twenty.reduce((n, l) => n + l.paidQuantity * l.priceCents, 0), 5850);
});
test('customer can choose the free other flavour; 9 gives none; 30 gives 3', () => {
  for (const [q, free] of [[9, 0], [10, 1], [30, 3]]) {
    const lines = m.pricedLines(input({ quantities: { naturel: q }, bonusProductId: 'rozijnen' }), config());
    assert.equal(lines.reduce((n, l) => n + l.freeQuantity, 0), free);
    if (free) assert.equal(lines.find(l => l.productId === 'rozijnen').paidQuantity, 0);
  }
});
test('estimate crates from open pieces using the shop thresholds for oliebollen and beignets', () => {
  const oliebollen = [[0, 0], [1, 1], [60, 1], [65, 1], [66, 1.5], [99, 1.5], [100, 2], [125, 2], [126, 2.5], [159, 2.5], [160, 3]];
  const beignets = [[0, 0], [1, 1], [90, 1], [97, 1], [98, 1.5], [149, 1.5], [150, 2], [187, 2], [188, 2.5], [240, 3]];
  for (const [product, cases] of [['naturel', oliebollen], ['rozijnen', oliebollen], ['appelbeignet', beignets]]) {
    for (const [pieces, expected] of cases) assert.equal(m.estimatedReservedCrates(product, pieces), expected, `${product}: ${pieces}`);
  }
  assert.equal(m.estimatedReservedCrates('ander-product', 100), null);
});
test('extra shop stock is additive to orders and replacing 100 by 120 adds only 20', () => {
  let s = orderState(); const change = (n) => { s = m.applyCommand(s, { kind: 'extra', revision: s.revision, quantities: { naturel: n } }, config(), randomUUID(), at, 'Store'); };
  change(100); assert.equal(m.inventory(s, config().products).find(r => r.id === 'naturel').total, 105);
  change(120); assert.equal(m.inventory(s, config().products).find(r => r.id === 'naturel').total, 125);
  change(0); assert.equal(m.inventory(s, config().products).find(r => r.id === 'naturel').total, 5);
});
test('only the shop can set invoice payment, and it cannot bypass pickup checks or change pricing', async () => {
  const raw = input({payByInvoice:true});
  assert.equal(m.normalizeInput(raw, config(), true).payByInvoice, undefined);
  assert.equal(orderState(raw).orders[0].payByInvoice, undefined);
  const staff = staffHarness(config());
  const receipt = await staff.post({order:input({email:''}), payByInvoice:true, id:randomUUID()});
  assert.equal((await receipt.json()).payByInvoice, true);
  const original = staff.state(), order = original.orders[0];
  assert.equal(order.payByInvoice, true);
  assert.equal(order.invoiceCheckStatus, undefined);
  const change = (s, kind, extra={}, atTime=at) => m.applyCommand(s, {
    kind, orderId:order.id, orderRevision:s.orders[0].revision, ...extra
  }, config(), randomUUID(), atTime, 'Winkel');
  assert.throws(() => change(original,'invoice',{payByInvoice:'false'}),/betaalwijze/);
  assert.throws(() => change(original,'collect',{},'2026-12-29T08:15:00Z'),/afhaaldag/);
  const off = change(original,'invoice',{payByInvoice:false});
  assert.equal(off.orders[0].payByInvoice,false);
  assert.throws(() => change(off,'collect',{orderRevision:order.revision}),/gewijzigd/);
  assert.equal(change(off,'collect').orders[0].invoiceCheckStatus,undefined);
  const on = change(off,'invoice',{payByInvoice:true});
  assert.equal(on.orders[0].status,'open');
  assert.equal(on.orders[0].totalCents,order.totalCents);
  assert.deepEqual(on.orders[0].lines,structuredClone(order.lines));
  assert.equal(on.events.at(-1).kind,'invoice');
  const picked = change(on,'collect');
  assert.equal(picked.orders[0].invoiceCheckStatus,'pending');
  assert.throws(() => change(picked,'invoice',{payByInvoice:false}),/open bestelling/);
  const reopened = change(picked,'reopen');
  assert.equal(reopened.orders[0].payByInvoice,true);
  assert.equal(reopened.orders[0].invoiceCheckStatus,undefined);
  const cancelled = change(reopened,'cancel');
  assert.throws(() => change(cancelled,'invoice',{payByInvoice:false}),/open bestelling/);
  for (const customerMail of [mail.orderMail, mail.reminderMail, mail.changeMail, mail.largeOrderMail]) {
    const text = customerMail(order,original).html;
    assert.match(text,/Op factuur/);
    assert.doesNotMatch(text,/Te betalen bij afhalen|Je betaalt in de winkel|[0-9] betaald \+/);
  }
});

test('invoice payment is shared with the pickup-only iPad and both desks notify only after a saved pickup', async () => {
  for (const desk of ['manage','afhalen']) {
    const queued = [];
    let s = orderState({email:''});
    const profile = {id:'ipad',active:true,email:'strikpatisserielent@gmail.com',role:'winkel',store:'lent'};
    const stubs = {
      Date: class extends Date { constructor(...args){ super(...(args.length ? args : [at])); } },
      'next/server': {after: fn => {assert.equal(s.orders[0].status,'collected');queued.push(fn);}},
      '../../../lib/auth/session': {getCurrentProfile:async()=>profile},
      '../../../oliebollenshop/server': {
        requestBody:r=>r.json(), readConfig:async()=>config(), readStore:async()=>s,
        mutateStore:async(year,store,actor,fn)=>s=fn(s),
        json:b=>Response.json(b), errorResponse:e=>Response.json({message:e.message},{status:e.status||503})
      }
    };
    const manage = loader('app/api/oliebollenshop/manage/route.ts',stubs);
    const pickup = loader('app/api/oliebollenshop/afhalen/route.ts',stubs);
    const post = (api, command) => api.POST(new Request('https://app.test/',{method:'POST',
      body:JSON.stringify({action:'command',id:randomUUID(),year:2026,store:'lent',command:{orderId:s.orders[0].id,...command}})}));
    const invoice = {kind:'invoice',payByInvoice:true,orderRevision:1};
    assert.equal((await post(pickup,invoice)).status,403);
    assert.equal((await post(manage,invoice)).status,200);
    assert.equal((await (await pickup.GET()).json()).states[0].orders[0].payByInvoice,true);
    const active = desk === 'manage' ? manage : pickup;
    assert.equal((await post(active,{kind:'collect',orderRevision:1})).status,409);
    assert.equal(queued.length,0);
    assert.equal((await post(active,{kind:'collect',orderRevision:2})).status,200);
    assert.equal(queued.length,1);
    assert.equal(s.orders[0].invoiceCheckStatus,'pending');
    assert.doesNotMatch(JSON.stringify(await (await pickup.GET()).json()),/invoiceCheckStatus/);
  }
});

test('collection decreases reservations but leaves production and extra unchanged; undo restores reservations', () => {
  const before = orderState(); const o = before.orders[0], id = randomUUID();
  const after = m.applyCommand(before, { kind: 'collect', orderId: o.id, orderRevision: 1 }, config(), id, at, 'Store');
  const r = m.inventory(after, config().products).find(r => r.id === 'rozijnen');
  assert.equal(r.reserved, 0); assert.equal(r.ordered, 6); assert.equal(r.collected, 6);
  assert.equal(m.applyCommand(after, { kind: 'collect', orderId: o.id, orderRevision: 1 }, config(), id, at, 'Store'), after);
  assert.throws(() => m.applyCommand(after, { kind: 'collect', orderId: o.id, orderRevision: 1 }, config(), randomUUID(), at, 'Store'), /intussen gewijzigd/);
  const undo = m.applyCommand(after, { kind: 'reopen', orderId: o.id, orderRevision: 2 }, config(), randomUUID(), at, 'Store');
  assert.equal(m.inventory(undo, config().products).find(r => r.id === 'rozijnen').reserved, 6);
  assert.throws(() => m.applyCommand(before, { kind: 'collect', orderId: o.id, orderRevision: 1 }, config(), randomUUID(), '2026-12-09T12:00:00Z', 'Store'), /afhaaldag/);
});
test('cancellation removes order from production and reservations, never the extra stock', () => {
  let s = orderState(); s.extra.naturel = 100;
  s = m.applyCommand(s, { kind: 'cancel', orderId: s.orders[0].id, orderRevision: 1 }, config(), randomUUID(), at, 'Store');
  const r = m.inventory(s, config().products).find(r => r.id === 'naturel');
  assert.equal(r.ordered, 0); assert.equal(r.reserved, 0); assert.equal(r.total, 100);
});
test('only cancelled orders can be deleted; stale, collected and moved orders are protected', () => {
  const before = orderState(), o = before.orders[0];
  const remove = (s, revision) => m.applyCommand(s, { kind:'delete', orderId:o.id, orderRevision:revision }, config(), randomUUID(), at, 'Store');
  assert.throws(() => remove(before, 1), /Alleen een geannuleerde/);
  const collected = m.applyCommand(before, {kind:'collect',orderId:o.id,orderRevision:1},config(),randomUUID(),at,'Store');
  assert.throws(() => remove(collected, 2), /Alleen een geannuleerde/);
  const cancelled = m.applyCommand(before, {kind:'cancel',orderId:o.id,orderRevision:1},config(),randomUUID(),at,'Store');
  assert.equal(cancelled.orders.length, 1, 'cancelling never deletes automatically');
  assert.throws(() => remove(cancelled, 1), /intussen gewijzigd/);
  cancelled.orders[0].movedTo = 'heyendaal';
  assert.throws(() => remove(cancelled, 2), /Alleen een geannuleerde/);
  assert.equal(before.orders[0].status, 'open');
});
test('permanent deletion is retryable, preserves stock and numbering, and prevents checkout resurrection', () => {
  const before = orderState(), o = before.orders[0]; before.extra.naturel = 100;
  const cancelled = m.applyCommand(before, {kind:'cancel',orderId:o.id,orderRevision:1},config(),randomUUID(),at,'Store');
  const id = randomUUID(), command = {kind:'delete',orderId:o.id,orderRevision:2};
  // A transferred order can lack its original create-action in the receiving shop.
  cancelled.actions = cancelled.actions.filter(action => action !== o.requestKey);
  const deleted = m.applyCommand(cancelled,command,config(),id,at,'Store');
  assert.equal(deleted.orders.length, 0); assert.equal(cancelled.orders.length, 1);
  assert.equal(deleted.sequence, before.sequence); assert.equal(deleted.extra.naturel,100);
  assert.equal(JSON.stringify(m.inventory(deleted,config().products)),JSON.stringify(m.inventory(cancelled,config().products)));
  assert.equal(m.applyCommand(deleted,command,config(),id,at,'Store'),deleted);
  assert.throws(() => m.addOrder(deleted,input(),config(),{id:o.requestKey,fingerprint:'same',mailId:randomUUID(),source:'online',actor:'Retry',at}),/verwijderd/);
  const next = m.addOrder(deleted,input(),config(),{id:randomUUID(),fingerprint:'new',mailId:randomUUID(),source:'winkel',actor:'Store',at});
  assert.equal(next.sequence,before.sequence+1); assert.notEqual(next.orders[0].number,o.number);
});
test('no negative, fractional, unknown product, missing slot or oversized orders', () => {
  for (const patch of [{ quantities: { naturel: -1 } }, { quantities: { naturel: 1.5 } }, { quantities: { unknown: 1 } }, { quantities: {} }, { quantities: { naturel: 1000 } }, { slot: '' }, { phone: '123' }, { email: '<bad>' }, { bonusProductId: 'appelbeignet' }]) assert.throws(() => m.normalizeInput(input(patch), config(), true));
  assert.equal(m.normalizeInput(input({ email: '' }), config(), false).email, '');
  assert.throws(() => m.normalizeInput(input({ email: '' }), config(), true));
});
test('deadline is 30 December 20:00 Amsterdam, not UTC; empty future-year prices keep next year closed', () => {
  assert(m.takingOrders(config(), new Date('2026-12-30T18:59:59Z')));
  assert(!m.takingOrders(config(), new Date('2026-12-30T19:00:00Z')));
  assert(!m.takingOrders({ ...config(), enabled: false }, new Date('2026-12-09T12:00:00Z')));
  assert(!m.takingOrders({ ...m.emptyConfig(2027), enabled: true }, new Date('2027-12-01T12:00:00Z')));
});
test('idempotent order retry preserves number; changing its payload is rejected', () => {
  const first = orderState(), o = first.orders[0];
  const meta = { id: o.id, fingerprint: 'same', mailId: randomUUID(), actor: 'Test', source: 'online', at };
  assert.equal(m.addOrder(first, input(), config(), meta), first);
  assert.throws(() => m.addOrder(first, input(), config(), { ...meta, fingerprint: 'changed' }), /andere gegevens/);
});
test('search ignores accents/case and searches number and normalized telephone', () => {
  const o = orderState().orders[0];
  for (const q of ['sam', 'JANSEN', '0612345678', o.number]) assert(m.matchesOrder(o, q));
  assert(!m.matchesOrder(o, 'no match'));
});
test('mail contains full physical quantities, free item, exact slot, payment on pickup, escaped name', () => {
  const s = orderState({ name: '<img src=x>' }); const result = mail.orderMail(s.orders[0], s);
  assert(result.html.includes('6 × Oliebollen met rozijnen'));
  assert(result.html.includes('5 betaald + 1 gratis'));
  assert(result.html.includes('Tussen 10:00 en 12:00')); assert(result.html.includes('Oranje Marieplein 11'));
  assert(result.html.includes('26,40')); assert(!result.html.includes('<img src=x>'));
  assert(result.html.includes('Te betalen bij afhalen'));
});
test('access respects store scope, inactive accounts, manager and production access', () => {
  const p = { active: true, role: 'winkel', store: 'lent', permissions: {} };
  assert.equal(access.shopStores(p).join(','), 'lent'); assert.equal(access.shopStores({ ...p, active: false }).length, 0);
  assert.equal(access.shopStores({ ...p, role: 'management' }).length, 4);
  assert(auth.canAccessPath(p, '/winkel/oliebollen')); assert(auth.canAccessPath(p, '/winkel/oliebollen/bestellen'));
  assert(!access.canManageShop(p)); assert(access.canManageShop({ ...p, role: 'management', email: 'feline@strik-patisserie.nl' }));
});
test('all four shared iPads start in their own store, including stale generic profiles and foreign links', () => {
  const ipads = {
    'strikpatisseriedaalseweg@gmail.com': 'daalseweg',
    'strikpatisserieheyendaalseweg@gmail.com': 'heyendaal',
    'strikpatisserielent@gmail.com': 'lent',
    'strikpatisserieziekerstraat@gmail.com': 'ziekerstraat',
  };
  for (const [email, store] of Object.entries(ipads)) {
    for (const role of ['winkel', 'admin']) {
      const profile = { active: true, email: ` ${email.toUpperCase()} `, role, store: 'winkel', permissions: { 'bakkerij.logistiek': true } };
      assert.equal(access.shopStores(profile).join(','), store);
      assert.equal(access.initialShopStore(profile), store);
      assert.equal(access.initialShopStore(profile, store === 'lent' ? 'daalseweg' : 'lent'), store);
      assert.equal(access.orderEntryStores(profile).join(','), m.SHOPS.map(s => s.id).join(','));
      assert.equal(access.initialOrderEntryStore(profile), store);
      assert.equal(access.initialOrderEntryStore(profile, 'heyendaal'), 'heyendaal');
      assert.equal(access.canManageShop(profile), false);
      assert.equal(access.initialShopStore({ ...profile, active: false }), '');
      assert.equal(access.orderEntryStores({ ...profile, active: false }).length, 0);
    }
  }
});
test('personal staff and management can choose an allowed store without granting extra access', () => {
  const profile = { active: true, role: 'winkel', email: 'medewerker@example.invalid', store: 'winkel', permissions: { 'stores.lent': true, 'stores.daalseweg': true } };
  assert.equal(access.initialShopStore(profile, 'daalseweg'), 'daalseweg');
  assert.equal(access.initialShopStore(profile, 'ziekerstraat'), access.shopStores(profile)[0]);
  assert.equal(access.initialShopStore({ ...profile, store: 'lent' }), 'lent');
  const manager = { ...profile, role: 'management', email: 'eva@strik-patisserie.nl', store: null };
  assert.equal(access.initialShopStore(manager), m.SHOPS[0].id);
  assert.equal(access.initialShopStore(manager, 'heyendaal'), 'heyendaal');
  assert.equal(access.canManageShop(manager), true);
});
test('only active Feline, Roos and Eva management accounts can manage the shop', () => {
  for (const email of ['feline@strik-patisserie.nl', 'roos@strik-patisserie.nl', 'eva@strik-patisserie.nl']) {
    for (const role of ['admin', 'manager', 'management']) {
      const profile = { active: true, email: ` ${email.toUpperCase()} `, role };
      assert.equal(access.canManageShop(profile), true);
      assert.equal(access.canManageShop({ ...profile, active: false }), false);
      assert.equal(access.canManageShop({ ...profile, role: 'winkel' }), false);
    }
  }
  for (const email of [undefined, '', 'maurits@strik-patisserie.nl', 'other@example.invalid']) {
    assert.equal(access.canManageShop({ active: true, role: 'admin', email }), false);
  }
  assert.equal(access.canManageShop(null), false);
});
test('management menu flag and direct settings/extra-stock requests enforce the same named accounts', async () => {
  const allowed = ['feline', 'roos', 'eva'].map(name => ({ email: `${name}@strik-patisserie.nl`, role: name === 'feline' ? 'admin' : 'manager', active: true }));
  const denied = [
    { email: 'maurits@strik-patisserie.nl', role: 'manager', active: true },
    { email: 'other@example.invalid', role: 'admin', active: true },
    { email: 'staff@example.invalid', role: 'winkel', active: true },
    ...['daalseweg', 'heyendaalseweg', 'lent', 'ziekerstraat'].map(name => ({ email: `strikpatisserie${name}@gmail.com`, role: 'admin', active: true })),
    ...allowed.map(profile => ({ ...profile, active: false })),
    null,
  ];
  for (const profile of [...allowed, ...denied]) {
    const permitted = allowed.includes(profile);
    let writes = 0;
    const resolved = profile && { id: 'test-account', store: 'lent', permissions: {}, ...profile };
    const api = loader('app/api/oliebollenshop/manage/route.ts', {
      '../../../lib/auth/session': { getCurrentProfile: async () => resolved },
      '../../../oliebollenshop/server': {
        readConfig: async () => config(), readStore: async (year, store) => m.emptyStore(year, store),
        saveConfig: async () => { writes++; },
        mutateStore: async (year, store, _actor, change) => { writes++; return change(m.emptyStore(year, store)); },
        json: (body, status = 200) => Response.json(body, { status }),
        errorResponse: e => Response.json({ message: e.message }, { status: e.status || 503 }), requestBody: r => r.json(),
      },
    });
    const response = await api.GET(new Request('https://app.test/api/oliebollenshop/manage?year=2026'));
    if (profile?.active) assert.equal((await response.json()).manager, permitted);
    else assert.equal(response.status, 403);
    const store = access.initialShopStore(resolved) || 'lent';
    for (const action of [
      { action: 'config', revision: config().revision, config: config() },
      { action: 'command', command: { kind: 'extra', revision: 0, quantities: { naturel: 10 } } },
    ]) {
      const result = await api.POST(new Request('https://app.test/api/oliebollenshop/manage', { method: 'POST', body: JSON.stringify({ year: 2026, store, id: randomUUID(), ...action }) }));
      assert.equal(result.status, permitted ? 200 : 403, `${profile?.email}: ${action.action}`);
    }
    assert.equal(writes, permitted ? 2 : 0);
  }
});
const iceLogins = {lent:'IjsLent',heyendaal:'IjsHey',ziekerstraat:'IjsZiek',daalseweg:'IjsDaal'};
test('ice aliases use password sign-in, keep the active check and do not change regular e-mail login',async()=>{
  const attempts = [], redirects = [];
  let active=true, signedOut=false;
  const api=loader('app/lib/auth/actions.ts',{
    'next/cache':{revalidatePath:()=>{}},
    'next/navigation':{redirect:where=>redirects.push(where)},
    '../supabase/passwordReset':{}, '../supabase/config':{}, './signupNotification':{},
    '../supabase/server':{createClient:async()=>({
      auth:{
        signInWithPassword:async data=>{attempts.push(data.email);return {error:data.password!=='test-only'};},
        getClaims:async()=>({data:{claims:{sub:'test'}}}),
        signOut:async()=>{signedOut=true;},
      },
      from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:{active}})})})}),
    })},
  });
  const tryLogin=(email,password='test-only')=>api.loginAction({},new Map([['email',email],['password',password]]));
  for(const name of Object.values(iceLogins)){
    await tryLogin(' '+name.toUpperCase()+' ');
    assert.equal(attempts.at(-1),name.toLowerCase()+'@ipad.strik.invalid');
  }
  await tryLogin('Test@Example.invalid');
  assert.equal(attempts.at(-1),'test@example.invalid');
  assert.match((await tryLogin('IjsAnders')).message,/klopt niet/);
  assert.equal(attempts.length,5);
  assert.match((await tryLogin('IjsHey','wrong')).message,/klopt niet/);
  active=false;
  assert.match((await tryLogin('IjsDaal')).message,/gedeactiveerd/);
  assert.equal(signedOut,true);
  assert.equal(redirects.length,5);
});
test('ice iPads use the same pickup status as the shop, without exposing other orders', async () => {
  let now = '2026-12-28T07:30:00Z', profile = null;
  const states = {}, reads = [], writes = [];
  const stubs = {
    Date: class extends Date { constructor(...args){ super(...(args.length ? args : [now])); } },
    '../../../lib/auth/session': {getCurrentProfile: async () => profile},
    '../../../oliebollenshop/server': {
      readConfig: async () => config(), requestBody: r => r.json(),
      readStore: async (year, store) => { reads.push([year, store]); return states[store]; },
      mutateStore: async (year, store, actor, change) => {
        assert.equal(year,2026); assert.equal(actor,profile.id);
        const next = change(states[store]);
        if (next !== states[store]) writes.push(store);
        return states[store] = next;
      },
      json: data => Response.json(data),
      errorResponse: e => Response.json({message:e.message}, {status:e.status || 503}),
    },
  };
  const api = loader('app/api/oliebollenshop/afhalen/route.ts',stubs);
  const desk = loader('app/api/oliebollenshop/manage/route.ts',stubs);
  const request = body => new Request('https://app.test/api/oliebollenshop/afhalen', {method:'POST',body:JSON.stringify(body)});
  for (const invalid of [null,{active:true,email:'ijs@example.invalid',role:'ijs',store:'lent'},{active:false,email:'strikpatisserielent@gmail.com',role:'winkel'},
    {active:true,email:auth.resolveLoginEmail('IjsLent'),role:'ijs',store:'heyendaal'},
    {active:false,email:auth.resolveLoginEmail('IjsLent'),role:'ijs',store:'lent'},
    {active:true,email:auth.resolveLoginEmail('IjsLent'),role:'medewerker',store:'lent'}]) {
    profile = invalid;
    assert.equal((await api.GET()).status,403);
    assert.equal((await api.POST(request({}))).status,403);
  }
  assert.equal(reads.length,0);
  for (const {id:store} of m.SHOPS) {
    const account = store === 'heyendaal' ? 'heyendaalseweg' : store;
    const shopLogin = {active:true,id:store,email:'strikpatisserie'+account+'@gmail.com',role:'winkel',store,permissions:{}};
    const ice = {active:true,id:'ijs-'+store,email:auth.resolveLoginEmail(iceLogins[store]),role:'ijs',store,permissions:{}};
    profile = ice;
    assert.equal(auth.getPickupIpadStoreId(ice),store);
    assert.equal(auth.canAccessPath(ice,'/ijs'),true);
    assert.equal(auth.canAccessPath(ice,'/winkel/oliebollen/afhalen'),true);
    for (const path of ['/winkel','/winkel/oliebollen','/winkel/oliebollen/bestellen','/feestdagen/oud-en-nieuw/b2b']) {
      assert.equal(auth.canAccessPath(ice,path),false);
    }
    assert.equal((await desk.GET(new Request('https://app.test/api/oliebollenshop/manage?year=2026'))).status,403);
    assert.equal((await desk.POST(request({}))).status,403);
    let state = m.emptyStore(2026,store);
    for (const [name,day,source] of [['Web',28,'online'],['Kassa',28,'winkel'],['Morgen',29,'online'],['Vervallen',28,'online'],['Verplaatst',28,'winkel']]) {
      state = m.addOrder(state,input({name,pickupDate:'2026-12-'+day}),config(),{id:randomUUID(),fingerprint:'private',mailId:randomUUID(),source,at:now,actor:'staff'});
    }
    const [order,,future,cancelled,moved] = state.orders;
    cancelled.status='cancelled'; moved.movedTo='other'; states[store]=state;
    const view = await (await api.GET()).json();
    assert.deepEqual(view.stores,[store]); assert.deepEqual(reads.at(-1),[2026,store]);
    assert.deepEqual(view.states[0].orders.map(o=>o.name),['Web','Kassa']);
    assert.equal(view.states[0].orders[0].totalCents,order.totalCents);
    assert.doesNotMatch(JSON.stringify(view),/private|sam@example|0612345678|Vervallen|Verplaatst|Morgen/);
    const command = {kind:'collect',orderId:order.id,orderRevision:1};
    const body = {action:'command',id:randomUUID(),store,year:2026,command};
    assert.equal((await api.POST(request({...body,store:store==='lent'?'heyendaal':'lent'}))).status,403);
    for (const kind of ['cancel','delete','extra']) {
      assert.equal((await api.POST(request({...body,command:{...command,kind}}))).status,403);
    }
    assert.equal((await api.POST(request({...body,command:{...command,orderId:future.id}}))).status,409);
    assert.equal((await api.POST(request({...body,command:{...command,orderId:moved.id}}))).status,409);
    assert.equal((await api.POST(request(body))).status,200);
    assert.equal((await api.POST(request(body))).status,200);
    profile = shopLogin;
    assert.equal((await (await api.GET()).json()).states[0].orders[0].status,'collected');
    const shop = await (await desk.GET(new Request('https://app.test/api/oliebollenshop/manage?year=2026'))).json();
    assert.equal(shop.states[0].orders[0].status,'collected');
    assert.equal((await desk.POST(request({...body,id:randomUUID()}))).status,409);
    assert.equal((await api.POST(request({...body,id:randomUUID()}))).status,409);
    const undo = {...body,id:randomUUID(),command:{...command,kind:'reopen',orderRevision:2}};
    assert.equal((await api.POST(request(undo))).status,200);
    profile = ice;
    assert.equal((await (await api.GET()).json()).states[0].orders[0].status,'open');
    assert.equal(states[store].orders[0].status,'open');
    assert.equal(writes.filter(s=>s===store).length,2);
  }
  now='2026-12-28T23:01:00Z';
  assert.deepEqual((await (await api.GET()).json()).states[0].orders.map(o=>o.name),['Morgen']);
  now='2026-12-31T23:01:00Z';
  assert.equal((await api.GET()).status,403);
});
test('fixed ice iPads can take shop orders for any pickup location without opening another desk', async () => {
  let now = '2026-12-28T07:30:00Z', profile;
  const ids = Array.from(m.SHOPS,s => s.id);
  const states = Object.fromEntries(ids.map(store => [store,m.emptyStore(2026,store)]));
  const fingerprint = (i,store,year) => JSON.stringify([i,store,year]);
  const mails = [];
  const stubs = {
    Date: class extends Date { constructor(...args){ super(...(args.length ? args : [now])); } },
    '../../../lib/auth/session': {getCurrentProfile:async()=>profile},
    '../../../oliebollenshop/server': {
      requestBody:r=>r.json(), readConfig:async()=>({...config(),revision:3}), inputFingerprint:fingerprint,
      readStore:async(year,store)=>states[store],
      createOrder:async(c,store,i,id,source,actorId,actor)=>{
        assert.equal(actorId,profile.id); assert.equal(source,'winkel');
        states[store]=m.addOrder(states[store],i,c,{id,source,actor,at:now,mailId:randomUUID(),fingerprint:fingerprint(i,store,c.year)});
        return states[store].orders.find(o=>o.id===id);
      },
      sendOrderConfirmation:async(year,store,id)=>{mails.push([year,store,id]);return 'sent';},
      json:data=>Response.json(data), errorResponse:e=>Response.json({message:e.message},{status:e.status||503}),
    },
  };
  const api=loader('app/api/oliebollenshop/afhalen/route.ts',stubs);
  const desk=loader('app/api/oliebollenshop/manage/route.ts',stubs);
  const post=(body,endpoint=api)=>endpoint.POST(new Request('https://app.test/',{method:'POST',body:JSON.stringify(body)}));
  for (const [index,store] of ids.entries()) {
    const target=ids[(index+1)%ids.length];
    profile={id:'ice-'+store,active:true,email:auth.resolveLoginEmail(iceLogins[store]),role:'ijs',store,permissions:{}};
    const view=await (await api.GET()).json();
    assert.deepEqual(view.stores,[store]); assert.deepEqual(view.entryStores,ids);
    assert.equal(view.config.revision,3); assert.equal(view.manager,false);
    const body={action:'order',id:randomUUID(),year:2026,configRevision:3,store,ipadStore:store,payByInvoice:true,
      order:input({email:'',pickupDate:'2026-12-28'})};
    assert.equal((await post(body,desk)).status,403);
    assert.equal((await post({...body,ipadStore:target})).status,403);
    assert.equal((await post({...body,year:2027})).status,403);
    assert.equal((await post({...body,configRevision:2})).status,409);
    assert.equal((await post({...body,store:'alle'})).status,400);
    const response=await post(body);
    const receipt=await response.json();
    assert.equal(response.status,200,receipt.message);
    assert.equal(receipt.totalCents,2640); assert.equal(receipt.payByInvoice,true);
    assert.equal(receipt.lines.find(l=>l.productId==='rozijnen').freeQuantity,1);
    assert.equal((await post(body)).status,200);
    assert.equal((await post({...body,order:{...body.order,name:'Anders'}})).status,409);
    const other={...body,id:randomUUID(),store:target,payByInvoice:false,order:input({name:'Andere winkel',pickupDate:'2026-12-29'})};
    const otherReceipt=await (await post(other)).json();
    assert.equal(otherReceipt.mailStatus,'sent'); assert.equal(otherReceipt.pickupDate,'2026-12-29');
    assert.deepEqual(mails.at(-1),[2026,target,other.id]);
    assert.doesNotMatch(JSON.stringify(otherReceipt),/states|email|phone|Andere winkel/);
    const pickups=await (await api.GET()).json();
    assert.deepEqual(pickups.states[0].orders.map(o=>o.number),[receipt.number]);
    assert.equal(pickups.states[0].orders[0].phone,'');
    profile={...profile,email:'personal@example.invalid'};
    assert.equal((await post({...body,id:randomUUID()})).status,403);
  }
  assert.equal(mails.length,4);
  for (const store of ids) {
    profile={active:true,role:'winkel',store,email:'strikpatisserie'+(store==='heyendaal'?'heyendaalseweg':store)+'@gmail.com'};
    const data=await (await desk.GET(new Request('https://app.test/?year=2026'))).json();
    assert.deepEqual(data.states[0].orders.map(o=>o.pickupDate).sort(),['2026-12-28','2026-12-29']);
  }
  now='2026-12-31T23:01:00Z';
  assert.equal((await post({action:'order',year:2026,store:profile.store,ipadStore:profile.store})).status,403);
});
test('API denies cross-store pickup commands before touching storage', async () => {
  let writes = 0;
  const api = loader('app/api/oliebollenshop/manage/route.ts', {
    '../../../lib/auth/session': { getCurrentProfile: async () => ({ active: true, role: 'winkel', store: 'lent', permissions: {} }) },
    '../../../oliebollenshop/server': { readConfig: async () => config(), mutateStore: async () => { writes++; }, json: (b, status=200) => Response.json(b,{status}), errorResponse: e => Response.json({message:e.message},{status:e.status||503}), requestBody: r => r.json() }
  });
  const response = await api.POST(new Request('https://app.test/api/oliebollenshop/manage', { method:'POST', body:JSON.stringify({year:2026,store:'daalseweg',action:'command',command:{kind:'collect'}}) }));
  assert.equal(response.status,403); assert.equal(writes,0);
});
test('staff deletion API persists only the cancelled order removal and never sends mail', async () => {
  let state = orderState(); const order = state.orders[0];
  state = m.applyCommand(state,{kind:'cancel',orderId:order.id,orderRevision:1},config(),randomUUID(),at,'Store');
  let mails = 0;
  const api = loader('app/api/oliebollenshop/manage/route.ts', {
    '../../../lib/auth/session': {getCurrentProfile:async()=>({id:'staff',active:true,role:'winkel',store:'lent',permissions:{}})},
    '../../../oliebollenshop/server': {
      readConfig:async()=>config(), requestBody:r=>r.json(),
      mutateStore:async(_year,_store,_actor,change)=>{state=change(state);return state;},
      sendOrderConfirmation:async()=>{mails++;},
      json:b=>Response.json(b),errorResponse:e=>Response.json({message:e.message},{status:e.status||503})
    }
  });
  const payload={year:2026,store:'lent',action:'command',id:randomUUID(),command:{kind:'delete',orderId:order.id,orderRevision:2}};
  const send=()=>api.POST(new Request('https://app.test/api/oliebollenshop/manage',{method:'POST',body:JSON.stringify(payload)}));
  assert.equal((await send()).status,200); const revision=state.revision;
  assert.equal(state.orders.length,0); assert.equal((await send()).status,200);
  assert.equal(state.revision,revision); assert.equal(mails,0);
});
test('each shared iPad may create an order elsewhere but cannot read or manage that pickup desk', async () => {
  const ipads = {
    'strikpatisseriedaalseweg@gmail.com': 'daalseweg',
    'strikpatisserieheyendaalseweg@gmail.com': 'heyendaal',
    'strikpatisserielent@gmail.com': 'lent',
    'strikpatisserieziekerstraat@gmail.com': 'ziekerstraat',
  };
  for (const [email, ownStore] of Object.entries(ipads)) {
    const foreign = ownStore === 'heyendaal' ? 'ziekerstraat' : 'heyendaal';
    const states = Object.fromEntries(m.SHOPS.map(s => [s.id, m.emptyStore(2026, s.id)]));
    const reads = [], calls = { creates: 0, mail: 0, other: 0 };
    const fingerprint = (i, store, year) => JSON.stringify([i, store, year]);
    const deniedWrite = async () => { calls.other++; throw new Error('Forbidden write reached storage'); };
    const api = loader('app/api/oliebollenshop/manage/route.ts', {
      '../../../lib/auth/session': { getCurrentProfile: async () => ({ id: 'ipad', email, full_name: 'Winkel', active: true, role: 'admin', store: 'winkel', permissions: { 'bakkerij.logistiek': true } }) },
      '../../../oliebollenshop/edits.server': { editOrder: deniedWrite, sendOrderChange: deniedWrite },
      '../../../oliebollenshop/server': {
        requestBody: r => r.json(), readConfig: async () => config(), inputFingerprint: fingerprint,
        readStore: async (_year, store) => { reads.push(store); return states[store]; },
        createOrder: async (c, store, i, id, source) => { calls.creates++; states[store] = m.addOrder(states[store], i, c, { id, fingerprint: fingerprint(i, store, c.year), mailId: randomUUID(), source, actor: 'Staff', at }); return states[store].orders.find(o => o.id === id); },
        sendOrderConfirmation: async () => { calls.mail++; return 'sent'; },
        mutateStore: deniedWrite, saveConfig: deniedWrite,
        json: b => Response.json(b), errorResponse: e => Response.json({message:e.message}, {status:e.status||503})
      }
    });
    const get = () => api.GET(new Request(`https://app.test/api/oliebollenshop/manage?year=2026&store=${foreign}`));
    const post = body => api.POST(new Request('https://app.test/api/oliebollenshop/manage', { method:'POST', body:JSON.stringify({year:2026,store:foreign,...body}) }));
    let response = await get(), data = await response.json();
    assert.equal(response.status, 200); assert.deepEqual(reads, [ownStore]);
    assert.deepEqual(data.stores, [ownStore]); assert.equal(data.states.length, 1); assert.equal(data.manager, false);
    assert.deepEqual(data.entryStores, Array.from(m.SHOPS, s => s.id));
    const payload = { action:'order', id:randomUUID(), configRevision:0, order:input({email:''}) };
    response = await post(payload); const receipt = await response.json();
    assert.equal(response.status, 200); assert.equal(receipt.totalCents, 2640);
    assert.equal(receipt.state, undefined); assert.equal(receipt.states, undefined);
    assert.equal(states[foreign].orders.length, 1); assert.equal(states[foreign].orders[0].source, 'winkel');
    assert.equal(states[ownStore].orders.length, 0); assert.equal(calls.creates, 1);
    // A lost response can be recovered without creating another order or exposing its desk.
    assert.equal((await post(payload)).status, 200); assert.equal(calls.creates, 1);
    assert.equal((await post({...payload, order:input({email:'', name:'Someone else'})})).status, 409);
    reads.length = 0;
    data = await (await get()).json();
    assert.deepEqual(reads, [ownStore]); assert.equal(data.states[0].orders.length, 0);
    for (const body of [
      ...['collect','reopen','cancel','delete','extra','invoice'].map(kind => ({action:'command',command:{kind}})),
      {action:'edit',targetStore:ownStore}, {action:'mail'}, {action:'change-mail'},
      {action:'config',revision:0,config:config()},
    ]) assert.equal((await post(body)).status, 403, `${ownStore}: ${body.action}`);
    assert.equal(calls.other, 0); assert.equal(calls.mail, 0);
  }
});
test('shared storage retries a concurrent collision, retaining both separate orders', async () => {
  let saved = m.emptyStore(2026, 'lent'); let collisions = 0;
  class StoreError extends Error { constructor(msg, status) { super(msg); this.status=status; } }
  const server = loader('app/oliebollenshop/server.ts', {
    '../lib/supabase/admin': { createAdminClient: () => ({}) },
    '../productie/documents.server': { ProductionStoreError: StoreError },
    '../productie/operationalStore.server': {
      readOperational: async () => structuredClone(saved),
      saveOperational: async (_key, previous, next) => { await new Promise(r=>setTimeout(r,1)); if (previous!==saved.revision) {collisions++; throw new StoreError('conflict',409);} saved=structuredClone(next); }
    }
  });
  await Promise.all(['One','Two'].map(name=>server.createOrder(config(),'lent',input({name}),randomUUID(),'online',null,'Online')));
  assert.equal(saved.orders.length,2); assert.equal(new Set(saved.orders.map(o=>o.number)).size,2); assert(collisions>0);
});
test('stale extra-stock revision cannot overwrite another iPad update', () => {
  const s=orderState(); const changed=m.applyCommand(s,{kind:'extra',revision:s.revision,quantities:{naturel:100}},config(),randomUUID(),at,'One');
  assert.throws(()=>m.applyCommand(changed,{kind:'extra',revision:s.revision,quantities:{naturel:20}},config(),randomUUID(),at,'Two'),/intussen gewijzigd/);
});
function checkoutHarness(conf, existing = null, now = '2026-12-09T12:00:00Z') {
  const calls = { orders: 0, mail: 0, rate: 0 };
  let created;
  const fingerprint = i => JSON.stringify([i.name, i.phone, i.email, i.slot, i.quantities, i.bonusProductId]);
  const api = loader('app/api/oliebollenshop/checkout/route.ts', {
    Date: class extends Date { constructor(value) { super(value === undefined ? now : value); } },
    '../../../oliebollenshop/server': {
      requestBody: r => r.json(), readConfig: async () => conf,
      readStore: async () => ({ orders: existing ? [existing] : [] }),
      inputFingerprint: fingerprint, mailConfigured: () => true,
      rateLimit: async () => { calls.rate++; },
      createOrder: async (c, store, i, id, source, actorId, actor, pickupCommitmentVersion) => { calls.orders++; created = m.addOrder(m.emptyStore(c.year, store), i, c, { id, fingerprint: fingerprint(i), mailId: randomUUID(), source, actor, at, pickupCommitment: { version: pickupCommitmentVersion, acceptedAt: at } }).orders[0]; return created; },
      sendOrderConfirmation: async () => { calls.mail++; return 'sent'; },
      json: (body, status=200) => Response.json(body,{status}),
      errorResponse: e => Response.json({message:e.message},{status:e.status||503})
    }
  });
  const send = (patch = {}) => api.POST(new Request('https://app.test/api/oliebollenshop/checkout', {method:'POST',body:JSON.stringify({id:randomUUID(),store:'lent',configRevision:conf.revision,order:input(),pickupCommitmentVersion:m.PICKUP_COMMITMENT_VERSION,...patch})}));
  return { calls, fingerprint, send, created: () => created };
}
test('online cutoff at 20:00 only closes the next pickup day', async () => {
  const h = checkoutHarness(config(), null, '2026-12-28T19:00:00Z');
  assert.equal((await h.send({ order: input({ pickupDate: '2026-12-29' }) })).status, 409);
  assert.equal(h.calls.orders + h.calls.mail, 0);
  const later = await h.send({ order: input({ pickupDate: '2026-12-30' }) });
  assert.equal(later.status, 200);
  assert.equal((await later.json()).pickupDate, '2026-12-30');
});
test('new public orders require the current pickup acknowledgment before writing or mailing', async () => {
  const h = checkoutHarness(config());
  for (const value of [undefined, null, false, true, '', 'old-version']) {
    const response = await h.send({ pickupCommitmentVersion: value });
    assert.equal(response.status, 400);
    assert.match((await response.json()).message, /ophaalt en betaalt/);
  }
  assert.equal(h.calls.orders, 0); assert.equal(h.calls.mail, 0); assert.equal(h.calls.rate, 0);
  assert.equal((await h.send()).status, 200);
  assert.equal(h.created().pickupCommitment.version, m.PICKUP_COMMITMENT_VERSION);
});
test('pickup acknowledgment gets a server timestamp and is retained unchanged on retry', async () => {
  let saved = m.emptyStore(2026, 'lent');
  const server = loader('app/oliebollenshop/server.ts', {
    '../lib/supabase/admin': { createAdminClient: () => ({}) },
    '../productie/documents.server': { ProductionStoreError: class extends Error {} },
    '../productie/operationalStore.server': {
      readOperational: async () => structuredClone(saved),
      saveOperational: async (_key, _previous, next) => { saved = structuredClone(next); }
    }
  });
  const id = randomUUID(), before = Date.now();
  const first = await server.createOrder(config(), 'lent', input(), id, 'online', null, 'Online', m.PICKUP_COMMITMENT_VERSION);
  assert.equal(first.pickupCommitment.version, m.PICKUP_COMMITMENT_VERSION);
  assert(Date.parse(first.pickupCommitment.acceptedAt) >= before);
  assert(Date.parse(first.pickupCommitment.acceptedAt) <= Date.now());
  const recovered = await server.createOrder(config(), 'lent', input(), id, 'online', null, 'Online', m.PICKUP_COMMITMENT_VERSION);
  assert.equal(saved.orders.length, 1);
  assert.equal(recovered.pickupCommitment.version, first.pickupCommitment.version);
  assert.equal(recovered.pickupCommitment.acceptedAt, first.pickupCommitment.acceptedAt);
  const staff = await server.createOrder(config(), 'lent', input(), randomUUID(), 'winkel', 'staff', 'Staff');
  assert.equal(staff.pickupCommitment, undefined);
});
test('closed checkout creates no order and sends no mail', async () => {
  const h=checkoutHarness({...config(),enabled:false});
  assert.equal((await h.send()).status,409); assert.equal(h.calls.orders,0); assert.equal(h.calls.mail,0);
});
test('public checkout prices on the server and rejects a stale price revision', async () => {
  const h=checkoutHarness(config());
  assert.equal((await h.send({configRevision:99})).status,409);
  const response=await h.send({order:input({totalCents:1})});
  assert.equal(response.status,200); assert.equal((await response.json()).totalCents,2640);
  assert.equal(h.calls.orders,1); assert.equal(h.calls.rate,1); assert.equal(h.calls.mail,1);
});
test('lost checkout response is recoverable after closure; different payload cannot reuse its key', async () => {
  const h=checkoutHarness({...config(),enabled:false});
  const normalized=m.normalizeInput(input(),config(),true);
  const o=orderState().orders[0]; o.fingerprint=h.fingerprint(normalized);
  const recover=checkoutHarness({...config(),enabled:false},o);
  const response=await recover.send({id:o.requestKey,pickupCommitmentVersion:undefined});
  assert.equal(response.status,200); assert.equal((await response.json()).number,o.number);
  assert.equal(recover.calls.orders,0); assert.equal(recover.calls.rate,0);
  assert.equal((await recover.send({id:o.requestKey,order:input({name:'Other Person'})})).status,409);
});

test('pickup search finds email, reversed name tokens and both Dutch phone formats', () => {
  const o = orderState().orders[0];
  for (const q of ['sam@example.invalid', 'JANSEN   sam', '+31 6 1234 5678', '0031612345678']) assert(m.matchesOrder(o, q), q);
  assert(m.matchesOrder({ ...o, phone: '+31 6 12345678' }, '0612345678'));
  assert(!m.matchesOrder(o, 'Jansen missing'));
});
function staffHarness(conf, initial) {
  let state = initial || m.emptyStore(2026, 'lent');
  const calls = { orders: 0, mail: 0 };
  const fingerprint = i => JSON.stringify([i.name, i.phone, i.email, i.slot, i.quantities, i.bonusProductId]);
  const api = loader('app/api/oliebollenshop/manage/route.ts', {
    '../../../lib/auth/session': { getCurrentProfile: async () => ({ id: 'staff', full_name: 'Lent', active: true, role: 'winkel', store: 'lent', permissions: {} }) },
    '../../../oliebollenshop/server': {
      requestBody: r => r.json(), readConfig: async () => conf, readStore: async () => state, inputFingerprint: fingerprint,
      createOrder: async (c, store, i, id, source) => { calls.orders++; state = m.addOrder(state, i, c, { id, fingerprint: fingerprint(i), mailId: randomUUID(), source, actor: 'Staff', at }); return state.orders.find(o=>o.id===id); },
      sendOrderConfirmation: async () => { calls.mail++; return 'sent'; },
      json: b => Response.json(b), errorResponse: e => Response.json({message:e.message}, {status:e.status||503})
    }
  });
  const post = (body) => api.POST(new Request('https://app.test/api/oliebollenshop/manage', { method:'POST', body:JSON.stringify({year:2026,store:'lent',action:'order',...body}) }));
  return { post, calls, state:()=>state, fingerprint };
}
test('staff entry shares reservations with online orders and returns actual quantities and amount', async () => {
  const h=staffHarness(config(),orderState());
  const response=await h.post({id:randomUUID(),configRevision:0,order:input({email:'',name:'Winkelklant'})});
  assert.equal(response.status,200); const receipt=await response.json();
  assert.equal(receipt.totalCents,2640); assert.equal(receipt.lines.reduce((n,l)=>n+l.quantity,0),15); assert.equal(receipt.slot,'10-12');
  assert.equal(h.state().orders.length,2); assert.equal(h.state().orders[1].source,'winkel');
  assert.equal(m.inventory(h.state(),config().products).reduce((n,r)=>n+r.reserved,0),30);
  assert.equal(h.calls.mail,0);
});
test('staff entry rejects stale displayed prices before saving or mailing', async () => {
  const h=staffHarness({...config(),revision:2});
  assert.equal((await h.post({id:randomUUID(),configRevision:1,order:input()})).status,409);
  assert.equal(h.calls.orders,0); assert.equal(h.calls.mail,0);
});
test('lost staff response recovers the original receipt after price change without another order', async () => {
  const conf=config(), h=staffHarness(conf), id=randomUUID();
  const first=await (await h.post({id,configRevision:0,order:input()})).json();
  conf.revision=1; conf.products=conf.products.map(p=>({...p,priceCents:999,active:false}));
  const retry=await h.post({id,configRevision:0,order:input()});
  assert.equal(retry.status,200); const receipt=await retry.json();
  assert.equal(receipt.number,first.number); assert.equal(receipt.totalCents,2640); assert.equal(h.calls.orders,1);
  assert.equal((await h.post({id,configRevision:0,order:input({name:'Other'})})).status,409);
});

test('day production counts each round once, keeps delivered units, and isolates forecasts by date', () => {
  const { businessTotalsByDate, dayProduction } = loader('app/oliebollenshop/dayProduction.ts');
  const amounts = (naturel, rozijnen = 0, appelbeignet = 0) => ({ naturel, rozijnen, appelbeignet });
  const date = '2026-12-29';
  const days = businessTotalsByDate([
    { date, forecast: amounts(100), confirmed: amounts(120), receipt: { amounts: amounts(90) } },
    { date, forecast: amounts(45), confirmed: amounts(30, 2), receipt: null },
    { date, forecast: amounts(5, 0, 3), confirmed: null, receipt: null },
    { date: '2026-12-20', forecast: amounts(200) },
  ]);
  const shops = config().products.map(product => ({ product, ordered: product.id === 'naturel' ? 11 : 0, extra: product.id === 'rozijnen' ? 6 : 0 }));
  const rows = dayProduction(shops, days[date]);
  assert.deepEqual(Array.from(rows, r => r.total), [136, 8, 3]);
  assert.equal(rows[0].forecast, 5);
  assert.equal(rows[0].delivered, 90);
  assert.deepEqual(Array.from(dayProduction(shops), r => r.total), [11, 6, 0]);
  const moved = orderState();
  moved.orders[0].movedTo = 'daalseweg';
  assert.ok(m.inventory(moved, config().products).every(r => r.reserved === 0 && r.ordered === 0));
});

test('all-store production returns only aggregate B2B amounts to management and keeps an iPad on its own shop', async () => {
  let profile = { active: true, role: 'manager', email: 'feline@strik-patisserie.nl' };
  const stores = m.SHOPS.map(s => m.emptyStore(2026, s.id));
  let reads = 0;
  let unavailable = false;
  const api = loader('app/api/oliebollenshop/manage/route.ts', {
    '../../../lib/auth/session': { getCurrentProfile: async () => profile },
    '../../../oliebollenshop/server': {
      readConfig: async () => config(), readStore: async (year, id) => m.emptyStore(year, id),
      readStoreSnapshot: async () => stores,
      readBusinessTotals: async () => { reads++; if (unavailable) throw Error(); return {}; },
      json: data => Response.json(data),
      errorResponse: e => Response.json({ message: e.message }, {status: e.status || 503}),
    },
  });
  const get = async () => (await api.GET(new Request('https://app.test/api/oliebollenshop/manage?winkel=alle'))).json();
  assert.equal(access.initialShopStore(profile, 'alle'), 'alle');
  assert.deepEqual((await get()).businessByDate, {});
  unavailable = true;
  assert.equal((await get()).businessByDate, null);
  profile = { active: true, role: 'admin', email: 'strikpatisserielent@gmail.com' };
  assert.equal(access.initialShopStore(profile, 'alle'), 'lent');
  const data = await get();
  assert.deepEqual(data.states.map(s => s.store), ['lent']);
  assert.equal(data.businessByDate, undefined);
  assert.equal(data.entryStores.length, 4);
  assert.equal(reads, 2);
});

test('winkelritten use the actual shop, date and pickup window, including bonus and older orders', () => {
  const t = loader('app/oliebollenshop/business/shopTrips.ts');
  const date = '2026-12-29';
  const stores = m.SHOPS.map(shop => m.emptyStore(2026, shop.id));
  const order = orderState({pickupDate:date,slot:'after12'}).orders[0];
  const lent = stores.find(s => s.store === 'lent');
  lent.orders.push(order, {...order,status:'cancelled'}, {...order,movedTo:'heyendaal'},
    {...order,pickupDate:undefined,slot:'08-10'}, {...order,slot:'after14',status:'collected'});
  lent.extra = {rozijnen:99};
  lent.extraByDate = {[date]:{rozijnen:40}};
  const book = t.emptyTripBook();
  const demand = t.tripDemand(stores, config().products, date, book);
  assert.deepEqual(Array.from(demand.windows, w=>w.arrival), ['09:00','11:00','13:00']);
  const rows = start => t.tripRows(demand,book,'rozijnen',start).find(r=>r.shop.id==='lent');
  assert.equal(rows('10:00').remaining,0);
  assert.equal(rows('12:00').remaining,30);
  assert.equal(rows('14:00').remaining,30);
  assert.equal(rows('12:00').ordered,6);
  assert.equal(rows('14:00').ordered,6);
  assert.equal(t.tripRows(demand,book,'rozijnen','12:00')[0].remaining,0);
  const oldYear = t.tripDemand(stores, config().products, '2026-12-31',book);
  assert.deepEqual(Array.from(oldYear.windows,w=>w.arrival),['07:00','09:00','11:00','13:00']);
  assert.equal(t.tripRows(oldYear,book,'rozijnen','08:00').find(r=>r.shop.id==='lent').remaining,120);
  assert.throws(()=>t.tripBookKey(2026,'2026-12-27'),/afhaaldag/);
});

test('Heyendaal rounds the daily shop total once and keeps the original forecast, exact orders and explicit trip splits', () => {
  const trips = loader('app/oliebollenshop/business/shopTrips.ts');
  const date = '2026-12-28', product = 'rozijnen';
  const stores = m.SHOPS.map(s => m.emptyStore(2026, s.id));
  const shop = stores.find(s => s.store === 'heyendaal');
  shop.extraByDate = { [date]: { rozijnen:165 } };
  const order = (slot, quantity) => ({ pickupDate:date, slot, status:'open', lines:[{productId:product, quantity}] });
  shop.orders.push(order('10-12',11), order('after12',22));
  const summary = () => {
    const state = m.shopPlanForDate(shop, date);
    const row = m.inventory(state, config().products).find(r=>r.id===product);
    return [row.ordered, row.extra, row.total, m.shopCrateLabel(product,row.total)];
  };
  assert.deepEqual(summary(),[33,177,210,'3½ krat']);
  const book = trips.emptyTripBook(), demand = trips.tripDemand(stores, config().products, date, book);
  const loads = b => Array.from(demand.windows, w =>
    trips.tripRows(demand,b,product,w.start).find(r => r.shop.id===shop.store).remaining);
  assert.deepEqual(loads(book), [180,30]);
  const override = trips.applyTripChange(book,demand,{kind:'plan',shop:shop.store,product,quantities:{'10:00':177,'12:00':0}},'Test',at);
  assert.deepEqual(loads(override), [188,22]);
  shop.orders.push(order('after12',12));
  assert.deepEqual(summary(),[45,165,210,'3½ krat']);
  shop.orders.push(order('10-12',1));
  assert.deepEqual(summary(),[46,194,240,'4 kratten']);
  shop.orders.at(-1).status='cancelled';
  assert.deepEqual(summary(),[45,165,210,'3½ krat']);
  assert.equal(m.storeForDate(shop,date).extra.rozijnen,165);
});

test('one daily forecast across trips, partial and extra handoffs, retry and undo do not affect production or B2B', () => {
  const t = loader('app/oliebollenshop/business/shopTrips.ts');
  const stores = m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  stores[0].extra = {naturel:100};
  const empty = t.emptyTripBook();
  const demand = t.tripDemand(stores,config().products,'2026-12-31',empty);
  const base = {shop:stores[0].store, product:'naturel'};
  const plan = {...base,kind:'plan',quantities:{'08:00':60,'10:00':0,'12:00':60,'14:00':0}};
  const apply = (book,cmd) => t.applyTripChange(book,demand,cmd,'Bakker',at);
  let book = apply(empty,plan);
  const dayTotal = () => demand.windows.reduce((sum,w)=>sum+t.tripRows(demand,book,'naturel',w.start)[0].loose,0);
  assert.equal(dayTotal(),120);
  assert.throws(()=>apply(book,{...plan,quantities:{...plan.quantities,'08:00':50}}),/precies/);
  const legacy = {...base,id:randomUUID(),start:'12:00',quantity:24,by:'Bakker',at};
  book = {...book, handoffs:[legacy]};
  const row = () => t.tripRows(demand,book,'naturel','12:00')[0];
  assert.equal(row().remaining,36);
  assert.equal(row().cratesNeeded,1);
  const second = {...base,kind:'dispatch',id:randomUUID(),start:'12:00',crates:1};
  book = apply(book,second);
  assert.equal(apply(book,second),book);
  assert.equal(row().sent,84);
  assert.equal(row().sentCrates,1);
  assert.equal(row().legacyPieces,24);
  assert.equal(row().remaining,0);
  assert.equal(row().cratesNeeded,0);
  assert.equal(t.tripRows(demand,book,'naturel','08:00')[0].remaining,60);
  assert.equal(dayTotal(),120);
  book = apply(book,{...base,kind:'undo',id:second.id});
  assert.equal(row().sent,24);
  assert.equal(row().remaining,36);
  assert.equal(book.handoffs[1].undone.by,'Bakker');
  assert.equal(row().sentCrates,0);
  assert.equal(book.handoffs[0].quantity,24);
  for (const invalid of [-1,0,1.5,999999,'2']) assert.throws(()=>apply(book,{...second,id:randomUUID(),crates:invalid}),/hele kratten/);
  assert.throws(()=>apply(book,{...legacy,kind:'dispatch'}),/Vernieuw/);
  const adjusted = structuredClone(demand); adjusted.shops[0].extra.naturel=30;
  assert.equal(t.looseStock(adjusted.shops[0],'naturel',adjusted,book)['12:00'],30);
  assert.equal(t.looseStock(adjusted.shops[0],'naturel',adjusted,book)['08:00'],0);
  assert.equal(stores[0].extra.naturel,100);
});

test('winkelritten check permissions and revisions and save to a separate date-specific register', async () => {
  const t = loader('app/oliebollenshop/business/shopTrips.ts');
  const date = '2026-12-31', stores = m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  let profile = {active:true,role:'winkel'}, book = t.emptyTripBook(), reads = 0, writes = 0;
  const api=loader('app/oliebollenshop/business/shopTripActions.ts',{
    '../../lib/auth/session':{getCurrentProfile:async()=>profile},
    '../../feestdagen/visibility.server':{getHolidaySelection:async()=>({ids:['oud-en-nieuw']})},
    '../../productie/documents.server':{ProductionStoreError:class extends Error{}},
    './shopTrips.server':{readShopTrips:async()=>{reads++;return {book,demand:t.tripDemand(stores,config().products,date,book)}}},
    '../../productie/operationalStore.server':{saveOperational:async(key,revision,next,actor)=>{
      assert.equal(key,'oliebollen:winkelritten:'+date);assert.equal(revision,book.revision);
      assert.equal(actor,'bakker-id');writes++;book=next;
    }},
  });
  const cmd={kind:'dispatch',id:randomUUID(),shop:'lent',product:'appelbeignet',start:'10:00',crates:2};
  assert.match((await api.saveShopTrip(2026,date,0,cmd)).error,/geen toegang/);
  assert.equal(reads,0);
  profile={active:true,role:'bakkerij',id:'bakker-id',full_name:'Bakker'};
  assert.equal((await api.saveShopTrip(2026,date,0,cmd)).book.revision,1);
  assert.match((await api.saveShopTrip(2026,date,0,cmd)).error,/bijgewerkt/);
  assert.equal(writes,1);
  assert.equal((await api.saveShopTrip(2026,date,1,{kind:'undo',id:cmd.id,shop:'lent',product:cmd.product})).book.revision,2);
  assert.equal(book.handoffs[0].quantity,180);
  assert.equal(book.handoffs[0].crates,2);
  assert.ok(book.handoffs[0].undone);
});

test('winkelritten round up per shop and product and keep actual crates independent of demand', () => {
  const t = loader('app/oliebollenshop/business/shopTrips.ts');
  const stores = m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  stores[0].extra = {naturel:65,rozijnen:60,appelbeignet:91,anders:5};
  stores[1].extra = {naturel:1,appelbeignet:90};
  const book = t.emptyTripBook();
  const demand = t.tripDemand(stores,config().products,'2026-12-31',book);
  const rows = product => t.tripRows(demand,book,product,'08:00');
  assert.deepEqual(Array.from(rows('naturel'),r=>r.cratesNeeded),[2,1,0,0]);
  assert.equal(rows('rozijnen')[0].cratesNeeded,1);
  assert.deepEqual(Array.from(rows('appelbeignet'),r=>r.cratesNeeded),[2,1,0,0]);
  assert.equal(rows('anders')[0].cratesNeeded,null);
  const cmd={kind:'dispatch',id:randomUUID(),shop:stores[0].store,product:'rozijnen',start:'08:00',crates:2};
  const updated=t.applyTripChange(book,demand,cmd,'Bakker',at);
  assert.equal(updated.handoffs[0].quantity,120);
  assert.equal(t.tripRows(demand,updated,'rozijnen','08:00')[0].remaining,0);
  assert.throws(()=>t.applyTripChange(book,demand,{...cmd,product:'anders'},'Bakker',at),/kratinhoud/);
});

test('edit, remove and restore an earlier trip by ID and recalculate both shops and pickup windows', () => {
  const t = loader('app/oliebollenshop/business/shopTrips.ts');
  const stores = m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  stores[0].extra = {naturel:180};
  const demand = t.tripDemand(stores,config().products,'2026-12-31',t.emptyTripBook());
  const first = {kind:'dispatch',id:randomUUID(),shop:stores[0].store,product:'naturel',start:'08:00',crates:1};
  const second = {...first,id:randomUUID()};
  let book = t.applyTripChange(t.emptyTripBook(),demand,first,'Bakafdeling',at);
  const apply = change => t.applyTripChange(book,demand,change,'Feline',at);
  book = apply(second);
  const edit = {...first,kind:'edit',shop:'lent',product:'appelbeignet',start:'12:00',crates:2};
  const row = (shop,product,start) => t.tripRows(demand,book,product,start).find(r=>r.shop.id===shop);
  assert.throws(()=>apply({...edit,id:randomUUID()}),/niet meer actief/);
  assert.throws(()=>apply({...edit,crates:0}),/hele kratten/);
  book = apply(edit);
  assert.equal(apply(edit),book);
  assert.equal(book.handoffs.length,2);
  assert.equal(book.handoffs[0].by,'Bakafdeling'); assert.equal(book.handoffs[0].edited.by,'Feline');
  assert.equal(row(first.shop,first.product,first.start).sent,60);
  assert.equal(row(first.shop,first.product,first.start).remaining,120);
  assert.equal(row(edit.shop,edit.product,edit.start).sent,180);
  const undo = {kind:'undo',id:first.id,shop:edit.shop,product:edit.product};
  book = apply(undo);
  assert.equal(row(edit.shop,edit.product,edit.start).sent,0);
  assert.throws(()=>apply(edit),/niet meer actief/);
  assert.throws(()=>apply(undo),/niet meer open/);
  book = apply({...undo,kind:'restore'});
  assert.equal(row(edit.shop,edit.product,edit.start).sent,180);
  assert.throws(()=>apply({...undo,kind:'restore'}),/niet verwijderd/);
  assert.equal(book.handoffs[1].id,second.id);
});
test('winkelritten combine stock and reservations and register actual quantities even after edits',()=>{
  const t=loader('app/oliebollenshop/business/shopTrips.ts');
  const stores=m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  const shop=stores[0].store;
  stores[0].extraByDate={'2026-12-28':{naturel:20}};
  stores[0].orders.push({pickupDate:'2026-12-28',slot:'10-12',status:'open',lines:[{productId:'naturel',quantity:6}]});
  const empty=t.emptyTripBook(), demand=t.tripDemand(stores,config().products,'2026-12-28',empty);
  const row=book=>t.tripRows(demand,book,'naturel','10:00')[0];
  assert.equal(row(empty).cratesNeeded,1);
  assert.equal(row(empty).remaining,30);
  const cmd={id:randomUUID(),kind:'dispatch',shop,product:'naturel',start:'10:00',crates:2,pieces:26};
  const book=t.applyTripChange(empty,demand,cmd,'Test',at);
  assert.equal(row(book).sent,26);assert.equal(row(book).remaining,4);
  const revised=t.applyTripChange(book,demand,{...cmd,kind:'edit',pieces:25},'Test',at);
  assert.equal(row(revised).remaining,5);
  for(const pieces of [0,1,1.1,121]) assert.throws(()=>t.applyTripChange(empty,demand,{...cmd,pieces},'Test',at),/werkelijke/);
});

test('packaging is independent of product quantities and travels with the actual receipt and any remainder', () => {
  const b = loader('app/oliebollenshop/business/rounds.ts');
  const dispatch = loader('app/oliebollenshop/business/dispatch.ts');
  const date = '2026-12-28', supplies = {bags:2, sugar:1, sticks:3};
  const row = {company:'AH Malden', date, deliveryAddress:'Voorbeeld 1', round:1, amounts:{...b.ZERO,rozijnen:60}};
  const change = (book,cmd) => b.changeBook(book,2026,cmd,'Test',at);
  let book = change(b.emptyBook(),{kind:'forecast', rows:[{...row,supplies}]});
  assert.equal(change(book,{kind:'forecast',rows:[row]}),book, 'an earlier template cannot erase packaging');
  book = change(book,{kind:'confirmed',rows:[row]});
  const key = book.rounds[0].key;
  assert.equal(b.plannedSupplies(book.rounds[0]).sticks,3);
  assert.throws(()=>change(book,{kind:'confirmed',rows:[{...row,supplies:{...supplies,sugar:0.5}}]}),/heel aantal/);
  assert.throws(()=>change(book,{kind:'confirmed',rows:[{...row,supplies:{...supplies,bags:-1}}]}),/heel aantal/);
  book = change(book,{kind:'confirmed',rows:[{...row,supplies:{...supplies,sticks:2}}]});
  assert.equal(book.rounds[0].forecastSupplies.sticks,3);
  assert.equal(b.plannedSupplies(book.rounds[0]).sticks,2);
  const rows = dispatch.dispatchRows(book.rounds,date);
  const [bon] = dispatch.mergeDispatch([],rows);
  assert.match(bon.oliebollenLoad,/1 krat · 60 met rozijnen · 2 dozen oliebolzakken · 1 zak losse poedersuiker · 2 dozen poedersuikerzakjes/);
  assert.equal(bon.lines.length,4);
  assert.equal(dispatch.mergeDispatch([{...bon,tags:['bezorgen']}],rows).length,1);
  const delivery = {kind:'deliver',key,recipient:'Winkelchef',amounts:row.amounts,carryRemainder:true};
  assert.throws(()=>change(book,delivery),/controleer ook/);
  book = change(book,{...delivery,supplies:{bags:2, sugar:1, sticks:1}});
  assert.equal(book.rounds[0].receipt.supplies.sticks,1);
  const next = dispatch.dispatchRows(book.rounds,date);
  assert.equal(next.length,1);
  assert.equal(next[0].round,2);
  assert.equal(next[0].supplies.sticks,1);
  assert.equal(next[0].amounts.rozijnen,0);
  assert.equal(dispatch.mergeDispatch([{...bon,lines:[{quantity:'1',description:'Appeltaart'}]}],next).length,2);
  assert.match(dispatch.mergeDispatch([],next)[0].oliebollenLoad,/0 kratten · 1 doos poedersuikerzakjes/);
  const edited = change(book,{kind:'confirmed',rows:[{...row,round:2,amounts:b.ZERO,supplies}]});
  assert.throws(()=>change(edited,{kind:'reopen',key}),/gewijzigd/);
  const reopened = change(book,{kind:'reopen',key});
  assert.equal(reopened.rounds.length,1);
  assert.equal(reopened.rounds[0].previousReceipts[0].supplies.sticks,1);
  assert.equal(b.plannedSupplies(reopened.rounds[0]).sticks,2);
});

test('the oliebollen worksheet accepts package counts and keeps sizes and units distinct', async () => {
  const x = require('xlsx'), b = loader('app/oliebollenshop/business/sheets.ts');
  const columns = ['Bedrijf','Datum','Ronde','Naturel','Rozijnen','Appelbeignets','Oliebolzakken (dozen van 1.000 stuks)','Losse poedersuiker (zakken van 25 kg)','Poedersuikerzakjes (dozen van 500 × 10 g)'];
  const read = (cells,head=columns)=>b.planFromSheet({Sheets:{Test:x.utils.aoa_to_sheet([head,['AH Gennep','28-12-2026',1,400,500,400,...cells]])}},'Test',2026);
  assert.equal((await read(['','','']))[0].supplies,undefined);
  assert.deepEqual({...(await read([0,0,0]))[0].supplies},{bags:0,sugar:0,sticks:0});
  const [plan] = await read([3,1,2]);
  assert.deepEqual({...plan.supplies},{bags:3,sugar:1,sticks:2});
  assert.deepEqual({...plan.amounts},{naturel:400,rozijnen:500,appelbeignet:400});
  await assert.rejects(read([3,-1,2]),/Regel 2/);
  await assert.rejects(read([3,1],columns.slice(0,-1)),/alle drie/);
});

const forecast = loader('app/oliebollenshop/shopForecast.ts');
const [d28,d29,d30,d31] = m.pickupDates(2026);
function heyendaal() {
  const store = m.emptyStore(2026,'heyendaal');
  store.extraByDate = {
    [d28]: {appelbeignet:33, naturel:94, rozijnen:165},
    [d29]: {appelbeignet:169, naturel:227, rozijnen:492},
    [d30]: {appelbeignet:396, naturel:462, rozijnen:1122},
  };
  store.extra = {appelbeignet:1782,naturel:2244,rozijnen:4554};
  store.orders = [
    {status:'collected',pickupDate:d28,lines:[{productId:'appelbeignet',quantity:22},{productId:'rozijnen',quantity:33}]},
    {status:'cancelled',pickupDate:d28,lines:[{productId:'appelbeignet',quantity:8}]},
    {status:'open',pickupDate:d29,lines:[{productId:'appelbeignet',quantity:20}]},
  ];
  return store;
}
const logCount = (s,counts,when=d28+'T14:00:00Z',date=d28,id=randomUUID()) =>
  forecast.saveCounts(s,date,counts,{},s.revision,id,when,'Test');
test('only shop management can use the full count form, and the server applies the projection once',async()=>{
  class Clock extends Date { constructor(...args){ super(...(args.length?args:[d28+'T14:00:00Z'])); } }
  const url='https://app.test/api/oliebollenshop/manage?year=2026&winkel=heyendaal&telling='+d28;
  const overview = new Request('https://app.test/api/oliebollenshop/manage?year=2026&retouren=1');
  let state=heyendaal(), reads=0;
  let profile={active:true,role:'winkel',email:'staff@example.invalid',store:'heyendaal',permissions:{}};
  const api=loader('app/api/oliebollenshop/manage/route.ts',{
    Date:Clock,
    '../../../lib/auth/session':{getCurrentProfile:async()=>profile},
    '../../../oliebollenshop/shopDelivery.server':{readShopDelivery:async()=>{reads++;return {appelbeignet:{source:'Winkelritten',pieces:90}};}},
    '../../../oliebollenshop/server':{readConfig:async()=>config(),json:(body,status=200)=>Response.json(body,{status}),
      readStoreSnapshot:async()=>[state],
      errorResponse:e=>Response.json({message:e.message},{status:e.status||503}),requestBody:r=>r.json(),
      mutateStore:async(_year,_store,_actor,apply)=>{state=apply(state);return state;}},
  });
  const request={year:2026,store:state.store,date:d28,revision:0,action:'telling',id:randomUUID(),
    counts:{appelbeignet:{delivered:90,returned:50,short:0}}};
  const write=()=>api.POST(new Request(url,{method:'POST',body:JSON.stringify(request)}));
  assert.equal((await api.GET(overview)).status,403);
  assert.equal((await api.GET(new Request(url))).status,403);
  assert.equal((await write()).status,403);
  assert.equal(reads,0);
  profile={active:true,id:'test',role:'manager',email:'feline@strik-patisserie.nl'};
  assert.equal((await (await api.GET(new Request(url))).json()).delivery.appelbeignet.pieces,90);
  assert.equal((await write()).status,200);
  assert.equal((await write()).status,200);
  assert.equal(state.revision,1); assert.equal(state.extraByDate[d29].appelbeignet,144);
  state.orders[0].email='private@example.invalid';
  const summary=await (await api.GET(overview)).json();
  assert.equal(summary.manager,true);
  assert.equal(summary.states[0].feedback.days[d28].appelbeignet.returned,50);
  assert.equal(summary.states[0].events.length,1);
  assert.doesNotMatch(JSON.stringify(summary),/private@example|actor|fingerprint|phone/);
  assert.equal(JSON.stringify(forecast.countRows(summary.states[0],d28)),JSON.stringify(forecast.countRows(state,d28)));
});
test('shop and ice iPads share one local count per day, with no access to other stores or customer details', async () => {
  let now = d28+'T14:30:00Z', profile = null, state, pieces = 90, reads = 0;
  const url = 'https://app.test/api/oliebollenshop/telling';
  const api = loader('app/api/oliebollenshop/telling/route.ts', {
    Date: class extends Date { constructor(...args){ super(...(args.length ? args : [now])); } },
    '../../../lib/auth/session': {getCurrentProfile: async () => profile},
    '../../../oliebollenshop/shopDelivery.server': {readShopDelivery: async (year, date, store) => {
      assert.deepEqual([year, date, store], [2026, d28, state.store]);
      return {appelbeignet:{source:'Winkelritten', pieces}, rozijnen:{source:'Dagbon', pieces:210}};
    }},
    '../../../oliebollenshop/server': {
      requestBody: r => r.json(), json: data => Response.json(data),
      errorResponse: e => Response.json({message:e.message}, {status:e.status || 503}),
      readStore: async (year, store) => { reads++; assert.deepEqual([year, store], [2026, state.store]); return state; },
      mutateStore: async (year, store, actor, change) => {
        assert.deepEqual([year, store, actor], [2026, state.store, profile.id]);
        return state = change(state);
      },
    },
  });
  const get = (query='') => api.GET(new Request(url+query));
  const write = body => api.POST(new Request(url, {method:'POST', body:JSON.stringify(body)}));
  const ice = store => ({active:true, id:'ice-'+store, email:auth.resolveLoginEmail(iceLogins[store]), store, role:'ijs', permissions:{}});
  for (const invalid of [null, {...ice('lent'),active:false}, {...ice('lent'),store:'heyendaal'},
    {...ice('lent'),email:'staff@example.invalid'}, {...ice('lent'),role:'winkel'}]) {
    profile = invalid;
    assert.equal((await get()).status,403);
    assert.equal((await write({})).status,403);
  }
  assert.equal(reads,0);
  for (const {id:store} of m.SHOPS) {
    state = {...heyendaal(), store};
    state.orders[0].name='Private customer';
    const account = store === 'heyendaal' ? 'heyendaalseweg' : store;
    const shop = {active:true,id:store,email:'strikpatisserie'+account+'@gmail.com',role:'winkel',store,permissions:{}};
    profile = shop;
    assert.equal((await get('?winkel=alle')).status,403);
    const first = await (await get()).json();
    assert.deepEqual(Object.keys(first).sort(), ['date','revision','rows','store']);
    assert.equal(first.date,d28); assert.equal(first.store,store); assert.equal(first.rows.length,3);
    assert.doesNotMatch(JSON.stringify(first),/Private customer|extraByDate|orders|events|adjustments|forecast/);
    assert.equal(first.rows.find(r=>r.id==='naturel').source,'Planning');
    assert.equal(first.rows.find(r=>r.id==='rozijnen').source,'Dagbon');
    assert.equal(first.rows.find(r=>r.id==='appelbeignet').returned,null);
    const apple = {delivered:90,returned:50,short:0};
    const body = {id:randomUUID(),date:d28,store,revision:first.revision,counts:{appelbeignet:apple}};
    for (const patch of [{date:d29},{store:store==='lent'?'heyendaal':'lent'},{action:'config'}])
      assert.equal((await write({...body,...patch})).status,403);
    for (const bad of [null,{...apple,returned:69},{...apple,short:-1},{...apple,short:1.5},{...apple,returned:'3'}])
      assert.equal((await write({...body,counts:{appelbeignet:bad}})).status,400);
    assert.equal((await write({...body,counts:{naturel:{...apple,delivered:999}}})).status,409);
    pieces=150;
    assert.equal((await write(body)).status,409);
    pieces=90;
    assert.equal(state.revision,0);
    assert.equal((await write(body)).status,200);
    assert.equal((await write(body)).status,200);
    assert.equal(state.revision,1); assert.equal(state.events.length,1);
    assert.equal(state.extraByDate[d29].appelbeignet,144);
    profile = ice(store);
    const shared = await (await get()).json();
    assert.equal(shared.rows.find(r=>r.id==='appelbeignet').returned,50);
    const update = {...body,id:randomUUID(),counts:{appelbeignet:{...apple,returned:0},rozijnen:{delivered:210,returned:0,short:10}}};
    assert.equal((await write(update)).status,409);
    assert.equal((await write({...update,revision:shared.revision})).status,200);
    assert.equal(state.extraByDate[d29].appelbeignet,169);
    assert.equal(state.events.at(-1).actor,profile.email);
    assert.equal(state.feedback.days[d28].naturel,undefined);
    profile = shop;
    const final = await (await get()).json();
    assert.equal(final.rows.find(r=>r.id==='appelbeignet').returned,0);
    assert.equal(final.rows.find(r=>r.id==='rozijnen').short,10);
  }
  now = '2026-12-28T23:01:00Z';
  assert.equal((await write({store:state.store,date:d28})).status,403);
  now = '2027-01-01T10:00:00Z';
  assert.equal((await get()).status,403);
  assert.equal((await write({})).status,403);
});
test('Ziekerstraat: uncollected items sold in the shop shift to retail once, including free items, without changing production',()=>{
  const date = '2026-12-28', base={naturel:53,rozijnen:117,appelbeignet:19};
  let state={...m.emptyStore(2026,'ziekerstraat'),extraByDate:{[date]:{...base}}};
  const add=(quantities,source)=>m.addOrder(state,input({pickupDate:date,quantities}),config(),{
    id:randomUUID(),mailId:randomUUID(),fingerprint:randomUUID(),source,actor:'Test',at:'2026-12-24T11:00:00Z'
  });
  state=add({rozijnen:8,appelbeignet:4},'winkel');
  state.orders[0].status='collected';
  for (const source of ['winkel','online']) state=add({rozijnen:10,appelbeignet:10},source);
  const totals=()=>Object.fromEntries(m.inventory(m.shopPlanForDate(state,date),config().products).map(r=>[r.id,r]));
  const before=totals();
  for(const order of state.orders.filter(o=>o.status==='open')) {
    order.status='cancelled'; order.soldInStoreAt='2026-12-28T16:30:00Z';
    assert.throws(()=>m.applyCommand(state,{kind:'delete',orderId:order.id,orderRevision:order.revision},config(),randomUUID(),at,'Test'),/winkelverkoop/);
  }
  for(const [id,amount,ordered,total] of [['rozijnen',22,8,150],['appelbeignet',20,4,45]]) {
    const row=totals()[id];
    assert.equal(row.reserved,0); assert.equal(row.ordered,ordered); assert.equal(row.collected,ordered);
    assert.equal(row.total,total); assert.equal(row.total,before[id].total);
    assert.equal(row.extra,before[id].extra+amount);
    const counted=forecast.countRows(state,date).find(r=>r.id===id);
    assert.equal(counted.base,base[id]); assert.equal(counted.ordered,ordered); assert.equal(counted.planned,total);
  }
  assert.deepEqual(state.extraByDate[date],base);
  const noForecast = m.shopPlanForDate({...state,extraByDate:{}},date);
  assert.equal(noForecast.extra.rozijnen,22);
  assert.equal(noForecast.extra.appelbeignet,20);
  assert.equal(m.shopPlanForDate(state,'2026-12-29').extra.rozijnen,undefined);
  for(const o of state.orders) delete o.soldInStoreAt;
  assert.equal(totals().appelbeignet.extra,base.appelbeignet+22);
});
test('Heyendaal: 22 reserved + 33 loose = 90, the 35 top-up pieces absorb returns before any decline',()=>{
  const state=heyendaal();
  const row=forecast.countRows(state,d28).find(r=>r.id==='appelbeignet');
  assert.equal(row.planned,90); assert.equal(row.ordered,22); assert.equal(row.base,33);
  for(const returned of [0,20,35,36,55,68]) {
    const updated=logCount(state,{appelbeignet:{delivered:90,returned,short:0}});
    const trend=forecast.shopTrend(updated.feedback,'appelbeignet');
    assert.equal(trend.rate,returned<=35?0:returned===36?-1/33:-0.15);
    assert.equal(updated.extraByDate[d29].appelbeignet,returned<=35?169:returned===36?164:144);
    assert.deepEqual(updated.orders,state.orders);
    assert.equal(updated.extra.rozijnen,4554);
    assert.deepEqual(updated.extraByDate[d28],state.extraByDate[d28]);
    assert.equal(state.extraByDate[d29].appelbeignet,169);
  }
});
test('shortages, edits, retries, clearing and multiple days recalculate once from the original forecast',()=>{
  const id=randomUUID(), when=d28+'T12:00:00Z';
  const first={rozijnen:{delivered:210,returned:0,short:45}};
  const plus=logCount(heyendaal(),first,when,d28,id);
  assert.equal(plus.extraByDate[d29].rozijnen,565);
  assert.equal(plus.extra.rozijnen,5237);
  assert.equal(logCount(plus,first,when,d28,id),plus);
  const repeat=logCount(plus,first);
  assert.equal(repeat.extra.rozijnen,5237);
  const correction=logCount(repeat,{rozijnen:{delivered:210,returned:0,short:10}});
  assert.equal(correction.extraByDate[d29].rozijnen,522);
  const neutral=logCount(correction,{rozijnen:{delivered:540,returned:58,short:0}},d29+'T13:00:00Z',d29);
  assert.equal(forecast.shopTrend(neutral.feedback,'rozijnen').days,2);
  assert.equal(neutral.extra.rozijnen,4554);
  assert.equal(neutral.extraByDate[d29].rozijnen,522);
  const clear=logCount(plus,{rozijnen:null});
  assert.equal(clear.extra.rozijnen,4554);
  assert.equal(clear.feedback.days[d28].rozijnen,undefined);
  assert.equal(plus.extraByDate[d29].naturel,227);
});
test('feedback respects Amsterdam 21:00 cutoff, protects manual changes and only rounds final load after adding orders',()=>{
  const entry={appelbeignet:{delivered:90,returned:50,short:0}};
  const before=logCount(heyendaal(),entry,d28+'T19:59:59Z');
  const after=logCount(heyendaal(),entry,d28+'T20:00:00Z');
  assert.equal(after.extraByDate[d29].appelbeignet,169);
  assert.equal(after.extraByDate[d30].appelbeignet,337);
  const shops=m.SHOPS.map(s=>s.id==='heyendaal'?before:m.emptyStore(2026,s.id));
  const overview=loader('app/oliebollenshop/crateOverview.ts').crateOverview(shops,config().products,d29,[]);
  const row=overview.rows.find(r=>r.name==='Heyendaal');
  assert.equal(row.reserved.appelbeignet,20);
  assert.equal(row.stock.appelbeignet,160);
  assert.equal(row.amounts.appelbeignet,180);
  assert.equal(overview.total.amounts.appelbeignet,180);
  const second=logCount(before,{appelbeignet:{delivered:180,returned:16,short:0}},d29+'T12:00:00Z',d29);
  // 180 - 20 reserved - 144 planned = 16 extra. No second penalty.
  assert.equal(forecast.shopTrend(second.feedback,'appelbeignet').difference,-15);
  const manual=m.applyCommand(before,{kind:'extra',pickupDate:d30,quantities:{appelbeignet:345},revision:before.revision},config(),randomUUID(),d28+'T16:30:00Z','Test');
  assert.equal(logCount(manual,{appelbeignet:null}).extraByDate[d30].appelbeignet,345);
});
test('30 Dec: a sold-out top-up lifts the 31st above the original forecast despite earlier returns',()=>{
  const s = heyendaal();
  s.extraByDate[d30].naturel = 170;
  s.orders.push({status:'open',pickupDate:d30,lines:[{productId:'naturel',quantity:104}]});
  s.feedback = {days:{
    [d28]:{naturel:{base:94,ordered:22,delivered:120,returned:21,short:0}},
    [d29]:{naturel:{base:193,ordered:19,delivered:240,returned:123,short:0}},
  },adjustments:{[d31]:{naturel:{base:2244,applied:1908}}}};
  s.extra.naturel = 1908;
  const when=d30+'T19:59:59Z', id=randomUUID(), delivered={naturel:{pieces:480,source:'Klaargezet'}};
  const counts={naturel:{delivered:480,returned:0,short:0}};
  const preview=forecast.projectCounts(s,d30,counts,delivered,new Date(when));
  const saved=forecast.saveCounts(s,d30,counts,delivered,s.revision,id,when,'Test');
  // 300 planned with crate rounding, 180 extra. 40% × -15% + 60% × 15% + 3pp = +6%.
  assert.equal(saved.feedback.days[d30].naturel.planned,300);
  assert.equal(saved.feedback.adjustments[d31].naturel.extraSold,180);
  assert.equal(saved.feedback.adjustments[d31].naturel.weather,true);
  assert.equal(saved.extra.naturel,2379);
  assert.equal(preview.next.extra.naturel,saved.extra.naturel);
  assert.equal(forecast.saveCounts(saved,d30,counts,delivered,s.revision,id,when,'Test'),saved);
  assert.equal(logCount(saved,counts,when,d30).extra.naturel,2379);
  assert.equal(saved.extra.rozijnen,s.extra.rozijnen);
  assert.deepEqual(saved.orders,s.orders);
  assert.equal(s.extra.naturel,1908);
  const corrected=logCount(saved,{naturel:{...counts.naturel,returned:180}},when,d30);
  assert.equal(corrected.feedback.adjustments[d31].naturel.extraSold,0);
  assert.equal(corrected.feedback.adjustments[d31].naturel.weather,false);
  assert.equal(corrected.extra.naturel,2109);
  assert.equal(logCount(corrected,{naturel:null},when,d30).extra.naturel,1908);
  const manual={...saved,extra:{...saved.extra,naturel:2400}};
  assert.equal(logCount(manual,{naturel:{...counts.naturel,returned:190}},when,d30).extra.naturel,2400);
});
test('30 Dec: normal crate fill is neutral, partial extra sales count net, weather requires shortage or sold-out extra',()=>{
  const s=heyendaal(), when=d30+'T18:00:00Z';
  s.extraByDate[d30].naturel=95; s.extra.naturel=1000;
  function count(delivered,returned,short=0) {
    return logCount(s,{naturel:{delivered,returned,short}},when,d30);
  }
  assert.equal(count(120,0).extra.naturel,1000);
  assert.equal(count(120,25).extra.naturel,1000);
  assert.equal(count(120,31).extra.naturel,950);
  assert.equal(count(120,0,6).extra.naturel,1080);
  const partial=count(180,54);
  assert.equal(partial.extra.naturel,1050);
  assert.equal(partial.feedback.adjustments[d31].naturel.extraSold,6);
  assert.equal(partial.feedback.adjustments[d31].naturel.weather,false);
  assert.equal(count(180,0,100).extra.naturel,1150);
  assert.equal(count(180,180).extra.naturel,850);
  const ordinary=logCount(s,{naturel:{delivered:180,returned:0,short:0}},d29+'T18:00:00Z',d29);
  assert.equal(ordinary.extra.naturel,1000);
  assert.equal(ordinary.feedback.adjustments[d31].naturel.weather,undefined);
});
test('30 Dec: beignet carry-over and reservations stay separate from actual extra sales and freeze at 21:00',()=>{
  const s=heyendaal();
  s.extraByDate[d30].appelbeignet=0; s.extra.appelbeignet=1000;
  s.feedback={days:{[d29]:{appelbeignet:{ordered:0,base:90,delivered:180,returned:90,short:0}}},adjustments:{}};
  s.orders.push({status:'open',pickupDate:d30,lines:[{productId:'appelbeignet',quantity:19}]},
    {status:'open',pickupDate:d31,lines:[{productId:'appelbeignet',quantity:100}]});
  const change=(state,returned,hour='19')=>logCount(state,{appelbeignet:{delivered:180,returned,short:0}},d30+'T'+hour+':00:00Z',d30);
  const out=change(s,0);
  assert.equal(out.feedback.days[d30].appelbeignet.opening,90);
  assert.equal(out.feedback.days[d30].appelbeignet.planned,90);
  assert.equal(out.feedback.adjustments[d31].appelbeignet.extraSold,90);
  assert.equal(out.extra.appelbeignet,1120);
  const returned=change(out,90);
  assert.equal(returned.extra.appelbeignet,1000);
  const stock=forecast.countRows(returned,d31).find(r=>r.id==='appelbeignet');
  assert.equal(stock.ordered,100); assert.equal(stock.opening,90);
  assert.equal(stock.planned,1080); // 100 reserved + 910 fresh loose, rounded up to 12 crates.
  const late=change(returned,0,'20');
  assert.equal(late.feedback.days[d30].appelbeignet.returned,0);
  assert.equal(late.extra.appelbeignet,1000);
  assert.equal(m.beignetStock(late,d31),90);
  assert.equal(late.feedback.adjustments[d31].appelbeignet.extraSold,0);
});
test('future counts, stale updates, changing deliveries, fractional pieces and impossible returns do not alter the plan',()=>{
  const s=heyendaal(), at=d28+'T10:00:00Z', count={delivered:90,returned:50,short:0};
  assert.throws(()=>logCount(s,{appelbeignet:count},at,d29),/vandaag/);
  assert.throws(()=>logCount(s,{appelbeignet:{...count,returned:69}}),/68 stuks/);
  assert.throws(()=>logCount(s,{appelbeignet:{...count,delivered:19}}),/minder/);
  for (const short of [-1,0.5,NaN,'5']) assert.throws(()=>logCount(s,{appelbeignet:{...count,short}}),/hele aantallen/);
  assert.throws(()=>forecast.saveCounts(s,d28,{appelbeignet:count},{appelbeignet:{pieces:100}},0,randomUUID(),at,'Test'),/levering/);
  assert.throws(()=>forecast.saveCounts(s,d28,{appelbeignet:count},{},1,randomUUID(),at,'Test'),/bijgewerkt/);
  assert.equal(s.feedback,undefined);
});
test('definitive shop receipts replace trip quantities per item, excluding removed, external, copied and undone deliveries',async()=>{
  const bon=(n,customer='Winkel Heyendaal')=>({receiptNumber:String(n),customer,lines:[{articleNumber:'90402',quantity:'2',description:''}]});
  const batch={date:d28,status:'definitief',receipts:[bon(1),bon(1),bon(2),bon(3),bon(4,'Extern')]};
  const handoffs=[{shop:'heyendaal',product:'naturel',quantity:55},{shop:'heyendaal',product:'appelbeignet',quantity:90},
    {shop:'lent',product:'appelbeignet',quantity:90},{shop:'heyendaal',product:'appelbeignet',quantity:15,undone:{}}];
  const api=loader('app/oliebollenshop/shopDelivery.server.ts',{
    '../lib/bakeryLogisticsStorage':{getLogisticsBatchForDate:async()=>batch,readLogisticsReceiptOverridesState:async()=>({overrides:[{id:d28+':3',date:d28,removed:true}]})},
    '../productie/operationalStore.server':{readOperational:async()=>({handoffs})},
  });
  const read=()=>api.readShopDelivery(2026,d28,'heyendaal');
  const actual=await read();
  assert.equal(actual.rozijnen.pieces,20); assert.equal(actual.naturel.pieces,20);
  assert.equal(actual.appelbeignet.pieces,90);
  assert.equal(actual.appelbeignet.source,'Winkelritten');
  batch.status='prognose';
  assert.equal((await read()).naturel.pieces,55);
  assert.equal((await read()).rozijnen,undefined);
});

test('Lent adds two crates MET and 60 beignets together, without changing scheduled windows or the original shop plan', async () => {
  const t = loader('app/oliebollenshop/business/shopTrips.ts');
  const date = '2026-12-28', shop = 'lent';
  const states = m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  const lent = states.find(s=>s.store===shop);
  lent.extraByDate = {[date]:{naturel:110,rozijnen:154,appelbeignet:33}};
  const initialState = structuredClone(lent);
  let book = t.emptyTripBook();
  const demand = () => t.tripDemand(states,config().products,date,book);
  const day = product => t.tripDay(demand().shops.find(s=>s.id===shop),product,book);
  const row = (product,start='10:00') => t.tripRows(demand(),book,product,start).find(r=>r.shop.id===shop);
  const run = cmd=>t.applyTripChange(book,demand(),cmd,'Test',at);
  const send = (product,crates,pieces)=>run({kind:'dispatch',id:randomUUID(),shop,product,crates,pieces,start:'10:00'});
  const api = loader('app/oliebollenshop/shopDelivery.server.ts',{
    '../lib/bakeryLogisticsStorage':{getLogisticsBatchForDate:async()=>null},
    '../productie/operationalStore.server':{readOperational:async()=>book},
  });
  const a = {id:randomUUID(),product:'rozijnen',full:2,loose:0};
  const b = {id:randomUUID(),product:'appelbeignet',full:0,loose:60};
  const cmd = {kind:'extra',shop,lines:[a,b]};
  assert.equal(day('rozijnen').planned,180);
  assert.equal(day('appelbeignet').planned,45);
  book = send('naturel',2,120);
  book = send('rozijnen',3,180);
  book = send('appelbeignet',1,45);
  const base = book;
  book = run(cmd);
  assert.equal(book.revision,base.revision+1);
  assert.equal(run(cmd),book);
  assert.equal(book.handoffs.length,5);
  assert.deepEqual(Array.from(demand().windows,w=>w.start),['10:00','12:00']);
  assert.deepEqual(Array.from(book.handoffs.slice(-2),e=>[e.start,e.crates,e.quantity]),[[t.EXTRA_RUN,2,120],[t.EXTRA_RUN,1,60]]);
  assert.deepEqual([day('rozijnen').sent,day('rozijnen').extra,day('appelbeignet').sent,day('appelbeignet').extra],[300,120,105,60]);
  assert.equal(row('rozijnen').sent,180);
  assert.equal(row('appelbeignet').sent,45);
  assert.equal((await api.readShopDelivery(2026,date,shop)).appelbeignet.pieces,105);
  assert.equal((await api.readShopDelivery(2026,date,shop)).rozijnen.pieces,300);
  assert.equal((await api.readShopDelivery(2026,date,'heyendaal')).rozijnen,undefined);
  assert.equal(day('naturel').sent,120);
  const undo = {kind:'undo',shop,product:b.product,id:b.id};
  book = run(undo);
  assert.equal(day('appelbeignet').sent,45);
  assert.equal(day('rozijnen').sent,300);
  book = run({...undo,kind:'restore'});
  assert.equal(day('appelbeignet').sent,105);
  book = run({...undo,kind:'edit',start:t.EXTRA_RUN,crates:1,pieces:30});
  assert.equal(day('appelbeignet').sent,75);
  assert.equal(row('appelbeignet').sent,45);
  assert.throws(()=>run({...undo,kind:'edit',start:'10:00',crates:1,pieces:30}),/tijdvakken/);
  assert.deepEqual(structuredClone(lent),initialState);
  // A combined entry made with the old form is already the full total.
  book = t.emptyTripBook();
  book = send('rozijnen',5,300);
  book = send('appelbeignet',2,105);
  assert.deepEqual([day('rozijnen').extra,day('appelbeignet').extra],[120,60]);
  book = run({...cmd,lines:[{...b,full:1,loose:15}]});
  assert.deepEqual([day('appelbeignet').sent,day('appelbeignet').extra],[210,165]);
  assert.equal(t.loadLabel('appelbeignet',105),'1 krat + 15 los');
  assert.equal(t.loadLabel('appelbeignet',60),'60 stuks');
});

test('extra shop run stays separate from open orders, rejects malformed or partially repeated submissions and saves once', async () => {
  const t = loader('app/oliebollenshop/business/shopTrips.ts');
  const date = '2026-12-28', shop = 'lent';
  const states = m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  states.find(s=>s.store===shop).extraByDate = {[date]:{rozijnen:100}};
  let book=t.emptyTripBook(), writes=0;
  const demand=t.tripDemand(states,config().products,date,book);
  const api=loader('app/oliebollenshop/business/shopTripActions.ts',{
    '../../lib/auth/session':{getCurrentProfile:async()=>({active:true,role:'bakkerij',id:'bakker-id',full_name:'Bakker'})},
    '../../feestdagen/visibility.server':{getHolidaySelection:async()=>({ids:['oud-en-nieuw']})},
    '../../productie/documents.server':{ProductionStoreError:class extends Error{}},
    './shopTrips.server':{readShopTrips:async()=>({book,demand})},
    '../../productie/operationalStore.server':{saveOperational:async(key,revision,next)=>{assert.equal(revision,book.revision);writes++;book=next;}},
  });
  const a = {id:randomUUID(),product:'rozijnen',full:1,loose:30};
  const b = {id:randomUUID(),product:'appelbeignet',full:0,loose:45};
  const save = (lines,revision=book.revision)=>api.saveShopTrip(2026,date,revision,{kind:'extra',shop,lines});
  for (const lines of [[],[a,null],[a,{...b,product:'toString'}],[a,{...b,id:a.id}],[a,{...b,product:a.product}],
    [a,{...b,loose:0}],[a,{...b,id:'abc'}],[a,{...b,full:-1}],[a,{...b,full:0.5}],[a,{...b,loose:999999}],
    [a,{...b,loose:'60'}],[a,{...b,loose:1.5}],[a,{...b,loose:-1}]]) assert.ok((await save(lines)).error);
  assert.equal(writes,0);
  assert.equal((await save([a,b])).book.revision,1);
  assert.match((await save([a,b],0)).error,/bijgewerkt/);
  assert.equal((await save([a,b])).book.revision,1);
  assert.ok((await save([a,{...b,id:randomUUID()}])).error);
  assert.equal(writes,1);
  const row=t.tripRows(demand,book,'rozijnen','10:00').find(r=>r.shop.id===shop);
  assert.deepEqual([row.remaining,row.sent,row.day.sent,row.day.extra],[120,0,90,90]);
  assert.equal(t.extraQuantity('appelbeignet',2,60),240);
  assert.equal(t.extraQuantity('naturel',0,30),30);
});

test('one piece count recalculates physical crates on entry and every correction, retaining exact pieces', () => {
  const t = loader('app/oliebollenshop/business/shopTrips.ts');
  const stores = m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  const shop = 'lent', date = '2026-12-28';
  let book = t.emptyTripBook();
  const demand = t.tripDemand(stores,config().products,date,book);
  const apply = change => t.applyTripChange(book,demand,change,'Test',at);
  const base = {shop, id:randomUUID(), product:'appelbeignet', start:'10:00'};
  for (const [product,pieces,crates] of [
    ['appelbeignet',105,2],['appelbeignet',60,1],['appelbeignet',90,1],['appelbeignet',91,2],
    ['rozijnen',120,2],['rozijnen',30,1],['naturel',61,2],['naturel',1,1],
  ]) {
    const cmd={...base,kind:book.handoffs.length?'edit':'dispatch',product,pieces};
    book = apply(cmd);
    assert.equal(book.handoffs.length,1);
    assert.equal(book.handoffs[0].crates,crates);
    assert.equal(book.handoffs[0].quantity,pieces);
    assert.equal(t.tripLoad(product,pieces).crates,crates);
    assert.equal(apply(cmd),book);
  }
  for(const pieces of [0,-1,'60',2.5,NaN,null,100001]) assert.throws(()=>apply({...base,kind:'edit',pieces}));
  assert.equal(t.tripLoad('appelbeignet',60).label,'1 krat met 60');
  assert.equal(t.tripLoad('rozijnen',120).label,'2 kratten');
  const old = {...base,kind:'dispatch',id:randomUUID(),crates:2,pieces:45};
  book = apply(old);
  book = apply({...base,kind:'edit',id:old.id,shop:'heyendaal',pieces:45});
  assert.equal(book.handoffs[1].crates,2);
  book = apply({...base,kind:'edit',id:old.id,pieces:60});
  assert.equal(book.handoffs[1].crates,1);
});

test('extras are available for retail even before customer orders go out, without allocating them twice', () => {
  const t = loader('app/oliebollenshop/business/shopTrips.ts');
  const stores = m.SHOPS.map(s=>m.emptyStore(2026,s.id)), date='2026-12-28', shop='lent', product='rozijnen';
  const lent = stores.find(s=>s.store===shop);
  lent.orders.push({pickupDate:date,slot:'10-12',status:'open',lines:[{productId:product,quantity:20}]});
  lent.extraByDate = {[date]:{rozijnen:40}};
  let book = t.emptyTripBook();
  const demand = t.tripDemand(stores,config().products,date,book);
  const apply = change => {book=t.applyTripChange(book,demand,change,'Test',at);};
  function check(remaining,sent,retail,extra){
    const row=t.tripRows(demand,book,product,'10:00').find(r=>r.shop.id===shop);
    assert.deepEqual([row.ordered,row.loose,row.remaining,row.day.planned,row.day.sent,row.day.retail,row.day.extra],
      [20,40,remaining,60,sent,retail,extra]);
  }
  const id=randomUUID();
  apply({kind:'extra',shop,lines:[{product,id,full:0,loose:120}]});
  check(60,120,120,120);
  apply({kind:'dispatch',shop,product,id:randomUUID(),start:'10:00',pieces:10});
  check(50,130,120,120);
  apply({kind:'dispatch',shop,product,id:randomUUID(),start:'10:00',pieces:50});
  check(0,180,160,120);
  apply({kind:'edit',id,shop,product,start:t.EXTRA_RUN,pieces:45});
  check(0,105,85,45);
  apply({kind:'undo',shop,product,id});
  check(0,60,40,0);
  apply({kind:'restore',shop,product,id});
  check(0,105,85,45);
});

test('daily handoffs cover multiple windows once while extra and older registrations retain their meaning',()=>{
  const t=loader('app/oliebollenshop/business/shopTrips.ts');
  const date='2026-12-29',shop='lent',states=m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  const s=states.find(s=>s.store===shop);
  s.extraByDate={[date]:{rozijnen:165,appelbeignet:45}};
  for (const [slot,quantity] of [['10-12',11],['after12',22]]) s.orders.push({slot,pickupDate:date,status:'open',lines:[{productId:'rozijnen',quantity}]});
  let book=t.emptyTripBook();
  const demand=()=>t.tripDemand(states,config().products,date,book);
  const day=(id='rozijnen')=>t.tripDay(demand().shops.find(r=>r.id===shop),id,book);
  const apply=c=>book=t.applyTripChange(book,demand(),{shop,...c},'Test',at);
  const line=(product,loose)=>({product,loose,full:0,id:randomUUID()});
  const a=line('rozijnen',120),b=line('appelbeignet',45);
  apply({kind:'dispatch',id:randomUUID(),product:'rozijnen',start:'10:00',pieces:60});
  apply({kind:'extra',lines:[line('rozijnen',60)]});
  assert.equal(day().remaining,150);
  const saved=apply({kind:'day',lines:[a,b]});
  assert.equal(apply({kind:'day',lines:[a,b]}),saved);
  assert.throws(()=>apply({kind:'extra',lines:[a,b]}));
  assert.deepEqual(Array.from(demand().windows,w=>w.arrival),['09:00','11:00']);
  assert.deepEqual({...day()},{total:270,planned:210,remaining:30,sent:240,retail:207,extra:60});
  assert.equal(day('appelbeignet').remaining,0);
  const cmd={id:a.id,product:a.product};
  apply({...cmd,kind:'edit',start:t.DAY_RUN,pieces:150});
  assert.equal(day().remaining,0);
  assert.equal(day().retail,237);
  apply({...cmd,kind:'undo'});
  assert.equal(day().remaining,150);
  apply({...cmd,kind:'restore'});
  assert.equal(day().sent,270);
});

test('returns only offset retail beignets starting on the 30th, before whole crates, including the 21:00 cutoff', () => {
  const f=loader('app/oliebollenshop/shopForecast.ts');
  const date='2026-12-29',tomorrow='2026-12-30';
  const s=orderState({pickupDate:tomorrow,quantities:{appelbeignet:10},bonusProductId:''});
  s.extraByDate={[date]:{appelbeignet:100,naturel:65},[tomorrow]:{appelbeignet:130,naturel:65,rozijnen:91}};
  s.extra={appelbeignet:100};
  s.feedback={days:{'2026-12-28':{appelbeignet:{ordered:0,returned:70,delivered:105,base:33,short:0}}},adjustments:{}};
  assert.equal(m.shopPlanForDate(s,date).extra.appelbeignet,135);
  const count=(state,n,hour='18')=>f.projectCounts(state,date,{appelbeignet:{ordered:0,returned:n,short:0,delivered:135}},
    {},new Date(date+'T'+hour+':01:00+01:00')).next;
  const first=count(s,65);
  assert.equal(first.feedback.days[date].appelbeignet.opening,70);
  assert.equal(m.shopPlanForDate(first,tomorrow).extra.appelbeignet,80); // 10 reserved + 65 retail -> 90 fresh
  assert.equal(m.shopPlanForDate(first,tomorrow).extra.naturel,120);
  assert.equal(m.shopPlanForDate(first,tomorrow).extra.rozijnen,120);
  assert.equal(m.shopPlanForDate(first,'2026-12-31').extra.appelbeignet,180);
  assert.equal(m.beignetStock(count(first,0),tomorrow),0);
  assert.equal(m.beignetStock(count(first,1,'21'),tomorrow),65);
  assert.equal(m.beignetStock(count(s,65,'21'),tomorrow),null);
  const corrected=count(first,136);
  assert.equal(m.beignetStock(corrected,tomorrow),136);
  assert.equal(m.shopPlanForDate(corrected,tomorrow).extra.appelbeignet,80);
  assert.equal(m.shopPlanForDate(corrected,tomorrow).orders[0].lines[0].quantity,10);
  assert.throws(()=>count(s,206),/205/);
  const next=f.projectCounts(first,tomorrow,{appelbeignet:{returned:120,short:0,delivered:90}},
    {},new Date(tomorrow+'T17:00:00+01:00')).next;
  assert.equal(m.beignetStock(next,'2026-12-31'),120);
  assert.equal(m.shopPlanForDate(next,'2026-12-31').extra.appelbeignet,0);
  assert.equal(first.extraByDate[tomorrow].appelbeignet,130);
});

test('one prepared total replaces earlier entries, can decrease to zero and never rewrites those entries',async()=>{
  const t=loader('app/oliebollenshop/business/shopTrips.ts');
  const stores=m.SHOPS.map(s=>m.emptyStore(2026,s.id)), date='2026-12-30';
  stores[0].extraByDate={[date]:{rozijnen:155}};
  const shop=stores[0].store;
  let b=t.emptyTripBook();
  b.handoffs.push({id:randomUUID(),shop,product:'rozijnen',quantity:60,start:'day'});
  const demand=t.tripDemand(stores,config().products,date,b);
  const current=()=>t.tripDay(demand.shops[0],'rozijnen',b);
  assert.equal(current().sent,60);
  const set=n=>{b=t.applyTripChange(b,demand,{kind:'ready',shop,amounts:{rozijnen:n}},'A',at)};
  set(240);assert.equal(current().extra,60);
  set(120);assert.equal(current().remaining,60);assert.equal(current().planned,180);
  set(0);assert.equal(current().sent,0);assert.equal(current().remaining,180);
  assert.equal(b.handoffs.length,1);assert.equal(b.handoffs[0].quantity,60);
  for (const n of [-1,0.5,NaN,100001]) assert.throws(()=>set(n),/stuks/);
  const d=loader('app/oliebollenshop/shopDelivery.server.ts',{
    '../lib/bakeryLogisticsStorage':{getLogisticsBatchForDate:async()=>null},
    '../bakkerij/logistiek/receiptDelivery':{},'../productie/operationalStore.server':{readOperational:async()=>b}});
  assert.equal((await d.readShopDelivery(2026,date,shop)).rozijnen.pieces,0);
});

test('a prepared AH order is editable, stays out of receipts, and opens exactly one new round after delivery', async()=>{
  const b=loader('app/oliebollenshop/business/rounds.ts');
  const {businessTotalsByDate}=loader('app/oliebollenshop/dayProduction.ts');
  const date='2026-12-29', amounts={...b.ZERO,naturel:120}, supplies={...b.NO_SUPPLIES,bags:1};
  const action=(book,cmd)=>b.changeBook(book,2026,cmd,'Test',at);
  let book=action(b.emptyBook(),{kind:'confirmed',rows:[{company:'AH Gennep',date,round:1,amounts,supplies}]});
  const key=book.rounds[0].key;
  const more={kind:'additional',key,amounts,supplies};
  const prep={kind:'prepare',key,amounts:{...amounts,naturel:60},supplies};
  assert.throws(()=>action(book,more),/ronde open/);
  assert.throws(()=>action(book,{...prep,amounts:{...amounts,naturel:61}}),/hele kratten/);
  book=action(book,prep);
  assert.equal(book.rounds[0].receipt,null);
  assert.equal(b.effective(book.rounds[0]).naturel,120);
  assert.equal(book.rounds[0].prepared.amounts.naturel,60);
  book=action(book,{...prep,amounts});
  book=action(book,{kind:'deliver',key,amounts,supplies,recipient:'Team'});
  const first=book.rounds[0];
  assert.throws(()=>action(book,prep),/geleverd/);
  book=action(book,more);
  assert.throws(()=>action(book,more),/ronde open/);
  const second=book.rounds[1];
  assert.equal(second.round,2);assert.equal(second.receipt,null);
  assert.equal(second.prepared.supplies.bags,1);
  book=action(book,{...prep,key:second.key});
  assert.equal(book.rounds[0],first);
  assert.equal(book.rounds[1].prepared.amounts.naturel,60);
  assert.equal(book.rounds[1].confirmed.naturel,120);
  assert.equal(businessTotalsByDate(book.rounds)[date].delivered.naturel,120);
  book=action(book,{...prep,kind:'deliver',key:second.key,recipient:'Team',carryRemainder:true});
  assert.equal(book.rounds[2].round,3);
  assert.equal(book.rounds[2].confirmed.naturel,60);
  book=action(book,{...prep,key:book.rounds[2].key});
  assert.throws(()=>action(book,{kind:'reopen',key:second.key}),/vervolgronde/);
});

test('Ritten separates open pickups by store, date and real slot without changing day targets or preparations',()=>{
  const t=loader('app/oliebollenshop/business/shopTrips.ts');
  const date='2026-12-30',stores=m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  const lent=stores.find(s=>s.store==='lent');
  const order=orderState({pickupDate:date}).orders[0];
  lent.orders=[order,{...order,slot:'after12'},{...order,slot:'12-14'},{...order,slot:'after14'},
    {...order,status:'collected'},{...order,status:'cancelled'},{...order,movedTo:'daalseweg'},
    {...order,pickupDate:'2026-12-31'}];
  lent.extraByDate={[date]:{rozijnen:95,appelbeignet:12}};
  const book=t.emptyTripBook();
  const read=()=>t.tripDemand(stores,config().products,date,book).shops;
  const shops=read(),shop=shops.find(s=>s.id==='lent');
  assert.ok(shops.every(s=>s===shop||!s.pickups.length));
  assert.deepEqual(Array.from(shop.pickups,w=>w.label),['10:00–12:00','12:00–16:30','12:00–14:00','14:00–16:30']);
  assert.equal(shop.pickups[0].amounts.rozijnen,6);
  assert.equal(shop.pickups[0].amounts.appelbeignet,4);
  assert.equal(shop.pickups[0].count,1);
  assert.ok(!JSON.stringify(shop.pickups).includes('Jansen'));
  const plan=t.tripDay(shop,'rozijnen',book).planned;
  assert.equal(plan,180);
  book.ready={lent:{rozijnen:{pieces:240,at,by:'Test'}}};
  assert.equal(JSON.stringify(read().find(s=>s.id==='lent').pickups),JSON.stringify(shop.pickups));
  lent.orders[0].status='collected';
  const later=read().find(s=>s.id==='lent');
  assert.equal(later.pickups.length,3);
  assert.equal(t.tripDay(later,'rozijnen',book).planned,plan);
  assert.equal(t.tripDay(later,'rozijnen',book).sent,240);
});

test('Ritten keeps personal BESTELD ticks per product, store and time slot separate from quantities and receipts',async()=>{
  const date='2026-12-30', docs=new Map();
  let profile={id:'a',active:true,role:'winkel'},writes=0,conflict=false;
  class ProductionStoreError extends Error { status=409 }
  const stubs={
    '../../lib/auth/session':{getCurrentProfile:async()=>profile},
    '../../feestdagen/visibility.server':{getHolidaySelection:async()=>({ids:['oud-en-nieuw']})},
    '../../productie/documents.server':{ProductionStoreError},
    '../server':{},'../logistics.server':{},
    '../../productie/operationalStore.server':{
      readOperational:async(key,empty)=>{assert.match(key,/^oliebollen:besteld-labels:/);return docs.get(key)??empty},
      saveOperational:async(key,revision,next,actor)=>{
        assert.equal(key,'oliebollen:besteld-labels:'+date+':a');
        assert.equal(actor,profile.id);
        assert.equal(revision,docs.get(key)?.revision??0);
        assert.deepEqual(Object.keys(next).sort(),['checked','revision']);
        if(conflict){
          conflict=false;
          docs.set(key,{revision:revision+1,checked:[...docs.get(key).checked,'lent:after14:naturel']});
          throw new ProductionStoreError();
        }
        writes++;docs.set(key,next);
      }
    }
  };
  const {savePickupLabel}=loader('app/oliebollenshop/business/shopTripActions.ts',stubs);
  const {readPickupLabels}=loader('app/oliebollenshop/business/shopTrips.server.ts',stubs);
  const tick=(shop,slot,product='naturel',value=true,day=date)=>savePickupLabel(2026,day,shop,slot,product,value);
  const read=async(day=date)=>Array.from((await readPickupLabels(2026,day,profile.id)).checked);
  assert.match((await tick('lent','10-12')).error,/geen toegang/);
  profile.role='bakkerij';
  for(const args of [['onbekend','10-12'],['lent','12:00'],['lent','10-12','suiker'],['lent','10-12','naturel',1],['lent','10-12','naturel',true,'2026-11-30']]){
    assert.ok((await tick(...args)).error);
  }
  assert.equal(writes,0);
  await tick('lent','10-12');
  await tick('lent','10-12');
  assert.equal(writes,1);
  assert.deepEqual(await read(),['lent:10-12:naturel']);
  assert.deepEqual(await read('2026-12-31'),[]);
  profile.id='b';
  assert.deepEqual(await read(),[]);
  profile.id='a';
  await tick('lent','10-12','rozijnen');
  await tick('lent','10-12','appelbeignet');
  await tick('daalseweg','10-12');
  await tick('lent','after12');
  await tick('lent','12-14');
  conflict=true;
  await tick('lent','10-12','naturel',false);
  assert.deepEqual(await read(),['lent:10-12:rozijnen','lent:10-12:appelbeignet','daalseweg:10-12:naturel','lent:after12:naturel','lent:12-14:naturel','lent:after14:naturel']);
  assert.equal(writes,7);
  assert.equal(docs.size,1);
  // Previously checked slots must stay checked until a specific product is unticked.
  const key='oliebollen:besteld-labels:'+date+':a';
  docs.set(key,{revision:9,checked:['lent:10-12','daalseweg:after12:naturel']});
  assert.deepEqual(await read(),['lent:10-12:naturel','lent:10-12:rozijnen','lent:10-12:appelbeignet','daalseweg:after12:naturel']);
  assert.equal(writes,7);
  await tick('lent','10-12','rozijnen',false);
  assert.deepEqual(await read(),['lent:10-12:naturel','lent:10-12:appelbeignet','daalseweg:after12:naturel']);
  assert.equal(docs.get(key).revision,10);
});

test('shop windows use outstanding quantities including free pieces and the actual Amsterdam pickup start',()=>{
  const {pickupWindows}=loader('app/oliebollenshop/pickupWindows.ts');
  const o=orderState().orders[0];
  const orders=[o,{...o,slot:'12-14'},{...o,status:'collected'},{...o,status:'cancelled'},{...o,movedTo:'daalseweg'}];
  const read=time=>pickupWindows(orders,'2026-12-31',new Date('2026-12-31T'+time+':00+01:00'));
  const r=read('11:59');
  assert.equal(r.length,2);assert.equal(r[0].amounts.rozijnen,6);
  assert.equal(r[0].due,true);assert.equal(r[1].due,false);
  assert.equal(read('12:00')[1].due,true);
});

test('preparing, adjusting and opening the next Gennep round never trigger a delivery notice', async()=>{
  const b=loader('app/oliebollenshop/business/rounds.ts');
  const amounts={...b.ZERO,rozijnen:60},supplies={...b.NO_SUPPLIES,bags:1};
  let saved=b.changeBook(b.emptyBook(),2026,{kind:'confirmed',rows:[{company:'AH Gennep',date:'2026-12-29',round:1,amounts,supplies}]},'Test',at);
  let jobs=0;
  const api=loader('app/oliebollenshop/business/actions.ts',{
    'next/server':{after:()=>{jobs++}},'../dayReport.server':{},
    '../../lib/auth/session':{getCurrentProfile:async()=>({active:true,role:'manager',full_name:'Test'})},
    '../../feestdagen/visibility.server':{getHolidaySelection:async()=>({ids:['oud-en-nieuw']})},
    '../../productie/documents.server':{ProductionStoreError:class extends Error{}},
    '../../productie/operationalStore.server':{readOperational:async()=>saved,saveOperational:async(k,v,next)=>{saved=next}},
  });
  const save=async(kind,i=0)=>assert.equal((await api.saveRounds(2026,saved.revision,{kind,key:saved.rounds[i].key,amounts,supplies,recipient:'Team'})).error,undefined);
  await save('prepare');assert.equal(jobs,0);
  await save('deliver');assert.equal(jobs,1);
  await save('additional');assert.equal(jobs,1);
  await save('prepare',1);assert.equal(jobs,1);
  assert.equal(saved.rounds[1].receipt,null);
});

test('AH sugar preferences follow the branch, not the current year or another customer in that town',()=>{
  const {sugarPreference}=loader('app/oliebollenshop/business/supplyPreferences.ts');
  for(const name of ['AH Gennep','Ah GENNEP','Albert Heijn Gennep B.V.']) assert.equal(sugarPreference(name).id,'sticks');
  for(const name of ['AH Malden','Albert Heijn Boxmeer','AH Boxmeer','Albert Heijn Malden']) assert.equal(sugarPreference(name).id,'sugar');
  for(const name of ['AH Lent','Bakkerij Gennep','Malden','']) assert.equal(sugarPreference(name),null);
});

test('first Gennep delivery from 2027 checks both extras across dates, imports and check-off without adding quantities',()=>{
  const {gennepSupplyQuestion:ask}=loader('app/oliebollenshop/business/supplyPreferences.ts');
  const b=loader('app/oliebollenshop/business/rounds.ts');
  const amounts={...b.ZERO,rozijnen:60}, all={bags:1,sugar:0,sticks:2};
  for(const year of [2026,2027,2028]){
    const first={company:'AH Gennep',date:year+'-12-29',round:1,amounts,supplies:{bags:0,sugar:2,sticks:0}};
    const later={...first,date:year+'-12-30',company:'Albert Heijn Gennep'};
    const malden={...first,company:'AH Malden',date:year+'-12-28'};
    const plan={kind:'forecast',rows:[later,malden,first]};
    const apply=(book,change)=>b.changeBook(book,year,change,'Test',at);
    const start=b.emptyBook();
    assert.equal(ask(start,year,{kind:'confirmed',rows:[malden]}),null);
    assert.equal(ask(start,year,{kind:'confirmed',rows:[{...first,supplies:all}]}),null);
    const book=apply(start,plan);
    const prep={kind:'prepare',key:book.rounds[2].key,amounts,supplies:{...all,bags:0}};
    const deliver={...prep,kind:'deliver',recipient:'Test',supplies:{...all,sticks:0}};
    if(year===2026){
      for(const change of [plan,prep,deliver]) assert.equal(ask(book,year,change),null);
      continue;
    }
    assert.match(ask(start,year,plan),/zonder poedersuikerzakjes en oliebolzakken/);
    assert.equal(start.rounds.length,0);
    assert.equal(ask(book,year,{kind:'confirmed',rows:[later]}),null);
    assert.match(ask(book,year,prep),/zonder oliebolzakken wilt klaarzetten/);
    const ready=apply(book,prep);
    assert.equal(ask(ready,year,prep),null);
    assert.match(ask(ready,year,deliver),/zonder poedersuikerzakjes als geleverd/);
    assert.equal(ask(ready,year,{...deliver,supplies:all}),null);
    assert.equal(ready.rounds[2].prepared.supplies.bags,0);
    const laterDelivery={...deliver,key:book.rounds[0].key};
    assert.match(ask(ready,year,laterDelivery),/eerste levering/);
    assert.equal(ask(apply(ready,deliver),year,laterDelivery),null);
    assert.equal(ask(apply(ready,laterDelivery),year,deliver),null);
  }
});

test('Planning shows loose sales, bookings and the exact Ritten plan without sharing customer records',()=>{
  const {shopPlanning}=loader('app/oliebollenshop/business/shopPlanning.ts');
  const t=loader('app/oliebollenshop/business/shopTrips.ts');
  const date='2026-12-30';
  const lent={...orderState({pickupDate:date,quantities:{appelbeignet:12,naturel:10},bonusProductId:'naturel'}),
    extraByDate:{[date]:{appelbeignet:99,naturel:30,rozijnen:89}},feedback:{days:{'2026-12-29':{appelbeignet:{returned:50}}}}};
  const stores=m.SHOPS.map(s=>s.id==='lent'?lent:m.emptyStore(2026,s.id));
  const result=shopPlanning(stores,2026);
  assert.equal(result.length,4);
  assert.equal(result.every(d=>d.shops.length===4),true);
  assert.equal(JSON.stringify(result).includes('Jansen'),false);
  const row=result.find(d=>d.date===date).shops.find(s=>s.id==='lent');
  assert.equal(row.forecast.appelbeignet,99);
  assert.equal(row.ordered.appelbeignet,12);
  assert.equal(row.ordered.naturel,11);
  assert.equal(row.total.appelbeignet,90);
  const shop=t.tripDemand(stores,config().products,date,t.emptyTripBook()).shops.find(s=>s.id==='lent');
  for(const id of Object.keys(row.total)) assert.equal(row.total[id],t.tripDay(shop,id,t.emptyTripBook()).planned);
});

test('fixed orders can be prepared and delivered exactly, never incremented like a shop or AH',()=>{
  const {isAH,validFixedAction}=loader('app/oliebollenshop/business/runStatus.ts');
  const b=loader('app/oliebollenshop/business/rounds.ts');
  for(const name of ['AH Gennep','ah malden','Albert Heijn Boxmeer','AH Nijmegen']) assert.equal(isAH(name),true);
  for(const name of ['Radboud UMC','AHOY','Huisarts Malden']) assert.equal(isAH(name),false);
  const amounts={...b.ZERO,naturel:50,rozijnen:50}, supplies={...b.NO_SUPPLIES,bags:1};
  const order={company:'Radboud UMC',confirmed:amounts,confirmedSupplies:supplies};
  for(const kind of ['prepare','deliver']){
    assert.equal(validFixedAction(order,{kind,amounts,supplies}),true);
    assert.equal(validFixedAction(order,{kind,amounts:{...amounts,naturel:60},supplies}),false);
    assert.equal(validFixedAction(order,{kind,amounts,supplies:b.NO_SUPPLIES}),false);
  }
  assert.equal(validFixedAction(order,{kind:'prepare',amounts:b.ZERO,supplies:b.NO_SUPPLIES}),true);
  assert.equal(validFixedAction(order,{kind:'additional',amounts,supplies}),false);
});

test('a later round is only extra after the original order and all carried quantities are delivered',()=>{
  const {orderNote}=loader('app/oliebollenshop/business/runStatus.ts');
  const b=loader('app/oliebollenshop/business/rounds.ts');
  const amounts={...b.ZERO,naturel:120},half={...b.ZERO,naturel:60};
  const row={company:'AH Malden',date:'2026-12-31',round:1,amounts};
  const apply=(book,change)=>b.changeBook(book,2026,change,'Test',at);
  let book=apply(b.emptyBook(),{kind:'forecast',rows:[row]});
  const label=i=>orderNote(book.rounds[i],book.rounds);
  const deliver=(i,n,carryRemainder=false)=>({kind:'deliver',key:book.rounds[i].key,amounts:n,recipient:'Team',carryRemainder});
  assert.equal(label(0),'');
  book=apply(book,deliver(0,half,true));
  assert.equal(label(0),'');
  assert.match(label(1),/Restant/);
  book=apply(book,deliver(1,half));
  assert.match(label(1),/Vooraf bestelde producten geleverd/);
  book=apply(book,{kind:'additional',key:book.rounds[1].key,amounts:half,supplies:b.NO_SUPPLIES});
  assert.match(label(2),/Extra boven prognose/);
  assert.equal(book.rounds[2].receipt,null);
  assert.equal(book.rounds[0].receipt.amounts.naturel,60);
  book=apply(b.emptyBook(),{kind:'confirmed',rows:[row,{...row,round:2}]});
  book=apply(book,deliver(0,amounts));
  assert.equal(label(1),'');
  book=apply(book,deliver(1,half));
  assert.equal(label(1),'');
});

test('a corrected definitive slip cannot reuse a stale preparation status or change a business order',async()=>{
  let book={revision:0,handoffs:[],plans:[]};
  const bons=[{id:'bon:3',signature:'current'}];
  const api=loader('app/oliebollenshop/business/shopTripActions.ts',{
    '../../lib/auth/session':{getCurrentProfile:async()=>({active:true,full_name:'Test'})},
    './access.server':{canOpenBusinessDesk:async()=>true},
    './shopTrips.server':{readTripDashboard:async()=>({book,bons})},
    '../../productie/documents.server':{ProductionStoreError:class extends Error{}},
    '../../productie/operationalStore.server':{saveOperational:async(key,revision,next)=>{assert.equal(key,'oliebollen:winkelritten:2026-12-31');book=next}},
  });
  const save=(signature,ready=true)=>api.saveShopTrip(2026,'2026-12-31',book.revision,{kind:'packBon',id:'bon:3',signature,ready});
  assert.ok((await save('older')).error);
  assert.equal(book.revision,0);
  assert.equal((await save('current')).book.packedBons['bon:3'].signature,'current');
  bons[0].signature='corrected';
  assert.ok((await save('current')).error);
  assert.equal((await save('corrected')).book.packedBons['bon:3'].signature,'corrected');
  assert.equal((await save('corrected',false)).book.packedBons['bon:3'],undefined);
});

test('management counts distinguish zero, missing, partial and cleared counts per shop and day',()=>{
  const {dailyCounts,initialCountDay}=loader('app/oliebollenshop/countOverview.ts');
  const stores=m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  const zero={delivered:60,returned:0,short:0};
  const all={naturel:zero,rozijnen:zero,appelbeignet:zero};
  const count=(i,day,counts,when)=>{stores[i]=forecast.saveCounts(stores[i],day,counts,{},stores[i].revision,randomUUID(),when,'Test')};
  assert.equal(dailyCounts(stores,d28).complete,0);
  assert.equal(initialCountDay(2026,stores,d28),d28);
  count(0,d28,all,'2026-12-28T15:00:00Z');
  count(1,d28,{naturel:zero},'2026-12-28T15:10:00Z');
  const summary=dailyCounts(stores,d28);
  assert.equal(summary.complete,1);
  assert.equal(summary.shops[0].counts.naturel.short,0);
  assert.equal(summary.shops[1].filled,1);
  assert.equal(summary.shops[1].counts.rozijnen,undefined);
  assert.equal(summary.shops[2].filled,0);
  for(const i of [1,2,3])count(i,d28,all,'2026-12-28T16:11:00Z');
  assert.equal(dailyCounts(stores,d28).complete,4);
  assert.equal(dailyCounts(stores,d28).shops[1].at,'2026-12-28T16:11:00Z');
  assert.equal(initialCountDay(2026,stores,d29),d28);
  count(0,d29,{naturel:zero},'2026-12-29T13:00:00Z');
  assert.equal(initialCountDay(2026,stores,d29),d29);
  assert.equal(dailyCounts(stores,d28).shops[0].at,'2026-12-28T15:00:00Z');
  count(0,d29,{naturel:null},'2026-12-29T13:10:00Z');
  assert.equal(initialCountDay(2026,stores,d29),d28);
  assert.equal(dailyCounts(stores,d29).shops[0].at,undefined);
  assert.equal(initialCountDay(2026,stores,'2027-01-02'),d31);
});

test('Planning opens on the Ritten date unless another delivery date or all days is selected',()=>{
  const {planningDay}=loader('app/oliebollenshop/business/shopPlanning.ts');
  const dates=['2026-12-17','2026-12-28','2026-12-29','2026-12-30','2026-12-31'];
  const day=(requested='',today='2026-12-29')=>planningDay(2026,today,requested,dates);
  assert.equal(day(),'2026-12-29');
  assert.equal(day('alle'),'');
  assert.equal(day('2026-12-30'),'2026-12-30');
  assert.equal(day('2026-12-17'),'2026-12-17');
  assert.equal(day('2026-12-23'),'2026-12-29');
  assert.equal(day('','2026-12-15'),'2026-12-28');
  assert.equal(day('','2027-01-03'),'2026-12-31');
});

test('customer subtotals and Excel count only the current delivered quantities across days and rounds',async()=>{
  const {customerGroups}=loader('app/oliebollenshop/business/deliveryTotals.ts');
  const x = require('xlsx');
  let file;
  const {downloadReceipts}=loader('app/oliebollenshop/business/sheets.ts',{xlsx:{...x,writeFile:book=>{
    file=x.read(x.write(book,{type:'buffer',bookType:'xlsx'}),{type:'buffer'});
  }}});
  const date='2026-12-29', amounts={naturel:300,rozijnen:540,appelbeignet:270};
  const receipt={amounts,supplies:{sugar:1,bags:2,sticks:0},recipient:'Test',by:'Test',at:date+'T07:30:00Z'};
  const r={company:'AH Malden',round:1,date,receipt,previousReceipts:[{...receipt,supplies:{sugar:2}}]};
  const rows=[
    {...r,round:2,company:'Albert Heijn Malden',receipt:{...receipt,amounts:{naturel:30,rozijnen:60,appelbeignet:0},supplies:undefined}},
    {...r,round:3,receipt:null,confirmed:amounts,prepared:{amounts}},
    {...r,date:'2026-12-28',company:'Ah Malden',previousReceipts:[]}, r,
    {...r,company:'AH Gennep',receipt:null,forecast:amounts}, {...r,company:'UMC'},
  ];
  const groups=customerGroups(rows);
  assert.equal(groups.length,3);
  assert.equal(groups[0].delivered.length,0);
  assert.equal(groups[1].rounds.map(r=>r.date+'-'+r.round).join(','),'2026-12-28-1,2026-12-29-1,2026-12-29-2,2026-12-29-3');
  assert.equal(groups[1].supplies.sugar,2);
  assert.equal(groups[1].amounts.rozijnen,1140);
  await downloadReceipts(rows,2026);
  assert.deepEqual(file.SheetNames,['Klanttotalen','Geleverd']);
  const totals=x.utils.sheet_to_json(file.Sheets.Klanttotalen,{header:1});
  assert.equal(totals.length,3);
  assert.deepEqual(totals[1],['AH Malden',3,630,1140,540,4,2,0]);
  assert.equal(x.utils.sheet_to_json(file.Sheets.Geleverd).length,4);
});
