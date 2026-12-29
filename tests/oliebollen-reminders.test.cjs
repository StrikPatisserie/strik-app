const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const { randomUUID } = require('node:crypto');
function loader(file, stubs = {}, cache = {}, env = {}) {
  file = path.resolve(file); if (cache[file]) return cache[file];
  const exports = {}; cache[file] = exports;
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(code, { exports, URL, Request, Response, Buffer, Date: stubs.Date || Date, Intl, AbortSignal, structuredClone, setTimeout, process: { env, cwd:()=>process.cwd() }, fetch: stubs.fetch || fetch, require(name) {
    if (name in stubs) return stubs[name]; if (name === 'server-only') return {};
    if (name.startsWith('.')) return loader(path.resolve(path.dirname(file), name + '.ts'), stubs, cache, env);
    return require(name);
  } }, { filename: file }); return exports;
}
const m = loader('app/oliebollenshop/model.ts');
const rules = loader('app/oliebollenshop/reminders.ts');
const mail = loader('app/oliebollenshop/mail.ts');
const sendingTime = new Date('2026-12-31T06:00:00Z');
const config = { ...m.emptyConfig(2026), enabled: true };
function state(store = 'lent', patch = {}) {
  const s = m.addOrder(m.emptyStore(2026, store), { name: 'Testklant <test>', email: 'reminder@example.invalid', phone: '0612345678', quantities: { naturel: 5, rozijnen: 5, appelbeignet: 4 }, slot: '10-12', bonusProductId: 'rozijnen' }, config, { id: randomUUID(), mailId: randomUUID(), fingerprint: randomUUID(), source: 'online', actor: 'Test', at: '2026-12-30T18:59:00Z' });
  Object.assign(s.orders[0], patch); return s;
}
class StoreError extends Error { constructor(status) { super('Storage unavailable'); this.status = status; } }
function logistics(options={}) {
  return {
    getLogisticsBatchForDate: async date => ({ date, status:'definitief', receipts:[], ...options.batch }),
    readLogisticsReceiptOverridesState: async strict => {
      assert.equal(strict,true);
      if (options.correctionsFail) throw Error('Onbereikbaar');
      return { overrides: options.overrides ?? [] };
    },
  };
}
function harness(initial = [state()], options = {}) {
  const data = new Map(initial.map(s => [`oliebollen:orders:2026:${s.store}`, structuredClone(s)]));
  const calls = [], receipts = new Map(); let delivered = 0, collisions = 0;
  const stubs = {
    '../lib/bakeryLogisticsStorage': logistics(options),
    '../lib/supabase/admin': { createAdminClient: () => { throw Error('Must use mocked storage'); } },
    '../productie/documents.server': { ProductionStoreError: StoreError },
    '../productie/operationalStore.server': {
      readOperational: async (key, empty) => { if (options.read) await options.read(key); return structuredClone(data.get(key) || empty); },
      saveOperational: async (key, revision, next) => {
        await new Promise(resolve => setTimeout(resolve, 0));
        if (options.write) await options.write(key, next, data);
        if ((data.get(key)?.revision || 0) !== revision) { collisions++; throw new StoreError(409); }
        data.set(key, structuredClone(next));
        if (options.afterWrite) options.afterWrite(key, next, data);
      }
    },
    fetch: async (_url, init) => {
      const payload = JSON.parse(init.body); calls.push(payload);
      assert([...data.values()].some(j => j.id === payload.id && j.html === payload.html), 'Persist message before sending');
      assert.equal(Object.keys(payload).sort().join(','), options.evening ? 'email,html,id,oliebollenPdf,subject,template,verdeelvellenPdf' : 'email,html,id,subject,template');
      if(options.evening) for (const pdf of [payload.oliebollenPdf, payload.verdeelvellenPdf]) {
        assert.equal(Buffer.from(pdf,'base64').subarray(0,5).toString(),'%PDF-');
      }
      if (options.transport) { const result = await options.transport(payload, calls.length); if (result) return result; }
      if (receipts.has(payload.id)) assert.equal(receipts.get(payload.id), JSON.stringify(payload));
      else { receipts.set(payload.id, JSON.stringify(payload)); delivered++; }
      if (options.timeoutAfterAcceptance && calls.length === 1) throw Error('Response lost after delivery');
      return Response.json({ sent: true, cratePdf:payload.oliebollenPdf?'voorbeeld.pdf':undefined,
        verdeelvellenPdf:payload.verdeelvellenPdf?'verdeelvellen.pdf':undefined });
    }
  };
  if (options.evening) {
    stubs['../lib/supabase/admin'] = { createAdminClient: () => ({ from: () => ({ select: () => ({
      in: async (_col, keys) => options.snapshotFails ? { error: 'unavailable' } : { data: keys.filter(k => data.has(k)).map(key => ({ key, value: data.get(key) })) },
    }) }) }) };
  }
  if (options.dashboard) stubs['./business/shopTrips.server']={readTripDashboard:async()=>options.dashboard};
  const api = loader(options.day ? 'app/oliebollenshop/dayReport.server.ts' : options.evening ? 'app/oliebollenshop/eveningSummary.server.ts' : options.large ? 'app/oliebollenshop/largeOrders.server.ts' : 'app/oliebollenshop/reminders.server.ts', stubs, {}, { WORDPRESS_USERNAME: 'local-test', WORDPRESS_APPLICATION_PASSWORD: 'local-test' });
  return { api, data, calls, receipts, get delivered() { return delivered; }, get collisions() { return collisions; }, order: (shop='lent') => data.get(`oliebollen:orders:2026:${shop}`).orders[0], send: (shop='lent', now=sendingTime) => api[options.large ? 'sendLargeOrderAlert' : 'sendOrderReminder'](2026, shop, data.get(`oliebollen:orders:2026:${shop}`).orders[0].id, now) };
}
test('the pickup-day reminder is due three hours before each slot, never the evening before or after pickup starts', () => {
  for (const [slot, due, start] of [['08-10','04:00','07:00'],['10-12','06:00','09:00'],['12-14','08:00','11:00'],['after14','10:00','13:00']]) {
    const o = state('lent', {slot}).orders[0];
    const at = new Date(`2026-12-31T${due}:00Z`);
    assert.equal(rules.reminderDueAt(o, 2026).toISOString(), at.toISOString());
    assert.equal(rules.reminderIsDue(o, 2026, new Date(at.getTime()-1)), false);
    assert.equal(rules.reminderIsDue(o, 2026, at), true);
    assert.equal(rules.reminderIsDue(o, 2026, new Date(`2026-12-31T${start}:00Z`)), false);
    assert.equal(rules.reminderIsDue(o, 2026, new Date('2026-12-30T19:15:00Z')), false);
  }
  assert.equal(rules.reminderYear(new Date('2026-12-27T22:59:59Z')), null);
  assert.equal(rules.reminderYear(new Date('2026-12-30T22:59:59Z')), 2026);
  assert.equal(rules.reminderYear(new Date('2027-12-31T04:00:00Z')), 2027);
  assert.equal(JSON.parse(fs.readFileSync('vercel.json')).crons.find(c=>c.path==='/api/oliebollenshop/reminders').schedule, rules.REMINDER_CRON);
});
test('20:00 Amsterdam on each pickup eve, then a different receipt three hours before pickup', async () => {
  for (const pickupDate of m.pickupDates(2026)) {
    const evening = new Date(Date.parse(pickupDate+'T20:00:00+01:00')-86400000);
    const h = harness([state('lent', { pickupDate, createdAt:'2026-12-24T11:00:00Z' })]);
    assert.equal(await h.send('lent', new Date(+evening - 1)), 'skipped');
    const run = await h.api.runOrderReminders(evening);
    assert.equal(run.kind, 'evening');
    assert.equal(run.results.find(s=>s.store==='lent').sent, 1);
    assert.equal(h.order().eveningReminder.sentAt, evening.toISOString());
    assert.equal(h.order().reminderStatus, undefined);
    assert.equal(await h.send('lent', new Date(+evening+300000)), 'skipped');
    const msg = h.calls[0];
    for (const part of ['We rekenen erop', m.pickupDateLabel(pickupDate), 'Oranje Marieplein 11', 'Tussen 10:00 en 12:00', '6 × Oliebollen met rozijnen (waarvan 1 gratis)', '26,40', 'Te betalen bij afhalen', 'op deze mail te antwoorden', 'Testklant &lt;test&gt;', h.order().number])
      assert(msg.html.includes(part), part);
    assert.match(msg.subject,/Morgen/);
    assert.doesNotMatch(msg.html,/vandaag|straks|<test>/i);
    assert.equal(await h.send('lent', new Date(pickupDate+'T07:00:00+01:00')), 'sent');
    assert.equal(h.order().reminderStatus, 'sent');
    assert.equal(h.order().eveningReminder.status,'sent');
    assert.equal(h.delivered,2);
    assert.notEqual(h.calls[0].id,h.calls[1].id);
    assert.match(h.calls[1].subject,/Vandaag/);
  }
  assert.equal(rules.reminderWindow(new Date('2026-12-31T19:00:00Z')),null);
  assert.equal(rules.reminderWindow(new Date('2027-12-30T19:00:00Z')).year,2027);
});
test('orders placed on the Dutch day of the evening mail skip only that mail, including in-store orders after 20:00', async () => {
  const eve = new Date('2026-12-30T19:00:00Z');
  for (const source of ['winkel','online']) {
    for (const createdAt of ['2026-12-29T23:00:00Z','2026-12-30T17:10:00Z','2026-12-30T20:05:00Z']) {
      const h = harness([state('lent',{source,createdAt})]);
      assert.equal(await h.send('lent', eve),'skipped');
      assert.equal(await h.send('lent', new Date('2026-12-30T22:59:59Z')),'skipped');
      assert.equal(h.data.size,1);
      assert.doesNotMatch(rules.reminderLabel(h.order()),/Avond/);
      assert.equal(await h.send(),'sent');
      assert.equal(h.delivered,1);
    }
    const h = harness([state('lent',{source,createdAt:'2026-12-29T22:59:59Z',updatedAt:'2026-12-30T10:00:00Z',payByInvoice:true})]);
    assert.equal(await h.send('lent',eve),'sent');
    assert.match(h.calls[0].html,/Op factuur/);
    assert.doesNotMatch(h.calls[0].html,/Te betalen bij afhalen/);
  }
});
test('evening only targets active pickups tomorrow with email and retries a lost receipt safely', async () => {
  const createdAt='2026-12-22T11:00:00Z', eve=new Date('2026-12-30T19:00:00Z');
  for (const patch of [{email:''},{status:'cancelled'},{status:'collected'},{movedTo:'daalseweg'},{pickupDate:'2026-12-30'},{eveningReminder:{status:'uncertain'}}]) {
    const h = harness([state('lent',{createdAt,...patch})]);
    assert.equal(await h.send('lent',eve),'skipped');
    assert.equal(h.calls.length,0);
  }
  const h = harness([state('lent',{createdAt})],{timeoutAfterAcceptance:true});
  assert.equal(await h.send('lent',eve),'failed');
  await Promise.all([h.send('lent',eve),h.send('lent',eve)]);
  assert.equal(h.delivered,1);
  assert.equal(h.order().eveningReminder.status,'sent');
  assert.equal(await h.send(),'sent');
  assert.equal(h.delivered,2);
  const late = harness([state('lent',{createdAt})]);
  assert.equal(await late.send('lent',new Date('2026-12-30T23:00:00Z')),'skipped');
});
test('a change on the same day does not repeat the evening reminder, a changed pickup date gets a new one',()=>{
  const edit = loader('app/oliebollenshop/edits.ts');
  const s = state('lent',{createdAt:'2026-12-22T11:00:00Z',pickupDate:'2026-12-29',eveningReminder:{status:'sent',sentAt:'2026-12-28T19:00:00Z',attempts:1}});
  const o = s.orders[0];
  const update = patch => edit.editedStates(s,s,o.id,1,{...edit.orderInput(o),...patch},false,config,randomUUID(),'2026-12-28T20:00:00Z','Test').order;
  assert.equal(update({slot:'after12'}).eveningReminder.status,'sent');
  assert.equal(update({pickupDate:'2026-12-30'}).eveningReminder,undefined);
});
test('early pickup slots, cutoff, reminders and collection follow the selected date', () => {
  for (const date of m.pickupDates(2026)) {
    const early = !date.endsWith('31');
    assert.deepEqual(Array.from(m.slotsForDate(date), slot => slot.id), early ? ['10-12', 'after12'] : ['08-10', '10-12', '12-14', 'after14']);
    assert.equal(m.pickupDateLabel(date).includes('Oudjaarsdag'), !early);
    const cutoff = Date.parse(date + 'T20:00:00+01:00') - 86400000;
    assert(m.beforePickupCutoff(date, new Date(cutoff - 1)));
    assert(!m.beforePickupCutoff(date, new Date(cutoff)));
    const s = state('lent', { pickupDate: date });
    assert.equal(rules.reminderDueAt(s.orders[0], 2026).toISOString(), date + 'T06:00:00.000Z');
    assert(mail.orderMail(s.orders[0], s).html.includes(m.pickupDateLabel(date)));
    assert.throws(() => m.applyCommand(s, { kind:'collect', orderId:s.orders[0].id, orderRevision:1 }, config, randomUUID(), '2026-12-27T09:00:00Z', 'Test'));
    assert.equal(m.applyCommand(s, { kind:'collect', orderId:s.orders[0].id, orderRevision:1 }, config, randomUUID(), date+'T10:00:00Z', 'Test').orders[0].status, 'collected');
  }
  const dated = { ...loader('app/oliebollenshop/edits.ts').orderInput(state().orders[0]), pickupDate:'2026-12-28', slot:'08-10' };
  assert.throws(() => m.normalizeInput(dated, config, true), /tijdvak/);
  assert.throws(() => m.normalizeInput({ ...dated, pickupDate:'2026-12-27' }, config, true), /afhaaldag/);
});

test('early afternoon order, receipt and reminder use noon; legacy 14:00 reminders keep their time', () => {
  const date = '2026-12-29';
  const base = loader('app/oliebollenshop/edits.ts').orderInput(state().orders[0]);
  const input = m.normalizeInput({ ...base, pickupDate:date, slot:'after12' }, config, true);
  const saved = m.addOrder(m.emptyStore(2026,'lent'), input, config, {id:randomUUID(),mailId:randomUUID(),fingerprint:'test',source:'online',actor:'Test',at:'2026-12-12T10:00:00Z'});
  const o = saved.orders[0];
  assert.equal(o.pickupHours, 'Vanaf 12:00 tot 16:30');
  assert(mail.orderMail(o,saved).html.includes(o.pickupHours));
  assert.equal(rules.reminderDueAt(o,2026).toISOString(), date+'T08:00:00.000Z');
  assert.equal(rules.reminderDueAt({...o, slot:'after14'},2026).toISOString(), date+'T10:00:00.000Z');
  for (const slot of ['08-10','12-14','after14']) assert.throws(() => m.normalizeInput({...input,slot},config,true), /tijdvak/);
  assert.throws(() => m.normalizeInput({...input,pickupDate:'2026-12-31'},config,true), /tijdvak/);
});
function readTable(html, index=0) {
  const table = [...html.matchAll(/<table\b[^>]*>(.*?)<\/table>/gs)][index][1];
  return [...table.matchAll(/<tr>(.*?)<\/tr>/gs)].map(([,row]) =>
    [...row.matchAll(/<t[hd]\b[^>]*>(.*?)<\/t[hd]>/gs)].map(([,cell]) =>
      cell.replace(/<br>/g,' ').replace(/<[^>]+>/g,'')));
}

test('evening email uses the following pickup day, across both channels, with physical units and zero shops', async () => {
  const overview = loader('app/oliebollenshop/eveningSummary.ts');
  const cron = JSON.parse(fs.readFileSync('vercel.json')).crons.find(c=>c.path==='/api/oliebollenshop/avondoverzicht');
  assert.equal(cron.schedule, '*/10 20-22 27-30 12 *');
  for (const day of [27,28,29,30]) {
    assert.equal(overview.eveningPickupDate(new Date('2026-12-'+day+'T19:05:00Z')), null);
    assert.equal(overview.eveningPickupDate(new Date('2026-12-'+day+'T19:59:59Z')), null);
    assert.equal(overview.eveningPickupDate(new Date('2026-12-'+day+'T20:00:00Z')), '2026-12-'+(day+1));
  }
  for (const d of ['2026-12-26','2026-12-31','2027-12-27']) {
    assert.equal(overview.eveningPickupDate(new Date(d+'T20:00:00Z')), null);
  }
  const pickupDate='2026-12-29', now=new Date('2026-12-28T20:00:00Z');
  const lent = state('lent', { pickupDate });
  lent.extra = { naturel:300 }; lent.extraByDate = { [pickupDate]:{naturel:500} };
  for (const patch of [{source:'winkel',pickupDate}, {status:'cancelled',pickupDate}, {movedTo:'daalseweg',pickupDate}, {pickupDate:'2026-12-30'}]) lent.orders.push(state('lent',patch).orders[0]);
  const h = harness([lent], {evening:true});
  const b = loader('app/oliebollenshop/business/rounds.ts');
  const rows = [1,2,3].map(round=>({company:'Test & Co',date:pickupDate,round,amounts:{...b.ZERO,naturel:10}}));
  let book = b.changeBook(b.emptyBook(),2026,{kind:'forecast',rows},'Test',now.toISOString());
  book = b.changeBook(book,2026,{kind:'confirmed',rows:[{...rows[0],amounts:{...b.ZERO,naturel:25}}]},'Test',now.toISOString());
  book = b.changeBook(book,2026,{kind:'deliver',key:book.rounds[2].key,amounts:b.ZERO,recipient:'Ontvanger'},'Test',now.toISOString());
  h.data.set(b.bookKey(2026),book);
  await Promise.all([h.api.sendEveningSummary(now), h.api.sendEveningSummary(now)]);
  assert.equal(h.delivered, 1);
  const msg=h.calls[0];
  assert.equal(msg.email,'info@strik-patisserie.nl'); assert.equal(msg.template,'INTERNAL_CONFIRMATION');
  assert(msg.subject.includes('29 december 2026'));
  const sheets = await require('pdf-lib').PDFDocument.load(Buffer.from(msg.verdeelvellenPdf,'base64'));
  assert.equal(sheets.getPageCount(), 5, 'four stores and one customer with two open rounds');
  const table = readTable(msg.html);
  assert.deepEqual(table[0],['Bestemming','MET','ZONDER','BEIGNET']);
  assert.doesNotMatch(msg.html,/OOK MEEGEVEN/);
  const lentIndex = table.findIndex(([title])=>title === 'Lent');
  assert.deepEqual(table[lentIndex],['Lent','12 1 krat','510 8½ krat','8 1 krat']);
  assert.deepEqual(table[lentIndex+1],['Waarvan klantbesteld','12 st.','10 st.','8 st.']);
  assert.deepEqual(table.at(-1),['Dagtotaal 13 kratten','12 1 krat','545 11 kratten','8 1 krat']);
  assert.match(table[1][0], /Test &amp; Co .*Ronde 1/); assert.doesNotMatch(table[1][0], /prognose/);
  assert.match(table[2][0], /Ronde 2 .*prognose/); assert(!msg.html.includes('Ronde 3'));
  for (const name of ['Ziekerstraat','Heyendaal','Daalseweg']) assert.deepEqual(table.find(([s])=>s === name), [name, ...Array(3).fill('0 0 kratten')]);
  assert(!msg.html.includes('Testklant')); assert(!msg.html.includes('example.invalid'));
  assert.equal(await h.api.sendEveningSummary(now),'sent'); assert.equal(h.delivered,1);
});

test('day logistics reports the load by destination and pickup date, including collected orders and dated extra stock', async () => {
  const pickupDate = '2026-12-29';
  const lent = state('lent', { pickupDate });
  lent.extra = { naturel: 99 };
  lent.extraByDate = { [pickupDate]: { naturel: 60 } };
  const migrated = state('lent').orders[0];
  delete migrated.pickupDate;
  lent.orders.push(migrated);
  for (const patch of [{ status: 'collected', source: 'winkel' }, { status: 'cancelled' }, { movedTo: 'daalseweg' }]) {
    lent.orders.push(state('lent', { pickupDate, ...patch }).orders[0]);
  }
  const states = m.SHOPS.map(shop => shop.id === 'lent' ? lent :
    shop.id === 'daalseweg' ? state('daalseweg', { pickupDate }) : m.emptyStore(2026, shop.id));
  const { shopDistribution } = loader('app/oliebollenshop/shopDistribution.ts');
  const data = shopDistribution(states, config.products, pickupDate);
  const lines = (distribution, store) => Array.from(distribution.stores.find(s => s.id === store).lines,
    line => [line.ordered, line.extra]);
  assert.deepEqual(lines(data, 'lent'), [[10, 80], [12, 0], [8, 0]]);
  assert.deepEqual(lines(data, 'daalseweg'), [[5, 0], [6, 0], [4, 0]]);
  assert.deepEqual(lines(data, 'ziekerstraat'), [[0, 0], [0, 0], [0, 0]]);
  assert.deepEqual(lines(shopDistribution(states, config.products, '2026-12-31'), 'lent'), [[5, 115], [6, 54], [4, 86]]);
  assert(!JSON.stringify(data).includes('Testklant'));
});

test('day start adds customers and shop quantities once in print order and keeps packaging outside the piece total', () => {
  const { oliebollenDayTable }=loader('app/bakkerij/logistiek/oliebollenDayTable.ts');
  const { shopDistribution }=loader('app/oliebollenshop/shopDistribution.ts');
  const { dispatchRows }=loader('app/oliebollenshop/business/dispatch.ts');
  const date='2026-12-28';
  const shops=m.SHOPS.map(shop=>{
    const s=m.emptyStore(2026,shop.id);
    s.extraByDate = {[date]:{naturel:110,rozijnen:150,appelbeignet:48}};
    return s;
  });
  const deliveries=dispatchRows([
    {date,company:'AH Gennep',round:1,confirmed:{rozijnen:500,naturel:400,appelbeignet:400},confirmedSupplies:{sticks:1}},
    {date:'2026-12-29',company:'Ander',round:1,confirmed:{rozijnen:500,naturel:400,appelbeignet:400}},
  ],date);
  const data={...shopDistribution(shops,config.products,date), deliveries};
  const table=oliebollenDayTable(data);
  assert.deepEqual([...table.columns],['MET','ZONDER','BEIGNET']);
  assert.equal(table.rows.length,5);
  assert.deepEqual([...table.rows[0].quantities],[540,420,450]);
  assert.deepEqual([...table.rows[0].extras],['1 doos poedersuikerzakjes']);
  assert.equal(table.rows[0].round,null);
  assert.deepEqual([...table.totals],[1140,900,810]);
  assert.equal(table.total,2850);
  const more=oliebollenDayTable({...data,deliveries:[...deliveries,{...deliveries[0],round:2,id:'second'}]});
  assert.deepEqual(Array.from(more.rows.slice(0,2), r=>r.round),[1,2]);
  assert.equal(more.total,4260);
  const onlyShops=oliebollenDayTable({...data,deliveries:[]});
  assert.equal(onlyShops.total,1440);
});

test('logistics distribution requires logistics access, accepts only pickup dates and reports storage failures', async () => {
  let profile = null;
  let states = m.SHOPS.map(shop => m.emptyStore(2026, shop.id));
  let reads = 0;
  const { GET } = loader('app/api/bakkerij-logistiek/oliebollen/route.ts', {
    '../lib/bakeryLogisticsStorage': logistics(),
    '../../../lib/auth/session': { getCurrentProfile: async () => profile },
    '../../../productie/operationalStore.server': {readOperational:async(_k,empty)=>empty},
    '../../../oliebollenshop/server': {
      readStoreSnapshot: async () => { reads++; return states; },
      readConfig: async () => config,
    },
  });
  const request = date => GET(new Request('https://example.test/api/bakkerij-logistiek/oliebollen?date=' + date));
  assert.equal((await request('2026-12-29&pdf=verdeelvellen')).status, 403);
  assert.equal((await request('2026-12-29')).status, 403);
  profile = { active: true, role: 'winkel', email: 'strikpatisserielent@gmail.com', permissions: { 'bakkerij.logistiek': true } };
  assert.equal((await request('2026-12-29')).status, 403);
  profile = { active: true, role: 'logistiek' };
  assert.equal((await request('2026-12-27')).status, 400);
  assert.equal(reads, 0);
  const ok = await request('2026-12-29');
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('Cache-Control'), 'private, no-store');
  assert.equal((await ok.json()).stores.length, 4);
  for (const [format, name, count] of [['1','Krattenlijst',1],['verdeelvellen','Verdeelvellen',4]]) {
    const pdf = await request('2026-12-29&pdf='+format);
    assert.equal(pdf.headers.get('Cache-Control'),'private, no-store');
    assert.equal(pdf.headers.get('Content-Type'),'application/pdf');
    assert.equal(pdf.headers.get('Content-Disposition'),'attachment; filename="'+name+'-2026-12-29.pdf"');
    const parsed = await require('pdf-lib').PDFDocument.load(await pdf.arrayBuffer());
    assert.equal(parsed.getPageCount(),count);
  }
  states = [];
  assert.equal((await request('2026-12-29')).status, 503);
});

test('no evening mail with incomplete data; lost response is retried using the original snapshot', async () => {
  const now=new Date('2026-12-30T20:00:00Z');
  const broken=harness([state()],{evening:true,snapshotFails:true});
  await assert.rejects(broken.api.sendEveningSummary(now)); assert.equal(broken.calls.length,0);
  const old=state(); delete old.orders[0].pickupDate;
  const h=harness([old],{evening:true,timeoutAfterAcceptance:true});
  assert.equal(await h.api.sendEveningSummary(now),'failed');
  h.order().status='cancelled';
  assert.equal(await h.api.sendEveningSummary(now),'sent'); assert.equal(h.delivered,1);
  assert.deepEqual(h.calls[0],h.calls[1]); assert.equal(readTable(h.calls[0].html).find(([s])=>s.startsWith('Lent'))[2], '60 1 krat');
  assert.match(h.calls[0].html,/Beignets gisteren nog niet geteld/);
});

test('email shows exact pickup address, slot, physical quantities, free item, amount and escaped name', () => {
  const s = state(), result = mail.reminderMail(s.orders[0], s);
  for (const text of ['31 december 2026', 'Oranje Marieplein 11', 'Tussen 10:00 en 12:00', '6 × Oliebollen met rozijnen (5 betaald + 1 gratis)', '26,40', 'Te betalen bij afhalen', 'op deze mail te antwoorden']) assert(result.html.includes(text), text);
  assert(result.subject.includes(s.orders[0].number)); assert(!result.html.includes('<test>'));
  assert(result.html.includes('Testklant &lt;test&gt;'));
});
test('skip no email, cancelled, collected, sent and uncertain; online and shop orders eligible', async () => {
  for (const patch of [{ email: '' }, { status: 'cancelled' }, { status: 'collected' }, { reminderStatus: 'sent' }, { reminderStatus: 'uncertain' }]) {
    const h = harness([state('lent', patch)]); assert.equal(await h.send(), 'skipped'); assert.equal(h.calls.length, 0); assert.equal(h.data.size, 1);
  }
  for (const source of ['online', 'winkel']) { const h = harness([state('lent', { source })]); assert.equal(await h.send(), 'sent'); assert.equal(h.delivered, 1); }
  const h = harness(); assert.equal(await h.send('lent', new Date('2026-12-09T12:00:00Z')), 'skipped'); assert.equal(h.data.size, 1);
});
test('durable receipt and status are stored; repeated runs send no duplicate or confirmation UUID', async () => {
  const h = harness(), confirmationId = h.order().mailId;
  assert.equal(await h.send(), 'sent'); assert.equal(h.order().reminderStatus, 'sent'); assert.equal(h.order().reminderSentAt, sendingTime.toISOString());
  assert.notEqual(h.calls[0].id, confirmationId); assert.equal(await h.send(), 'skipped'); assert.equal(h.calls.length, 1);
});
test('SMTP failure retries the same UUID, recipient and exact message', async () => {
  const h = harness(undefined, { transport: (_p, n) => n === 1 ? Response.json({ sent: false }, { status: 502 }) : null });
  assert.equal(await h.send(), 'failed'); assert.equal(h.order().reminderAttempts, 1);
  assert.equal(await h.send(), 'sent'); assert.equal(h.order().reminderAttempts, 2);
  assert.deepEqual(h.calls[0], h.calls[1]); assert.equal(h.delivered, 1);
});
test('timeout after delivery and overlapping cron calls reuse the relay receipt', async () => {
  const lost = harness(undefined, { timeoutAfterAcceptance: true });
  assert.equal(await lost.send(), 'failed'); assert.equal(await lost.send(), 'sent'); assert.equal(lost.delivered, 1);
  const concurrent = harness(); await Promise.all([concurrent.send(), concurrent.send()]);
  assert.equal(concurrent.order().reminderStatus, 'sent'); assert.equal(concurrent.delivered, 1); assert(concurrent.collisions > 0);
  assert.equal(new Set(concurrent.calls.map(p => p.id)).size, 1);
});
test('uncertain receipt is shown for manual attention and never blindly resent', async () => {
  const h = harness(undefined, { transport: () => Response.json({ code: 'wedding_mail_uncertain' }, { status: 409 }) });
  assert.equal(await h.send(), 'uncertain'); assert.equal(await h.send(), 'skipped'); assert.equal(h.calls.length, 1);
  assert.match(rules.reminderLabel(h.order()), /onzeker/);
});
test('storage failure before durable message prevents sending; missing local order receipt repairs without resending', async () => {
  const broken = harness(undefined, { write: key => { if (key.includes(':reminder:')) throw new StoreError(503); } });
  await assert.rejects(broken.send()); assert.equal(broken.calls.length, 0);
  let fail = true;
  const h = harness(undefined, { write: key => { if (key.includes(':orders:') && fail) { fail = false; throw new StoreError(503); } } });
  await assert.rejects(h.send()); assert.equal(h.delivered, 1); assert.equal(await h.send(), 'sent'); assert.equal(h.calls.length, 1); assert.equal(h.order().reminderStatus, 'sent');
});
test('cancellation while preparing message is checked again before sending', async () => {
  const h = harness(undefined, { afterWrite: (key, _next, data) => { if (key.includes(':reminder:')) data.get('oliebollen:orders:2026:lent').orders[0].status = 'cancelled'; } });
  assert.equal(await h.send(), 'skipped'); assert.equal(h.calls.length, 0);
});
test('one unavailable store does not prevent other stores from receiving reminders', async () => {
  const h = harness(m.SHOPS.map(shop => state(shop.id)), { read: key => { if (key === 'oliebollen:orders:2026:ziekerstraat') throw new StoreError(503); } });
  const r = await h.api.runOrderReminders(sendingTime);
  assert.equal(r.results.filter(s => s.sent === 1).length, 3); assert.equal(r.results.find(s => s.store === 'ziekerstraat').unavailable, true); assert.equal(h.delivered, 3);
});
function routeHarness(profile = null, secret = 'local-cron-test', large = false) {
  let runs = 0, reads = 0;
  const api = loader(large ? 'app/api/oliebollenshop/large-orders/route.ts' : 'app/api/oliebollenshop/reminders/route.ts', {
    Date: class extends Date { constructor(value) { super(value === undefined ? '2026-12-09T12:00:00Z' : value); } },
    '../../../lib/auth/session': { getCurrentProfile: async () => profile },
    '../../../oliebollenshop/server': { json: (b, status=200) => Response.json(b, { status, headers: { 'Cache-Control': 'private, no-store' } }), readStore: async (_year, store) => { reads++; return state(store); }, mailConfigured: () => true },
    '../../../oliebollenshop/edits.server': { retryOrderChanges: async () => [] },
    '../../../oliebollenshop/largeOrders.server': { runLargeOrderAlerts: async () => { runs++; return { year: 2026, results: [] }; } },
    '../../../oliebollenshop/reminders.server': { runOrderReminders: async () => { runs++; return { skipped: 'Outside window' }; } }
  }, {}, { CRON_SECRET: secret });
  return { get: (query='', bearer) => api.GET(new Request('https://app.test/api/oliebollenshop/reminders' + query, { headers: bearer ? { Authorization: 'Bearer ' + bearer } : {} })), get runs() { return runs; }, get reads() { return reads; } };
}
test('cron requires exact secret; normal logged-in users cannot trigger sending, admin dry run is read-only', async () => {
  const no = routeHarness(); for (const [q, token] of [['', undefined], ['', 'wrong'], ['?dryRun=1', undefined]]) assert.equal((await no.get(q, token)).status, 403);
  assert.equal(no.runs + no.reads, 0);
  assert.equal((await no.get('', 'local-cron-test')).status, 200); assert.equal(no.runs, 1);
  const staff = routeHarness({ active: true, role: 'winkel', store: 'lent', permissions: {} }); assert.equal((await staff.get('?dryRun=1')).status, 403);
  const admin = routeHarness({ active: true, role: 'management', email: 'feline@strik-patisserie.nl', permissions: {} });
  assert.equal((await admin.get()).status, 403);
  const response = await admin.get('?dryRun=1'); assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'private, no-store');
  const body = await response.json(); assert.equal(body.hoursBeforePickup, 3); assert.equal(body.reminderDate, '2026-12-31'); assert.equal(body.inWindow, false); assert.equal(body.stores.length, 4); assert.equal(admin.runs, 0);
  assert(!JSON.stringify(body).includes('example.invalid')); assert(!JSON.stringify(body).includes('Testklant'));
});


test('Bake-it check reaches only info once, with the actual pickup, billable quantities and free extras', async () => {
  const s = state('ziekerstraat',{payByInvoice:true, source:'winkel', email:'',slot:'08-10',
    totalCents:21750,number:'OB26-1-0038',lines:[
      {name:'Appelbeignets',quantity:50,paidQuantity:50,priceCents:285,freeQuantity:0},
      {name:'Met rozijnen',quantity:25,paidQuantity:25,priceCents:150,freeQuantity:0},
      {name:'Naturel',quantity:30,paidQuantity:25,priceCents:150,freeQuantity:5}
    ]});
  const act = (before,kind) => m.applyCommand(before,{kind,orderId:before.orders[0].id,orderRevision:before.orders[0].revision},
    config,randomUUID(),'2026-12-31T07:36:00Z','Test');
  const h = harness([act(s,'collect')],{large:true});
  const key = 'oliebollen:orders:2026:ziekerstraat';
  await Promise.all([h.api.runLargeOrderAlerts(2026), h.api.runLargeOrderAlerts(2026)]);
  assert.equal(h.delivered,1);
  const msg = h.calls[0];
  assert.equal(msg.template,'INTERNAL_CONFIRMATION');
  assert.equal(msg.email,'info@strik-patisserie.nl');
  assert.match(msg.subject,/Bake-it.*factuur.*OB26-1-0038/);
  for (const part of ['Testklant &lt;test&gt;', 'Strik Ziekerstraat','31 december 2026','08:36','50 × Appelbeignets',
    '25 × Met rozijnen','30 × Naturel','25 in rekening · 5 gratis','217,50','Bake-it']) assert.ok(msg.html.includes(part),part);
  assert.doesNotMatch(msg.html,/<test>|0612345678/);
  assert.equal(h.order('ziekerstraat').invoiceCheckStatus,'sent');
  h.data.set(key,act(act(h.data.get(key),'reopen'),'collect'));
  await h.api.runLargeOrderAlerts(2026);
  assert.equal(h.delivered,1);
});
test('small invoice pickups also retry safely on lost mail acknowledgement and skip ineligible orders', async () => {
  const picked = {payByInvoice:true, status:'collected', collectedAt:'2026-12-31T10:01:00Z',invoiceCheckStatus:'pending'};
  const h = harness([state('lent',picked)], {large:true,timeoutAfterAcceptance:true});
  await h.api.runLargeOrderAlerts(2026);
  assert.equal(h.order().invoiceCheckStatus,'failed');
  await h.api.runLargeOrderAlerts(2026);
  assert.equal(h.calls[0].id,h.calls[1].id);
  assert.equal(h.delivered,1);
  assert.equal(h.order().invoiceCheckStatus,'sent');
  const skipped = harness([state('lent',{...picked,payByInvoice:false}),state('daalseweg',{...picked,status:'open'}),
    state('ziekerstraat',{...picked,movedTo:'daalseweg'}),state('heyendaal',{...picked,status:'cancelled'})],{large:true});
  await skipped.api.runLargeOrderAlerts(2026);
  assert.equal(skipped.calls.length,0);
});

test('large order threshold is strictly over 150 euros, with no internal mail at exactly 150', async () => {
  for (const [amount, expected] of [[14999,'skipped'],[15000,'skipped'],[15001,'sent']]) {
    const h = harness([state('lent', { totalCents: amount })], { large: true });
    assert.equal(await h.send(), expected); assert.equal(h.delivered, expected === 'sent' ? 1 : 0);
    if (expected === 'skipped') assert.equal(h.data.size, 1);
    else { assert.equal(h.calls[0].email, 'info@strik-patisserie.nl'); assert.equal(h.calls[0].template, 'INTERNAL_CONFIRMATION'); }
  }
});
test('both sources alert even without customer email; cancelled, collected and uncertain orders do not', async () => {
  for (const source of ['online','winkel']) {
    const h=harness([state('lent',{totalCents:18000,source,email:''})],{large:true});
    assert.equal(await h.send(), 'sent'); assert.equal(h.order().largeOrderMailStatus,'sent');
    assert.equal(h.order().reminderStatus,undefined); assert.equal(h.order().mailStatus,'pending');
    assert(h.calls[0].html.includes(source==='online'?'Online besteld':'In de winkel ingevoerd'));
  }
  for (const patch of [{status:'cancelled'},{status:'collected'},{largeOrderMailStatus:'sent'},{largeOrderMailStatus:'uncertain'}]) {
    const h=harness([state('lent',{totalCents:18000,...patch})],{large:true});assert.equal(await h.send(),'skipped');assert.equal(h.calls.length,0);
  }
});
test('large-order retries and overlapping runs send one internal message, separate from customer confirmation', async () => {
  const h=harness([state('lent',{totalCents:18000})],{large:true,timeoutAfterAcceptance:true});
  assert.equal(await h.send(),'failed'); assert.equal(await h.send(),'sent');assert.equal(h.delivered,1);assert.deepEqual(h.calls[0],h.calls[1]);
  assert.notEqual(h.calls[0].id,h.order().mailId); assert.equal(await h.send(),'skipped');
  const c=harness([state('lent',{totalCents:18000})],{large:true});await Promise.all([c.send(),c.send()]);assert.equal(c.delivered,1);assert.equal(c.order().largeOrderMailStatus,'sent');
});
test('internal mail has pickup, contact details, physical quantities and escaped customer text', () => {
  const s=state('lent',{totalCents:18000}),r=mail.largeOrderMail(s.orders[0],s);
  for(const text of ['Testklant &lt;test&gt;', '0612345678', 'reminder@example.invalid', '31 december 2026', 'Tussen 10:00 en 12:00', '6 × Oliebollen met rozijnen (5 betaald + 1 gratis)', '180,00', 'Nog niet betaald', 'Open de afhaallijst'])assert(r.html.includes(text),text);
  assert(!r.html.includes('<test>'));
});
test('large order runner uses all stores, and persisted success recovers without resending after local receipt loss', async () => {
  const h=harness(m.SHOPS.map((shop,i)=>state(shop.id,{totalCents:i%2?15000:15001})),{large:true});
  const result=await h.api.runLargeOrderAlerts(2026);assert.equal(result.results.reduce((n,r)=>n+r.sent,0),2);assert.equal(h.delivered,2);
  await h.api.runLargeOrderAlerts(2026);assert.equal(h.delivered,2);
  let fail=true;const c=harness([state('lent',{totalCents:18000})],{large:true,write:key=>{if(key.includes(':orders:')&&fail){fail=false;throw new StoreError(503);}}});
  await assert.rejects(c.send());assert.equal(await c.send(),'sent');assert.equal(c.calls.length,1);
});
test('large-order endpoint denies unauthenticated sends; admin dry run discloses only counts and settings', async () => {
  const no=routeHarness(null,'local-cron-test',true);assert.equal((await no.get()).status,403);assert.equal((await no.get('?dryRun=1')).status,403);assert.equal(no.runs+no.reads,0);
  assert.equal((await no.get('','local-cron-test')).status,200);assert.equal(no.runs,1);
  const staff=routeHarness({active:true,role:'winkel',store:'lent',permissions:{}},'local-cron-test',true);assert.equal((await staff.get('?dryRun=1')).status,403);
  const admin=routeHarness({active:true,role:'management',email:'feline@strik-patisserie.nl',permissions:{}},'local-cron-test',true);
  assert.equal((await admin.get()).status,403);const response=await admin.get('?dryRun=1');assert.equal(response.status,200);const body=await response.json();
  assert.equal(body.thresholdCents,15000);assert.equal(body.comparison,'greater_than');assert.equal(body.recipient,'info@strik-patisserie.nl');assert.equal(body.cron,'*/5 * * * *');assert.equal(admin.runs,0);
  assert(!JSON.stringify(body).includes('example.invalid'));assert(!JSON.stringify(body).includes('Testklant'));
  const cron=JSON.parse(fs.readFileSync('vercel.json')).crons.find(c=>c.path==='/api/oliebollenshop/large-orders');assert.equal(cron.schedule,body.cron);
});

test('changing the slot postpones the reminder and an older prepared message is not sent', async () => {
  const h = harness(undefined, { afterWrite: (key, _next, data) => {
    if (key.includes(':reminder:')) { const o=data.get('oliebollen:orders:2026:lent').orders[0]; o.slot='after14'; o.detailsVersion=1; }
  }});
  assert.equal(await h.send(), 'skipped'); assert.equal(h.calls.length, 0);
  assert.equal(await h.send('lent', new Date('2026-12-31T10:00:00Z')), 'sent');
  assert.equal(h.delivered, 1);
  assert(h.calls[0].html.includes('14:00'));
  assert.match(h.calls[0].subject, /Vandaag/);
});

test('27 December test is clearly marked and never freezes, sends or consumes the real 28 December overview', async () => {
  const pickupDate = '2026-12-28', id = randomUUID();
  const h = harness([state('lent', {pickupDate})],{evening:true});
  const morning = new Date('2026-12-27T08:30:00Z');
  assert.throws(() => h.api.sendEveningTest('2026-12-27',id,morning));
  assert.throws(() => h.api.sendEveningTest(pickupDate,'bad id',morning));
  assert.equal(await h.api.sendEveningTest(pickupDate,id,morning),'sent');
  assert.equal(await h.api.sendEveningTest(pickupDate,id,morning),'sent');
  assert.equal(h.delivered,1);
  assert.equal(h.calls[0].email,'info@strik-patisserie.nl');
  assert.match(h.calls[0].subject,/^\[TEST\].*28 december 2026/);
  assert.match(h.calls[0].html,/Voorlopige aantallen/);
  const testPdf = await require('pdf-lib').PDFDocument.load(Buffer.from(h.calls[0].verdeelvellenPdf,'base64'));
  assert.match(testPdf.getTitle(),/^TEST · Verdeelvellen · 28 december 2026/);
  assert.equal(h.data.has('oliebollen:avondoverzicht:'+pickupDate),false);
  h.order().lines[0].quantity+=2;
  assert.equal(await h.api.sendEveningSummary(new Date('2026-12-27T19:59:59Z')), 'skipped');
  for(const time of ['20:00','20:10','22:50']) assert.equal(await h.api.sendEveningSummary(new Date('2026-12-27T'+time+':00Z')), 'sent');
  assert.equal(h.delivered,2);
  const msg=h.calls[1];
  assert.notEqual(msg.id,h.calls[0].id);
  assert.equal(msg.email,'info@strik-patisserie.nl');
  assert.doesNotMatch(msg.subject+msg.html,/TEST|Voorlopige aantallen/);
  assert.match(msg.subject,/28 december 2026/);
  assert.doesNotMatch(msg.html,/Schrijf de winkelnaam|De winkel houdt|Klantbestellingen zijn inbegrepen|één rit per winkel/);
  assert.equal(readTable(msg.html).find(([s])=>s === 'Lent')[2], '7 1 krat');
  assert.match(msg.html, /Print beide pdf’s enkelzijdig.*krattenlijst.*verdeelvel/);
  assert.equal(msg.html.match(/<table/g).length,2);
  assert.deepEqual(readTable(msg.html,1).at(-1),['Totaal 09:00','6','7','4']);
  assert.equal(h.data.get('oliebollen:avondoverzicht:'+pickupDate).status,'sent');
});

test('only shop management can send a test, with no choice of recipients or content', async () => {
  const id=randomUUID(), pickupDate='2026-12-28', calls=[];
  for(const allowed of [false,true]) {
    const route=loader('app/api/oliebollenshop/manage/route.ts',{
      '../../../lib/auth/session':{getCurrentProfile:async()=>({active:true})},
      '../../../oliebollenshop/access':{shopStores:()=>['lent'],canManageShop:()=>allowed},
      '../../../oliebollenshop/eveningSummary.server':{sendEveningTest:async(...a)=>{calls.push(a);return 'sent';}},
      '../../../oliebollenshop/edits.server':{},
      '../lib/supabase/admin':{},
      '../productie/operationalStore.server':{},
      '../productie/documents.server':{ProductionStoreError:StoreError},
    });
    const res=await route.POST(new Request('https://app.test/api/oliebollenshop/manage',{method:'POST',
      headers:{'Content-Type':'application/json',origin:'https://app.test'},
      body:JSON.stringify({year:2026, action:'evening-test',id,pickupDate,email:'ignored@example.invalid',html:'ignored'})}));
    assert.equal(res.status,allowed?200:403);
  }
  assert.deepEqual(calls,[[pickupDate,id]]);
});
test('AH Gennep report requires enabled recipient and completed rounds and sends only actual delivery quantities once',async()=>{
 const h=harness([],{day:true}), now=new Date('2026-12-28T19:10:00Z');
 const recipient='ruud@example.invalid';
 const round={company:'Ah Gennep',date:'2026-12-28',round:1,confirmed:{naturel:400,rozijnen:500,appelbeignet:400},receipt:null};
 const receipt={at:'2026-12-28T07:39:00Z',recipient:'Test & Co',by:'internal@example.invalid',amounts:{naturel:391,rozijnen:495,appelbeignet:399}};
 const book={rounds:[round,{...round,company:'Other',receipt:{...receipt,recipient:'Other'}}]};
 h.data.set('oliebollen:b2b:2026',book);
 assert.equal(await h.api.sendDayReport(now),'disabled');
 h.data.set('oliebollen:dagmail:gennep:2026',{enabled:true,email:recipient});
 assert.equal(await h.api.sendDayReport(now),'skipped');
 round.receipt=receipt;
 assert.equal(await h.api.sendDayReport(new Date(now.getTime()-1)),'skipped');
 assert.equal(h.calls.length,0);
 await Promise.all([h.api.sendDayReport(now),h.api.sendDayReport(now)]);
 assert.equal(h.delivered,1);
 assert.equal(h.calls[0].email,recipient);
 assert.equal(h.calls[0].template,'CUSTOMER_REMINDER');
 assert.match(h.calls[0].html,/08:39.*Test &amp; Co.*391.*495.*399/);
 assert.doesNotMatch(h.calls[0].html,/internal|Other|400|500/);
 assert.equal(await h.api.sendDayReport(now),'sent');
 assert.equal(h.delivered,1);
});
test('Gennep check-offs send once with actuals, even with concurrent retries, and a distinct day total',async()=>{
 const h=harness([],{day:true}), now=new Date('2026-12-28T08:13:00Z');
 const config={enabled:true,email:'ruud@example.invalid'};
 const receipt={at:'2026-12-28T08:12:00Z',recipient:'Ontvanger <Test>',by:'intern',amounts:{naturel:390,rozijnen:495,appelbeignet:391},supplies:{bags:0,sugar:0,sticks:1}};
 const first={key:'a',company:'AH Gennep',date:'2026-12-28',round:1,confirmed:{naturel:400,rozijnen:500,appelbeignet:400},receipt};
 const second={...first,key:'b',company:'Albert Heijn Gennep',round:2,receipt:null};
 const other={...first,key:'c',company:'AH Malden',round:4,receipt:{...receipt,recipient:'Ander filiaal'}};
 h.data.set('oliebollen:b2b:2026',{rounds:[first,second,other]});
 h.data.set('oliebollen:dagmail:gennep:2026',config);
 await h.api.sendDeliveryNotices(now);
 config.confirmationsFrom='2026-12-28T08:12:01Z';
 await h.api.sendDeliveryNotices(now);
 config.confirmationsFrom='2026-12-28T08:00:00Z';
 await h.api.sendDeliveryNotices(now,'c');
 await h.api.sendDeliveryNotices(new Date('2026-12-29T08:13:00Z'));
 assert.equal(h.calls.length,0);
 await Promise.all([h.api.sendDeliveryNotices(now,'a'),h.api.sendDeliveryNotices(now)]);
 assert.equal(h.delivered,1);
 const msg=h.calls[0];
 assert.equal(msg.email,config.email);
 assert.match(msg.subject,/Afgevinkt voor levering.*AH Gennep.*ronde 1/);
 assert.match(msg.html,/09:12.*390.*495.*391.*1 doos poedersuikerzakjes.*Ontvanger &lt;Test&gt;/);
 assert.doesNotMatch(msg.html,/intern|Ander filiaal|400|500/);
 second.receipt={...receipt,amounts:{naturel:10,rozijnen:5,appelbeignet:9}};
 await h.api.sendDeliveryNotices(now);
 assert.equal(h.delivered,2);
 await h.api.sendDayReport(new Date('2026-12-28T19:10:00Z'));
 assert.equal(h.delivered,3);
 assert.match(h.calls.at(-1).html,/Totaal geleverd.*400.*500.*400.*2 dozen poedersuikerzakjes/);
});
test('Gennep retry uses the same mail ID and only a rechecked round can send a correction',async()=>{
 const h=harness([],{day:true,timeoutAfterAcceptance:true}),now=new Date('2026-12-28T08:30:00Z');
 const receipt={at:'2026-12-28T08:00:00Z',recipient:'Chef',amounts:{naturel:10,rozijnen:0,appelbeignet:0}};
 const round={company:'AH Gennep',key:'test',date:'2026-12-28',round:1,receipt,previousReceipts:[]};
 h.data.set('oliebollen:b2b:2026',{rounds:[round]});
 h.data.set('oliebollen:dagmail:gennep:2026',{enabled:true,email:'ruud@example.invalid',confirmationsFrom:'2026-12-28T07:00:00Z'});
 assert.equal((await h.api.sendDeliveryNotices(now))[0],'failed');
 assert.equal((await h.api.sendDeliveryNotices(now))[0],'sent');
 assert.equal(h.calls[0].id,h.calls[1].id);
 assert.equal(h.delivered,1);
 round.previousReceipts.push(receipt);
 round.receipt=null;
 await h.api.sendDeliveryNotices(now);
 assert.equal(h.calls.length,2);
 round.receipt={...receipt,at:'2026-12-28T08:29:00Z',amounts:{naturel:13,rozijnen:0,appelbeignet:0}};
 await h.api.sendDeliveryNotices(now);
 assert.equal(h.delivered,2);
 assert.match(h.calls.at(-1).subject,/Correctie/);
 assert.match(h.calls.at(-1).html,/vervangen.*13/);
});
test('the protected cron retries check-offs every five minutes and handles the day report separately',async()=>{
 const schedule=JSON.parse(fs.readFileSync('vercel.json')).crons.find(c=>c.path==='/api/oliebollenshop/dagoverzicht');
 assert.equal(schedule.schedule,'*/5 0-22 28-31 12 *');
 let calls=0, checks=0, internal=0;
 const {GET}=loader('app/api/oliebollenshop/dagoverzicht/route.ts',{
   '../../../oliebollenshop/dayReport.server':{sendStrikDayReport:async()=>{internal++;return 'sent';},sendDayReport:async()=>{calls++;return 'disabled';},sendDeliveryNotices:async()=>{checks++;return [];}},
   '../../../oliebollenshop/server':{json:(body,status=200)=>Response.json(body,{status})}
 },{},{CRON_SECRET:'test'});
 assert.equal((await GET(new Request('https://example.test/'))).status,403);
 assert.equal(calls,0);
 assert.equal((await GET(new Request('https://example.test/',{headers:{authorization:'Bearer test'}}))).status,200);
 assert.equal(calls,1);
 assert.equal(checks,1);
 assert.equal(internal,1);
});
test('both PDFs are frozen with the message and a missing second confirmation does not trigger a repeat',async()=>{
 const h=harness([state()],{evening:true,transport:()=>Response.json({sent:true,cratePdf:'Krattenlijst.pdf'})});
 const now=new Date('2026-12-27T20:00:00Z');
 assert.equal(await h.api.sendEveningSummary(now),'uncertain');
 assert.equal(await h.api.sendEveningSummary(now),'uncertain');
 assert.equal(h.calls.length,1);
 const job=h.data.get('oliebollen:avondoverzicht:2026-12-28');
 assert.equal(job.oliebollenPdf,h.calls[0].oliebollenPdf);
 assert.equal(job.verdeelvellenPdf,h.calls[0].verdeelvellenPdf);
 const sheets=await require('pdf-lib').PDFDocument.load(Buffer.from(job.verdeelvellenPdf,'base64'));
 assert.equal(sheets.getPageCount(),4);
 assert.equal(sheets.getTitle(),'Verdeelvellen · 28 december 2026');
 for (const page of sheets.getPages()) assert.deepEqual([page.getWidth(),page.getHeight()],require('pdf-lib').PageSizes.A4);
 const doc=await require('pdf-lib').PDFDocument.load(Buffer.from(job.oliebollenPdf,'base64'));
 assert.equal(doc.getPageCount(),1);
 assert.match(doc.getTitle(),/28 december/);
});

test('packing icons apply to AH branches and actual Strik stores only', () => {
  const { destinationIcon } = loader('app/oliebollenshop/packingIcons.server.ts');
  for (const name of ['AH Gennep','ah Malden','AH-Boxmeer','Albert Heijn Boxmeer','ALBERT HEIJN']) {
    assert.equal(destinationIcon({kind:'customer',name}),'ah');
  }
  for (const name of ['RU','Radboudumc','Lent','Strik','Ahoy','Albert Heijnstraat']) {
    assert.equal(destinationIcon({kind:'customer',name}),null);
  }
  const { crateOverview } = loader('app/oliebollenshop/crateOverview.ts');
  const { rows, total } = crateOverview(m.SHOPS.map(s=>m.emptyStore(2026,s.id)),config.products,'2026-12-28',[]);
  assert.equal(rows.length,4);
  for (const row of rows) assert.equal(destinationIcon(row),'strik');
  assert.equal(destinationIcon(total),null);
});

test('the compact overview fits four shops, five customers and three supplies notices on one A4', async () => {
  const { PDFDocument, PageSizes }=require('pdf-lib');
  const date='2026-12-28', b=loader('app/oliebollenshop/business/rounds.ts');
  const stores=m.SHOPS.map(shop=>{
    const s=state(shop.id,{pickupDate:date});
    s.extraByDate = {[date]:{naturel:110,rozijnen:150,appelbeignet:48}};
    return s;
  });
  const rows=['AH Gennep','AH Malden','Albert Heijn Boxmeer','RU','Radboudumc'].map((company,i)=>({
    company,date,round:1,before:'09:00',deliveryAddress:'Test',amounts:{naturel:400,rozijnen:500,appelbeignet:400},
    supplies:{bags:i===0?1:0,sugar:i===1?1:0,sticks:i===2?1:0},
  }));
  const h=harness(stores,{evening:true});
  h.data.set(b.bookKey(2026),b.changeBook(b.emptyBook(),2026,{kind:'confirmed',rows},'Test',date));
  assert.equal(await h.api.sendEveningSummary(new Date('2026-12-27T20:00:00Z')),'sent');
  const job=h.calls[0];
  const summary=await PDFDocument.load(Buffer.from(job.oliebollenPdf,'base64'));
  const sheets=await PDFDocument.load(Buffer.from(job.verdeelvellenPdf,'base64'));
  assert.equal(summary.getPageCount(),2,'one compact overview and one separate shop schedule');
  assert.deepEqual([summary.getPage(1).getWidth(),summary.getPage(1).getHeight()],PageSizes.A4);
  assert.deepEqual([summary.getPage(0).getWidth(),summary.getPage(0).getHeight()],PageSizes.A4);
  assert.equal(sheets.getPageCount(),9);
  const images=page=>page.node.Resources().lookup(require('pdf-lib').PDFName.of('XObject')).keys().length;
  assert.equal(images(summary.getPage(0)),8,'one header logo, three AH marks and four bows');
  assert.equal(sheets.getPages().filter(p=>images(p)===1).length,2,'two customers with the header logo only');
  assert.equal(sheets.getPages().filter(p=>images(p)===2).length,7);
});

test('one packing table with reserved pieces included, shop totals packed together, and supplies outside crate totals', async () => {
  const b=loader('app/oliebollenshop/business/rounds.ts'), date='2026-12-28';
  const s=state('lent',{pickupDate:date});
  s.extraByDate = {[date]:{naturel:50,rozijnen:54,appelbeignet:86}};
  const h=harness([s],{evening:true});
  const amounts={naturel:400,rozijnen:500,appelbeignet:400};
  const rows=[{company:'AH Gennep',date,round:1,before:'09:00',amounts,supplies:{bags:2,sugar:1,sticks:3}},
    {company:'AH Malden',date,round:2,amounts:b.ZERO,supplies:{bags:1,sugar:0,sticks:0}}];
  h.data.set(b.bookKey(2026),b.changeBook(b.emptyBook(),2026,{kind:'confirmed',rows},'Test',date));
  await h.api.sendEveningSummary(new Date('2026-12-27T20:00:00Z'));
  const html=h.calls[0].html, table=readTable(html);
  assert.deepEqual(table[1],['AH Gennep Ronde 1 · vóór 09:00','540 9 kratten','420 7 kratten','450 5 kratten']);
  assert.match(table[2][0],/2 dozen oliebolzakken · 1 zak losse poedersuiker · 3 dozen poedersuikerzakjes/);
  assert.equal(html.match(/bgcolor="#000000"[^>]*background-color:#000000;color:#ffffff/g)?.length,2);
  assert.equal(html.match(/>!<\/span> OOK MEEGEVEN/g)?.length,2);
  assert.match(table[3][0],/^AH Malden Ronde 2/);
  assert.match(table[4][0],/1 doos oliebolzakken/);
  assert.deepEqual(table.at(-4),['Lent','60 1 krat','60 1 krat','90 1 krat']);
  assert.deepEqual(table.at(-2),['Losse verkoop','54 st.','55 st.','86 st.']);
  assert.deepEqual(table.at(-1),['Dagtotaal 24 kratten','600 10 kratten','480 8 kratten','540 6 kratten']);
  assert.doesNotMatch(html,/Vooruitblik|<input|background:/);
  assert.match(html,/600 oliebollen met rozijnen, 480 zonder rozijnen en 540 appelbeignets/);
  const sheets=await require('pdf-lib').PDFDocument.load(Buffer.from(h.calls[0].verdeelvellenPdf,'base64'));
  assert.equal(sheets.getPageCount(),6,'also print a page for Malden with only packaging');
  const doc=await require('pdf-lib').PDFDocument.load(Buffer.from(h.calls[0].oliebollenPdf,'base64'));
  assert.equal(doc.getPageCount(),2);
});

test('email shows the combined half-crate fill, exact reservations, remaining stock and whole transport crates', async () => {
  const date='2026-12-28', s=state('lent',{pickupDate:date});
  s.extraByDate = {[date]:{naturel:115,rozijnen:165,appelbeignet:33}};
  const h=harness([s],{evening:true});
  await h.api.sendEveningSummary(new Date('2026-12-27T20:00:00Z'));
  const html=h.calls[0].html, table=readTable(html);
  const boxed = Array.from(html.matchAll(/<strong style="[^"]*background-color:#000000;color:#ffffff;[^"]*">([^<]+)<\/strong>/g), m=>m[1]);
  assert.equal(boxed.length, (m.SHOPS.length + 1) * 3 + 1);
  assert.equal(html.match(/background-color:#ececec/g)?.length,4);
  assert.match(html, /<th[^>]*background-color:#ececec[^>]*>Dagtotaal<br>/);
  assert(boxed.includes('½ krat'));
  assert(boxed.includes('6 kratten'));
  const i=table.findIndex(([title])=>title === 'Lent');
  assert.deepEqual(table[i],['Lent','180 3 kratten','120 2 kratten','45 ½ krat']);
  assert.deepEqual(table[i+1],['Waarvan klantbesteld','6 st.','5 st.','4 st.']);
  assert.deepEqual(table[i+2],['Losse verkoop','174 st.','115 st.','41 st.']);
  assert.deepEqual(table.at(-1),['Dagtotaal 6 kratten','180 3 kratten','120 2 kratten','45 1 krat']);
});

test('AH Gennep reports only delivered packages and waits for an outstanding packages-only round', () => {
  const b = loader('app/oliebollenshop/business/rounds.ts');
  const {dayReport} = loader('app/oliebollenshop/dayReport.server.ts',{'./eveningSummary.server':{},'../productie/operationalStore.server':{}});
  const date='2026-12-28', at='2026-12-28T07:39:00Z';
  const base={company:'AH Gennep',date,confirmed:b.ZERO,confirmedSupplies:{bags:5,sugar:2,sticks:2}};
  const receipt={at,recipient:'Winkelchef',amounts:b.ZERO,supplies:{bags:1,sugar:1,sticks:1}};
  const round={...base,round:1,receipt};
  assert.equal(dayReport(date,[round,{...base,round:2,receipt:null}]),null);
  const report=dayReport(date,[round]);
  assert.match(report.html,/1 doos oliebolzakken · 1 zak losse poedersuiker · 1 doos poedersuikerzakjes/);
  assert.doesNotMatch(report.html,/5 dozen/);
});

function bon(n, customer, lines, changes = {}) {
  return { id:String(n), receiptNumber:String(n), customer, tags:['bezorgen'], fulfillment:'bezorgen',
    lines:lines.map(([articleNumber,quantity,description=''])=>({articleNumber,quantity:String(quantity),description})),
    address:'Straat 1', deliveryAddress:'Straat 1', ...changes };
}

test('only AH Gennep rounds up per product and trip, without changing originals, receipts, or charging a second Bake-it load',async()=>{
  const date='2026-12-29';
  const b=loader('app/oliebollenshop/business/rounds.ts');
  const d=loader('app/oliebollenshop/business/dispatch.ts');
  const raw={rozijnen:500,naturel:400,appelbeignet:400}, full={rozijnen:540,naturel:420,appelbeignet:450};
  const round={company:'Ah Gennep',date,round:1,forecast:raw,forecastSupplies:{sticks:1,bags:0,sugar:0}};
  assert.deepEqual({...b.planned(round)},full);
  assert.equal(round.forecast.rozijnen,500);
  assert.deepEqual({...b.planned({...round,company:'AH Malden'})},raw);
  assert.deepEqual({...b.planned({...round,confirmed:{rozijnen:0,naturel:60,appelbeignet:91}})},{rozijnen:0,naturel:60,appelbeignet:180});
  assert.deepEqual({...b.effective({...round,receipt:{amounts:raw}})},raw);
  const first=d.dispatchRows([round],date);
  for (const qty of [raw,full]) {
    const receipt=bon(108,'Albert Heijn Gennep',[['90400',qty.rozijnen],['90401',qty.naturel],['90405',qty.appelbeignet]]);
    const {packingOrders}=loader('app/oliebollenshop/logistics.server.ts',{'../lib/bakeryLogisticsStorage':logistics({batch:{receipts:[receipt]}})});
    assert.equal((await packingOrders(date,[],[round])).bonOrders.length,0);
    assert.deepEqual({...(await packingOrders(date,[],[])).bonOrders[0].amounts},full);
    const routed=d.mergeDispatch([receipt],first,true);
    assert.equal(routed.length,1);
    assert.match(routed[0].oliebollenLoad,/21 kratten.*420 naturel.*540 met rozijnen.*450 appelbeignets.*1 doos poedersuikerzakjes/);
    assert.match(d.mergeDispatch([receipt],[],true)[0].oliebollenLoad,/21 kratten.*420 naturel.*540 met rozijnen.*450 appelbeignets/);
  }
  const book=b.changeBook(b.emptyBook(),2026,{kind:'forecast',rows:[{company:round.company,date,round:1,amounts:raw}]},'Test',date);
  const split=b.changeBook(book,2026,{kind:'deliver',key:book.rounds[0].key,recipient:'Test',
    amounts:{rozijnen:180,naturel:120,appelbeignet:90},carryRemainder:true},'Test',date);
  assert.deepEqual({...b.planned(split.rounds[1])},{rozijnen:360,naturel:300,appelbeignet:360});
  assert.deepEqual({...b.sumAmounts(split.rounds.map(b.effective))},full);
});

test('a C reservation never adds a provisional Gennep load to the Malden forecast or the evening summary', async()=>{
  const date='2026-12-29', now=new Date('2026-12-28T20:00:00Z');
  const b=loader('app/oliebollenshop/business/rounds.ts');
  const book={...b.emptyBook(),rounds:[{company:'AH Malden',date,round:1,deliveryAddress:'Winkelcentrum 19, Malden',
    forecast:{naturel:300,rozijnen:540,appelbeignet:270},forecastSupplies:{bags:2,sticks:2,sugar:0}}]};
  for (const status of ['prognose','definitief']) {
    const receipt=bon(105,'Albert Heijn Gennep',[['90400',600],['90401',420],['90405',450]]);
    const h=harness(m.SHOPS.map(s=>m.emptyStore(2026,s.id)), {evening:true,batch:{status,receipts:[receipt,structuredClone(receipt)]}});
    h.data.set(b.bookKey(2026),book);
    assert.equal(await h.api.sendEveningSummary(now),'sent');
    const table=readTable(h.calls[0].html);
    assert.equal(table.filter(([name])=>name.includes('Gennep')).length,status==='definitief'?1:0);
    const malden=table.filter(([name])=>name.includes('Malden'));
    assert.equal(malden.length,1);
    assert.match(table[table.indexOf(malden[0])+1][0],/2 dozen oliebolzakken · 2 dozen poedersuikerzakjes/);
    assert.deepEqual(table.at(-1).slice(1),status==='definitief' ? ['1140 19 kratten','720 12 kratten','720 8 kratten'] :
      ['540 9 kratten','300 5 kratten','270 3 kratten']);
  }
});

test('the final logistics receipts reach both PDFs, the email and day start with identical piece totals, without new stops', async()=>{
  const date='2026-12-28', now=new Date('2026-12-27T20:00:00Z');
  const stores=m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  const b=loader('app/oliebollenshop/business/rounds.ts');
  const book=b.changeBook(b.emptyBook(),2026,{kind:'confirmed',rows:[{company:'AH Gennep',date,round:1,before:'09:00',
    amounts:{naturel:400,rozijnen:500,appelbeignet:400},supplies:{sticks:1,bags:0,sugar:0}}]},'Test',date);
  const external=bon(101,'RU & <test>',[['909002','60,00','Oliebollen gevuld'],['90401',10],['909004',2],
    ['90405',21],['90407',1],['4050',2],['90409',3],['90100',44,'Slagroomtaart']]);
  const options={evening:true,batch:{receipts:[
    bon(100,'Albert Heijn Gennep',[['90400',500],['909003',400],['909201',400],['90408',1]]),
    external,structuredClone(external),
    bon(102,'Ander adres',[['','6','Oliebollen naturel'],['',5,'Oliebollen gevuld'],['',1,'Oliebollen gemixt (10st)'],['',2,'Appelbeignets']]),
    bon(103,'Winkel Lent',[['90400',500]]), bon(104,'Intern',[['90402',3]],{tags:['intern']}),
    bon(105,'Verwijderd',[['90402',7]]),
  ]},overrides:[{id:date+':105',date,removed:true},{id:date+':102',date,fulfillment:'afhalen',pickupLocation:'Heyendaalseweg'}]};
  const h=harness(stores,options);
  h.data.set(b.bookKey(2026),book);
  assert.equal(await h.api.sendEveningSummary(now),'sent');
  const {html,oliebollenPdf,verdeelvellenPdf}=h.calls[0];
  const table=readTable(html);
  assert.equal(table.filter(([name])=>name.includes('Gennep')).length,1);
  assert.deepEqual(table[3],['RU &amp; &lt;test&gt; Bon 101','70 2 kratten','20 1 krat','21 1 krat']);
  assert.match(table[4][0],/1 doos oliebolzakken · 3 zakken losse poedersuiker · 2 dozen poedersuikerzakjes/);
  assert.deepEqual(table[5],['Ander adres Bon 102 · Afhalen Heyendaal','10 1 krat','11 1 krat','2 1 krat']);
  assert.deepEqual(table.at(-1),['Dagtotaal 28 kratten','620 12 kratten','451 9 kratten','473 7 kratten']);
  assert.doesNotMatch(html,/Straat 1|Verwijderd|<test>|Controleer ·/);
  const readPdf=pdf=>require('pdf-lib').PDFDocument.load(Buffer.from(pdf,'base64'));
  assert.equal((await readPdf(oliebollenPdf)).getPageCount(),1);
  assert.equal((await readPdf(verdeelvellenPdf)).getPageCount(),7);
  const {GET}=loader('app/api/bakkerij-logistiek/oliebollen/route.ts',{
    '../lib/bakeryLogisticsStorage':logistics(options),
    '../../../lib/auth/session':{getCurrentProfile:async()=>({active:true,role:'logistiek'})},
    '../../../productie/operationalStore.server':{readOperational:async()=>book},
    '../../../oliebollenshop/server':{readConfig:async()=>config,readStoreSnapshot:async()=>stores},
  });
  const result=await GET(new Request('https://example.test/?date='+date));
  const day=await result.json();
  assert.equal(day.deliveries.length,1,'Bake-it receipts remain existing stops');
  assert.equal(day.bonOrders.length,2);
  const overview=loader('app/bakkerij/logistiek/oliebollenDayTable.ts').oliebollenDayTable(day);
  assert.deepEqual(Array.from(overview.totals),[620,451,473]);
  assert.equal(overview.total,1544);
});

test('one-to-one matches preserve separate receipts, shop bonuses and closed rounds',async()=>{
  const date='2026-12-28', stores=[state('lent',{pickupDate:date})];
  const lent={fulfillment:'afhalen',pickupLocation:'Lent',tags:['afhalen']};
  const items=[['90400',5],['90401',5],['90405',4]];
  const receipts=[
    bon(1,'Testklant <test>',items,lent),bon(2,'Testklant <test>',items,lent),
    bon(3,'Testklant <test>',items,{...lent,pickupLocation:'Daalseweg'}),
    bon(4,'Externe klant',[['90405',15],['90408',1]]),bon(5,'Externe klant',[['90405',15]]),
    bon(6,'Al bezorgd',[['90405',15]]),bon(7,'Ander bedrijf',[['90405',15]]),
  ];
  const amounts={naturel:0,rozijnen:0,appelbeignet:15};
  const rounds=[{date,round:1,company:'Externe klant',confirmed:amounts},
    {date,round:2,company:'Al bezorgd',confirmed:amounts,receipt:{amounts}},
    {date:'2026-12-29',round:1,company:'Ander bedrijf',confirmed:amounts}];
  const {packingOrders}=loader('app/oliebollenshop/logistics.server.ts',{'../lib/bakeryLogisticsStorage':logistics({batch:{receipts}})});
  const result=await packingOrders(date,stores,rounds);
  assert.deepEqual(Array.from(result.bonOrders,r=>r.id),['bon:2','bon:3','bon:5','bon:7']);
  assert.equal(result.rounds[0].confirmedSupplies.sticks,1);
  assert.equal(rounds[0].confirmedSupplies,undefined,'never change source orders');
  assert.equal(stores[0].orders[0].lines.find(l=>l.productId==='rozijnen').quantity,6);
});

test('ambiguous receipt lines get a check, never a guessed quantity, and failed reads are retried',async()=>{
  const now=new Date('2026-12-27T20:00:00Z');
  const receipts=[bon(710,'Nieuwe klant',[['','2,5','Oliebollen gevuld'],['',14,'Oliebol'],['90401','1.250,00'],['90403',6,'Oliebollen voucher Coef (10st)']])];
  const h=harness([],{evening:true,batch:{receipts}});
  assert.equal(await h.api.sendEveningSummary(now),'sent');
  assert.match(h.calls[0].html,/Bon 710 · Nieuwe klant · 2,5 × Oliebollen gevuld niet meegeteld/);
  assert.match(h.calls[0].html,/14 × Oliebol niet meegeteld/);
  assert.match(h.calls[0].html,/0 oliebollen met rozijnen, 1250 zonder rozijnen/);
  assert.doesNotMatch(h.calls[0].html,/voucher/i);
  for(const batch of [{status:'prognose',receipts},{date:'2026-12-29',receipts}]) {
    const wrong=harness([],{evening:true,batch});
    await wrong.api.sendEveningSummary(now);
    assert.doesNotMatch(wrong.calls[0].html,/Nieuwe klant/);
    assert.match(wrong.calls[0].html,/definitieve dagbonnen ontbreken/);
  }
  const fail=harness([],{evening:true,correctionsFail:true});
  await assert.rejects(fail.api.sendEveningSummary(now));
  assert.equal(fail.calls.length,0);
  assert(!fail.data.has('oliebollen:avondoverzicht:2026-12-28'));
});

test('different counts for a known customer stay visible as two loads with a warning',async()=>{
  const date='2026-12-28';
  const receipts=[bon(723,'Albert Heijn Malden',[['90400',90]]),bon(724,'Eigen bon',[['90402',3]])];
  const rounds=[{date,round:1,company:'AH Malden',confirmed:{naturel:0,rozijnen:60,appelbeignet:0}}];
  const {packingOrders}=loader('app/oliebollenshop/logistics.server.ts',{'../lib/bakeryLogisticsStorage':logistics({batch:{receipts}})});
  const result=await packingOrders(date,[],rounds);
  assert.equal(result.checks.length,1);
  assert.match(result.checks[0],/Bon 723.*Beide bestellingen zijn meegeteld/);
  assert.equal(result.bonOrders.length,2);
  assert.equal(result.bonOrders[0].amounts.rozijnen,90);
  assert.equal(result.rounds[0].confirmed.rozijnen,60);
  assert.equal(result.bonOrders[1].amounts.naturel,15);
  assert.equal(result.bonOrders[1].amounts.rozijnen,15);
});

test('the 21:00 mail splits only the four shop targets into nonempty arrival times and honors existing plans',async()=>{
  const date='2026-12-29', now=new Date('2026-12-28T20:00:00Z');
  const stores=m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  const hey=stores.find(s=>s.store==='heyendaal');
  const order=(slot,quantity)=>({pickupDate:date,slot,status:'open',lines:[{productId:'rozijnen',quantity}]});
  hey.orders.push(order('10-12',11),order('after12',22),{...order('after12',500),status:'cancelled'},
    {...order('after12',500),movedTo:'lent'});
  hey.extraByDate={[date]:{rozijnen:165}};
  const lent=stores.find(s=>s.store==='lent');
  lent.extraByDate={[date]:{appelbeignet:45}};
  const t=loader('app/oliebollenshop/business/shopTrips.ts');
  const {shopSchedule}=loader('app/oliebollenshop/business/shopSchedule.ts');
  const book=t.emptyTripBook();
  const plan=()=>shopSchedule(stores,config.products,date,book);
  assert.deepEqual(Array.from(plan().runs,r=>[r.arrival,r.start,r.total.rozijnen]),[['09:00','10:00',180],['11:00','12:00',30]]);
  book.plans.push({shop:'heyendaal',product:'rozijnen',later:{'12:00':38}});
  book.handoffs.push({shop:'heyendaal',product:'rozijnen',quantity:400,start:t.EXTRA_RUN});
  const h=harness(stores,{evening:true});
  h.data.set(t.tripBookKey(2026,date),book);
  assert.equal(await h.api.sendEveningSummary(now),'sent');
  const msg=h.calls[0];
  assert.deepEqual(readTable(msg.html,1),[
    ['Winkel','MET','ZONDER','BEIGNET'],
    ['09:00 in de winkel · afhalen vanaf 10:00'],
    ['Heyendaal','150','–','–'],['Lent','–','–','45'],['Totaal 09:00','150','–','45'],
    ['11:00 in de winkel · afhalen vanaf 12:00'],
    ['Heyendaal','60','–','–'],['Totaal 11:00','60','–','–'],
  ]);
  assert.equal(readTable(msg.html).at(-1)[1],'210 4 kratten');
  assert.equal((await require('pdf-lib').PDFDocument.load(Buffer.from(msg.oliebollenPdf,'base64'))).getPageCount(),2);
  assert.match(msg.html,/laatste pagina/);
});

test('31 December uses four shop deadlines, sums exactly to the crate overview, and skips empty runs',()=>{
  const date='2026-12-31', stores=m.SHOPS.map(s=>m.emptyStore(2026,s.id));
  const book={revision:0,plans:[],handoffs:[]};
  const {shopSchedule}=loader('app/oliebollenshop/business/shopSchedule.ts');
  const plan=()=>shopSchedule(stores,config.products,date,book);
  assert.equal(plan().runs.length,0);
  for(const s of stores){
    s.extra={appelbeignet:161,rozijnen:200,naturel:240};
    for(const slot of ['08-10','10-12','12-14','after14']) s.orders.push({slot,status:'open',
      lines:[{productId:'appelbeignet',quantity:1},{productId:'rozijnen',quantity:3}]});
  }
  const p=plan();
  assert.deepEqual(Array.from(p.runs,r=>r.arrival),['07:00','09:00','11:00','13:00']);
  for (const run of p.runs) for (const row of run.rows) for (const [id,n] of Object.entries(row.amounts))
    assert.equal(n % m.piecesPerCrate(id),0);
  const {crateOverview}=loader('app/oliebollenshop/crateOverview.ts');
  const overview=crateOverview(stores,config.products,date,[]);
  for (const row of overview.rows) for(const [id,n] of Object.entries(row.amounts)){
    assert.equal(p.runs.flatMap(r=>r.rows).filter(r=>r.name===row.name).reduce((a,r)=>a+r.amounts[id],0),n);
  }
  assert.deepEqual({...p.total},{...overview.total.amounts});
});

test('21:00 Strik mail separates actual receipts, outstanding rounds and shop preparation, including 31 December',async()=>{
 const date='2026-12-31', at=date+'T07:35:00Z', now=new Date(date+'T20:00:00Z');
 const amounts={naturel:300,rozijnen:540,appelbeignet:270};
 const base={company:'AH Malden', date, round:1, confirmed:amounts, receipt:{at,amounts,supplies:{bags:2,sugar:1,sticks:0}}};
 const dashboard={
   business:{rounds:[{...base, round:2,receipt:{at,amounts:{naturel:15,rozijnen:60,appelbeignet:0}}}, base,
     {...base,company:'AH Gennep',date:'2026-12-30'},
     {...base,round:3,receipt:null,prepared:{amounts:{naturel:919,rozijnen:0,appelbeignet:0},supplies:{}}},
     {...base,company:'R&D <klant>',receipt:null,previousReceipts:[base.receipt]}]},
   demand:{shops:['Lent','Heyendaal'].map(name=>({name,id:name.toLowerCase(),ordered:{},extra:{rozijnen:990}}))},
   book:{handoffs:[{shop:'lent',product:'rozijnen',quantity:123},{shop:'lent',product:'naturel',quantity:999,undone:true}],
     ready:{lent:{rozijnen:{pieces:180}}}},
   bons:[{id:'4',signature:'v1',company:'Klant B',detail:'Bon 54'}],checks:[],
 };
 const h=harness([],{day:true,dashboard});
 assert.equal(await h.api.sendStrikDayReport(new Date(+now-1)),'skipped');
 assert.equal(await h.api.sendStrikDayReport(new Date('2026-12-27T20:00:00Z')),'skipped');
 assert.equal(h.calls.length,0);
 await Promise.all([h.api.sendStrikDayReport(now),h.api.sendStrikDayReport(now)]);
 assert.equal(await h.api.sendStrikDayReport(new Date(+now+300000)),'sent');
 assert.equal(h.delivered,1);
 const {email,html,template,subject}=h.calls[0];
 assert.equal(email,'info@strik-patisserie.nl');
 assert.equal(template,'INTERNAL_CONFIRMATION');
 assert.match(subject,/dagoverzicht Strik/);
 assert.match(html,/Ronde 1 · 08:35.*Ronde 2.*Totaal AH Malden.*600.*315.*270/);
 assert.match(html,/2 dozen oliebolzakken · 1 zak losse poedersuiker/);
 assert.match(html,/Winkels · klaargezet.*Lent.*180.*Heyendaal.*Geen registratie/);
 assert.match(html,/AH Malden · ronde 3/);
 assert.match(html,/R&amp;D &lt;klant&gt;/);
 assert.match(html,/Klant B · Bon 54 · open/);
 assert.doesNotMatch(html,/919|990|999|123|Gennep|<klant>|Ruud/);
});
