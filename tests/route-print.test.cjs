const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(file, imports = {}, globals = {}, expose = '') {
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  vm.runInNewContext(source + '\n' + expose, { exports, require: name => name === './shopRoutes' ? load('app/bakkerij/logistiek/shopRoutes.ts') : name === './BusDriverPicker' ? {BusDriverPicker:()=>null} : name.endsWith('.module.css') ? {default:{}} : name === 'next/dynamic' ? {default:()=>()=>null} : name === './routeHistory' ? load('app/bakkerij/logistiek/routeHistory.ts') : name === './roadRouting' ? load('app/bakkerij/logistiek/roadRouting.ts') : imports[name] || (name === './routePrintPagination' ? load('app/bakkerij/logistiek/routePrintPagination.ts') : {}), URL, Intl, Date, ...globals });
  return exports;
}
const dashboard = 'app/bakkerij/logistiek/BakkerijLogistiekDashboard.tsx';
const stop = (label, id) => ({ id, sourceId: id, label, detail: 'Voorbeeldstraat 1, Nijmegen', badges: [] });
function routeInput() {
  return { plan: { date: '2026-10-20' }, routeGroup: { vehicle: 'Bus A', routes: [
    { id: 'r1', vehicle: 'Bus A', title: 'Ronde 1', departure: '08:05', badge: '6 stops', load: '6 stops', stops: ['Heyendaal vers', 'Vermaat Radboud', 'Daalseweg vers', 'Sint Maartenskliniek Corner', 'Sint Maartenskliniek Rondeel', 'Radboud Universiteit'].map((name, i) => stop(name, 's' + i)) },
    { id: 'r2', vehicle: 'Bus A', title: 'Ronde 2', departure: '10:38', badge: '4 stops', load: '4 stops', stops: ['Heyendaal houdbaar', 'IJs Heyendaal', 'Daalseweg houdbaar', 'IJs Daalseweg'].map((name, i) => stop(name, 't' + i)) },
  ] } };
}
const { render } = load(dashboard, {}, {}, 'exports.render = createBusRoutePrintHtml;');
test('C sheet prints both AH stops then four shops, return to Malden and no provisional Gennep load', () => {
  const { oliebollenRouteC } = load('app/bakkerij/logistiek/shopRoutes.ts');
  const date = '2026-12-29';
  const bon = { id: '105', customer: 'Albert Heijn Gennep', fulfillment: 'bezorgen', tags: [], lines: [],
    oliebollenLoad: 'Oliebollen · bon 105 · 540 met rozijnen' };
  const route = oliebollenRouteC(date, [bon], false);
  const html = render({plan:{date}, routeGroup:{vehicle:'Bus C', routes:[route]}});
  assert.match(html,/class="bus-letter">C</);
  assert.match(html,/08:00/);
  assert.match(html,/Aantallen volgen/);
  assert.match(html,/AH Gennep.*AH Malden.*Oliebollen · Heyendaal.*Oliebollen · Daalseweg.*Oliebollen · Ziekerstraat.*Oliebollen · Lent/s);
  assert.equal(html.match(/class="stop-card olie-shop"/g)?.length,4);
  assert.match(html,/START EN EINDE.*Malden/i);
  assert.doesNotMatch(html,/540 met rozijnen/);
});
test('shop oliebollen visits print the address without a load, including an extra visit', () => {
  const { oliebollenShopStop } = load('app/bakkerij/logistiek/shopRoutes.ts');
  const input = routeInput();
  input.plan.date = '2026-12-30';
  input.routeGroup.routes[0].stops = [oliebollenShopStop('lent', 'repeat')];
  input.routeGroup.routes[1].stops = [oliebollenShopStop('lent')];
  const html = render(input);
  assert.equal(html.match(/class="stop-card olie-shop"/g)?.length, 2);
  assert.equal(html.match(/Oliebollen · Lent/g)?.length, 2);
  assert.equal(html.match(/Oranje Marieplein 11, Lent/g)?.length, 2);
  assert.doesNotMatch(html, /\d+ (?:kratten|stuks|naturel|met rozijnen|appelbeignets)/i);
});
test('the route sheet prints the complete oliebollen load once below the delivery address', () => {
  const input = routeInput();
  const load = 'Oliebollen · ronde 1 · 21 kratten · 400 naturel · 500 met rozijnen · 400 appelbeignets · 1 doos poedersuikerzakjes';
  input.routeGroup.routes[0].stops[0] = {
    ...stop('AH Gennep','receipt:olie'), badges:['oliebollen'],learningTarget:'Wilhelminaplein 4, 6591 GX Gennep',
    detail:'vóór 09:00 · Wilhelminaplein 4, 6591 GX Gennep · ' + load,
  };
  const html = render(input);
  assert(html.includes('<p><b>' + load.split(' · 1 doos')[0] + '</b></p>'));
  assert.match(html, /<p class="supply-notice"><span aria-hidden="true">!<\/span> OOK MEEGEVEN · 1 doos poedersuikerzakjes<\/p>/);
  assert.equal(html.match(/1 doos poedersuikerzakjes/g)?.length,1);
});
test('packing alerts group all extras while leaving normal routes and unrelated notes unchanged', () => {
  const { splitOliebollenSupplies } = load('app/bakkerij/logistiek/roadRouting.ts');
  const note = 'vóór 09:00 · Voorbeeldstraat 1 · Oliebollen · ronde 2 · PROGNOSE · 0 kratten';
  const labels = ['2 dozen oliebolzakken', '1 zak losse poedersuiker', '3 dozen poedersuikerzakjes'];
  const split = splitOliebollenSupplies([note,...labels].join(' · '));
  assert.equal(split.text, note);
  assert.deepEqual(Array.from(split.supplies), labels);
  assert.equal(splitOliebollenSupplies('Afleveren · 1 doos poedersuikerzakjes').supplies.length,0);
  assert.doesNotMatch(render(routeInput()), /class="supply-notice"/);
});
test('an initial, loading, failed or importing batch never enables route printing', () => {
  const { getRoutePrintBlockedReason } = load('app/bakkerij/logistiek/routePrintWindow.ts');
  for (const state of ['idle', 'loading', 'error']) assert(getRoutePrintBlockedReason(state, false));
  assert(getRoutePrintBlockedReason('ready', true));
  assert(getRoutePrintBlockedReason('ready', false, false), 'Een vorige geladen datum mag niet afgedrukt worden');
  assert.equal(getRoutePrintBlockedReason('ready', false), '');
});
test('screen print buttons stay disabled until the latest order data has loaded', () => {
  const React = require('react');
  const { renderToStaticMarkup } = require('react-dom/server');
  const { Panel } = load(dashboard, { react: React, 'react/jsx-runtime': require('react/jsx-runtime') }, {}, 'exports.Panel = RoutesPanel;');
  const props = { acquisitionMessage: '', acquisitionSuggestions: [], acquisitionUpdatingStopId: '', deletedRouteStopLabel: '', routeCanSave: false, routeSaveMessage: '', routeSaveState: 'idle', routesEdited: false, routeRounds: routeInput().routeGroup.routes, selectedPlan: { date: '2026-10-20' } };
  const blocked = renderToStaticMarkup(React.createElement(Panel, { ...props, routePrintBlockedReason: 'Bestelbonnen laden' }));
  assert.match(blocked, /aria-label="Route printen voor Bus A"[^>]*disabled=""/);
  const ready = renderToStaticMarkup(React.createElement(Panel, { ...props, routePrintBlockedReason: '' }));
  assert.doesNotMatch(ready, /aria-label="Route printen voor Bus A"[^>]*disabled=""/);
  assert(!ready.includes('Brievenbuspakketjes'), 'Closed or missing campaigns do not show a package panel');
  assert(!ready.includes('Extra oliebollenstop'));
  const { oliebollenShopStop } = load('app/bakkerij/logistiek/shopRoutes.ts');
  props.routeRounds[1].stops = [oliebollenShopStop('lent')];
  const festive = renderToStaticMarkup(React.createElement(Panel, { ...props, selectedPlan:{date:'2026-12-28'}, routePrintBlockedReason:'' }));
  assert.equal(festive.match(/\+ Extra oliebollenstop/g)?.length, 2);
  assert.equal(festive.match(/<option[^>]*disabled=""[^>]*>Lent<\/option>/g)?.length, 1);
  assert.match(festive, /Oliebollen · Lent/);
});
test('Oudjaarsdag uses real vehicle names on every departure control, preview and printout',()=>{
 const React=require('react');
 const {renderToStaticMarkup}=require('react-dom/server');
 const {Panel}=load(dashboard,{react:React,'react/jsx-runtime':require('react/jsx-runtime')},{},'exports.Panel=RoutesPanel;');
 const {withNewYearExtraVehicle}=load('app/bakkerij/logistiek/shopRoutes.ts');
 const date='2026-12-31';
 const routes=withNewYearExtraVehicle(date,['A','B','C'].map(vehicle=>({
  ...routeInput().routeGroup.routes[0],id:`bus-${vehicle}-1`,vehicle:`Bus ${vehicle}`,stops:[],departure:'vertrek 05:00',
 })));
 const html=renderToStaticMarkup(React.createElement(Panel,{
  acquisitionMessage:'',acquisitionSuggestions:[],acquisitionUpdatingStopId:'',deletedRouteStopLabel:'',
  routeCanSave:false,routeSaveMessage:'',routeSaveState:'idle',routesEdited:false,routeRounds:routes,
  selectedPlan:{date},routePrintBlockedReason:'',
 }));
 assert.doesNotMatch(html,/\bBus [A-D]\b/);
 for(const [index,name] of ['Elektrische bus','Oscar bus','Caddy','Oude Strik bus'].entries()){
  const route={...routes[index],stops:[stop('Winkel Heyendaalseweg','manual:hey')]};
  assert.equal(route.vehicle,'Bus '+String.fromCharCode(65+index));
  assert(html.includes(`aria-label="Vertrektijd ${name}"`));
  assert(html.includes(`aria-label="Bekijk ${name} als bezorger"`));
  const print=render({plan:{date},routeGroup:{vehicle:route.vehicle,routes:[route]}});
  assert.doesNotMatch(print,/class="bus-letter"|\bBus [A-D]\b/);
  assert(print.includes(`<h1>${name} · `));
  assert.match(print,/Winkel Heyendaalseweg/);
 }
 assert.match(html,/Oscar bus · voorlopig ±100 kratten/);
 assert.match(html,/aria-label="Vertrektijd Oude Strik bus" value="05:30"/);
 assert.match(render(routeInput()),/<h1>Bus A · Stadroute<\/h1>/);
});
test('shop receipts follow the assigned vehicle on Oudjaarsdag, even outside the regular city route',()=>{
 const {assigned}=load(dashboard,{
  './specialSchoolDelivery':{isSpecialSchoolSourceReceipt:()=>false},
  './specialProCollegeDelivery':{isSpecialProCollegeSourceReceipt:()=>false},
 }, {},'exports.assigned=receiptBusForRoutes;');
 const receipt={id:'123',customer:'Winkel Heyendaalseweg',tags:[]};
 const routes=[{vehicle:'Bus D',stops:[{sourceId:'shop:heyendaalseweg'}]}];
 assert.equal(assigned(receipt,routes,'2026-12-31'),'D');
 assert.equal(assigned(receipt,routes,'2026-12-30'),'B');
});
test('all ten screen stops, including the four business addresses, appear on the route print', () => {
  const input = routeInput();
  const html = render(input);
  assert.equal((html.match(/class="stop-card/g) || []).length, 10);
  assert.match(html, /10 stops totaal/);
  for (const route of input.routeGroup.routes) for (const item of route.stops) assert(html.includes(item.label), item.label);
  assert.match(html, /10 stops afdrukken/);
  assert.match(html, /gemaakt \d{2}:\d{2}/);
});
test('long routes keep every stop and round in their original order across printed pages', () => {
  const input = routeInput();
  input.routeGroup.routes[0].stops = Array.from({ length: 19 }, (_, i) => stop('Adres-' + String(i).padStart(2, '0'), String(i)));
  input.routeGroup.routes.splice(1, 0, { ...input.routeGroup.routes[0], id: 'empty', stops: [] });
  const html = render(input);
  assert.equal((html.match(/class="stop-card/g) || []).length, 23);
  assert.match(html, /23 stops totaal/);
  let previous = -1;
  for (const route of input.routeGroup.routes) for (const item of route.stops) {
    const position = html.indexOf(item.label);
    assert(position > previous, item.label);
    previous = position;
  }
});
test('opening the print captures unsaved screen additions instead of rebuilding a base route', () => {
  let captured;
  const { open } = load(dashboard, { './routePrintWindow': { openRoutePrintWindow: value => { captured = value; } } }, {}, 'exports.open = openBusRouteSheet;');
  const input = routeInput();
  input.routeGroup.routes[1].stops.push(stop('Handmatig toegevoegd & bevestigd', 'manual'));
  open(input.plan, input.routeGroup, '08:25');
  assert.equal(captured.expectedStopCount, 11);
  assert.match(captured.html, /Handmatig toegevoegd &amp; bevestigd/);
  input.routeGroup.routes[0].stops = [];
  assert.equal((captured.html.match(/class="stop-card/g) || []).length, 11);
});
test('iPad print uses a freshly written document and rejects an incomplete document', () => {
  let html = '', closed = false, focused = false;
  const alerts = [];
  const document = { open() { html = ''; }, write(value) { html += value; }, close() {}, querySelectorAll() { return Array.from(html.matchAll(/class="stop-card/g)); } };
  const browser = { open(url) { assert.equal(url, ''); return { document, close() { closed = true; }, focus() { focused = true; } }; }, alert(message) { alerts.push(message); } };
  const { openRoutePrintWindow } = load('app/bakkerij/logistiek/routePrintWindow.ts', {}, { window: browser });
  assert.equal(openRoutePrintWindow({ html: render(routeInput()), expectedStopCount: 10 }), true);
  assert(focused);
  assert.equal(openRoutePrintWindow({ html: '<article class="stop-card"></article>', expectedStopCount: 10 }), false);
  assert(closed);
  assert.match(alerts[0], /niet alle stops/);
});

const { paginateRoutePrint } = load('app/bakkerij/logistiek/routePrintPagination.ts');
function measuredLayout(limit = 1000) {
  const pages = [];
  return {
    pages,
    createPage() { const page = { fragments: [] }; pages.push(page); return page; },
    appendFragment(page, section, continued) { const fragment = { page, section, continued, stops: [] }; page.fragments.push(fragment); return fragment; },
    appendStop(fragment, stop) { const placed = { fragment, stop }; fragment.stops.push(placed); return placed; },
    removeFragment(fragment) { fragment.page.fragments.splice(fragment.page.fragments.indexOf(fragment), 1); },
    removeStop(placed) { placed.fragment.stops.splice(placed.fragment.stops.indexOf(placed), 1); },
    // Header, notes and footer occupy 140px; each round heading 60px. The
    // address height is measured independently instead of counting stops.
    fits(page) { return 140 + page.fragments.reduce((sum, fragment) => sum + 60 + fragment.stops.reduce((sum, placed) => sum + placed.stop.height, 0), 0) <= limit; },
  };
}
const measuredRoute = (heights, id = 'r1') => ({ section: id, stops: heights.map((height, index) => ({ id: `${id}-${index}`, height, detail: `Volledig adres ${index}` })) });
test('the same stop count gets more pages when addresses and extra information need more space', () => {
  const shortLayout = measuredLayout();
  const longLayout = measuredLayout();
  assert.equal(paginateRoutePrint([measuredRoute(Array(10).fill(50))], shortLayout).length, 1);
  assert.equal(paginateRoutePrint([measuredRoute(Array(10).fill(110))], longLayout).length, 2);
  assert(longLayout.pages.every(page => longLayout.fits(page)));
});
test('a round that fits on a fresh page moves there intact instead of splitting', () => {
  const layout = measuredLayout();
  const pages = paginateRoutePrint([measuredRoute([160, 160, 160]), measuredRoute([120, 120, 120], 'r2')], layout);
  assert.equal(pages.length, 2);
  assert.equal(pages[1].fragments.length, 1);
  assert.equal(pages[1].fragments[0].continued, false);
  assert.equal(pages[1].fragments[0].stops.length, 3);
});
test('an oversized round breaks only between complete stops, repeating the round heading and preserving stop order and details', () => {
  const layout = measuredLayout();
  const route = measuredRoute(Array.from({ length: 23 }, (_, index) => index % 3 === 0 ? 140 : 70));
  const pages = paginateRoutePrint([route, measuredRoute([], 'empty')], layout);
  assert(pages.length >= 3);
  assert(pages.every(page => layout.fits(page)));
  assert(pages.slice(1).every(page => page.fragments[0].continued));
  const printed = pages.flatMap(page => page.fragments.flatMap(fragment => fragment.stops.map(placed => placed.stop)));
  assert.equal(printed.length, route.stops.length);
  printed.forEach((item, index) => assert.equal(item, route.stops[index]));
});
test('one exceptionally tall stop blocks printing explicitly instead of dropping or clipping any information', () => {
  assert.throws(() => paginateRoutePrint([measuredRoute([1200])], measuredLayout()), /past niet op één A4/);
});

test('NXP print and screen keep the 10:00 delivery window but depart at 09:18 after an 8-minute stop',()=>{
 const input=routeInput();
 const road=load('app/bakkerij/logistiek/roadRouting.ts');
 const location={id:'nxp',lat:51.8,lon:5.8,label:'Gerstweg 2, Nijmegen'};
 const depot={id:'depot',lat:51.7,lon:5.8,label:'Malden'};
 input.routeGroup.routes=[{...input.routeGroup.routes[0],departure:'09:05',stops:[{...stop('Food&i (Albron) Locatie NXP','nxp'),detail:'10:00–14:00 · Gerstweg 2, Nijmegen',location,serviceMinutes:8}],road:{provider:'OSRM',calculatedAt:'2026-12-03',locations:{__depot:depot,nxp:location},seconds:{[road.roadPair('__depot','nxp')]:300,[road.roadPair('nxp','__depot')]:300}}}];
 const html=render(input);
 assert.match(html,/AANKOMST ±09:10/);
 assert.doesNotMatch(html,/Wachten|wachttijd|waiting-time/);
 assert.match(html,/10:00–14:00/);
 assert.match(html,/vertrek ±09:18/);
 const React=require('react');
 const {renderToStaticMarkup}=require('react-dom/server');
 const {Panel}=load(dashboard,{react:React,'react/jsx-runtime':require('react/jsx-runtime')},{},'exports.Panel=RoutesPanel;');
 const screen=renderToStaticMarkup(React.createElement(Panel,{routeRounds:input.routeGroup.routes,selectedPlan:input.plan,routeSaveState:'idle',acquisitionSuggestions:[]}));
 assert.doesNotMatch(screen,/Wachten|wachttijd/);
 assert.match(screen,/10:00–14:00/);
 assert.match(screen,/±09:10 aankomst/);
 assert.match(screen,/vertrek ±09:18/);
});

test('print keeps customer guidelines visible without invented waiting',()=>{
 const input=routeInput();
 input.routeGroup.routes=[{...input.routeGroup.routes[0],departure:'08:00',stops:[{...stop('Richttijdklant','preferred'),detail:'Richttijd 10:00 - 13:00 · Voorbeeldstraat 1, Nijmegen'}]}];
 const html=render(input);
 assert.match(html,/Richttijd 10:00 - 13:00/);
 assert.match(html,/AANKOMST ±08:/);
 assert.doesNotMatch(html,/class="waiting-time">|inclusief .* wachttijd/);
});
