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

test('één mail om 09.00 uur in Amsterdam met een compacte samenvatting en de evaluatielinks', async () => {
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
  for (const text of ['Koeling in Lent', 'melkletters', 'vriezer', 'avondmail', 'evaluatie?jaar=2026']) {
    assert.ok(message.html.includes(text), text);
  }
  assert.doesNotMatch(message.html, /Laatste aanvulling|Taarten · 100|HEY betaald/);
  const context = (await app.getAutumnChecklist(2027)).evaluations.find(e => e.season.id === 'kerst');
  assert.equal(context.body, doc.body);
  assert.equal(context.report.metrics[0].value, '100');
  assert.equal(context.report.conclusions[0], 'Let op de vriezer');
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
    const { groups } = await app.getAutumnChecklist(year);
    const details = groups.flatMap(g => g.tasks).map(t => t.text).join('\n');
    for (const text of ['besteldeadlines op de website', 'kerstassortiment definitief', 'prijzen op de B2B-lijst',
      'prognose per week', 'Koenen', 'Tamigo', 'Bake-it', 'automatisch printen', 'Instagram én Facebook',
      'lettershop', 'oliebollenshop']) assert.ok(details.includes(text), text);
    assert.equal(details.includes('Nieuwe afhaalplek'), year === 2028);
    assert.equal(details.includes('Vraag bij Aldi naar plek.'), year === 2027);
    assert.ok(html.includes('checklist?jaar=' + year));
    assert.ok(html.includes('besteldeadlines op de website') && html.includes('B2B'));
    for (const id of ['sint','kerst','oud-en-nieuw']) {
      assert.ok(html.includes('/feestdagen/' + id + '/evaluatie?jaar=' + (year - 1)));
    }
    assert.equal(await app.sendAutumnChecklist(new Date(year + '-10-01T07:00Z')), 'skipped');
    assert.equal(details.includes('Lent navragen'), year === 2027);
    assert.equal(details.includes('Retouren bijhouden'), year === 2027);
  }
  assert.equal(calls.length, 3);
  assert.equal(new Set(calls.map(call => call[0])).size, 3);
});

test('Sint, Kerst en oliebollen delen de mail, met de juiste slugs en afzonderlijke taken', async () => {
  const { app, settings } = setup();
  settings.set('holiday_evaluation_document:sinterklaas-2026', { tipsBody: '- Sinttip A', body: 'Individuele transacties' });
  settings.set('holiday_evaluation_document:oud-en-nieuw-2026', { tipsBody: 'Kraamtip B', body: 'Ruwe retourlijst' });
  const { html } = await app.prepareAutumnChecklist(2027);
  for (const text of ['zondag 5 december', 'melkletters', 'najaar/checklist?jaar=2027']) assert.ok(html.includes(text), text);
  assert.equal((html.match(/<tr>/g) ?? []).length, 4);
  assert.ok(html.replace(/<[^>]*>/g, ' ').trim().split(/\s+/).length < 100);
  assert.doesNotMatch(html, /Individuele transacties|Ruwe retourlijst/);
  const { groups } = await app.getAutumnChecklist(2027);
  const details = groups.flatMap(g => g.tasks).map(t => t.text).join('\n');
  for (const text of ['5 december 2027 valt op zondag', '10 + 1', 'poedersuiker', 'Aldi', 'Kerstklant']) assert.ok(details.includes(text), text);
  assert.deepEqual([...new Set(groups.map(g => g.topic))], ['September', 'Sinterklaas', 'Kerst', 'Oliebollen']);
  for (const [topic, text] of [['Sinterklaas', 'Sinttip A'], ['Oliebollen', 'Kraamtip B']]) {
    assert.equal(groups.find(g => g.tasks.some(t => t.text === text)).topic, topic);
  }
  const old = require('node:crypto').createHash('sha256').update('Koelruimte in Lent\nVraag bij Aldi naar plek.').digest('hex');
  assert.ok(groups.find(g => g.topic === 'Kerst').tasks.some(t => t.id === old));
});

test('vier blokken met zes korte taken behouden alle onderliggende vinkjes en tips', async () => {
  const { app } = setup();
  const { compactChecklist } = load('app/feestdagen/najaar.ts', {});
  for (const year of [2027, 2028]) {
    const { groups } = await app.getAutumnChecklist(year);
    const panels = compactChecklist(groups, year);
    assert.equal(panels.length, 4);
    for (const p of panels) {
      assert.equal(p.rows.length, 6);
      const source = groups.filter(g => g.topic === p.topic);
      const ids = list => Array.from(list.flatMap(g => g.tasks), t => t.id).sort();
      assert.deepEqual(ids(p.rows), ids(source.filter(g => g.annual)));
      assert.ok(p.rows.flatMap(row => row.tasks).every(t => t.caption && t.caption.length <= 55));
      assert.deepEqual(ids(p.tips), ids(source.filter(g => !g.annual)));
      for (const row of p.rows) assert.ok(row.text.length <= 40 && row.tasks.length > 0);
    }
    assert.equal(panels[1].date, year === 2027 ? 'zondag 5 december' : 'dinsdag 5 december');
  }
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
  const c = tasks[2].id;
  assert.equal(await change(2027, [], true), null);
  assert.equal(await change(2027, [a, 'fout'], true), null);
  assert.deepEqual([...await change(2027, [a, b, c], true)], [b, a, c]);
  assert.deepEqual([...await change(2027, [a, b, c], true)], [b, a, c]);
  assert.equal(settings.get('feestdagen:kerstchecklist:2027:taken').revision, 4);
  assert.deepEqual([...await change(2027, [a, c], false)], [b]);
});

test('tijdelijke leesfout maakt geen lege mail aan, lange evaluaties blijven achter de link', async () => {
  const { app, calls, doc, db } = setup();
  const now = new Date('2027-09-01T07:00Z');
  db.maybeSingle = () => ({ error: Error('offline') });
  await assert.rejects(app.sendAutumnChecklist(now), /offline/);
  assert.equal(calls.length, 0);
  db.maybeSingle = () => ({ data: { notes: {} } });
  doc.body = '🎄'.repeat(20000);
  assert.equal(await app.sendAutumnChecklist(new Date('2027-09-02T07:00Z')), 'sent');
  const html = calls[0][2].html;
  assert.ok(Buffer.byteLength(html) < 5000);
  assert.match(html, /Lent.*evaluatie\?jaar=2026/s);
  assert.doesNotMatch(html, /🎄/);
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
