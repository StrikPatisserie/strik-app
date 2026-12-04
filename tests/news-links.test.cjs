const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

function load(file, imports = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, { exports, URL, require: name => imports[name] || require(name) });
  return exports;
}
const links = load('app/nieuws/newsLinks.ts');
const state = load('app/nieuws/newsState.ts');
const { NewsRichContent } = load('app/nieuws/NewsRichContent.tsx', {
  './newsLinks': links,
  'next/link': ({ prefetch, ...props }) => React.createElement('a', props),
});

test('news links allow relative routes and web URLs, but never executable or protocol-relative destinations', () => {
  for (const href of ['/nieuws/kersttoppers-2026#bestellijst', 'https://strik-patisserie.nl/webshop/']) assert.equal(links.safeNewsHref(href), href);
  for (const href of ['javascript:alert(1)', 'data:text/html,test', '//evil.example', '/\\evil.example', 'https://a.example/\nfoo', 'mailto:test@example.org', '']) assert.equal(links.safeNewsHref(href), null);
});
test('news renders the gallery link and existing headings, bold text and lists', () => {
  const html = renderToStaticMarkup(React.createElement(NewsRichContent, { content: '## Kerst\n\n[Onze kersttoppers](/nieuws/kersttoppers-2026)\n\n- **Bake-off** voor thuis' }));
  assert.match(html, /href="\/nieuws\/kersttoppers-2026"/);
  assert.match(html, />Onze kersttoppers<\/a>/);
  assert.match(html, /<strong>Bake-off<\/strong>/);
  assert.match(html, /<ul /);
});
test('unsafe links remain plain labels; card excerpts hide Markdown destinations', () => {
  const html = renderToStaticMarkup(React.createElement(NewsRichContent, { content: '[Niet openen](data:text/html,bad)' }));
  assert.doesNotMatch(html, /href=|data:text/);
  assert.match(html, /Niet openen/);
  assert.equal(state.getNewsPlainText('Bekijk [onze toppers](/nieuws/kersttoppers-2026) en **geniet**.'), 'Bekijk onze toppers en geniet.');
});
