const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, imports, env = {}) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { exports, process: { env }, Buffer, Date, Intl, Response,
    require: name => imports[name] ?? {} }, { filename: file });
  return exports;
}

function setup() {
  const settings = new Map();
  const calls = [];
  const doc = { tipsBody: 'Kerst 2027 – koelruimte in Lent\n\n- Vraag bij Aldi naar plek.', body: '' };
  settings.set('holiday_evaluation_document:kerst-2026', doc);
  const store = {
    readOperational: (key, fallback) => settings.get(key) ?? fallback,
    saveOperational: (key, revision, value) => {
      assert.equal(settings.get(key)?.revision ?? 0, revision);
      settings.set(key, value);
    },
  };
  const mail = load('app/oliebollenshop/eveningSummary.server.ts', {
    'node:crypto': require('node:crypto'),
    '../productie/operationalStore.server': store,
    './server': { sendShopMail(...args) { calls.push(args); return 'sent'; } },
  });
  const db = { from: () => db, select: () => db, eq: () => db,
    maybeSingle: () => ({ data: { notes: { improve: 'Retouren bijhouden' } } }) };
  const app = load('app/feestdagen/kerstchecklist.server.ts', {
    '../productie/weeklyArchive': load('app/productie/weeklyArchive.ts', {}),
    '../oliebollenshop/eveningSummary.server': mail,
    '../productie/operationalStore.server': store,
    './server': { seasonDb: () => db },
    '../management/cijfers-evaluaties/report.server': { getEvaluationReport(slug) {
      assert.equal(slug, 'kerst-2026');
      return { period: 'Restvoorraad', status: '3 winkels', openItems: ['Lent navragen'],
        metrics: [{ label: 'Taarten', value: '100' }], conclusions: ['Let op de vriezer'] };
    } },
  });
  return { app, doc, calls, db };
}

test('één mail om 09.00 uur in Amsterdam met de laatste tips en de evaluatie uit 2026', async () => {
  const { app, doc, calls } = setup();
  const cron = require('../vercel.json').crons.filter(row => row.path === '/api/feestdagen/kerstchecklist');
  assert.deepEqual(cron.map(row => row.schedule), ['0,20,40 7 1-3 10 *']);
  for (const time of ['2026-10-01T07:00Z', '2027-10-01T06:59Z', '2027-10-01T08:00Z', '2027-10-04T07:00Z', '2028-10-01T07:00Z']) {
    assert.equal(await app.sendChristmasChecklist(new Date(time)), 'skipped');
  }
  assert.equal(calls.length, 0);
  doc.tipsBody += '\n- Controleer de koelwagen.';
  doc.body = 'Laatste aanvulling <b> & meer';
  for (const time of ['2027-10-01T07:00Z', '2027-10-01T07:20Z', '2027-10-03T07:40Z']) {
    assert.equal(await app.sendChristmasChecklist(new Date(time)), 'sent');
  }
  assert.equal(calls.length, 1);
  const [, recipient, message, template] = calls[0];
  assert.equal(recipient, 'feline@strik-patisserie.nl');
  assert.equal(template, 'CUSTOMER_REMINDER');
  assert.match(message.subject, /Kerst 2027/);
  for (const text of ['Aldi', 'koelwagen', 'Retouren bijhouden', 'Lent navragen', 'Taarten · 100',
    'Let op de vriezer', '&lt;b&gt; &amp; meer', 'evaluatie?jaar=2026']) assert.ok(message.html.includes(text), text);
});

test('tijdelijke leesfout maakt geen lege mail aan, lange evaluaties houden de link en de tips', async () => {
  const { app, calls, doc, db } = setup();
  const now = new Date('2027-10-01T07:00Z');
  db.maybeSingle = () => ({ error: Error('offline') });
  await assert.rejects(app.sendChristmasChecklist(now), /offline/);
  assert.equal(calls.length, 0);
  db.maybeSingle = () => ({ data: { notes: {} } });
  doc.body = '🎄'.repeat(20000);
  assert.equal(await app.sendChristmasChecklist(new Date('2027-10-02T07:00Z')), 'sent');
  const html = calls[0][2].html;
  assert.ok(Buffer.byteLength(html) < 60000);
  assert.match(html, /Aldi.*te lang voor één mail.*evaluatie\?jaar=2026/s);
});

test('alleen de geautoriseerde productieplanner mag de verzending starten', async () => {
  let count = 0;
  const env = { VERCEL_ENV: 'preview', CRON_SECRET: 'test' };
  const route = load('app/api/feestdagen/kerstchecklist/route.ts', {
    '@/app/lib/auth/cron': load('app/lib/auth/cron.ts', { 'node:crypto': require('node:crypto') }, env),
    '@/app/feestdagen/kerstchecklist.server': { sendChristmasChecklist: () => { count++; return 'sent'; } },
  }, env);
  const request = new Request('https://example.test', { headers: { authorization: 'Bearer test' } });
  assert.equal((await (await route.GET(request)).json()).status, 'skipped');
  env.VERCEL_ENV = 'production';
  assert.equal((await route.GET(new Request('https://example.test'))).status, 403);
  assert.equal(count, 0);
  assert.equal((await (await route.GET(request)).json()).status, 'sent');
  assert.equal(count, 1);
});
