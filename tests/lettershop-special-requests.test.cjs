const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

function loader(imports = {}) {
  const cache = new Map();
  function load(file) {
    file = path.resolve(file);
    if (cache.has(file)) return cache.get(file);
    const exports = {};
    cache.set(file, exports);
    vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText, {
      exports, Response, Request, FormData, File, URL, console,
      process: { env: { LETTERSHOP_CHECKOUT_ENABLED: 'true', LETTERSHOP_RATE_SALT: 'test-only' } },
      require(name) {
        if (name in imports) return imports[name];
        if (name === 'server-only') return {};
        if (name.endsWith('.module.css')) return { default: new Proxy({}, { get: (_, key) => key }) };
        if (name.startsWith('.')) return load(path.resolve(path.dirname(file), name + '.ts'));
        return require(name);
      },
    });
    return exports;
  }
  return load;
}
const productId = '11111111-1111-4111-8111-111111111111';
const requestKey = '22222222-2222-4222-8222-222222222222';
const line = (quantity, specialRequests = [], withLogo = false) => ({ style: 'spuit', letter: 'S', flavour: 'puur', size: 'groot', quantity, withLogo, specialRequests });
function checkout() {
  const db = {
    calls: [], uploads: [],
    from(table) { return { select() { return this; }, eq() { return this; },
      async maybeSingle() { return { data: null }; },
      async single() { return { data: table === 'letter_products' ? { id: productId } : { order_number: 'CL27-TEST' } }; },
    }; },
    async rpc(name, payload) { this.calls.push({ name, payload }); return { data: name === 'letter_create_online_checkout' ? 'test-order' : true }; },
    storage: { from() { return { async upload(filePath) { db.uploads.push(filePath); return {}; } }; } },
  };
  const load = loader({
    '@supabase/supabase-js': { createClient: () => db },
    '@/app/lib/supabase/config': { requireSupabasePublicConfig: () => ({ url: 'https://db.test' }), requireSupabaseServiceRoleKey: () => 'test-only' },
    '@/app/lettershop/sendOrderMail': { lettershopMailIsConfigured: () => true, sendLettershopOrderMails: async () => {} },
  });
  return { db, POST: load('app/api/lettershop/checkout/route.ts').POST };
}
function request(lines) {
  const form = new FormData();
  form.set('order', JSON.stringify({ requestKey, customerName: 'Testklant', customerEmail: 'test@example.invalid', phone: '0612345678', pickupDate: '2027-12-03', pickupLocation: 'lent', notes: 'Afhalen na 14:00', giftWrap: true, lines }));
  lines.forEach((value, i) => { if (value.withLogo) form.set(`logo_${i}`, new File(['test image'], 'logo.png', { type: 'image/png' })); });
  return new Request('https://app.test/api/lettershop/checkout', { method: 'POST', body: form });
}

test('online checkout passes requests per individual letter line, including logo combinations', async () => {
  const { db, POST } = checkout();
  const lines = [line(4), line(2, ['vegan']), line(3, ['glutenvrij']), line(1, ['vegan', 'glutenvrij'], true), line(2, ['notenvrij', 'lactosevrij'])];
  const response = await POST(request(lines));
  assert.equal(response.status, 200);
  const payload = db.calls.find(call => call.name === 'letter_create_online_checkout').payload;
  assert.deepEqual(JSON.parse(JSON.stringify(payload.p_lines.map(value => value.special_requests))), lines.map(value => value.specialRequests));
  assert.deepEqual(JSON.parse(JSON.stringify(payload.p_lines.map(value => value.quantity))), [4, 2, 3, 1, 2]);
  assert.equal(payload.p_lines[3].logo_path, `${requestKey}/3.png`);
  assert.equal(payload.p_gift_wrap, true);
  assert.match(payload.p_notes, /Afhalen na 14:00/);
});

test('unknown requests and vegan milk are rejected before checkout writes', async () => {
  for (const invalid of [line(1, ['unsupported']), { ...line(1, ['vegan']), flavour: 'melk' }]) {
    const { db, POST } = checkout();
    const response = await POST(request([invalid]));
    assert.equal(response.status, 400);
    assert.equal(db.calls.length, 0);
  }
});

function elements(node, predicate) {
  if (Array.isArray(node)) return node.flatMap(child => elements(child, predicate));
  if (!React.isValidElement(node)) return [];
  return [...(predicate(node) ? [node] : []), ...elements(node.props.children, predicate)];
}
function text(node) {
  if (Array.isArray(node)) return node.map(text).join('');
  return React.isValidElement(node) ? text(node.props.children) : node == null ? '' : String(node);
}
test('central online allocations keep special quantities separate through production and its print', async () => {
  const entries = [[4, '', false], [2, 'vegan', false], [3, 'glutenvrij', false], [1, 'glutenvrij · vegan', true], [2, 'notenvrij · lactosevrij', false]];
  const allocations = entries.map(([quantity, notes, logo], i) => ({ id: `a${i}`, batch_id: 'batch', planned_quantity: quantity,
    letter_order_items: { id: `i${i}`, quantity, logo, notes, letter_products: { letter: 'S', flavour: 'puur', size: 'groot', style: 'spuit' },
      letter_orders: { id: 'order', order_number: 'CL27-TEST', customer_name: 'Testklant', channel: 'ONLINE', requested_date: '2027-12-03', fulfillment_status: 'NEW', pickup_location: 'lent', notes: 'Afhalen na 14:00' } },
  }));
  const tables = {
    letter_production_batches: [{ id: 'batch', production_date: '2027-11-30', status: 'OPEN', minimum_lead_days: 1 }],
    letter_production_allocations: allocations,
    letter_order_items: allocations.map(allocation => allocation.letter_order_items),
  };
  const db = { from(table) { return { select() { return this; }, eq() { return this; }, neq() { return this; }, order() { return this; },
    then(resolve) { return Promise.resolve({ data: tables[table] || [] }).then(resolve); },
  }; } };
  const load = loader({ '@/app/lib/supabase/admin': { createAdminClient: () => db } });
  const result = await load('app/sinterklaas/letters/productie/productionData.server.ts').loadCentralProduction('2027');
  const batch = result.batches[0];
  assert.equal(batch.rows.length, 5);
  assert.equal(batch.rows.reduce((sum, row) => sum + row.orders, 0), 12);
  assert.equal(result.centralUnplannedCount, 0);
  const sheet = load('app/sinterklaas/letters/productie/ProductionPrintPreview.tsx').ProductionPrintSheet({ batch });
  const printed = elements(sheet, node => node.type === 'tr' && node.props['data-special'] !== undefined);
  assert.equal(printed.length, 5);
  for (const [quantity, notes, logo] of entries) {
    const row = batch.rows.find(value => value.label === ['S', 'puur', 'groot', 'spuit', logo ? 'logo' : '', notes].filter(Boolean).join(' · '));
    assert.ok(row);
    assert.equal(row.orders, quantity);
    const output = printed.find(value => value.key === row.key);
    assert.ok(output);
    assert.equal(output.props['data-special'], !!notes || logo);
    if (notes) {
      assert.match(text(output), /LET OP/);
      for (const wish of notes.split(' · ')) assert.ok(text(output).includes(wish));
    }
    const onlineCell = elements(output, value => value.props['data-source'] === 'online')[0];
    assert.equal(Number(text(onlineCell)), quantity);
    assert.doesNotMatch(row.label, /Afhalen/);
  }
});
