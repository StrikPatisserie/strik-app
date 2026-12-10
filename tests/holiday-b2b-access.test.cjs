const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, imports = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  vm.runInNewContext(source, { exports, require: name => name in imports ? imports[name] : require(name) });
  return exports;
}

const access = load('app/lib/auth/access.ts');
const bakery = {
  active: true, role: 'bakkerij', email: 'strikpatisserie1937@gmail.com',
  permissions: { 'bakkerij.data': true, 'productie.manage': true, 'sinterklaas.view': true,
    'bakkerij.logistiek': true, 'bruidstaarten.view': true, 'bakkerij.patisserie': true, 'bakkerij.ijs_chocolade': true },
};

test('season management routes are restricted to active management, including direct nested links', () => {
  for (const season of ['sint', 'kerst', 'oud-en-nieuw']) {
    for (const section of ['evaluatie', 'assortiment', 'documenten', 'start', 'afsluiten']) {
      for (const suffix of ['', '/', '/detail']) {
        const path = `/feestdagen/${season}/${section}${suffix}`;
        for (const profile of [bakery, { active: true, role: 'winkel', permissions: { 'kerst.view': true } }, null, { active: false, role: 'admin' }]) {
          assert.equal(access.canAccessPath(profile, path), false, path);
        }
        for (const role of ['manager', 'admin', 'management']) assert.equal(access.canAccessPath({ active: true, role }, path), true, path);
      }
    }
    assert.equal(access.canAccessPath({ active: true, role: 'winkel' }, `/feestdagen/${season}`), true);
  }
});

function nodes(node, predicate) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(child => nodes(child, predicate));
  return [...(predicate(node) ? [node] : []), ...nodes(node.props?.children, predicate)];
}

test('the shared bakery account can open both B2B seasons without a separate Christmas permission', () => {
  for (const path of ['/feestdagen/bedrijven', '/sinterklaas/b2b', '/kerst/b2b']) {
    assert.equal(access.canAccessPath(bakery, path), true, path);
  }
  assert.equal(access.canAccessPath(bakery, '/kerst/mailing'), false);
  assert.equal(access.canAccessPath(bakery, '/feestdagen/kerst/start'), false);
  assert.equal(access.canAccessPath(bakery, '/feestdagen/kerst/afsluiten'), false);
});

test('the B2B correction does not grant Christmas access to unrelated or inactive accounts', () => {
  for (const profile of [null, { ...bakery, active: false },
    { active: true, role: 'winkel', email: 'shop@example.invalid', permissions: {} },
    { ...bakery, email: 'other-baker@example.invalid', permissions: {} },
    { active: true, role: 'bakkerij', email: 'zakelijk@strik-patisserie.nl', permissions: { 'sinterklaas.view': true } }]) {
    assert.equal(access.canAccessPath(profile, '/kerst/b2b'), false);
  }
  assert.equal(access.canAccessPath({ active: true, role: 'admin' }, '/kerst/b2b'), true);
  assert.equal(access.canAccessPath({ active: true, role: 'bakkerij', permissions: { 'kerst.view': true } }, '/kerst/b2b'), true);
});

test('the bakery sees the Christmas B2B link and the shared page opens the Christmas order list', async () => {
  const seasons = ['sint', 'kerst'].map(season => ({ season, year: 2026, state: 'active', config: { business: true, mailing: true } }));
  const common = {
    'next/link': { default: 'link' },
    '../../StrikUI': { StrikShell: 'shell' },
    '../../lib/auth/access': access,
    '../../lib/auth/session': { requireCurrentProfile: async () => bakery },
    '../Feestdagen.module.css': { default: {} },
  };
  const seasonPage = load('app/feestdagen/[season]/page.tsx', { ...common,
    'next/navigation': { notFound: () => assert.fail('Existing season should be visible') },
    '../server': { getSeason: async () => seasons[1] },
    '../model': { holiday: () => ({ id: 'kerst', name: 'Kerst' }) },
  });
  const menu = await seasonPage.default({ params: Promise.resolve({ season: 'kerst' }), searchParams: Promise.resolve({ jaar: '2026' }) });
  assert.equal(nodes(menu, n => n.props?.href === '/feestdagen/bedrijven?seizoen=kerst&jaar=2026').length, 1);
  assert.equal(nodes(menu, n => n.props?.href?.startsWith('/feestdagen/nieuwsbrief')).length, 0);

  const page = load('app/feestdagen/bedrijven/page.tsx', { ...common,
    '../server': { getSeasons: async () => seasons },
    '../../sinterklaas/b2b/SinterklaasB2BClient': { default: 'b2b-list' },
  });
  const props = { searchParams: Promise.resolve({ seizoen: 'kerst', jaar: '2026' }) };
  const tree = await page.default(props);
  const list = nodes(tree, n => n.type === 'b2b-list');
  assert.equal(list.length, 1, 'The active Christmas season must not be reported as switched off');
  assert.equal(list[0].props.season, 'kerst');
  assert.equal(list[0].props.initialYear, '2026');
  assert.equal(list[0].props.canViewProduction, true);
});
