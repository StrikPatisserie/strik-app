const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

function load(globals = {}) {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync('app/bakkerij/logistiek/petitFourPrint.ts', 'utf8'), {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText, {exports, ...globals});
  return exports;
}
const printing = load();
const design = (extra = {}) => ({number:'12,5', caption:'jaar', widthCm:3.5, quantity:24, shape:'square', ...extra});

test('invalid input cannot generate oversized, empty or unlimited print jobs', () => {
  for (const widthCm of [0, .9, 4.01, NaN, Infinity]) assert.throws(() => printing.petitFourPrintLayout(design({widthCm})));
  for (const quantity of [0, -1, 1.5, 1001, NaN]) assert.throws(() => printing.petitFourPrintLayout(design({quantity})));
  for (const extra of [{number:' '},{number:'1234567890123'}, {caption:'a'.repeat(33)}, {shape:'triangle'}]) assert.throws(() => printing.petitFourPrintLayout(design(extra)));
});

test('each sheet fits A4 at actual size, with exactly the requested number and no trailing empty sheet', () => {
  for (const widthCm of [1, 1.1, 2.5, 3.5, 4]) {
    for (const quantity of [1, 24, 200, 1000]) {
      const {columns, rows, sizeMm, gapMm, pages, perPage} = printing.petitFourPrintLayout(design({widthCm,quantity}));
      assert(columns * sizeMm + (columns - 1) * gapMm <= 190);
      assert(rows * sizeMm + (rows - 1) * gapMm <= 277);
      assert.equal(pages.reduce((a,b) => a+b, 0), quantity);
      assert(pages.every(n => n > 0 && n <= perPage));
      assert.equal(printing.petitFourPrintLayout(design({widthCm,quantity:perPage})).pages.length, 1);
    }
  }
});

test('the real Strik font is loaded before drawing and the print is rasterized at 600 dpi', async () => {
  const events = [], canvases = [];
  class FontFace { constructor(name, url) {this.family=name; assert.match(url, /Gotham%20Bold.otf/);} async load() {events.push('font-loaded'); return this;} }
  const context = {beginPath(){events.push('circle');},arc(){},fill(){},fillRect(){events.push('square');},measureText(text){return {width:text.length * parseFloat(this.font.split(' ')[1]) * .6, actualBoundingBoxAscent:10, actualBoundingBoxDescent:2};},fillText(text){events.push(text);}};
  const renderer = load({FontFace, document:{fonts:{add(){events.push('font-added');}}, createElement(tag){assert.equal(tag,'canvas'); assert(events.includes('font-added')); const canvas={getContext:()=>context,toDataURL:()=> 'data:image/png;base64,AAAA'}; canvases.push(canvas);return canvas;}}});
  for (const [widthCm,shape] of [[4,'square'],[2.5,'round']]) {
    assert.equal(await renderer.renderPetitFourDesign(design({widthCm,shape})), 'data:image/png;base64,AAAA');
    const canvas=canvases.at(-1);
    assert.equal(canvas.width, Math.ceil(widthCm/2.54*600));
    assert.equal(canvas.height, canvas.width);
  }
  assert.equal(events.filter(x=>x==='font-loaded').length,1);
  assert(events.includes('square')); assert(events.includes('circle')); assert(events.includes('12,5')); assert(events.includes('jaar'));
});

test('failed font load fails clearly and can be retried, without silently using a different font', async () => {
  let attempts=0;
  const renderer=load({FontFace:class {load(){attempts++;return Promise.reject(new Error('offline'));}}});
  await assert.rejects(renderer.renderPetitFourDesign(design()), /offline/);
  await assert.rejects(renderer.renderPetitFourDesign(design()), /offline/);
  assert.equal(attempts,2);
});

test('printed images use exact millimetres and text is escaped rather than executed', () => {
  const html=printing.createPetitFourPrintHtml(design({widthCm:4,quantity:49,caption:'<script>alert(1)</script>'}), 'data:image/png;base64,AAAA');
  assert.equal((html.match(/class="tile"/g)||[]).length,49);
  assert.equal((html.match(/class="print-page"/g)||[]).length,3);
  assert.match(html,/width: 40mm; height: 40mm/);
  assert.match(html,/size: A4 portrait; margin: 10mm/);
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/<script>alert/);
  assert.throws(()=>printing.createPetitFourPrintHtml(design(), 'javascript:alert(1)'));
});

test('the print button stays blocked if any design image fails to load', () => {
  const html=printing.createPetitFourPrintHtml(design(), 'data:image/png;base64,AAAA');
  const images=[{complete:true,naturalWidth:900,addEventListener(){}},{complete:false,naturalWidth:0,addEventListener(){}}];
  const nodes={'print-design':{},status:{}};
  const context={document:{querySelectorAll:()=>images,getElementById:id=>nodes[id]}};
  vm.createContext(context);vm.runInContext(html.match(/<script>([\s\S]*?)<\/script>/)[1],context);
  assert.equal(nodes['print-design'].disabled,true);
  images[1].complete=true;context.ready();assert.equal(nodes['print-design'].disabled,true);
  images[1].naturalWidth=900;context.ready();assert.equal(nodes['print-design'].disabled,false);
});
