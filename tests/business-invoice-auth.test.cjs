const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { NextRequest } = require('next/server');

const env = { NODE_ENV: 'production', CRON_SECRET: 'test-only-invoice-cron' };
function load(file, imports = {}, globals = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, { exports, process: { env }, Buffer, Response, URL, Date, Intl,
    require: name => name in imports ? imports[name] : require(name), ...globals });
  return exports;
}
const cron = load('app/lib/auth/cron.ts');
const { updateSession } = load('app/lib/supabase/middleware.ts', {
  '@supabase/ssr': { createServerClient: () => ({ auth: { getClaims: async () => ({ data: null, error: null }) } }) },
  './config': { getSupabasePublicConfig: () => ({ isConfigured: true, url: 'https://example.invalid', publishableKey: 'test' }) },
  '../auth/access': {}, '../auth/mfa': {}, '../auth/cron': cron,
});
function request(path, authorization, method = 'GET') {
  return new NextRequest('https://example.invalid' + path, { method, headers: authorization ? { authorization } : {} });
}

test('invoice cron reaches its handler with cron authentication and no browser session', async () => {
  const response = await updateSession(request('/api/business-invoices/cron?dryRun=1', 'Bearer ' + env.CRON_SECRET));
  assert.equal(response.headers.get('x-middleware-next'), '1');
});

test('missing/wrong credentials, wrong method and invoice management remain protected', async () => {
  for (const [path, auth, method] of [
    ['/api/business-invoices/cron', undefined, 'GET'],
    ['/api/business-invoices/cron', 'Bearer incorrect', 'GET'],
    ['/api/business-invoices/cron', 'Bearer ' + env.CRON_SECRET, 'POST'],
    ['/api/business-invoices', 'Bearer ' + env.CRON_SECRET, 'GET'],
    ['/api/business-invoices/cron/other', 'Bearer ' + env.CRON_SECRET, 'GET'],
  ]) assert.equal((await updateSession(request(path, auth, method))).status, 401, path + ' ' + method);
});

test('cron handler repeats authentication and dry-run cannot issue or send invoices', async () => {
  const calls = [];
  const { GET } = load('app/api/business-invoices/cron/route.ts', {
    '@/app/lib/auth/cron': cron,
    '@/app/sinterklaas/sinterklaasServerApi': { callBusinessInvoice: async input => {
      calls.push(input.action); return { ids: ['fictitious-order'], attention: [], remaining: 0 };
    } },
    '@/app/sinterklaas/b2b/invoicePdf': { createBusinessInvoicePdf: () => assert.fail('Dry-run must not generate an invoice') },
  }, { Intl: { DateTimeFormat: function () { return { format: () => '10' }; } } });
  assert.equal((await GET(request('/api/business-invoices/cron?dryRun=1', 'Bearer incorrect'))).status, 403);
  assert.equal(calls.length, 0);
  const response = await GET(request('/api/business-invoices/cron?dryRun=1', 'Bearer ' + env.CRON_SECRET));
  assert.equal(response.status, 200);
  assert.deepEqual(calls, ['due']);
  assert.deepEqual((await response.json()).ids, ['fictitious-order']);
});

function manualRoute(options = {}) {
  const calls = [];
  const { POST, GET } = load('app/api/business-invoices/route.ts', {
    '@/app/productie/operationalStore.server': {},
    '@/app/lib/auth/session': { getCurrentProfile: async () => ({ id: 'manager' }) },
    '@/app/lib/auth/access': { hasFullAccess: () => options.authorized !== false },
    '@/app/sinterklaas/sinterklaasServerApi': { callBusinessInvoice: async input => {
      calls.push(input.action);
      if (input.action === 'get') return { state: options.alreadySent ? 'sent' : 'draft' };
      if (input.action === 'review-now') return { snapshot: { number: 'CONCEPT' }, reviewToken: 'reviewed' };
      if (input.action === 'issue-now') {
        assert.equal(input.confirmed, true); assert.equal(input.notPreviouslyInvoiced, true);
        return { snapshot: { number: 'STRI-2026-001' }, reviewToken: 'issued', state: 'issued' };
      }
      if (input.action === 'send-now') {
        assert.equal(input.reviewToken, 'issued'); assert.equal(input.number, 'STRI-2026-001');
        assert.equal(Buffer.from(input.pdf, 'base64').toString(), '%PDF-numbered');
        return { state: options.sendFailure ? 'failed' : 'sent', error: 'mail refused' };
      }
      assert.fail('Unexpected action ' + input.action);
    } },
    '@/app/sinterklaas/b2b/invoicePdf': { createBusinessInvoicePdf: async snapshot => {
      calls.push('pdf:' + snapshot.number);
      if (options.pdfFailure) throw Error('PDF generation failed');
      return Buffer.from(snapshot.number === 'CONCEPT' ? '%PDF-concept' : '%PDF-numbered');
    } },
  });
  const body = { action: 'send-now', id: 'example', sourceHash: 'order-hash', draft: {}, reviewToken: 'reviewed', confirmed: true, notPreviouslyInvoiced: true };
  return { calls, GET, post: patch => POST(new Request('https://example.invalid/api/business-invoices', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, ...patch }) })) };
}

test('manual invoice endpoint requires management and both review confirmations', async () => {
  const denied = manualRoute({ authorized: false });
  assert.equal((await denied.post({})).status, 403);
  assert.equal((await denied.GET(new Request('https://example.invalid/api/business-invoices?id=example'))).status, 403);
  assert.deepEqual(denied.calls, []);
  for (const patch of [{ confirmed: false }, { notPreviouslyInvoiced: false }, { reviewToken: null }]) {
    const route = manualRoute(); assert.equal((await route.post(patch)).status, 400); assert.deepEqual(route.calls, []);
  }
});
test('manual send rejects stale review and unrenderable PDFs before allocating a number', async () => {
  const stale = manualRoute(); assert.equal((await stale.post({ reviewToken: 'stale' })).status, 409);
  assert.deepEqual(stale.calls, ['get', 'review-now']);
  const broken = manualRoute({ pdfFailure: true }); assert.equal((await broken.post({})).status, 409);
  assert.deepEqual(broken.calls, ['get', 'review-now', 'pdf:CONCEPT']);
});
test('manual send attaches the numbered PDF; sent retry never issues or emails again', async () => {
  const route = manualRoute(); assert.equal((await route.post({})).status, 200);
  assert.deepEqual(route.calls, ['get', 'review-now', 'pdf:CONCEPT', 'issue-now', 'pdf:STRI-2026-001', 'send-now', 'get']);
  const retry = manualRoute({ alreadySent: true }); assert.equal((await retry.post({})).status, 200);
  assert.deepEqual(retry.calls, ['get']);
  const failed = manualRoute({ sendFailure: true }); assert.equal((await failed.post({})).status, 409);
});

function printRoute(options = {}) {
  const calls = [];
  const { POST } = load('app/api/business-invoices/route.ts', {
    '@/app/productie/operationalStore.server': {},
    '@/app/lib/auth/session': { getCurrentProfile: async () => ({ id: 'manager' }) },
    '@/app/lib/auth/access': { hasFullAccess: () => options.authorized !== false },
    '@/app/sinterklaas/sinterklaasServerApi': { callBusinessInvoice: async input => {
      calls.push(input.action);
      if (input.action === 'get-print') return { snapshot: options.existing ? { number: 'STRI-2026-123' } : null };
      if (input.action === 'review-print') return { snapshot: { number: options.existing ? 'STRI-2026-123' : 'CONCEPT' }, reviewToken: 'reviewed' };
      if (input.action === 'issue-print') return { snapshot: { number: 'STRI-2026-123' }, reviewToken: 'issued' };
      if (input.action === 'archive-print') {
        assert.equal(input.reviewToken, 'issued'); assert.equal(input.number, 'STRI-2026-123');
        assert.equal(Buffer.from(input.pdf,'base64').toString(), '%PDF-numbered');
        return { base64: input.pdf, number: input.number };
      }
      assert.fail('Print must never send or schedule: ' + input.action);
    } },
    '@/app/sinterklaas/b2b/invoicePdf': { createBusinessInvoicePdf: async snapshot => {
      calls.push('pdf:' + snapshot.number);
      if (options.pdfFailure) throw Error('PDF generation failed');
      return Buffer.from(snapshot.number === 'CONCEPT' ? '%PDF-concept' : '%PDF-numbered');
    } },
  });
  return { calls, post: (patch = {}, origin) => POST(new Request('https://example.invalid/api/business-invoices', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(origin ? { origin } : {}) }, body: JSON.stringify({ action: 'print', id: 'example', sourceHash: 'order-hash', draft: {}, reviewToken: 'reviewed', confirmed: true, notPreviouslyInvoiced: true, ...patch }) })) };
}
test('print endpoint gates management, origin, confirmations and current review', async () => {
  const denied=printRoute({authorized:false}); assert.equal((await denied.post()).status,403); assert.deepEqual(denied.calls,[]);
  const origin=printRoute(); assert.equal((await origin.post({},'https://other.invalid')).status,403); assert.deepEqual(origin.calls,[]);
  for(const patch of [{confirmed:false},{notPreviouslyInvoiced:false},{reviewToken:'stale'}]) {
    const route=printRoute(); assert.equal((await route.post(patch)).status,409); assert.ok(!route.calls.includes('issue-print'));
  }
});
test('print PDF failures cannot consume a number; print and reprint never email', async () => {
  const failure=printRoute({pdfFailure:true}); assert.equal((await failure.post()).status,409); assert.ok(!failure.calls.includes('issue-print'));
  const route=printRoute(); const response=await route.post(); assert.equal(response.status,200); assert.equal(response.headers.get('Content-Type'),'application/pdf');
  assert.equal(await response.text(),'%PDF-numbered');
  assert.deepEqual(route.calls,['get-print','review-print','pdf:CONCEPT','issue-print','pdf:STRI-2026-123','archive-print']);
  const retry=printRoute({existing:true}); assert.equal((await retry.post({confirmed:false,notPreviouslyInvoiced:false,reviewToken:undefined})).status,200);
  assert.deepEqual(retry.calls,['get-print','review-print','pdf:STRI-2026-123','issue-print','pdf:STRI-2026-123','archive-print']);
});

test('a checked draft reopens at the same net prices and is scoped to the order version', async () => {
  const docs = new Map();
  let hash = 'order-version-1', state = 'draft', snapshot = null;
  const address = 'Voorbeeldweg 10\n6511 AB Nijmegen';
  let invoiceInfo = address;
  const billing = { name: 'Bedrijf', address: 'Adres', email: 'klant@example.nl', cc: '', reference: '',
    referenceRequired: false, rows: [{ description: 'Taart', quantity: 10, unit: 267936, vat: 9 }] };
  const { GET, POST } = load('app/api/business-invoices/route.ts', {
    '@/app/lib/auth/session': { getCurrentProfile: async () => ({ id: 'manager' }) },
    '@/app/lib/auth/access': { hasFullAccess: () => true },
    '@/app/sinterklaas/b2b/invoicePdf': {},
    '@/app/sinterklaas/sinterklaasServerApi': { callBusinessInvoice: async ({ action }) => action === 'review-now'
      ? { snapshot: { orderId: 'test', number: 'CONCEPT', billing } }
      : { orderId: 'test', sourceHash: hash, state, snapshot, invoiceInfo, draft: { rows: [] } } },
    '@/app/productie/operationalStore.server': {
      readOperational: async key => docs.get(key),
      saveOperational: async (key, previous, value) => {
        if ((docs.get(key)?.revision ?? 0) !== previous) throw Error('Conflict');
        docs.set(key, value);
      },
    },
  });
  const url = 'https://example.invalid/api/business-invoices?id=test';
  const review = () => POST(new Request(url, { method: 'POST', body: JSON.stringify({
    action: 'review-now', id: 'test', sourceHash: hash, saveDraft: true, draftRevision: 0,
  }) }));
  const reopen = async () => (await GET(new Request(url))).json();
  assert.equal((await reopen()).draft.address, address);
  invoiceInfo = 'Inkoopnummer 123\n' + address;
  assert.equal((await reopen()).draft.address, undefined);
  invoiceInfo = address;
  assert.equal((await review()).status, 200);
  assert.equal((await reopen()).draft.address, billing.address);
  assert.equal((await reopen()).draft.rows[0].unit, '26.7936');
  assert.equal((await review()).status, 409);
  hash = 'order-version-2';
  assert.equal((await reopen()).draft.rows.length, 0);
  hash = 'order-version-1'; state = 'sent'; snapshot = { number: 'STRI-2026-001' };
  assert.equal((await reopen()).draft.rows.length, 0);
});
