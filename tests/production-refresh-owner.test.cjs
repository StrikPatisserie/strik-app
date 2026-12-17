const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const jsx = require('react/jsx-runtime');

test('returning to work, reconnecting and receiving a new version cannot reload an open form', async () => {
  const code = ts.transpileModule(fs.readFileSync('app/AutoUpdateRefresh.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports = {};
  const listeners = new Map();
  let path = '/management/kerstbrieven', available = false, reloads = 0, listen = true, cleanup, interval;
  const events = {
    addEventListener: (name, fn) => listeners.set(name, fn),
    removeEventListener: name => listeners.delete(name),
  };
  const react = {
    useEffect(fn) { if (listen) { cleanup = fn(); listen = false; } },
    useState() { return [available, next => { available = next; }]; },
  };
  const imports = { react, 'react/jsx-runtime': jsx, 'next/navigation': { usePathname: () => path } };
  const requests = [];
  vm.runInNewContext(code, {
    exports, require: name => imports[name], AbortController,
    window: { ...events, location: { reload() { reloads++; } }, setInterval(fn) { interval = fn; return 1; }, clearInterval() {} },
    document: { ...events, visibilityState: 'visible' },
    fetch: () => new Promise(resolve => requests.push(resolve)),
  });
  const render = () => exports.default({ currentVersion: 'old' });
  assert.equal(render(), null);
  path = '/bakkerij/productie/recepten/nieuw';
  assert.equal(render(), null);
  path = '/';
  const home = render();
  assert.equal(home.type(home.props), null);
  const respond = async () => {
    requests.shift()({ ok: true, json: async () => ({ version: 'new' }) });
    await new Promise(resolve => setImmediate(resolve));
  };
  await respond();
  for (const event of [listeners.get('focus'), listeners.get('online'), listeners.get('visibilitychange'), interval]) {
    event();
    await respond();
    assert.equal(reloads, 0);
  }
  home.type(home.props).props.onClick();
  assert.equal(reloads, 1);
  listeners.get('focus')();
  cleanup();
  path = '/bakkerij/productie/recepten/nieuw';
  assert.equal(render(), null);
  await respond();
  assert.equal(reloads, 1);
  assert.equal(listeners.size, 0);
});
