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
