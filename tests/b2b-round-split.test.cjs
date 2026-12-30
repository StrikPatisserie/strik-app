const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loader(file, stubs = {}, cache = {}) {
  file = path.resolve(file);
  if (cache[file]) return cache[file];
  const exports = {};
  cache[file] = exports;
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { exports, Date, Intl, URL, process: { env: {} }, require(name) {
    if (name in stubs) return stubs[name];
    if (name === 'server-only') return {};
    if (name.startsWith('.')) return loader(path.resolve(path.dirname(file), name + '.ts'), stubs, cache);
    return require(name);
  } }, { filename: file });
  return exports;
}

const b = loader('app/oliebollenshop/business/rounds.ts');
const at = '2026-12-31T09:00:00Z';
const date = '2026-12-31';
const plain = value => JSON.parse(JSON.stringify(value));
const amounts = (naturel = 0, rozijnen = 0, appelbeignet = 0) => ({ naturel, rozijnen, appelbeignet });
const row = (patch = {}) => ({ company: 'AH Gennep', date, round: 1, amounts: amounts(1200, 1800, 2250), ...patch });
const apply = (book, change) => b.changeBook(book, 2026, change, 'Planner', at);
const start = (kind = 'confirmed', patch = {}) => apply(b.emptyBook(), { kind, rows: [row(patch)] });
const sum = (rounds, field) => b.sumAmounts(rounds.map(r => field ? r[field] ?? b.ZERO : b.planned(r)));
const crates = values => values.naturel / 60 + values.rozijnen / 60 + values.appelbeignet / 90;

test('splitting the 75-crate Gennep round retains its key and all 157 crates in one revision', () => {
  let book = apply(b.emptyBook(), { kind: 'confirmed', rows: [
    row({ round: 1, amounts: amounts(24 * 60) }), row({ round: 2 }),
    row({ round: 3, amounts: amounts(28 * 60) }), row({ round: 4, amounts: amounts(30 * 60) }),
  ] });
  book = apply(book, { kind: 'deliver', key: book.rounds[0].key, amounts: book.rounds[0].confirmed, recipient: 'Team' });
  book = apply(book, { kind: 'forecast', rows: [row({ round: 2, amounts: amounts(900, 1200, 1800) })] });
  const original = JSON.stringify(book), old = book.rounds[1], delivered = book.rounds[0];
  const retained = amounts(600, 600, 900);
  const next = apply(book, { kind: 'split', key: old.key, amounts: retained });
  assert.equal(next.revision, book.revision + 1);
  assert.equal(next.rounds.length, 5);
  assert.equal(next.rounds[0], delivered, 'Delivered history remains the same record');
  assert.equal(next.rounds[2], book.rounds[2]);
  assert.equal(next.rounds[3], book.rounds[3]);
  assert.equal(next.rounds[1].key, old.key);
  assert.equal(next.rounds[1].round, 2);
  assert.deepEqual(plain(next.rounds[1].confirmed), retained);
  assert.equal(next.rounds[4].round, 5);
  assert.notEqual(next.rounds[4].key, old.key);
  assert.equal(crates(b.planned(next.rounds[1])), 30);
  assert.equal(crates(b.planned(next.rounds[4])), 45);
  assert.equal(crates(sum(next.rounds)), 157);
  assert.deepEqual(plain(sum(next.rounds)), plain(sum(book.rounds)));
  assert.deepEqual(plain(sum(next.rounds, 'confirmed')), plain(sum(book.rounds, 'confirmed')));
  assert.deepEqual(plain(next.rounds[1].forecast), plain(old.forecast), 'Historical forecast stays attached to the original round');
  assert.equal(next.rounds[4].forecast, null);
  assert.equal(next.rounds[4].receipt, null);
  assert.equal(next.rounds[4].prepared, undefined);
  assert.deepEqual(plain(next.rounds[4].previousReceipts), []);
  assert.equal(JSON.stringify(book), original, 'The input book is unchanged');
});

test('forecast splits preserve their type, delivery details and supplies exactly once', () => {
  const supplies = { bags: 2, sugar: 0, sticks: 3 };
  const book = start('forecast', { supplies, deliveryAddress: 'Voorbeeldstraat 1, Gennep', before: '11:30' });
  book.rounds[0].additional = true;
  const next = apply(book, { kind: 'split', key: book.rounds[0].key, amounts: amounts(600, 600, 900) });
  const [retained, created] = next.rounds;
  assert.deepEqual(plain(sum(next.rounds, 'forecast')), plain(sum(book.rounds, 'forecast')));
  assert.equal(retained.confirmed, null);
  assert.equal(created.confirmed, null);
  assert.deepEqual(plain(retained.forecastSupplies), supplies);
  assert.deepEqual(plain(b.plannedSupplies(created)), plain(b.NO_SUPPLIES));
  assert.equal(created.deliveryAddress, retained.deliveryAddress);
  assert.equal(created.before, retained.before);
  assert.equal(created.date, retained.date);
  assert.equal(created.company, retained.company);
  assert.equal(created.additional, true);
});

test('Gennep source rounding keeps the requested pieces and total whole-crate load intact', () => {
  const book = start('forecast', { amounts: amounts(65, 121, 100) });
  const next = apply(book, { kind: 'split', key: book.rounds[0].key, amounts: amounts(60, 120, 90) });
  assert.deepEqual(plain(next.rounds[0].forecast), amounts(60, 120, 90));
  assert.deepEqual(plain(next.rounds[1].forecast), amounts(5, 1, 10));
  assert.deepEqual(plain(sum(next.rounds, 'forecast')), amounts(65, 121, 100));
  assert.deepEqual(plain(sum(next.rounds)), plain(sum(book.rounds)));
  for (const r of next.rounds) {
    assert.equal(b.planned(r).naturel % 60, 0);
    assert.equal(b.planned(r).rozijnen % 60, 0);
    assert.equal(b.planned(r).appelbeignet % 90, 0);
  }
});

test('other customers split exact pieces and choose the next number only for that company and date', () => {
  const book = apply(b.emptyBook(), { kind: 'confirmed', rows: [
    row({ company: 'Klant', round: 1, amounts: amounts(100, 25, 9) }),
    row({ company: 'KLANT', round: 3, amounts: amounts(10) }),
    row({ company: 'Klant', date: '2026-12-30', round: 20, amounts: amounts(10) }),
    row({ company: 'Andere klant', round: 30, amounts: amounts(10) }),
  ] });
  const next = apply(book, { kind: 'split', key: book.rounds[0].key, amounts: amounts(37, 5, 2) });
  assert.equal(next.rounds[4].round, 4);
  assert.deepEqual(plain(next.rounds[4].confirmed), amounts(63, 20, 7));
  assert.deepEqual(plain(sum(next.rounds)), plain(sum(book.rounds)));
});

test('invalid portions and any prepared or delivered history reject the entire split', () => {
  const book = start(), key = book.rounds[0].key, original = JSON.stringify(book);
  for (const invalid of [amounts(), book.rounds[0].confirmed, amounts(-60), amounts(0.5), amounts(1201), amounts(1260), amounts(60, 0, 1)]) {
    assert.throws(() => apply(book, { kind: 'split', key, amounts: invalid }));
    assert.equal(JSON.stringify(book), original);
  }
  assert.throws(() => apply(book, { kind: 'split', key: 'missing', amounts: amounts(60) }));
  const receipt = { amounts: amounts(60), supplies: b.NO_SUPPLIES, recipient: 'Team', at, by: 'Test' };
  for (const state of [
    { prepared: { amounts: amounts(60), supplies: b.NO_SUPPLIES, at, by: 'Test' } },
    { receipt }, { previousReceipts: [receipt] }, { forecast: null, confirmed: null },
  ]) {
    const changed = { ...book, rounds: [{ ...book.rounds[0], ...state }] };
    const before = JSON.stringify(changed);
    assert.throws(() => apply(changed, { kind: 'split', key, amounts: amounts(60) }));
    assert.equal(JSON.stringify(changed), before);
  }
  const full = start('confirmed', { round: 99 });
  assert.throws(() => apply(full, { kind: 'split', key: full.rounds[0].key, amounts: amounts(60) }));
  assert.equal(full.rounds.length, 1);
});

function apiHarness(initial, options = {}) {
  let saved = initial, writes = 0, notices = 0;
  class StoreError extends Error { constructor(message, status) { super(message); this.status = status; } }
  const api = loader('app/oliebollenshop/business/actions.ts', {
    'next/server': { after() { notices++; } },
    '../dayReport.server': { sendDeliveryNotices() { assert.fail('Splitting never sends delivery mail'); } },
    '../../lib/auth/session': { getCurrentProfile: async () => ({ active: true, role: 'manager', full_name: 'Planner' }) },
    '../../feestdagen/visibility.server': { getHolidaySelection: async () => ({ ids: ['oud-en-nieuw'] }) },
    '../../productie/documents.server': { ProductionStoreError: StoreError },
    '../../productie/operationalStore.server': {
      readOperational: async () => saved,
      saveOperational: async (key, revision, next) => {
        assert.equal(key, 'oliebollen:b2b:2026');
        if (options.collision) {
          saved = options.collision;
          throw new StoreError('conflict', 409);
        }
        assert.equal(revision, saved.revision);
        assert.deepEqual(plain(sum(next.rounds)), plain(sum(saved.rounds)), 'Each persisted book contains both portions');
        assert.equal(next.rounds.length, saved.rounds.length + 1);
        writes++;
        saved = next;
      },
    },
  });
  return { api, get saved() { return saved; }, get writes() { return writes; }, get notices() { return notices; } };
}

test('the split action writes both portions once, creates no delivery event and rejects a stale retry', async () => {
  const h = apiHarness(start()), change = { kind: 'split', key: h.saved.rounds[0].key, amounts: amounts(600, 600, 900) };
  const revision = h.saved.revision;
  const result = await h.api.saveRounds(2026, revision, change);
  assert.equal(result.error, undefined);
  assert.equal(result.book.revision, revision + 1);
  assert.equal(h.writes, 1);
  assert.equal(h.notices, 0);
  assert.ok(result.book.rounds.every(r => !r.receipt && !r.prepared && !r.previousReceipts.length));
  const stale = await h.api.saveRounds(2026, revision, change);
  assert.match(stale.error, /bijgewerkt/);
  assert.equal(stale.book, h.saved);
  assert.equal(h.writes, 1);
  assert.equal(h.saved.rounds.length, 2);
});

test('a concurrent write returns the newer book without persisting either stale split portion', async () => {
  const book = start();
  const changed = apply(book, { kind: 'confirmed', rows: [row({ amounts: amounts(1260, 1800, 2250) })] });
  const h = apiHarness(book, { collision: changed });
  const result = await h.api.saveRounds(2026, book.revision, { kind: 'split', key: book.rounds[0].key, amounts: amounts(600, 600, 900) });
  assert.match(result.error, /bijgewerkt/);
  assert.equal(result.book, changed);
  assert.equal(h.saved.rounds.length, 1);
  assert.equal(h.writes, 0);
  assert.equal(h.notices, 0);
});

test('planning can split a fixed non-AH order through the server action', async () => {
  const h = apiHarness(start('confirmed', { company: 'Klant', amounts: amounts(100, 25, 9) }));
  const result = await h.api.saveRounds(2026, h.saved.revision, { kind: 'split', key: h.saved.rounds[0].key, amounts: amounts(37, 5, 2) });
  assert.equal(result.error, undefined);
  assert.deepEqual(plain(result.book.rounds[1].confirmed), amounts(63, 20, 7));
  assert.equal(h.writes, 1);
  assert.equal(h.notices, 0);
});

test('splitting a 2027 Gennep plan does not ask a delivery or packaging confirmation', () => {
  const { gennepSupplyQuestion } = loader('app/oliebollenshop/business/supplyPreferences.ts');
  const book = b.changeBook(b.emptyBook(), 2027, { kind: 'confirmed', rows: [row({ date: '2027-12-31' })] }, 'Planner', at);
  const key = book.rounds[0].key;
  assert.match(gennepSupplyQuestion(book, 2027, { kind: 'deliver', key, amounts: amounts(60), recipient: 'Team' }), /geleverd wilt afvinken/);
  assert.equal(gennepSupplyQuestion(book, 2027, { kind: 'split', key, amounts: amounts(60) }), null);
});
