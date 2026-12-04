const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const FixedDate = class extends Date { constructor(...args) { super(...(args.length ? args : ['2026-11-25T09:00:00Z'])); } };

function load(file, imports = {}, globals = {}) {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  vm.runInNewContext(source, { exports, Error, TypeError, FormData, File, AbortController, setTimeout, clearTimeout, Uint8Array, Date: FixedDate, ...globals, require(name) {
    if (name in imports) return imports[name];
    if (name === '@/app/lib/businessFolderPayment' || name === './businessFolderPayment') return load('app/lib/businessFolderPayment.ts');
    if ((name === '@/app/lib/businessProductLabels' || name === '../lib/businessProductLabels')) return load('app/lib/businessProductLabels.ts');
    if (name === '@/app/lib/businessFolderLogo') return load('app/lib/businessFolderLogo.ts');
    if (name === '@/app/lib/useBusinessFolderDelivery') return {useBusinessFolderDelivery: () => '2026-11-30'};
    if (name === '@/app/lib/businessFolderDelivery') return load('app/lib/businessFolderDelivery.ts');
    if (name === '../lib/businessPickupLocations') return load('app/lib/businessPickupLocations.ts', {'../lettershop/shops':load('app/lettershop/shops.ts')});
    if (name === './b2bMetaTracking') return load('app/lib/b2bMetaTracking.ts', {}, globals);
    if (name === '@/app/lib/businessFolderSubmission') return load('app/lib/businessFolderSubmission.ts', {}, globals);
    if (name === 'react/jsx-runtime') return require(name);
    return { default: name };
  } });
  return exports;
}
function find(node, predicate) {
  if (!node || typeof node !== 'object') return undefined;
  if (Array.isArray(node)) return node.map(child => find(child, predicate)).find(Boolean);
  return predicate(node) ? node : find(node.props?.children, predicate);
}
function component(file, imports, globals) {
  const states = [];
  let cursor = 0;
  let refCursor = 0;
  const refs = [];
  const hooks = { ...React, useEffect() {}, useMemo(callback) { return callback(); }, useRef(initial) { const index = refCursor++; return refs[index] ||= { current: initial }; },
    useState(initial) { const index = cursor++; if (!(index in states)) states[index] = typeof initial === 'function' ? initial() : initial; return [states[index], value => { states[index] = typeof value === 'function' ? value(states[index]) : value; }]; },
  };
  const loaded = load(file, { "./sintProducts": sintCatalog, ...imports, react: hooks }, { crypto: require("node:crypto").webcrypto, ...globals });
  return { render(props = {}) { cursor = 0; refCursor = 0; return loaded.default(props); } };
}
const pricing = load('app/lib/business-folder-pricing.ts');
const wrapping = load('app/lib/letter-pricing.ts');
const sintCatalog = load('app/sint-voor-bedrijven/sintProducts.ts', { '@/app/lib/business-folder-pricing': pricing });
const catalog = load('app/kerst-voor-bedrijven/christmasProducts.ts', { '@/app/lib/business-folder-pricing': pricing });

test('letter gift wrapping is EUR 0.25 including VAT and is not reduced by product staffels', () => {
  assert.equal(wrapping.LETTER_GIFT_WRAP_PRICE_CENTS, 25);
  assert.equal(wrapping.letterGiftWrapPrice(true), 0.25);
  assert.equal(wrapping.letterGiftWrapPrice(false), 0.23);
  const sint = component('app/sint-voor-bedrijven/SintB2BConcept.tsx', {
    '@/app/lib/business-folder-pricing': pricing, '@/app/lib/letter-pricing': wrapping,
    './B2BChocolateLetters': { default: 'Letters', describeB2BLetter: line => `spuitletter ${line.letter} ${line.size}` },
  });
  let card = find(sint.render(), node => node.type === 'Letters' && node.props.style === 'spuit');
  card.props.onChange([{ id: 'test', style: 'spuit', chocolate: 'melk', letter: 'S', size: 'groot', quantity: 25, specialRequests: [] }]);
  card = find(sint.render(), node => node.type === 'Letters' && node.props.style === 'spuit');
  const withoutWrap = card.props.total;
  card.props.onGiftWrapChange(true);
  card = find(sint.render(), node => node.type === 'Letters' && node.props.style === 'spuit');
  assert.equal(card.props.total, 338.75);
  assert.equal(card.props.total - withoutWrap, 6.25, '25 letters add exactly 25 x EUR 0.25');
  find(sint.render(), node => node.type === 'button' && node.props.children === 'Bekijk offerteaanvraag').props.onClick();
  const offer = find(sint.render(), node => node.type === 'pre').props.children;
  assert.match(offer, /In cadeaupapier:.*0,23.*0,25/);
  assert.match(offer, /338,75.*incl\. btw/);
});

function christmasQuote(response = { ok: true, json: async () => ({ ok: true, reference: "KERST26-F12345671234" }) }, seasonYear = 2026) {
  const calls = [];
  const base = component('app/kerst-voor-bedrijven/KerstB2BConcept.tsx', {
    './christmasProducts': catalog, '@/app/lib/business-folder-pricing': pricing,
  }, { fetch: async (url, options) => { calls.push({ url, body: JSON.parse(typeof options.body === 'string' ? options.body : options.body.get('quote')), file: typeof options.body === 'string' ? undefined : options.body.get('logo'), headers: options.headers }); return response; } });
  const ui = { render: () => base.render({seasonYear}) };
  function counter(label, value) { find(ui.render(), node => node.props?.label === label && node.props?.onChange).props.onChange(value); }
  function field(label, value) {
    const input = find(find(ui.render(), node => node.type === 'label' && Array.isArray(node.props.children) && node.props.children[0] === label), node => node.type === 'input' || node.type === 'textarea' || node.type === 'select');
    assert.ok(input, label);
    input.props.onChange({ target: { value } });
  }
  counter('Aantal Bonbondoosje Fijne Feestdagen los', 25);
  counter('Aantal Kleine kerststol per pakket', 1);
  counter('Aantal Kerstchocolade per pakket', 3);
  counter('Aantal gelijke pakketten', 25);
  find(ui.render(), node => node.type === 'button' && Array.isArray(node.props.children) && node.props.children[0] === 'Bekijk aanvraag ').props.onClick();
  field('Bedrijf', 'Voorbeeld BV');
  field('Contactpersoon', 'Testpersoon');
  field('E-mailadres', 'test@example.invalid');
  field('Telefoon · optioneel', '0612345678');
  field('Gewenste datum · of in overleg', '2026-12-18');
  field('Afhalen of bezorgen', 'delivery');
  field('Afleveradres', 'Voorbeeldstraat 1');
  field('Wensen · verpakking, logo of kaartje', 'Een kaartje per pakket');
  return { ...ui, calls, field, submit: () => find(ui.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} }) };
}

test('Christmas quote submits the complete mixed selection directly and confirms receipt', async () => {
  const quote = christmasQuote();
  const preview = find(quote.render(), node => node.type === 'pre').props.children;
  assert.match(preview, /25 × Bonbondoosje/);
  assert.match(preview, /25 gelijke pakketten/);
  assert.match(preview, /3 × Kerstchocolade/);
  assert.match(preview, /18 december 2026/);
  assert.match(preview, /0612345678/);
  assert.match(preview, /Bezorgen op aanvraag: Voorbeeldstraat 1/);
  assert.match(preview, /Een kaartje per pakket/);
  await quote.submit();
  assert.equal(quote.calls.length, 1);
  assert.equal(quote.calls[0].url, '/api/business-folder-quote');
  assert.equal(quote.calls[0].body.season, 'kerst');
  assert.equal(quote.calls[0].body.selection.singles.bonbons, 25);
  assert.equal(quote.calls[0].body.selection.contents.kerstchocolade, 3);
  assert.equal(quote.calls[0].body.selection.packageCount, 25);
  assert.equal(quote.calls[0].body.delivery.address, 'Voorbeeldstraat 1');
  assert.equal(quote.calls[0].body.phone, '0612345678');
  assert.equal(quote.calls[0].body.wishes, 'Een kaartje per pakket');
  assert.equal(quote.calls[0].body.consent, false);
  const status = find(quote.render(), node => node.props?.role === 'status');
  assert.match(status.props.children.join(''), /Aanvraag ontvangen!.*KERST26-F12345671234/);
  await quote.submit();
  assert.equal(quote.calls.length, 1, 'a successfully submitted request cannot be sent again');
  quote.field('Telefoon · optioneel', '0699999999');
  assert.equal(find(quote.render(), node => node.props?.role === 'status'), undefined, 'all quote details participate in the submission signature');
});

test('a failed quote remains editable and retry uses the same idempotency key', async () => {
  const quote = christmasQuote({ ok: false, json: async () => ({ saved: true, message: 'Aanvraag opgeslagen; mail nog niet verstuurd.' }) });
  await quote.submit();
  assert.ok(find(quote.render(), node => node.props?.role === 'alert'));
  assert.equal(find(quote.render(), node => node.props?.role === 'status'), undefined);
  await quote.submit();
  assert.equal(quote.calls[0].body.requestId, quote.calls[1].body.requestId);
  quote.field('Wensen · verpakking, logo of kaartje', 'Gewijzigde wens');
  await quote.submit();
  assert.notEqual(quote.calls[0].body.requestId, quote.calls[2].body.requestId);
});

test('newsletter signup remains independent and legacy contact-only quotes ask to refresh', async () => {
  const saved = [], requests = [];
  let failStorage = false;
  const api = load('app/api/business-folder-signup/route.ts', {
    'next/server': { NextResponse: Response },
    '@/app/api/sinterklaas-mailing/seed2024': { b2bCustomers2024: [] },
    '@/app/lib/businessFolderContacts': { saveFolderContact: async (...args) => { if (failStorage) throw new Error('storage test failure'); saved.push(args); } },
  }, { URL, process: { env: {} }, crypto: require('node:crypto').webcrypto, console: { error() {} },
    fetch: async (url, options) => { requests.push(options); return Response.json(options.method === 'POST' ? { ok: true } : { customers: [] }); },
  });
  const input = { company: 'Voorbeeld BV', contactName: 'Testpersoon', email: 'TEST@example.invalid', season: 'kerst', consent: true };
  const request = () => new Request('https://app.example.test/api/business-folder-signup', { method: 'POST', headers: { origin: 'https://app.example.test', 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
  const result = await api.POST(request());
  assert.equal(result.status, 200);
  assert.equal((await result.json()).ok, true);
  assert.equal(saved[0][1], 'test@example.invalid');
  assert.equal(saved[0][2], true);
  const campaign = JSON.parse(requests.find(options => options.method === 'POST').body);
  assert.match(campaign.customers[0].notes, /Website-aanmelding Sint/);
  assert.equal(campaign.customers[0].recipients[0].doNotEmail, false);
  input.kind = 'quote';
  assert.equal((await api.POST(request())).status, 410);
  delete input.kind;
  failStorage = true;
  assert.equal((await api.POST(request())).status, 502);
});

test('the corrected bonbon video has portrait display dimensions and only one silent video track', () => {
  const bytes = fs.readFileSync('public/Kerst/bonbons-zo-maken-we-ze.mp4');
  function boxes(start, end) {
    const result = [];
    for (let at = start; at + 8 <= end;) {
      const size = bytes.readUInt32BE(at);
      assert.ok(size >= 8 && at + size <= end);
      result.push({ type: bytes.toString('ascii', at + 4, at + 8), start: at + 8, end: at + size });
      at += size;
    }
    return result;
  }
  const moov = boxes(0, bytes.length).find(box => box.type === 'moov');
  const tracks = boxes(moov.start, moov.end).filter(box => box.type === 'trak');
  assert.equal(tracks.length, 1);
  const header = boxes(tracks[0].start, tracks[0].end).find(box => box.type === 'tkhd');
  assert.equal(bytes.readUInt32BE(header.end - 8) / 65536, 540);
  assert.equal(bytes.readUInt32BE(header.end - 4) / 65536, 960);
});

function sintQuote(response = { ok: true, json: async () => ({ ok: true, reference: "SINT26-F12345671234" }) }, seasonYear = 2026) {
  const calls = [];
  const base = component('app/sint-voor-bedrijven/SintB2BConcept.tsx', {
    '@/app/lib/business-folder-pricing': pricing, '@/app/lib/letter-pricing': wrapping,
    './B2BChocolateLetters': { default: 'Letters', describeB2BLetter: line => `spuitletter ${line.letter} ${line.size}` },
  }, { fetch: async (url, options) => { calls.push({ url, body: JSON.parse(typeof options.body === 'string' ? options.body : options.body.get('quote')), file: typeof options.body === 'string' ? undefined : options.body.get('logo'), headers: options.headers }); return response; } });
  const ui = { render: () => base.render({seasonYear}) };
  find(ui.render(), node => node.type === 'Letters' && node.props.style === 'spuit').props.onChange([{ id: 'test', style: 'spuit', chocolate: 'melk', letter: 'S', size: 'groot', quantity: 25, specialRequests: [] }]);
  find(ui.render(), node => node.type === 'button' && node.props.children === 'Bekijk offerteaanvraag').props.onClick();
  return { ...ui, calls,
    field(label, value) { find(ui.render(), node => node.props?.['aria-label'] === label).props.onChange({ target: { value } }); },
    submit: () => find(ui.render(), node => node.type === 'form').props.onSubmit({ preventDefault() {} }),
  };
}

test('both checkout forms require a logo choice, retain the file on retry and allow explicit later email', async () => {
  for (const season of ['sint', 'kerst']) {
    const response = { ok: false, json: async () => ({ saved: true, message: 'Logo nog niet opgeslagen; probeer opnieuw.' }) };
    const quote = season === 'sint' ? sintQuote(response) : christmasQuote(response);
    if (season === 'sint') {
      quote.field('Bedrijfsnaam', 'Voorbeeld BV'); quote.field('E-mailadres', 'test@example.invalid');
      quote.field('Gewenste leverdag', '2026-11-30'); quote.field('Gewenste afhaalvestiging', 'lent');
      find(quote.render(), node => node.type === 'Letters' && node.props.style === 'spuit').props.onLogoChange(true);
    } else {
      const label = find(quote.render(), node => node.type === 'label' && find(node.props.children, child => child.type === 'span' && String(child.props.children).startsWith('Ik wil een eigen logo')));
      find(label, node => node.type === 'input').props.onChange({ target: { checked: true } });
    }
    const logo = () => find(quote.render(), node => node.type === '@/app/BusinessFolderLogo');
    assert.ok(logo());
    await quote.submit();
    assert.equal(quote.calls.length, 0); assert.match(find(quote.render(), node => node.props?.role === 'alert').props.children, /Kies of je het logo/);
    logo().props.onChange({ method: 'upload' });
    await quote.submit(); assert.equal(quote.calls.length, 0);
    assert.match(find(quote.render(), node => node.props?.role === 'alert').props.children, /Voeg je logobestand/);
    const file = new File(['example'], 'voorbeeld.png', { type: 'image/png' });
    logo().props.onChange({ method: 'upload', file, fileKey: 'one' });
    assert.equal(find(quote.render(), node => node.props?.role === 'alert'), undefined, 'old missing-file error clears when a file is chosen');
    await quote.submit(); await quote.submit();
    assert.equal(quote.calls.length, 2);
    assert.equal(quote.calls[0].body.logoDelivery, 'upload');
    assert.equal(await quote.calls[0].file.text(), 'example');
    assert.equal(quote.calls[0].headers, undefined, 'browser supplies multipart boundary');
    assert.equal(quote.calls[0].body.requestId, quote.calls[1].body.requestId);
    assert.equal(logo().props.choice.file, file);
    logo().props.onChange({ method: 'upload', file, fileKey: 'two' });
    await quote.submit();
    assert.notEqual(quote.calls[1].body.requestId, quote.calls[2].body.requestId);
    logo().props.onChange({ method: 'email', file, fileKey: 'two' });
    await quote.submit();
    assert.equal(quote.calls[3].body.logoDelivery, 'email');
    assert.equal(quote.calls[3].file, undefined, 'a retained file is not sent when email was selected');
    assert.match(find(quote.render(), node => node.type === 'pre').props.children, /later per mail/);
  }
});

test('Sint submit explains missing delivery/contact details instead of silently disabling the button', async () => {
  const quote = sintQuote();
  assert.equal(find(quote.render(), node => node.type === 'button' && node.props.type === 'submit').props.disabled, false);
  await quote.submit();
  assert.equal(quote.calls.length, 0);
  assert.match(find(quote.render(), node => node.props?.role === 'alert').props.children, /bedrijfsnaam.*e-mailadres.*levermoment/);
  quote.field('Bedrijfsnaam', 'Voorbeeld BV'); quote.field('E-mailadres', 'test@example.invalid');
  await quote.submit();
  assert.match(find(quote.render(), node => node.props?.role === 'alert').props.children, /levermoment met minimaal 3 werkdagen/);
  quote.field('Gewenste leverdag', '2026-11-30');
  await quote.submit();assert.equal(quote.calls.length,0);assert.match(find(quote.render(), node=>node.props?.role==='alert').props.children,/afhaalvestiging/);
  quote.field('Gewenste afhaalvestiging','malden');
  await quote.submit();
  assert.equal(quote.calls.length, 1);
  assert.equal(quote.calls[0].body.selection.lines[0].letter.letter, 'S');
  assert.equal(quote.calls[0].body.delivery.date, '2026-11-30');assert.equal(quote.calls[0].body.delivery.pickupLocation,'malden');
  assert.match(find(quote.render(), node => node.props?.role === 'status').props.children.join(''), /SINT26-F12345671234/);
  await quote.submit();
  assert.equal(quote.calls.length, 1);
});

test('Sint network failures remain visible and retry keeps the same request ID', async () => {
  const quote = sintQuote({ ok: false, json: async () => ({ message: 'Aanvraag opgeslagen; mail nog niet verstuurd.' }) });
  quote.field('Bedrijfsnaam', 'Voorbeeld BV'); quote.field('E-mailadres', 'test@example.invalid'); quote.field('Gewenste leverdag', '2026-11-30');quote.field('Gewenste afhaalvestiging','lent');
  await quote.submit(); await quote.submit();
  assert.match(find(quote.render(), node => node.props?.role === 'alert').props.children, /opgeslagen/);
  assert.equal(quote.calls[0].body.requestId, quote.calls[1].body.requestId);
});

test('quote submission works without randomUUID and never accepts a fake receipt', async () => {
  const submission = load('app/lib/businessFolderSubmission.ts', {}, {
    crypto: { getRandomValues: bytes => require('node:crypto').webcrypto.getRandomValues(bytes) },
    fetch: async () => ({ ok: true, json: async () => ({ ok: true, reference: 'Ontvangen' }) }),
  });
  assert.match(submission.createQuoteRequestId(), /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  assert.notEqual(submission.createQuoteRequestId(), submission.createQuoteRequestId());
  await assert.rejects(submission.sendBusinessFolderQuote({}), /nog niet bevestigd/);
});

test('Christmas form sets the earliest date and stops a short-notice submission in the browser', async () => {
  const quote = christmasQuote();
  const dateField = find(quote.render(), node => node.type === 'input' && node.props.type === 'date');
  assert.equal(dateField.props.min, '2026-11-30');
  quote.field('Gewenste datum · of in overleg', '2026-11-27');
  await quote.submit();
  assert.equal(quote.calls.length, 0);
  assert.match(JSON.stringify(quote.render()), /3 werkdagen/);
  quote.field('Gewenste datum · of in overleg', '2026-11-30');
  await quote.submit();
  assert.equal(quote.calls.length, 1);
});


test('Sint rejects short-notice delivery and only offers weeks beginning after the preparation window', async () => {
  const quote = sintQuote();
  quote.field('Bedrijfsnaam', 'Voorbeeld BV'); quote.field('E-mailadres', 'test@example.invalid'); quote.field('Gewenste afhaalvestiging', 'lent');
  assert.equal(find(quote.render(), node => node.props?.['aria-label'] === 'Gewenste leverdag').props.min, '2026-11-30');
  quote.field('Gewenste leverdag', '2026-11-27');
  await quote.submit();
  assert.equal(quote.calls.length, 0);
  assert.match(find(quote.render(), node => node.props?.role === 'alert').props.children, /3 werkdagen/);
  find(quote.render(), node => node.type === 'input' && node.props.name === 'deliveryMomentType' && node.props.value === 'week').props.onChange();
  const weeks = find(quote.render(), node => node.props?.['aria-label'] === 'Gewenste leverweek');
  const options = weeks.props.children.flat().filter(node => node?.type === 'option' && node.props.value);
  assert.ok(options.length);
  assert.ok(options.every(node => node.props.value >= '2026-11-30'));
  quote.field('Gewenste leverweek', '2026-11-23');
  await quote.submit();
  assert.equal(quote.calls.length, 0);
  quote.field('Gewenste leverweek', '2026-11-30');
  await quote.submit();
  assert.equal(quote.calls.length, 1);
});

test('both 2027 forms require payment, carry it into the request, and keep store payment unpaid', async () => {
  for (const season of ['sint','kerst']) {
    const quote=season==='sint'?sintQuote(undefined,2027):christmasQuote(undefined,2027);
    if(season==='sint') {
      quote.field('Bedrijfsnaam','Voorbeeld BV');quote.field('E-mailadres','test@example.invalid');
      quote.field('Gewenste leverdag','2027-11-30');quote.field('Gewenste afhaalvestiging','lent');
    }
    const payment=()=>find(quote.render(),node=>node.type==='@/app/BusinessFolderPayment');
    assert.equal(payment().props.value,'');
    await quote.submit();assert.equal(quote.calls.length,0);
    assert.match(find(quote.render(),node=>node.props?.role==='alert').props.children,/op factuur of in de winkel/);
    payment().props.onChange('store');await quote.submit();
    assert.equal(quote.calls.length,1);assert.equal(quote.calls[0].body.paymentMethod,'store');
    assert.notEqual(quote.calls[0].body.paidInStore,true);
    assert.match(find(quote.render(),node=>node.type==='pre').props.children,/In de winkel betalen/);
    payment().props.onChange('invoice');await quote.submit();
    assert.equal(quote.calls[1].body.paymentMethod,'invoice');
    assert.notEqual(quote.calls[0].body.requestId,quote.calls[1].body.requestId);
  }
});
