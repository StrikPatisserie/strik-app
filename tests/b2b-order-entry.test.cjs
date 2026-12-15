const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
function load(file, imports = {}, globals = {}, expose = '') {
  const exports = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText + expose,
    { exports, console, ...globals, require: name => name in imports ? imports[name] : name === 'react/jsx-runtime' ? require(name) : { default: name } });
  return exports;
}
function nodes(node, predicate) {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(child => nodes(child, predicate));
  return [...(predicate(node) ? [node] : []), ...nodes(node.props?.children, predicate)];
}
function label(node) {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  return Array.isArray(node) ? node.map(label).join('') : node && typeof node === 'object' ? label(node.props?.children) : '';
}
const pricing = load('app/lib/business-folder-pricing.ts');
const sint = load('app/sint-voor-bedrijven/sintProducts.ts', { '@/app/lib/business-folder-pricing': pricing });
const kerst = load('app/kerst-voor-bedrijven/christmasProducts.ts', { '@/app/lib/business-folder-pricing': pricing });
const letters = load('app/sinterklaas/b2bLetterLines.ts');
const folderOrderText = load('app/lib/businessFolderOrderText.ts');
const combinations = load('app/sinterklaas/b2bCombinationLetters.ts', { '../lib/businessFolderOrderText': folderOrderText, './b2bLetterLines': letters });
const quoteBuilder = load('app/lib/businessFolderQuote.ts', {
  './businessFolderOrderText': folderOrderText,
  './businessFolderPayment': load('app/lib/businessFolderPayment.ts'),
  './businessPickupLocations': load('app/lib/businessPickupLocations.ts', { '../lettershop/shops': load('app/lettershop/shops.ts') }),
  'node:crypto': require('node:crypto'),
  '@/app/sint-voor-bedrijven/sintProducts': sint,
  '@/app/kerst-voor-bedrijven/christmasProducts': kerst,
  '@/app/lib/letter-pricing': load('app/lib/letter-pricing.ts'),
  '@/app/lib/businessDeliveryMoment': load('app/lib/businessDeliveryMoment.ts'),
}, { Buffer }).buildBusinessFolderQuote;
function entry(season = 'sint', initialOrder = null) {
  const state = [], refs = [], effects = [], calls = [], updated = [], storage = new Map();
  let cursor = 0, refCursor = 0;
  const loaded = load('app/sinterklaas/b2b/SinterklaasB2BClient.tsx', {
    './groupedLetterOrders': load('app/sinterklaas/b2b/groupedLetterOrders.ts'),
    react: { ...React, useEffect(callback) { effects.push(callback); }, useMemo(callback) { return callback(); },
      useState(initial) { const i = cursor++; if (!(i in state)) state[i] = typeof initial === 'function' ? initial() : initial; return [state[i], next => { state[i] = typeof next === 'function' ? next(state[i]) : next; }]; },
      useRef(initial) { return refs[refCursor++] ||= { current: initial }; } },
    '../../sint-voor-bedrijven/sintProducts': sint, '../../kerst-voor-bedrijven/christmasProducts': kerst, '../../lib/business-folder-pricing': pricing,
    '../../lib/businessFolderOrderText': folderOrderText,
    '../../lib/businessPickupLocations': load('app/lib/businessPickupLocations.ts', { '../lettershop/shops': load('app/lettershop/shops.ts') }),
    '../../lib/businessDeliveryMoment': load('app/lib/businessDeliveryMoment.ts'),
    '../../lib/businessDeliveryPricing': load('app/lib/businessDeliveryPricing.ts'),
    '../b2bLetterLines': letters, '../b2bCombinationLetters': combinations,
    '../sinterklaasApi': { saveB2BOrder: async data => { calls.push(data); return { ...data, id: 'saved' }; } },
    './B2BOrders.module.css': { default: new Proxy({}, { get: (_, key) => key }) },
  }, { crypto: require('node:crypto').webcrypto, sessionStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) }, HTMLInputElement: class {}, HTMLSelectElement: class {}, HTMLTextAreaElement: class {} }, '\nexports.Form = B2BOrderForm; exports.blank = createFormState; exports.parse = parseOrderText; exports.prices = lines => { const priced = repriceProductLines(lines); return {ex: productLinesTotal(priced), incl: productLinesTotalIncl(priced), lines: priced}; };');
  function render() { cursor = refCursor = 0; return loaded.Form({ season, initialOrder, onSaved: order => updated.push(order), onCancel() {} }); }
  render(); effects.splice(0).forEach(effect => effect()); render(); effects.length = 0;
  function field(name) {
    const tree = render();
    return nodes(tree, n => ['input','select','textarea'].includes(n.type) && n.props['aria-label'] === name)[0]
      || nodes(nodes(tree, n => n.type === 'label' && label(n.props.children).startsWith(name))[0], n => ['input','select','textarea'].includes(n.type))[0];
  }
  return { render, calls, updated, blank: loaded.blank, parse: loaded.parse, prices: loaded.prices,
    check(name, checked) { const input = field(name); assert.ok(input, `Checkbox: ${name}`); input.props.onChange({ target: { checked } }); },
    field(name, value) { const input = field(name); assert.ok(input, `Field: ${name}`); input.props.onChange({ target: { value } }); },
    button(name) { const button = nodes(render(), n => n.type === 'button' && label(n) === name)[0]; assert.ok(button, `Button: ${name}`); const event = { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } }; button.props.onClick?.(event); return event; },
    step() { return nodes(render(), n => n.props?.['aria-current'] === 'step').map(label)[0]; },
    submit() { return nodes(render(), n => n.type === 'form')[0].props.onSubmit({ preventDefault() {}, currentTarget: { elements: [] } }); },
  };
}
test('Enter and step navigation never save before review, and missing customer stays on the first step', async () => {
  const ui = entry(); await ui.submit();
  assert.match(ui.step(), /Klant & levering/); assert.equal(ui.calls.length, 0);
  assert.ok(nodes(ui.render(), n => n.props?.role === 'alert').length);
  ui.field('Bedrijfsnaam / klantnaam *', 'Voorbeeld BV'); await ui.submit();
  assert.match(ui.step(), /Producten/); assert.equal(ui.calls.length, 0);
  const event = ui.button('Bestelling controleren →'); assert.equal(event.defaultPrevented, true); assert.match(ui.step(), /Controleren/); assert.equal(ui.calls.length, 0);
  assert.equal(nodes(ui.render(), n => n.type === 'button' && label(n) === 'Bestelling opslaan')[0].props.type, 'submit');
});
test('Christmas products, manual prices and customer details survive back/forward navigation and save in the correct season', async () => {
  const ui = entry('kerst');
  ui.field('Bedrijfsnaam / klantnaam *', 'Kerstbedrijf'); ui.field('E-mailadres', 'voorbeeld@example.invalid');
  ui.field('Vaste leverdatum', '2026-12-18'); ui.button('Verder naar producten →');
  // Use the real published catalogue identity and its only variant.
  const product = kerst.christmasProducts[0];
  ui.field('Product', `kerst-${product.id}`); ui.field('Variant', product.detail); ui.field('Aantal producten', '25');
  ui.field('Prijs p.s. excl. btw', '14.25'); ui.button('+ Product toevoegen');
  ui.button('Bestelling controleren →'); ui.button('Vorige stap'); ui.button('Vorige stap');
  assert.ok(nodes(ui.render(), n => n.type === 'input' && n.props.value === 'Kerstbedrijf').length);
  ui.button('Verder naar producten →'); ui.button('Bestelling controleren →');
  await ui.submit(); assert.equal(ui.calls.length, 1); assert.equal(ui.updated.length, 1);
  assert.equal(ui.calls[0].season, 'kerst'); assert.equal(ui.calls[0].customerEmail, 'voorbeeld@example.invalid');
  assert.equal(ui.calls[0].totalExVat, '€ 356,25'); assert.match(ui.calls[0].orderText, /14,25/);
});
test('Sint letter rules retain quantities and pricing when review is revisited', async () => {
  const ui = entry(); ui.field('Bedrijfsnaam / klantnaam *', 'Letterbedrijf'); ui.button('Verder naar producten →');
  ui.field('Letter', 'S'); ui.field('Chocolade', 'melk'); ui.field('Soort', 'spuit'); ui.field('Formaat', 'groot'); ui.field('Aantal letters', '25');
  ui.button('+ Letter toevoegen'); ui.button('Bestelling controleren →'); ui.button('Vorige stap'); ui.button('Bestelling controleren →'); await ui.submit();
  assert.equal(ui.calls.length, 1); assert.equal(ui.calls[0].season, 'sint');
  assert.equal(ui.calls[0].letterLines.length, 1); assert.equal(ui.calls[0].letterLines[0].quantity, 25);
  assert.ok(ui.calls[0].totalExVat); assert.match(ui.calls[0].orderText, /25/);
});

test('individual gift wrapping saves with the order and survives note edits, review and reopening', async () => {
  const ui = entry();
  ui.field('Bedrijfsnaam / klantnaam *', 'Inpakbedrijf');
  ui.field('Vaste leverdatum', '2026-11-30');
  ui.button('Verder naar producten →');
  ui.field('Letter', 'S'); ui.field('Chocolade', 'melk'); ui.field('Soort', 'spuit');
  ui.field('Formaat', 'groot'); ui.field('Aantal letters', '13'); ui.button('+ Letter toevoegen');
  ui.field('Notities verpakking/logo', 'Sticker met letter en smaak.');
  ui.check('Alles apart in cadeaupapier', true);
  ui.field('Notities verpakking/logo', 'Sticker met letter en smaak.\nPer klant in een doos.');
  ui.button('Bestelling controleren →');
  assert.match(label(ui.render()), /Alles apart in cadeaupapier verpakken\./);
  await ui.submit();

  assert.equal(ui.calls.length, 1);
  const saved = ui.calls[0];
  assert.equal(saved.packaging, 'Alles apart in cadeaupapier verpakken.\nSticker met letter en smaak.\nPer klant in een doos.');
  assert.equal(saved.logo, '');
  assert.equal(saved.packagingChecked, false);

  const reopened = entry('sint', { ...saved, id: 'wrapped-order', packagingChecked: true });
  const checkbox = nodes(reopened.render(), node => node.type === 'label' && label(node).startsWith('Alles apart in cadeaupapier'))[0];
  assert.equal(nodes(checkbox, node => node.type === 'input')[0].props.checked, true);
  reopened.check('Alles apart in cadeaupapier', false);
  reopened.button('Verder naar producten →'); reopened.button('Bestelling controleren →');
  await reopened.submit();
  assert.equal(reopened.calls[0].packaging, 'Sticker met letter en smaak.\nPer klant in een doos.');
  assert.equal(reopened.calls[0].packagingChecked, false);
  assert.equal(reopened.calls[0].totalExVat, saved.totalExVat);
});

test('gift wrapping toggles preserve existing free packaging and logo instructions without duplication', async () => {
  const original = { ...entry().blank(), id: 'existing-wrapping', customerName: 'Bestaande klant', packaging: 'Per stuk in cadeaupapier, met lettersticker.', logo: 'Logo rechtsboven' };
  const ui = entry('sint', original);
  ui.check('Alles apart in cadeaupapier', true);
  ui.check('Alles apart in cadeaupapier', true);
  ui.button('Verder naar producten →'); ui.button('Bestelling controleren →');
  await ui.submit();
  assert.equal(ui.calls[0].packaging, 'Alles apart in cadeaupapier verpakken.\nPer stuk in cadeaupapier, met lettersticker.');
  assert.equal(ui.calls[0].logo, 'Logo rechtsboven');
  assert.equal(original.packaging, 'Per stuk in cadeaupapier, met lettersticker.');
});

test('speculaas packages retain a chosen letter through entry, review and reopening; old packages retain S', async () => {
  const ui = entry(); ui.field('Bedrijfsnaam / klantnaam *', 'Voorbeeld pakket'); ui.button('Verder naar producten →');
  const product = sint.products.find(item => item.id === 'speculaasbrok-met-letter');
  ui.field('Product', product.id); ui.field('Variant', product.variants[1].label);
  ui.field('Letter bij speculaasbrok', 'M'); ui.field('Chocolade in pakket', 'wit'); ui.field('Aantal producten', '60'); ui.button('+ Product toevoegen');
  ui.button('Bestelling controleren →'); await ui.submit();
  assert.equal(ui.calls.length, 1); assert.match(ui.calls[0].orderText, /letter M/);
  const saved = { ...ui.calls[0], id: 'existing', folderQuote: null };
  const reopened = entry('sint', saved);
  const selectedLetter = nodes(reopened.render(), node => node.type === 'select' && node.props['aria-label']?.startsWith('Letter in '))[0];
  assert.equal(selectedLetter.props.value, 'M');
  const old = { ...saved, orderText: saved.orderText.replace(' · letter M', '') };
  const original = old.orderText;
  const legacy = entry('sint', old);
  assert.equal(nodes(legacy.render(), node => node.type === 'select' && node.props['aria-label']?.startsWith('Letter in '))[0].props.value, 'S');
  assert.equal(old.orderText, original, 'opening an old request does not rewrite the stored order');
});

test('an existing folder request opens as editable products and preserves its original S, quantity and quoted price on save', async () => {
  const raw = ['BEDRIJF EN CONTACT', 'Bedrijf: Voorbeeld BV', '', 'GEKOZEN SINTERKLAASPRODUCTEN', '60 × Speculaasbrok met letter · Speculaasbrok zonder amandel · kleine spuitletter', '  € 11,51 p.s. excl. btw · € 690,60 totaal excl. btw', '', 'PRIJSINDICATIE', '€ 690,60 excl. btw / € 752,75 incl. btw', '', 'GEWENSTE LEVERING', '2026-12-01', 'Bezorgen in/rondom Nijmegen', '', 'WENSEN', 'Geen aanvullende wensen', '', 'Vrijblijvende aanvraag; beschikbaarheid, levermoment en definitieve prijs moeten nog worden bevestigd.'].join('\n');
  const order = { ...entry().blank(), id: 'existing-folder', year: '2026', season: 'sint', customerName: 'Voorbeeld BV', deliveryDate: '2026-12-01', department: 'bakkerij', totalExVat: '690.60', orderText: raw, updatedAt: '2026-10-22' };
  const ui = entry('sint', order);
  const parsed = ui.parse(raw);
  assert.equal(parsed.productLines.length, 1);
  assert.equal(parsed.productLines[0].productId, 'speculaasbrok-met-letter');
  assert.equal(parsed.productLines[0].quantity, 60);
  assert.equal(parsed.productLines[0].unitPriceEx, '11.51');
  const letter = nodes(ui.render(), n => n.type === 'select' && n.props['aria-label']?.startsWith('Letter in '))[0];
  assert.equal(letter.props.value, 'S');
  ui.button('Verder naar producten →'); ui.button('Bestelling controleren →'); await ui.submit();
  assert.equal(ui.calls.length, 1);
  assert.match(ui.calls[0].orderText, /60 × Speculaasbrok met letter.*letter S.*11,51/);
  assert.doesNotMatch(ui.calls[0].orderText, /BEDRIJF EN CONTACT|PRIJSINDICATIE|GEWENSTE LEVERING/);
  assert.equal(ui.calls[0].totalExVat.replace(/\s/g,''), '€690,60');
  assert.equal(ui.calls[0].status, 'aanvraag');
  assert.equal(order.orderText, raw, 'opening/editing never mutates the original inquiry object');
});

function addLetters(ui, quantity, withLogo, character='S', chocolate='melk', vegan=false) {
  ui.field('Product', 'letters');
  ui.field('Letter', character); ui.field('Chocolade', chocolate); ui.field('Soort', 'spuit'); ui.field('Formaat', 'groot'); ui.field('Aantal letters', String(quantity));
  if(vegan) ui.check('Vegan',true);
  ui.check('Eigen logo op deze letters', withLogo); ui.button('+ Letter toevoegen');
}

test('one product picker replaces department and separate add tabs; optional notes have one home',()=>{
 const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Eenvoudige invoer');ui.button('Verder naar producten →');
 const tree=ui.render();assert.equal(nodes(tree,n=>n.type==='select'&&n.props['aria-label']==='Product').length,1);
 assert(!nodes(tree,n=>n.type==='label'&&label(n).startsWith('Afdeling')).length);
 assert(!nodes(tree,n=>n.type==='button'&&/Overige producten toevoegen|Chocoladeletters toevoegen/.test(label(n))).length);
 assert.equal(nodes(tree,n=>n.type==='summary'&&label(n).startsWith('Afspraken & notities')).length,1);
});

test('legacy packaging and logo instructions share one editable note without losing selections or agreed prices',async()=>{
 const original={...legacyLogoRequest(),packaging:'Per bedrijf verpakken',logo:'Logo midden op de letter',priceAgreement:'Afgesproken met klant'};
 const ui=entry('sint',original);ui.button('Verder naar producten →');
 const field=nodes(ui.render(),n=>n.type==='label'&&label(n).startsWith('Notities verpakking/logo'))[0];
 assert.equal(nodes(field,n=>n.type==='textarea')[0].props.value,'Per bedrijf verpakken\nLogo midden op de letter');
 ui.button('Bestelling controleren →');await ui.submit();
 assert.equal(ui.calls[0].packaging,original.packaging);assert.equal(ui.calls[0].logo,original.logo);
 const edited=entry('sint',{...original,...ui.calls[0]});edited.button('Verder naar producten →');
 const note='Per bedrijf verpakken\nLogo rechtsboven\nExtra lint ';
 edited.field('Notities verpakking/logo',note);edited.field('Toelichting prijsafspraak','Totaal telefonisch afgesproken');
 edited.button('Bestelling controleren →');await edited.submit();
 const saved=edited.calls[0];assert.equal(saved.packaging,note);assert.equal(saved.logo,'Eigen logo volgens orderregels');
 assert.equal(saved.priceAgreement,'Totaal telefonisch afgesproken');assert.equal(saved.totalExVat,ui.calls[0].totalExVat);
 assert(saved.letterLines.every(line=>line.withLogo));
 const reopened=entry('sint',{...original,...saved});reopened.button('Verder naar producten →');
 const next=nodes(reopened.render(),n=>n.type==='label'&&label(n).startsWith('Notities verpakking/logo'))[0];
 assert.equal(nodes(next,n=>n.type==='textarea')[0].props.value,note,'do not duplicate old instructions or trim typing spaces');
});

test('packaging notes never turn on logos, and price explanations live with the agreed total',async()=>{
 const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Notitievoorbeeld');ui.button('Verder naar producten →');addLetters(ui,2,false);
 ui.field('Notities verpakking/logo','In een doos met mintgroen lint');ui.field('Afgesproken totaal excl. btw','25');ui.field('Toelichting prijsafspraak','Prijs inclusief verpakking');
 const tree=ui.render(),notes=nodes(tree,n=>n.type==='details'&&n.props.className?.split(' ').includes('orderNotes'))[0];
 assert(notes);assert.equal(nodes(notes,n=>n.type==='label'&&label(n).startsWith('Toelichting prijsafspraak')).length,0);
 const total=nodes(tree,n=>n.type==='details'&&n.props.className==='totalAgreement')[0];
 assert.equal(nodes(total,n=>n.type==='textarea'&&n.props.value==='Prijs inclusief verpakking').length,1);
 ui.button('Bestelling controleren →');await ui.submit();
 assert.equal(ui.calls[0].logo,'');assert.equal(ui.calls[0].letterLines[0].withLogo,false);assert.equal(ui.calls[0].totalExVat.replace(/\s/g,''),'€25,00');
});

test('a package flavor is mandatory, is preserved on reopening and creates no separately priced letter sale',async()=>{
 const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Pakketbedrijf');ui.field('Vaste leverdatum','2026-11-24');ui.button('Verder naar producten →');
 ui.field('Product','speculaasbrok-met-letter');ui.field('Variant','Speculaasbrok zonder amandel · kleine spuitletter');ui.field('Aantal producten','30');ui.button('+ Product toevoegen');
 assert.match(label(ui.render()),/Kies de letter en chocoladesmaak/);
 ui.field('Chocolade in pakket','wit');ui.field('Letter bij speculaasbrok','M');ui.button('+ Product toevoegen');
 ui.button('Bestelling controleren →');await ui.submit();assert.equal(ui.calls.length,1);
 const payload=ui.calls[0];assert.equal(payload.department,'beide');assert.equal(payload.letterLines.length,0);assert.match(payload.orderText,/letter M · chocolade wit/);
 const production=combinations.b2bProductionLetters({...payload,id:'a'});assert.equal(production.lines[0].quantity,30);assert.equal(production.lines[0].chocolate,'wit');
 assert.equal((payload.orderText.match(/ × /g)||[]).length,1);
 const reopened=entry('sint',{...ui.blank(),...payload,id:'saved',year:'2026',season:'sint',updatedAt:'now'});reopened.button('Verder naar producten →');reopened.button('Bestelling controleren →');await reopened.submit();
 assert.equal(reopened.calls[0].totalExVat,payload.totalExVat);assert.match(reopened.calls[0].orderText,/chocolade wit/);
});

test('a definitive legacy package without flavor remains editable but cannot be saved as if its letter were specified',async()=>{
 const initial={...entry().blank(),id:'legacy-package',year:'2026',season:'sint',status:'akkoord',department:'bakkerij',customerName:'Bestaand pakket',deliveryDate:'2026-11-24',updatedAt:'now',totalExVat:'250,00',orderText:'PRODUCTEN EN PRIJS\n20 × Speculaasbrok met letter · Speculaasbrok zonder amandel · kleine spuitletter · letter S · € 12,50 p.s. ex btw · € 250,00'};
 const ui=entry('sint',initial);ui.button('Verder naar producten →');ui.button('Bestelling controleren →');assert.match(ui.step(),/Producten/);assert.equal(ui.calls.length,0);
 ui.field('Chocolade in Speculaasbrok met letter · Speculaasbrok zonder amandel · kleine spuitletter · letter S','puur');ui.button('Bestelling controleren →');await ui.submit();
 assert.equal(ui.calls.length,1);assert.match(ui.calls[0].orderText,/chocolade puur/);assert.equal(ui.calls[0].totalExVat,'€ 250,00');assert.equal(ui.calls[0].letterLines.length,0);
});
function addPackage(ui, quantity, withLogo=false) {
  ui.button('+ Artikel toevoegen');
  const product=sint.products.find(item=>item.id==='stafwerk');
  ui.field('Product',product.id);ui.field('Variant',sint.productChoiceCandidates(product)[0]);ui.field('Aantal producten',String(quantity));
  ui.check('Eigen logo op dit product',withLogo);ui.button('+ Product toevoegen');
}

test('Stafwerk standard folder rows reopen with a logo on the marzipan staff and retain the quoted price once', async () => {
  const quote = quoteBuilder({
    logoDelivery: "email",
    requestId: 'f1234567-1234-4567-8123-123456789abc', season: 'sint',
    company: 'Voorbeeld Stafwerk', email: 'voorbeeld@example.invalid',
    delivery: { method: 'pickup', momentType: 'date', date: '2026-12-01' },
    selection: { lines: [{ productId: 'stafwerk', quantity: 14, choice: '', withLogo: true }] },
  });
  assert.match(quote.quoteText, /Stafwerk pakket · Standaard · logo op het marsepeinen stafje/);
  assert.equal(quote.order.totalExVat, '243.74');
  const ui = entry('sint', { ...entry().blank(), ...quote.order, letterLines: [] });
  const parsed = ui.parse(quote.order.orderText);
  assert.equal(parsed.productLines[0].productId, 'stafwerk');
  assert.equal(parsed.productLines[0].withLogo, true);
  assert.equal(parsed.productLines[0].unitPriceEx, '17.41');
  assert.ok(nodes(ui.render(), node => node.props?.['aria-label'] === 'Logo op Stafwerk pakket')[0].props.checked);
  assert.match(label(ui.render()), /Logo op het marsepeinen stafje/);
  ui.check('Logo op Stafwerk pakket', false);
  ui.check('Logo op Stafwerk pakket', true);
  ui.button('Verder naar producten →'); ui.button('Bestelling controleren →');
  await ui.submit();
  assert.equal(ui.calls[0].totalExVat, '€ 243,74');
  assert.match(ui.calls[0].orderText, /logo op het marsepeinen stafje · eigen logo/);
  const reopened = entry('sint', { ...ui.calls[0], id: 'stafwerk-saved' });
  assert.equal(reopened.parse(ui.calls[0].orderText).productLines[0].withLogo, true);
});

test('older Stafwerk standard descriptions expose the logo choice with the existing quoted price', () => {
  const ui = entry();
  const parsed = ui.parse('PRODUCTEN EN PRIJS\n14 × Stafwerk pakket · Standaard · eigen logo · € 17,41 p.s. ex btw · € 243,74');
  assert.equal(parsed.productLines[0].productId, 'stafwerk');
  assert.equal(parsed.productLines[0].withLogo, true);
  assert.equal(parsed.productLines[0].unitPriceEx, '17.41');
});

test('10 letters with a logo and 3 packages without retain separate charges through save and reopening',async()=>{
  const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Logo voorbeeld');ui.button('Verder naar producten →');
  addLetters(ui,10,true);addPackage(ui,3,false);
  ui.button('Bestelling controleren →');await ui.submit();
  const saved=ui.calls[0],parsed=ui.parse(saved.orderText);
  assert.equal(saved.letterLines[0].withLogo,true);
  const letterPrice=parsed.productLines.find(line=>line.productId==='chocoladeletter'),packagePrice=parsed.productLines.find(line=>line.productId==='stafwerk');
  assert.equal(letterPrice.quantity,10);assert.equal(letterPrice.withLogo,true);assert.equal(packagePrice.withLogo,false);
  assert.equal(Number(letterPrice.unitPriceEx),13.30); // 12.80 ex VAT + 0.50 logo
  assert.equal(Number(packagePrice.unitPriceEx),Number(sint.productUnitPrice(sint.products.find(p=>p.id==='stafwerk'),sint.tierFor(sint.products.find(p=>p.id==='stafwerk'),3),false)));
  const reopened=entry('sint',{...saved,id:'logo-saved',updatedAt:'2026-10-22'});
  const checkbox=nodes(reopened.render(),n=>n.type==='input'&&n.props['aria-label']?.startsWith('Logo op letterregel'))[0];
  assert.equal(checkbox.props.checked,true);
  reopened.button('Verder naar producten →');reopened.button('Bestelling controleren →');await reopened.submit();
  assert.equal(reopened.calls[0].orderText,saved.orderText);assert.equal(reopened.calls[0].totalExVat,saved.totalExVat);
});

test('the same letter can be split into quantities with and without logos, while staffels still use the full product quantity',async()=>{
  const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Gemengd');ui.button('Verder naar producten →');
  addLetters(ui,20,true);addLetters(ui,5,false);
  ui.button('Bestelling controleren →');await ui.submit();
  const saved=ui.calls[0],prices=ui.parse(saved.orderText).productLines;
  assert.equal(saved.letterLines.length,2);
  assert.deepEqual(JSON.parse(JSON.stringify(saved.letterLines.map(line=>[line.quantity,line.withLogo]))),[[20,true],[5,false]]);
  assert.equal(prices.length,2);
  const plain=prices.find(line=>!line.withLogo),logo=prices.find(line=>line.withLogo);
  assert.equal(Math.round((Number(logo.unitPriceEx)-Number(plain.unitPriceEx))*100),50);
  const configured={...sint.products.find(p=>p.id==='chocoladeletter'),retailPriceIncl:13.95};
  assert.equal(Number(plain.unitPriceEx),sint.productUnitPrice(configured,sint.tierFor(configured,25),false));
});

test('bulk logos remain reversible per article and manually agreed unit prices change only by the logo surcharge',async()=>{
  const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Alle artikelen');ui.button('Verder naar producten →');
  addLetters(ui,10,false);addPackage(ui,3,false);
  ui.field('Prijs Stafwerk pakket','20');
  ui.button('Logo bij alle artikelen');
  ui.check('Logo op Stafwerk pakket',false);
  ui.button('Bestelling controleren →');await ui.submit();
  let saved=ui.calls[0],prices=ui.parse(saved.orderText).productLines;
  assert.equal(saved.letterLines[0].withLogo,true);assert.equal(prices.find(p=>p.productId==='stafwerk').withLogo,false);
  assert.equal(prices.find(p=>p.productId==='stafwerk').unitPriceEx,'20.00');
  const reopened=entry('sint',{...saved,id:'manual',updatedAt:'2026-10-22'});reopened.button('Verder naar producten →');
  reopened.check('Logo op Stafwerk pakket',true);
  reopened.button('Bestelling controleren →');await reopened.submit();
  assert.equal(reopened.parse(reopened.calls[0].orderText).productLines.find(p=>p.productId==='stafwerk').unitPriceEx,'20.50');
});

test('removing all logos clears only the generated logo agreement',async()=>{
  const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Geen logos');ui.button('Verder naar producten →');addLetters(ui,10,true);
  ui.button('Bestelling controleren →');await ui.submit();
  const saved={...ui.calls[0],id:'remove',updatedAt:'2026-10-22'};
  const reopened=entry('sint',saved);reopened.button('Verder naar producten →');reopened.button('Alle logo’s uit');reopened.button('Bestelling controleren →');await reopened.submit();
  assert.equal(reopened.calls[0].logo,'');assert.equal(reopened.calls[0].letterLines[0].withLogo,false);assert.doesNotMatch(reopened.calls[0].orderText,/eigen logo/);
});

test('bulk logos include every catalogue article, including previously excluded marzipan',async()=>{
  const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Ondersteunde producten');ui.button('Verder naar producten →');addLetters(ui,10,false);
  ui.button('+ Artikel toevoegen');const product=sint.products.find(item=>item.id==='marsepein-letter');
  ui.field('Product',product.id);ui.field('Variant',product.variants[0].label);ui.field('Aantal producten','3');ui.button('+ Product toevoegen');
  ui.button('Logo bij alle artikelen');ui.button('Bestelling controleren →');await ui.submit();
  assert.equal(ui.calls[0].letterLines[0].withLogo,true);
  assert.equal(ui.parse(ui.calls[0].orderText).productLines.find(line=>line.productId==='marsepein-letter').withLogo,true);
});

test('the API normalizer retains explicit true/false line choices while older orders keep their general logo fallback',()=>{
  const api=load('app/sinterklaas/sinterklaasApi.ts',{'./b2bLetterLines':letters});
  const base={id:'logo-roundtrip',customerName:'Voorbeeld',status:'aanvraag',logo:'Alleen op de pakketten',letterLines:[{id:'a',letter:'S',chocolate:'melk',style:'spuit',size:'groot',quantity:10,exceptions:[],withLogo:true},{id:'b',letter:'S',chocolate:'melk',style:'spuit',size:'groot',quantity:3,exceptions:[],withLogo:false}]};
  const result=api.normalizeB2BOrder(base);
  assert.equal(letters.b2bLetterHasLogo(result,result.letterLines[0]),true);
  assert.equal(letters.b2bLetterHasLogo(result,result.letterLines[1]),false);
  const legacy=api.normalizeB2BOrder({...base,letterLines:[{...base.letterLines[1],withLogo:null}]});
  assert.equal(letters.b2bLetterHasLogo(legacy,legacy.letterLines[0]),true);
});

function legacyLogoRequest() {
  return {...entry().blank(), id:'legacy-logo',year:'2026',season:'sint',customerName:'Voorbeeld 30 letters',status:'aanvraag',department:'chocolade',deliveryDate:'2026-11-24',updatedAt:'2026-10-22T12:04:23Z',logo:'Ja',totalExVat:'€ 366,00',orderText:'PRODUCTEN EN PRIJS\n30 × Chocolade spuitletters · Groot · € 12,20 p.s. ex btw · € 366,00',letterLines:[
    {id:'milk',letter:'P',chocolate:'melk',style:'spuit',size:'groot',quantity:29,exceptions:[]},
    {id:'vegan',letter:'P',chocolate:'puur',style:'spuit',size:'groot',quantity:1,exceptions:['vegan']},
  ]};
}

test('an older general logo agreement is priced immediately when editing: 366.00 products plus 13.80 logos',async()=>{
  const original=legacyLogoRequest(),before=JSON.stringify(original),ui=entry('sint',original);
  ui.button('Verder naar producten →');
  const cart=nodes(ui.render(),n=>n.props?.['aria-label']==='Bestelling aanpassen')[0];
  const rows=nodes(cart,n=>n.props?.['data-order-item']==='letter');
  assert.equal(rows.length,2,'show the 29 milk and 1 vegan letters exactly once');
  assert.equal(nodes(cart,n=>n.type==='input'&&n.props.type==='checkbox').length,2,'one logo control per actual letter row');
  assert.match(label(rows[0]),/Spuitletter PMelk.*29 × €\s?12,20 \+ €\s?13,34 logo/);
  assert.match(label(rows[1]),/Puur.*Vegan/);assert.doesNotMatch(label(rows[1]),/Vrij van/i);
  assert.equal(nodes(ui.render(),n=>n.props?.['aria-label']==='Afgesproken totaal excl. btw')[0].props.value,'379.80');
  const inclusive=nodes(ui.render(),n=>n.props?.['data-price-part']==='inclusive-total')[0];
  assert.match(label(inclusive),/Totaal incl\. 9% btw€\s?414,00/,'show the same inclusive total as the public folder, without a reverse-conversion rounding loss');
  assert.equal(nodes(ui.render(),n=>n.props?.className==='builderPanel')[0].props.hidden,true,'adding controls stay folded while editing the current order');
  ui.check('Logo op letterregel 2: P · puur · groot',false);
  assert.equal(nodes(ui.render(),n=>n.props?.['aria-label']==='Afgesproken totaal excl. btw')[0].props.value,'379.34');
  ui.check('Logo op letterregel 2: P · puur · groot',true);ui.button('Bestelling controleren →');await ui.submit();
  assert.equal(ui.calls[0].totalExVat.replace(/\s/g,''),'€379,80');
  assert.equal(JSON.stringify(original),before,'opening and changing the draft never overwrites the saved request');
  const again=entry('sint',{...ui.calls[0],id:'reopened'});
  assert.equal(nodes(again.render(),n=>n.props?.['aria-label']==='Afgesproken totaal excl. btw')[0].props.value,'379.80','logos must not be charged again when reopened');
});

test('logos adjust a manually agreed total instead of disappearing into an unchanged override',async()=>{
  const original=legacyLogoRequest();original.logo='';original.letterLines=original.letterLines.map(line=>({...line,withLogo:false}));
  const ui=entry('sint',original);ui.button('Verder naar producten →');
  ui.field('Afgesproken totaal excl. btw','350');ui.button('Logo bij alle artikelen');
  assert.equal(nodes(ui.render(),n=>n.props?.['aria-label']==='Afgesproken totaal excl. btw')[0].props.value,'365.00');
  const priceParts=nodes(ui.render(),n=>n.props?.className==='priceBreakdown')[0];
  assert.match(label(priceParts),/Producten€\s?366,00Logo’s30 artikelen · tarief per regel€\s?15,00Prijsafspraak€\s?-16,00/);
  ui.check('Logo op letterregel 2: P · puur · groot',false);
  assert.equal(nodes(ui.render(),n=>n.props?.['aria-label']==='Afgesproken totaal excl. btw')[0].props.value,'364.50');
  assert.match(label(nodes(ui.render(),n=>n.props?.['data-price-part']==='inclusive-total')[0]),/€\s?397,31/,'a genuine total agreement uses its own VAT total');
  ui.button('Bestelling controleren →');await ui.submit();
  assert.equal(ui.calls[0].totalExVat.replace(/\s/g,''),'€364,50');
  const again=entry('sint',{...ui.calls[0],id:'manual-reopen'});
  assert.equal(nodes(again.render(),n=>n.props?.['aria-label']==='Afgesproken totaal excl. btw')[0].props.value,'364.50');
});

function folderQuote(lines) {
  return quoteBuilder({ logoDelivery:'email', requestId:'f1234567-1234-4567-8123-123456789abc',season:'sint',company:'Prijscontrole',contactName:'',email:'prijs@example.invalid',phone:'',wishes:'',consent:false,
    delivery:{method:'pickup',momentType:'date',date:'2026-11-24'},selection:{lines} });
}

test('new B2B logo rates are exclusive of VAT while published folder quotes keep their original rate',async()=>{
  const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Prijscontrole');ui.button('Verder naar producten →');
  addLetters(ui,29,true,'P');addLetters(ui,1,true,'P','puur',true);
  const quote=folderQuote([
    {productId:'chocoladeletter',quantity:29,withLogo:true,letter:{letter:'P',chocolate:'melk',size:'groot',exceptions:[]}},
    {productId:'chocoladeletter',quantity:1,withLogo:true,letter:{letter:'P',chocolate:'puur',size:'groot',exceptions:['vegan']}},
  ]);
  assert.equal(quote.order.totalExVat,'379.80');assert.match(quote.order.priceAgreement,/414,00 incl/);
  assert.match(label(nodes(ui.render(),n=>n.props?.['data-price-part']==='inclusive-total')[0]),/415,50/);
  ui.button('Bestelling controleren →');await ui.submit();
  assert.equal(ui.calls[0].totalExVat.replace(/\s/g,''),'€381,00');
  assert.equal(ui.calls[0].letterLines.length,2);
  assert.equal(ui.calls[0].letterLines[1].exceptions[0],'vegan');
});

test('both sizes and styles of letters match folder prices at every tier boundary, with and without logos',()=>{
  const ui=entry();
  for(const productId of ['chocoladeletter','chocolade-vormletter']) for(const size of ['klein','groot']) for(const quantity of [1,24,25,50,51,100,101,200,201]) for(const withLogo of [false,true]) {
    if(productId==='chocolade-vormletter'&&size==='klein') continue;
    const quote=folderQuote([{productId,quantity,withLogo,letter:{letter:'S',chocolate:'melk',size,exceptions:[]}}]);
    const result=ui.prices([{id:'letter',productId,choice:productId==='chocolade-vormletter'?'':size==='groot'?'Groot':'Klein',description:'Letter',quantity,unitPriceEx:'0',manualPrice:false,withLogo,logoUnitPriceEx:'0.46'}]);
    assert.equal(result.ex,Number(quote.order.totalExVat));
    assert.ok(quote.order.priceAgreement.includes(`${new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(result.incl)} incl. btw`));
  }
});

test('all automatic Sint variants and tier boundaries match the folder, including fixed poem options and logos',()=>{
  const ui=entry();
  let comparisons=0;
  for(const product of sint.products.filter(product=>!['chocoladeletter','chocolade-vormletter'].includes(product.id))) {
    const choices=sint.productChoiceCandidates(product);
    // Cover every variant; package letter choice does not change its price.
    const variants=product.id==='speculaasbrok-met-letter'?choices.filter(choice=>/letter M$/.test(choice)):choices;
    for(const choice of variants) for(const quantity of [1,24,25,50,51,100,101,200,201]) for(const withLogo of [false,true]) {
      if(withLogo&&!sint.productSupportsLogo(product,choice)) continue;
      const quote=folderQuote([{productId:product.id,choice,quantity,withLogo}]);
      const result=ui.prices([{id:'compare',productId:product.id,choice,description:product.name,quantity,unitPriceEx:'0',manualPrice:false,withLogo,logoUnitPriceEx:'0.46'}]);
      const context=`${product.id}: ${choice}, ${quantity}, logo=${withLogo}`;
      assert.equal(result.ex,Number(quote.order.totalExVat),context);
      assert.ok(quote.order.priceAgreement.includes(`${new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(result.incl)} incl. btw`),context);
      comparisons++;
    }
  }
  assert.ok(comparisons>200);
});

test('Christmas automatic inclusive prices also match its folder; manual prices stay unchanged',()=>{
  const ui=entry('kerst');
  for(const product of kerst.christmasProducts) for(const quantity of [1,25,51,101,201]) {
    const result=ui.prices([{id:'kerst',productId:`kerst-${product.id}`,choice:product.detail,description:product.name,quantity,unitPriceEx:'0',manualPrice:false,withLogo:false}]);
    assert.equal(result.ex,kerst.roundMoney(quantity*kerst.christmasUnitPrice(product,quantity,false)));
    assert.equal(result.incl,kerst.roundMoney(quantity*kerst.christmasUnitPrice(product,quantity,true)));
  }
  const agreed=ui.prices([{id:'custom',productId:'anders',choice:'',description:'Prijsafspraak',quantity:3,unitPriceEx:'20.00',manualPrice:true,withLogo:false}]);
  assert.equal(agreed.ex,60);assert.equal(agreed.incl,65.4);assert.equal(agreed.lines[0].unitPriceEx,'20.00');
});

test('adding fields collapse after adding a product, and an empty agreed unit price cannot save a free product accidentally',async()=>{
  const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Nieuwe bestelling');ui.button('Verder naar producten →');
  addLetters(ui,10,false);addPackage(ui,3,false);
  assert.equal(nodes(ui.render(),n=>n.props?.className==='builderPanel')[0].props.hidden,true);
  ui.field('Prijs Stafwerk pakket','');
  nodes(ui.render(),n=>n.props?.['aria-label']==='Prijs Stafwerk pakket')[0].props.onBlur();
  ui.button('Bestelling controleren →');await ui.submit();
  assert.equal(ui.calls.length,0);assert.match(label(ui.render()),/Vul een geldige stukprijs in/);
});

function deliveryEntry(season='sint') {
  const ui=entry(season);ui.field('Bedrijfsnaam / klantnaam *','Bezorgvoorbeeld');ui.button('Bezorgen');
  ui.field('Postcode bezorging','6511 AB');ui.button('Verder naar producten →');
  if(season==='sint') addLetters(ui,25,true);
  else { const product=kerst.christmasProducts[0];ui.field('Product',`kerst-${product.id}`);ui.field('Variant',product.detail);ui.field('Aantal producten','25');ui.button('+ Product toevoegen'); }
  return ui;
}

test('postcode delivery is added once, survives the existing API text contract, and never increases article counts',async()=>{
  for (const season of ['sint','kerst']) {
    const ui=deliveryEntry(season);
    assert.match(label(ui.render()),/25 artikelen/);
    const productTotal=nodes(ui.render(),n=>n.props?.className==='cartFoot')[0];
    const exclusive=Number(label(productTotal).match(/€\s*([\d.,]+) excl/)[1].replace(/\./g,'').replace(',','.'));
    ui.button('Bestelling controleren →');await ui.submit();
    const saved=ui.calls[0],parsed=ui.parse(saved.orderText);
    assert.equal(saved.totalExVat.replace(/\s/g,''),new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR'}).format(exclusive+9.13).replace(/\s/g,''));
    assert.equal(parsed.delivery.amountIncl,9.95);
    assert.equal(parsed.productLines.reduce((sum,line)=>sum+line.quantity,0),25);
    assert.equal((saved.orderText.match(/1 × Bezorgkosten/g)||[]).length,1);
    // Simulate the existing WordPress sanitizer: unknown new fields are dropped.
    const wire=JSON.parse(JSON.stringify(saved));assert.equal('deliveryPricing' in wire,false);
    const reopened=entry(season,{...wire,id:'delivery-saved',updatedAt:'2026-10-27'});
    assert.match(label(reopened.render()),/9,95 incl\. btw/);
    assert.equal(nodes(reopened.render(),n=>n.props?.['aria-label']==='Bezorgkosten incl. btw')[0].props.value,'9.95');
    reopened.button('Verder naar producten →');reopened.button('Bestelling controleren →');await reopened.submit();
    assert.equal(reopened.calls[0].totalExVat,saved.totalExVat);
    assert.equal(reopened.calls[0].orderText,saved.orderText);
    if(season==='sint') assert.match(label(reopened.render()),/356,20/,'retain exact inclusive product and delivery prices');
  }
});

test('manual delivery overrides survive postcode changes and reopening; pickup removes the charge; automatic reset uses the new postcode',async()=>{
  const ui=deliveryEntry();
  ui.button('✓Klant & levering');ui.field('Bezorgkosten incl. btw','12,50');ui.field('Postcode bezorging','6601');
  ui.button('Verder naar producten →');ui.button('Bestelling controleren →');await ui.submit();
  const saved=ui.calls[0];assert.equal(ui.parse(saved.orderText).delivery.amountIncl,12.5);
  const re=entry('sint',{...saved,id:'manual-delivery',updatedAt:'now'});
  re.field('Bezorgkosten incl. btw','0');re.button('Verder naar producten →');re.button('Bestelling controleren →');await re.submit();
  assert.equal(re.parse(re.calls[0].orderText).delivery.amountIncl,0);
  assert.equal(re.calls[0].totalExVat.replace(/\s/g,''),'€317,50');
  const pickup=entry('sint',{...saved,id:'manual-delivery',updatedAt:'now'});
  pickup.button('Afhalen');pickup.button('Verder naar producten →');pickup.button('Bestelling controleren →');await pickup.submit();
  assert.equal(pickup.parse(pickup.calls[0].orderText).delivery,null);
  assert.equal(pickup.calls[0].totalExVat.replace(/\s/g,''),'€317,50');
  const reset=entry('sint',{...saved,id:'manual-delivery',updatedAt:'now'});
  reset.button('Postcodetarief gebruiken');reset.button('Verder naar producten →');reset.button('Bestelling controleren →');await reset.submit();
  assert.equal(reset.parse(reset.calls[0].orderText).delivery.amountIncl,14.95);
});

test('missing postcode and invalid overrides cannot silently save a free delivery',async()=>{
  const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Onvolledig');ui.button('Bezorgen');ui.button('Verder naar producten →');
  assert.match(ui.step(),/Klant & levering/);assert.match(label(ui.render()),/geldige bezorgpostcode/);
  ui.field('Bezorgkosten incl. btw','-1');ui.button('3Controleren');await ui.submit();assert.equal(ui.calls.length,0);
  ui.field('Bezorgkosten incl. btw','0');ui.button('Verder naar producten →');addLetters(ui,1,false);ui.button('Bestelling controleren →');await ui.submit();assert.equal(ui.calls.length,1);
});

test('a saved pickup can be invoiced from the selected shop and keeps a more specific pickup address',async()=>{
  const base={...entry().blank(),id:'pickup',customerName:'Voorbeeld',deliveryMethod:'Afhalen bij Strik Centrum · Ziekerstraat 124',orderText:'PRODUCTEN EN PRIJS\n2 × Kerststol · € 10,00 p.s. ex btw · € 20,00',totalExVat:'20.00',updatedAt:'now'};
  for(const [address,expected] of [['','Ziekerstraat 124'],['Ziekerstraat 124, Nijmegen','Ziekerstraat 124, Nijmegen']]){
    const ui=entry('kerst',{...base,deliveryAddress:address});
    ui.button('Verder naar producten →');ui.button('Bestelling controleren →');await ui.submit();
    assert.equal(ui.calls[0].deliveryAddress,expected);
  }
});

test('existing unpriced deliveries remain unchanged until staff explicitly choose a delivery rate',async()=>{
  const original={...entry().blank(),id:'old-delivery',customerName:'Bestaand',deliveryMethod:'Bezorgen',deliveryAddress:'Voorbeeld 1\n6511 AB Nijmegen',orderText:'PRODUCTEN EN PRIJS\n2 × Afgesproken product · € 10,00 p.s. ex btw · € 20,00',totalExVat:'20.00',updatedAt:'now'};
  delete original.deliveryPricing;
  const ui=entry('sint',original);assert.match(label(ui.render()),/oorspronkelijke prijs blijft behouden/);
  ui.button('Verder naar producten →');ui.button('Bestelling controleren →');await ui.submit();
  assert.equal(ui.calls[0].totalExVat.replace(/\s/g,''),'€20,00');assert.equal(ui.calls[0].orderText.replace(/\u00a0/g,' '),original.orderText);
  const enabled=entry('sint',original);enabled.button('Postcodetarief gebruiken');enabled.button('Verder naar producten →');enabled.button('Bestelling controleren →');await enabled.submit();
  assert.equal(enabled.calls[0].totalExVat.replace(/\s/g,''),'€29,13');
});

test('an agreed total includes its current delivery charge and adjusts only the delivery/logo delta',async()=>{
  const ui=deliveryEntry();ui.field('Afgesproken totaal excl. btw','400');
  ui.button('✓Klant & levering');ui.field('Bezorgkosten incl. btw','12,50');ui.button('Verder naar producten →');ui.button('Bestelling controleren →');await ui.submit();
  const saved=ui.calls[0];assert.equal(saved.totalExVat.replace(/\s/g,''),'€402,34');
  const re=entry('sint',{...saved,id:'agreed',updatedAt:'now'});re.button('Verder naar producten →');re.button('Bestelling controleren →');await re.submit();assert.equal(re.calls[0].totalExVat,saved.totalExVat);
  const pickup=entry('sint',{...saved,id:'agreed',updatedAt:'now'});pickup.button('Afhalen');pickup.button('Verder naar producten →');pickup.button('Bestelling controleren →');await pickup.submit();assert.equal(pickup.calls[0].totalExVat.replace(/\s/g,''),'€390,87');
});

test('delivery-only inquiries retain their charge but cannot be finalized as a product order',async()=>{
  const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Nog te bespreken');ui.button('Bezorgen');ui.field('Postcode bezorging','6511');ui.button('Verder naar producten →');ui.button('Bestelling controleren →');await ui.submit();
  const saved=ui.calls[0];assert.equal(ui.parse(saved.orderText).delivery.amountIncl,9.95);
  const re=entry('sint',{...saved,id:'delivery-only',updatedAt:'now'});re.button('Verder naar producten →');re.button('Bestelling controleren →');await re.submit();assert.equal(re.calls[0].totalExVat,saved.totalExVat);assert.equal(re.calls[0].orderText,saved.orderText);
  re.field('Fase','akkoord');re.field('Vaste leverdatum','2026-11-30');await re.submit();assert.equal(re.calls.length,1);assert.match(label(re.render()),/Voeg gekozen producten eerst toe/);
});
test('editing the grouped 12Q order saves Ponos at 20 without S pricing and preserves all other companies',async()=>{
 const groups=load('app/sinterklaas/b2b/groupedLetterOrders.ts');
 const fixture=load('app/sinterklaas/b2b/stichting12q.ts',{'./groupedLetterOrders':groups}).stichting12qImport();
 const ui=entry('sint',{...entry().blank(),...fixture});ui.button('Verder naar producten →');
 const editor=nodes(ui.render(),n=>typeof n.props?.onChange==='function'&&n.props?.group?.rows)[0];assert(editor);
 const group=JSON.parse(JSON.stringify(editor.props.group));group.rows.find(row=>row.company==='Ponos').melk=20;editor.props.onChange(group);
 ui.button('Bestelling controleren →');await ui.submit();assert.equal(ui.calls.length,1);
 const saved=ui.calls[0];assert.equal(saved.letterLines.reduce((sum,line)=>sum+line.quantity,0),590);assert(saved.letterLines.every(line=>line.letter==='Q'));assert.equal(saved.totalExVat,'');assert.equal('letterGroup' in saved,false);assert.match(saved.importantNotes,/4\.620,40/);
 assert.equal(groups.parseLetterGroup(saved.letterOrderText).rows.find(row=>row.company==='Ponos').melk,20);
 const reopened=entry('sint',{...fixture,...saved});reopened.button('Verder naar producten →');
 const next=nodes(reopened.render(),n=>typeof n.props?.onChange==='function'&&n.props?.group?.rows)[0];assert.equal(next.props.group.rows.length,10);assert.equal(next.props.group.rows.find(row=>row.company==='Ponos').melk,20);
});


test('decoration stays on its letter line through entry, editing, review and reopening, and never merges with standard letters', async () => {
 const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Decoratiebedrijf');ui.field('Vaste leverdatum','2026-11-30');ui.button('Verder naar producten →');
 function add(decoration,quantity){
  ui.field('Letter','S');ui.field('Chocolade','melk');ui.field('Soort','spuit');ui.field('Formaat','groot');ui.field('Aantal letters',String(quantity));
  ui.field('Decoratie op deze letters',decoration);ui.button('+ Letter toevoegen');
 }
 add('Blauwe balletjes',3);add('',4);add('Blauwe balletjes',2);
 const rows=nodes(ui.render(),n=>n.props?.['data-order-item']==='letter');assert.equal(new Set(rows.map(row=>row.props['data-item-id'])).size,2);
 ui.field('Decoratie letterregel 1: S','Blauwe balletjes, geen rood');
 ui.button('Bestelling controleren →');assert.match(label(ui.render()),/Blauwe balletjes, geen rood/);await ui.submit();
 const saved=ui.calls[0];assert.equal(saved.letterLines.length,2);assert.equal(saved.letterLines[0].quantity,5);assert.equal(saved.letterLines[1].quantity,4);
 assert.equal(saved.letterLines[0].decoration,'Blauwe balletjes, geen rood');
 const reopened=entry('sint',{...saved,id:'decorated-order'});assert.match(label(reopened.render()),/Decoratie/);
 reopened.button('Verder naar producten →');reopened.button('Bestelling controleren →');await reopened.submit();
 assert.equal(reopened.calls[0].letterLines[0].decoration,'Blauwe balletjes, geen rood');
});


test('custom Sint package components are selectable with the folder tier and fixed packaging, and survive reopening', async () => {
  const ui = entry();
  ui.field('Bedrijfsnaam / klantnaam *', 'Pakketbedrijf');
  ui.field('Vaste leverdatum', '2026-12-02');
  ui.field('Fase', 'offerte');
  ui.button('Verder naar producten →');
  const catalogOptions = nodes(ui.render(), node => node.type === 'option').map(node => node.props.value);
  assert(catalogOptions.includes('sint-pepernotencake'));
  assert(catalogOptions.includes('sint-verpakking'));
  for (const [id, choice] of [
    ['sint-pepernotencake', null],
    ['speculaasplak-gedicht', 'Zonder amandel'],
    ['staaf', 'Gevulde amandelstaaf'],
    ['sint-verpakking', null],
  ]) {
    ui.field('Product', id);
    if (choice) ui.field('Variant', choice);
    ui.field('Aantal producten', '37');
    ui.button('+ Product toevoegen');
  }
  ui.button('Bestelling controleren →');
  await ui.submit();
  assert.equal(ui.calls.length, 1);
  const saved = ui.calls[0];
  assert.equal(saved.status, 'offerte');
  assert.equal(saved.totalExVat, '€ 775,89');
  assert.match(saved.orderText, /37 × Sint Pepernoten Cake · €\s*8,72 p\.s\. ex btw/);
  assert.match(saved.orderText, /37 × Sint-tasje of diamantzak · €\s*0,92 p\.s\. ex btw/);
  const reopened = entry('sint', { ...saved, id: 'package-order' });
  const lines = reopened.parse(saved.orderText).productLines;
  assert.deepEqual(Array.from(lines, line => line.productId), ['sint-pepernotencake', 'speculaasplak-gedicht', 'staaf', 'sint-verpakking']);
  assert.deepEqual(Array.from(lines, line => line.quantity), [37, 37, 37, 37]);
  assert.deepEqual(Array.from(lines, line => line.unitPriceEx), ['8.72', '4.36', '6.97', '0.92']);
  reopened.button('Verder naar producten →');
  reopened.button('Bestelling controleren →');
  await reopened.submit();
  assert.equal(reopened.calls[0].orderText, saved.orderText);
  assert.equal(reopened.calls[0].totalExVat, saved.totalExVat);
  const packaging = sint.b2bExtraProducts.find(product => product.id === 'sint-verpakking');
  for (const quantity of [1, 37, 201]) assert.equal(sint.productUnitPrice(packaging, sint.tierFor(packaging, quantity), true), 1);
});

test('custom Sint packages retain their agreed price and included production letters after save and reopen', async () => {
  const ui = entry();
  ui.field('Bedrijfsnaam / klantnaam *', 'Pakketvoorbeeld');
  ui.field('Vaste leverdatum', '2026-11-26');
  ui.field('Fase', 'akkoord');
  ui.button('Verder naar producten →');
  for (const [variant, quantity] of [['Standaardpakket', 21], ['Aangepast pakket', 1]]) {
    ui.field('Product', 'sint-pakket-op-maat');
    ui.field('Variant', variant); ui.field('Aantal producten', String(quantity));
    ui.button('+ Product toevoegen');
    assert.match(label(ui.render()), /Vul een geldige prijs in/);
    ui.field('Afgesproken pakketprijs excl. btw', '29.15');
    ui.button('+ Product toevoegen');
  }
  ui.field('Product', 'letters');
  ui.check('Letters inbegrepen in pakketprijs', true);
  ui.field('Letter', 'S'); ui.field('Chocolade', 'melk'); ui.field('Soort', 'spuit');
  ui.field('Formaat', 'klein'); ui.field('Aantal letters', '21'); ui.button('+ Letter toevoegen');
  assert.equal(nodes(ui.render(), n => n.props?.['data-order-item'] === 'letter').length, 0);
  assert.match(label(ui.render()), /22 artikelen/);
  ui.button('Bestelling controleren →'); await ui.submit();
  assert.equal(ui.calls.length, 1);
  const saved = ui.calls[0];
  assert.equal(saved.status, 'akkoord'); assert.equal(saved.department, 'beide');
  assert.equal(saved.totalExVat.replace(/\s/g, ''), '€641,30');
  assert.match(saved.orderText, /21 × Sint pakket op maat · Standaardpakket/);
  assert.match(saved.orderText, /1 × Sint pakket op maat · Aangepast pakket/);
  assert.doesNotMatch(saved.orderText, /Chocolade spuitletters/);
  assert.equal(saved.letterLines.length, 1); assert.match(saved.letterLines[0].id, /^package:/);
  assert.equal(combinations.b2bProductionLetters({ ...saved, id: 'pakket' }).lines[0].quantity, 21);
  const reopened = entry('sint', { ...saved, id: 'pakket' });
  assert.equal(reopened.parse(saved.orderText).productLines.length, 2);
  reopened.button('Verder naar producten →'); reopened.button('Bestelling controleren →'); await reopened.submit();
  assert.equal(reopened.calls[0].orderText, saved.orderText);
  assert.equal(reopened.calls[0].totalExVat, saved.totalExVat);
  assert.equal(reopened.calls[0].letterLines[0].quantity, 21);
  // A genuinely loose letter remains separately priced, even in the same order.
  const mixed = entry('sint', { ...saved, id: 'mixed' }); mixed.button('Verder naar producten →');
  mixed.field('Product', 'letters'); mixed.check('Letters inbegrepen in pakketprijs', false);
  mixed.field('Letter', 'S'); mixed.field('Chocolade', 'melk'); mixed.field('Soort', 'spuit');
  mixed.field('Formaat', 'klein'); mixed.field('Aantal letters', '2'); mixed.button('+ Letter toevoegen');
  mixed.button('Bestelling controleren →'); await mixed.submit();
  assert.equal(mixed.calls[0].totalExVat.replace(/\s/g, ''), '€657,72');
  assert.equal(mixed.calls[0].letterLines.length, 2);
  assert.match(mixed.calls[0].orderText, /2 × Chocolade spuitletters/);
  // Removing the package must not turn the remaining included letters into a sale.
  const removed = entry('sint', { ...saved, id: 'removed' }); removed.button('Verder naar producten →');
  removed.button('×'); removed.button('×');
  removed.button('Bestelling controleren →'); await removed.submit();
  assert.equal(removed.calls.length, 0); assert.match(label(removed.render()), /Er staan nog letters in een pakket/);
  assert.equal(nodes(removed.render(), n => n.props?.['data-order-item'] === 'package-letter').length, 2, 'included letters remain available for repair in both form views');
  removed.button('Pakketletterregel 1 verwijderen');
  assert.equal(nodes(removed.render(), n => n.props?.['data-order-item'] === 'package-letter').length, 0);
});

function addChristmasProduct(ui, id, quantity = 10, withLogo = true) {
  const product = kerst.christmasProducts.find(p => p.id === id);
  ui.field('Product', `kerst-${id}`); ui.field('Variant', product.detail);
  ui.field('Aantal producten', String(quantity)); ui.check('Eigen logo op dit product', withLogo);
  return product;
}

test('every Christmas product offers a logo: both stollen default to 1.00 ex VAT and other products to 0.50', () => {
  const ui = entry('kerst'); ui.field('Bedrijfsnaam / klantnaam *', 'Logoprijzen'); ui.button('Verder naar producten →');
  for (const product of kerst.christmasProducts) {
    addChristmasProduct(ui, product.id);
    const input = nodes(ui.render(), n => n.props?.['aria-label'] === 'Logokosten nieuw product')[0];
    assert.equal(Number(input.props.value), product.id.startsWith('stol-') ? 1 : 0.5, product.id);
  }
});

test('a custom stol logo price survives the API contract, save and reopen and adjusts its automatic total once', async () => {
  const ui = entry('kerst'); ui.field('Bedrijfsnaam / klantnaam *', 'Stol met logo'); ui.button('Verder naar producten →');
  const product = addChristmasProduct(ui, 'stol-groot');
  ui.field('Logokosten nieuw product', '1,25'); ui.button('+ Product toevoegen');
  ui.button('Bestelling controleren →'); await ui.submit();
  const saved = ui.calls[0], line = ui.parse(saved.orderText).productLines[0];
  assert.equal(line.logoUnitPriceEx, '1.25'); assert.equal(line.withLogo, true);
  assert.equal(Number(line.unitPriceEx), kerst.christmasUnitPrice(product, 10, false) + 1.25);
  assert.match(saved.orderText, /logo €\s*1,25 p\.s\. ex btw inbegrepen/);
  const api = load('app/sinterklaas/sinterklaasApi.ts', {'./b2bLetterLines': letters});
  const wire = api.normalizeB2BOrder({...saved, id: 'logo-stol'});
  const reopened = entry('kerst', wire); reopened.button('Verder naar producten →');
  assert.equal(nodes(reopened.render(), n => n.props?.['aria-label'] === 'Logokosten Kerststol · 800 gram · met amandelspijs')[0].props.value, '1.25');
  reopened.button('Bestelling controleren →'); await reopened.submit();
  assert.equal(reopened.calls[0].orderText, saved.orderText); assert.equal(reopened.calls[0].totalExVat, saved.totalExVat);
});

test('changing a logo rate preserves a manual base price through invalid typing, correction, removal and adding it again', async () => {
  const ui = entry(); ui.field('Bedrijfsnaam / klantnaam *', 'Eigen prijs'); ui.button('Verder naar producten →');
  ui.field('Product', 'stafwerk'); ui.field('Variant', sint.productChoiceCandidates(sint.products.find(p=>p.id==='stafwerk'))[0]); ui.field('Aantal producten','3'); ui.check('Eigen logo op dit product',true); ui.button('+ Product toevoegen'); ui.field('Prijs Stafwerk pakket', '20');
  for (const invalid of ['', '-99', 'abc', '1.234', '10001', 'Infinity']) {
    ui.field('Logokosten Stafwerk pakket', invalid); ui.button('Bestelling controleren →'); await ui.submit();
    assert.equal(ui.calls.length, 0); assert.match(ui.step(), /Producten/);
    assert.match(label(ui.render()), /geldige logokosten/);
  }
  ui.field('Logokosten Stafwerk pakket', '1,25');
  ui.check('Logo op Stafwerk pakket', false); ui.check('Logo op Stafwerk pakket', true);
  ui.button('Bestelling controleren →'); await ui.submit();
  const line = ui.parse(ui.calls[0].orderText).productLines[0];
  assert.equal(line.unitPriceEx, '21.25'); assert.equal(line.logoUnitPriceEx, '1.25');
  assert.equal(ui.calls[0].totalExVat.replace(/\s/g, ''), '€63,75');
});

test('a logo can be free without losing the logo request and custom products retain their selected rate', async () => {
  const ui = entry(); ui.field('Bedrijfsnaam / klantnaam *', 'Maatwerk'); ui.button('Verder naar producten →');
  ui.field('Product', 'anders'); ui.field('Omschrijving', 'Eigen traktatie');
  ui.field('Aantal producten', '4'); ui.field('Prijs p.s. excl. btw', '10');
  ui.check('Eigen logo op dit product', true); ui.field('Logokosten nieuw product', '0'); ui.button('+ Product toevoegen');
  ui.button('Bestelling controleren →'); await ui.submit();
  const saved = ui.calls[0], line = ui.parse(saved.orderText).productLines[0];
  assert.equal(line.description, 'Eigen traktatie'); assert.equal(line.withLogo, true);
  assert.equal(line.logoUnitPriceEx, '0.00'); assert.equal(line.unitPriceEx, '10.00');
  assert.equal(saved.logo, 'Eigen logo volgens orderregels');
  const reopened = entry('sint', {...saved, id:'custom-logo'}); reopened.button('Verder naar producten →');
  reopened.field('Logokosten Eigen traktatie', '0,75'); reopened.button('Bestelling controleren →'); await reopened.submit();
  assert.equal(reopened.calls[0].totalExVat.replace(/\s/g,''), '€43,00');
});

test('a custom logo rate changes only the logo difference in an agreed order total, including after reopening', async () => {
  const ui = entry('kerst'); ui.field('Bedrijfsnaam / klantnaam *', 'Prijsafspraak'); ui.button('Verder naar producten →');
  addChristmasProduct(ui, 'stol-klein'); ui.button('+ Product toevoegen');
  ui.field('Afgesproken totaal excl. btw', '100'); ui.field('Logokosten Kleine kerststol · 375 gram · met amandelspijs', '1,50');
  ui.button('Bestelling controleren →'); await ui.submit();
  assert.equal(ui.calls[0].totalExVat.replace(/\s/g,''), '€105,00');
  const reopened = entry('kerst', {...ui.calls[0], id: 'agreed-logo'}); reopened.button('Verder naar producten →');
  reopened.field('Logokosten Kleine kerststol · 375 gram · met amandelspijs', '2'); reopened.button('Bestelling controleren →'); await reopened.submit();
  assert.equal(reopened.calls[0].totalExVat.replace(/\s/g,''), '€110,00');
});

test('different logo rates on the same product remain separate and combination letters still reach production', async () => {
  const ui = entry(); ui.field('Bedrijfsnaam / klantnaam *', 'Verschillende logos'); ui.button('Verder naar producten →');
  for (const rate of ['0.75','1.25']) {
    ui.field('Product','speculaasbrok-met-letter'); ui.field('Variant','Speculaasbrok zonder amandel · kleine spuitletter');
    ui.field('Aantal producten','3'); ui.field('Chocolade in pakket','wit'); ui.field('Letter bij speculaasbrok','M');
    ui.check('Eigen logo op dit product',true); ui.field('Logokosten nieuw product',rate); ui.button('+ Product toevoegen');
  }
  ui.button('Bestelling controleren →'); await ui.submit();
  const saved = ui.calls[0], prices = ui.parse(saved.orderText).productLines;
  assert.equal(prices.length, 2); assert.deepEqual(Array.from(prices, p=>p.logoUnitPriceEx), ['0.75','1.25']);
  const production = combinations.b2bProductionLetters({...saved, id:'combination-logo'});
  assert.equal(production.lines.reduce((sum,line)=>sum+line.quantity,0),6);
  assert(production.lines.every(line=>line.letter==='M' && line.chocolate==='wit' && line.withLogo));
});


test('an unnamed custom product cannot be added by only enabling a logo', () => {
  const ui=entry(); ui.field('Bedrijfsnaam / klantnaam *','Omschrijving nodig'); ui.button('Verder naar producten →');
  ui.field('Product','anders'); ui.field('Prijs p.s. excl. btw','10'); ui.check('Eigen logo op dit product',true);
  ui.button('+ Product toevoegen'); assert.match(label(ui.render()),/Vul eerst een omschrijving in/);
});

test('a new Stafwerk order uses the existing package storage contract and still plans its chocolate staffs',async()=>{
 const ui=entry();ui.field('Bedrijfsnaam / klantnaam *','Stafwerk definitief');ui.field('Vaste leverdatum','2026-11-30');ui.button('Verder naar producten →');ui.field('Product','stafwerk');ui.field('Aantal producten','10');ui.button('+ Product toevoegen');ui.button('Bestelling controleren →');await ui.submit();
 assert.equal(ui.calls.length,1);const saved=ui.calls[0];
 assert.equal(saved.department,'bakkerij');assert.equal(saved.letterLines.length,0);
 assert.equal(combinations.b2bProductionLetters(saved).requiredQuantity,10);assert.equal(combinations.b2bProductionLetters(saved).lines[0].style,'staf');
});
