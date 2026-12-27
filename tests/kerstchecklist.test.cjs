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
  const db = { from: () => db, select: () => db, eq: (key, value) => { db[key] = value; return db; },
    maybeSingle: () => db.year === 2026 ? { data: { notes: { improve: 'Retouren bijhouden' } } } : { data: null } };
  const app = load('app/feestdagen/kerstchecklist.server.ts', {
    'node:crypto': require('node:crypto'),
    './najaar': load('app/feestdagen/najaar.ts', {}),
    './kerstwerk': load('app/feestdagen/kerstwerk.ts', {}),
    '../productie/weeklyArchive': load('app/productie/weeklyArchive.ts', {}),
    '../oliebollenshop/eveningSummary.server': mail,
    '../productie/operationalStore.server': store,
    './server': { seasonDb: () => db, getSeason: () => null },
    '../management/cijfers-evaluaties/report.server': { getEvaluationReport(slug) {
      if (slug !== 'kerst-2026') return null;
      return { period: 'Restvoorraad', status: '3 winkels', openItems: ['Lent navragen'],
        metrics: [{ label: 'Taarten', value: '100' }], conclusions: ['Let op de vriezer'] };
    } },
  });
  return { app, doc, calls, db, settings, store };
}

test('één mail om 09.00 uur in Amsterdam met de laatste tips en de evaluatie uit 2026', async () => {
  const { app, doc, calls } = setup();
  const cron = require('../vercel.json').crons.filter(row => row.path === '/api/feestdagen/kerstchecklist');
  assert.deepEqual(cron.map(row => row.schedule), ['0,20,40 7 1-3 9 *']);
  for (const time of ['2026-09-01T07:00Z', '2027-09-01T06:59Z', '2027-09-01T08:00Z', '2027-09-04T07:00Z', '2028-09-30T07:00Z', '2027-10-01T07:00Z', '2027-10-03T07:40Z']) {
    assert.equal(await app.sendAutumnChecklist(new Date(time)), 'skipped');
  }
  assert.equal(calls.length, 0);
  doc.tipsBody += '\n- Controleer de koelwagen.\n\nMaak twee klanten aan, bijvoorbeeld\n• HEY betaald\n• HEY afhalen';
  const { groups } = await app.getAutumnChecklist(2027);
  const kerst = groups.find(g => g.topic === 'Kerst');
  assert.equal(kerst.tasks.length, 3);
  assert.match(kerst.tasks[2].text, /HEY betaald.*HEY afhalen/s);
  doc.body = 'Laatste aanvulling <b> & meer';
  for (const time of ['2027-09-01T07:00Z', '2027-09-01T07:20Z', '2027-09-03T07:40Z']) {
    assert.equal(await app.sendAutumnChecklist(new Date(time)), 'sent');
  }
  assert.equal(calls.length, 1);
  const [, recipient, message, template] = calls[0];
  assert.equal(recipient, 'feline@strik-patisserie.nl');
  assert.equal(template, 'CUSTOMER_REMINDER');
  assert.match(message.subject, /Najaarschecklist 2027 · Sinterklaas, Kerst en oliebollen/);
  for (const text of ['Aldi', 'koelwagen', 'Retouren bijhouden', 'Lent navragen', 'Taarten · 100',
    'Let op de vriezer', '&lt;b&gt; &amp; meer', 'evaluatie?jaar=2026']) assert.ok(message.html.includes(text), text);
});

test('ieder jaar één nieuwe mail met de vaste taken en uitsluitend de vorige editie', async () => {
  const { app, settings, calls, db } = setup();
  settings.set('holiday_evaluation_document:kerst-2027', { tipsBody: 'Kerst 2028 – ruimte\n\n- Nieuwe afhaalplek testen.' });
  for (const year of [2027, 2028, 2029]) {
    for (const day of ['01', '02', '03']) {
      await app.sendAutumnChecklist(new Date(`${year}-09-${day}T07:00Z`));
    }
    assert.equal(db.year, year - 1);
    const [, recipient, { subject, html }] = calls.at(-1);
    assert.equal(recipient, 'feline@strik-patisserie.nl');
    assert.ok(subject.includes('Najaarschecklist ' + year));
    assert.equal(settings.get(`feestdagen:kerstchecklist:${year}:feline`).status, 'sent');
    for (const text of ['besteldeadlines op de website', 'kerstassortiment definitief', 'prijzen op de B2B-lijst',
      'prognose per week', 'Koenen', 'Tamigo', 'Bake-it', 'automatisch printen', 'Instagram én Facebook',
      'checklist?jaar=' + year, 'evaluatie?jaar=' + (year - 1)]) assert.ok(html.includes(text), text);
    assert.equal(html.includes('Nieuwe afhaalplek'), year === 2028);
    assert.equal(html.includes('Vraag bij Aldi naar plek.'), year === 2027);
    assert.ok(html.includes('lettershop') && html.includes('oliebollenshop'));
    for (const id of ['sint','kerst','oud-en-nieuw']) {
      assert.ok(html.includes('/feestdagen/' + id + '/evaluatie?jaar=' + (year - 1)));
    }
    assert.equal(await app.sendAutumnChecklist(new Date(year + '-10-01T07:00Z')), 'skipped');
    assert.equal(html.includes('Taarten · 100'), year === 2027);
    assert.equal(html.includes('Retouren bijhouden'), year === 2027);
  }
  assert.equal(calls.length, 3);
  assert.equal(new Set(calls.map(call => call[0])).size, 3);
});

test('Sint, Kerst en oliebollen delen de mail, met de juiste slugs en afzonderlijke taken', async () => {
  const { app, settings } = setup();
  settings.set('holiday_evaluation_document:sinterklaas-2026', { tipsBody: '- Sinttip A', body: 'Individuele transacties' });
  settings.set('holiday_evaluation_document:oud-en-nieuw-2026', { tipsBody: 'Kraamtip B', body: 'Ruwe retourlijst' });
  const { html } = await app.prepareAutumnChecklist(2027);
  for (const text of ['Sinttip A', 'Kraamtip B', '5 december 2027 valt op zondag', 'melkletters', '10 + 1',
    'poedersuiker', 'Aldi', 'Kerstklant', 'najaar/checklist?jaar=2027']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Individuele transacties|Ruwe retourlijst/);
  const { groups } = await app.getAutumnChecklist(2027);
  assert.deepEqual([...new Set(groups.map(g => g.topic))], ['September', 'Sinterklaas', 'Kerst', 'Oliebollen']);
  for (const [topic, text] of [['Sinterklaas', 'Sinttip A'], ['Oliebollen', 'Kraamtip B']]) {
    assert.equal(groups.find(g => g.tasks.some(t => t.text === text)).topic, topic);
  }
  const old = require('node:crypto').createHash('sha256').update('Koelruimte in Lent\nVraag bij Aldi naar plek.').digest('hex');
  assert.ok(groups.find(g => g.topic === 'Kerst').tasks.some(t => t.id === old));
});

test('afvinken bewaart andere taken, jaren en de verzendstatus apart', async () => {
  const { app, settings, store } = setup();
  const tasks = (await app.getAutumnChecklist(2027)).groups.flatMap(group => group.tasks);
  assert.equal(new Set(tasks.map(task => task.id)).size, tasks.length);
  const actions = load('app/feestdagen/[season]/checklist/actions.ts', {
    '@/app/lib/auth/session': { requireAdminProfile: async () => ({ id: 'planner' }) },
    '@/app/productie/operationalStore.server': store,
    '../../model': { amsterdamYear: () => 2027 },
  });
  const [a, b] = tasks.map(task => task.id);
  const change = actions.setAutumnTask;
  assert.deepEqual([...await change(2027, a, true)], [a]);
  assert.deepEqual([...await change(2027, b, true)], [a, b]);
  assert.deepEqual([...await change(2028, a, false)], []);
  assert.deepEqual([...await change(2027, a, false)], [b]);
  assert.deepEqual([...await change(2027, b, true)], [b]);
  assert.equal(await change(2027, 'onbekend', true), null);
  assert.equal(await change(2020, b, true), null);
  assert.equal(settings.has('feestdagen:kerstchecklist:2027:feline'), false);
  assert.equal(settings.get('feestdagen:kerstchecklist:2027:taken').revision, 3);
});

test('tijdelijke leesfout maakt geen lege mail aan, lange evaluaties houden de link en de tips', async () => {
  const { app, calls, doc, db } = setup();
  const now = new Date('2027-09-01T07:00Z');
  db.maybeSingle = () => ({ error: Error('offline') });
  await assert.rejects(app.sendAutumnChecklist(now), /offline/);
  assert.equal(calls.length, 0);
  db.maybeSingle = () => ({ data: { notes: {} } });
  doc.body = '🎄'.repeat(20000);
  assert.equal(await app.sendAutumnChecklist(new Date('2027-09-02T07:00Z')), 'sent');
  const html = calls[0][2].html;
  assert.ok(Buffer.byteLength(html) < 60000);
  assert.match(html, /Aldi.*te lang voor één mail.*evaluatie\?jaar=2026/s);
});

test('alleen de geautoriseerde productieplanner mag de verzending starten', async () => {
  let count = 0;
  const env = { VERCEL_ENV: 'preview', CRON_SECRET: 'test' };
  const route = load('app/api/feestdagen/kerstchecklist/route.ts', {
    '@/app/lib/auth/cron': load('app/lib/auth/cron.ts', { 'node:crypto': require('node:crypto') }, env),
    '@/app/feestdagen/kerstchecklist.server': { sendAutumnChecklist: () => { count++; return 'sent'; } },
  }, env);
  const request = new Request('https://example.test', { headers: { authorization: 'Bearer test' } });
  assert.equal((await (await route.GET(request)).json()).status, 'skipped');
  env.VERCEL_ENV = 'production';
  assert.equal((await route.GET(new Request('https://example.test'))).status, 403);
  assert.equal(count, 0);
  assert.equal((await (await route.GET(request)).json()).status, 'sent');
  assert.equal(count, 1);
});
