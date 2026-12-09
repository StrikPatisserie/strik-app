const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const {renderToStaticMarkup} = require('react-dom/server');

const cache = {};
let existing = [];
function load(file) {
  file=path.resolve(file);
  if(cache[file]) return cache[file];
  const exports=cache[file]={};
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
  const expose=file.endsWith('SinterklaasB2BClient.tsx')?'\nexports.testDates={formatDate,formatDateTime,compactDeliveryWindow,monthKey,monthLabel,groupByMonth,orderTimeline,todayIso,Row:B2BOrderRow};':'';
  vm.runInNewContext(code+expose,{exports,console,Request,Response,URL,crypto:require('node:crypto').webcrypto,require(name){
    if(name==='server-only')return {};
    if(name.endsWith('productionReadiness.server'))return {withProductionReadiness:async response=>response};
    if(name.endsWith('logos/counts.server'))return {withLogoCounts:async orders=>orders};
    if(name==='next/server')return {NextResponse:{json:body=>Response.json(body)}};
    if(name.endsWith('sinterklaasServerApi'))return {proxySinterklaasGet:async()=>Response.json({orders:existing})};
    if(name==='next/image'||name==='next/link')return {default:'a'};
    if(name.endsWith('.css'))return {default:new Proxy({},{get:(_,key)=>key})};
    if(name.startsWith('@/')||name.startsWith('.')) {
      const base=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name);
      const target=['.ts','.tsx'].map(ext=>base+ext).find(fs.existsSync);
      if(target)return load(target);
    }
    return require(name);
  }});
  return exports;
}
const dates=load('app/lib/businessDeliveryMoment.ts');
const api=load('app/api/sinterklaas-b2b-orders/route.ts');
const {normalizeB2BOrder}=load('app/sinterklaas/sinterklaasApi.ts');
const ui=load('app/sinterklaas/b2b/SinterklaasB2BClient.tsx').testDates;
const history=[...load('app/api/sinterklaas-mailing/orderHistory.ts').b2bOrderHistory,...load('app/api/sinterklaas-mailing/orderHistoryExtra.ts').b2bOrderHistoryExtra];

test('historical dates require a complete, valid calendar date and never guess ambiguous notations',()=>{
  for(const [raw,year,expected] of [
    ['17-12','2025','2025-12-17'],['16/12','2020','2020-12-16'],['2025-12-17','2025','2025-12-17'],
    ['16-Dec','2023','2023-12-16'],['20-Nov','2022','2022-11-20'],['29-02','2024','2024-02-29'],
    ['17-21','2025',''],['31-11','2025',''],['29-02','2025',''],['2025-02-30','2025',''],
    ['11 dec + 18 dec','2023',''],['11 tot 14 dec','2023',''],['WEEK 50','2023',''],['??','2019',''],
  ])assert.equal(dates.historicalBusinessDeliveryDate(raw,year),expected,raw);
});
test('all archived years load and every historical row renders, preserving unparsed delivery text',async()=>{
  for(const year of new Set(history.map(order=>order.year))) {
    const response=await api.GET(new Request(`https://app.strik-patisserie.nl/api/sinterklaas-b2b-orders?year=${year}`));
    const data=await response.json();
    assert.equal(data.orders.length,history.filter(order=>order.year===year).length);
    const orders=data.orders.map(normalizeB2BOrder);
    for(const [key,group] of ui.groupByMonth(orders)) {
      assert.ok(ui.monthLabel(key));
      for(const order of group) {
        assert.ok(!order.deliveryDate||dates.parseBusinessDate(order.deliveryDate));
        const html=renderToStaticMarkup(React.createElement(ui.Row,{order,updatingId:''}));
        if(order.sourceDeliveryDate)assert.ok(html.includes('Historische notatie'));
      }
    }
    if(year==='2025') {
      const ambiguous=orders.find(order=>order.sourceDeliveryDate==='17-21');
      assert.ok(ambiguous,'the original historical record remains in the list');
      assert.equal(ambiguous.deliveryDate,'');
      assert.equal(ui.compactDeliveryWindow(ambiguous),'17-21');
    }
  }
});
test('malformed dates from other saved orders cannot crash grouping or date/time labels',()=>{
  const fixture=normalizeB2BOrder({id:'saved',customerName:'Voorbeeld',orderText:'20× kruidcake',deliveryDate:'2025-21-17'});
  assert.equal(ui.monthKey(fixture.deliveryDate),'zonder-datum');
  assert.equal(ui.monthLabel('2025-21'),'Zonder datum');
  assert.equal(ui.formatDate(fixture.deliveryDate),'2025-21-17');
  assert.equal(ui.formatDateTime('ongeldig'),'ongeldig');
  assert.equal(ui.compactDeliveryWindow(fixture),'2025-21-17');
  assert.ok(renderToStaticMarkup(React.createElement(ui.Row,{order:fixture,updatingId:''})).includes('Datum controleren'));
  assert.equal(ui.compactDeliveryWindow({...fixture,deliveryDate:'2025-12-17',deliveryWindowType:'range',deliveryDateEnd:'2025-99-20'}),'wo 17-12 t/m 2025-99-20');
});


test('today marker follows Amsterdam date and separates past from today/future exactly once',()=>{
  assert.equal(ui.todayIso(new Date('2026-12-08T23:30:00Z')), '2026-12-09');
  const order=(id,date)=>normalizeB2BOrder({id,customerName:id,deliveryDate:date,year:'2026',status:'aanvraag'});
  const positions=(orders,today='2026-12-14',year='2026')=>ui.orderTimeline(orders,today,year).filter(item=>item.kind!=='month').map(item=>item.key).join(',');
  assert.equal(positions([order('future','2026-12-15'),order('past','2026-12-13')]),'past,today,future');
  assert.equal(positions([order('today2','2026-12-14'),order('today1','2026-12-14'),order('past','2026-12-13')]),'past,today,today1,today2');
  assert.equal(positions([order('past','2026-11-30'),order('undated','')]),'past,today,undated');
  assert.equal(positions([order('future','2026-12-15')]),'today,future');
  assert.equal(positions([order('past','2026-12-13')]),'past,today');
  assert.equal(positions([order('undated','')]),'undated');
  assert.equal(positions([]),'');
  assert.equal(positions([order('old','2025-12-15')],'2026-12-14','2025'),'old');
  const betweenMonths=ui.orderTimeline([order('past','2026-11-01'),order('future','2026-12-01')],'2026-11-15','2026');
  assert.equal(betweenMonths.map(item=>item.key).join(','),'2026-11,past,today,2026-12,future');
});

test('only made and delivered orders default to a compact, accessible summary',()=>{
  const base=normalizeB2BOrder({id:'complete',year:'2026',season:'kerst',status:'akkoord',customerName:'Afgeronde klant',deliveryDate:'2026-12-10',productionDone:true,delivered:true,orderText:'PRODUCTEN EN PRIJS\n50 × Kleine kerststol · 375 gram · met amandelspijs · € 6,56 p.s. ex btw · € 328,00'});
  const render=order=>renderToStaticMarkup(React.createElement(ui.Row,{order,updatingId:''}));
  const compact=render(base);
  assert.match(compact,/completedSummary/);
  assert.match(compact,/Afgeronde klant/);
  assert.match(compact,/50× Kleine kerststol/);
  assert.match(compact,/aria-expanded="false"/);
  assert.doesNotMatch(compact,/Invoerhulpje|Facturatie|Nog betalen|Wijzig/);
  for(const order of [{...base,delivered:false},{...base,productionDone:false},{...base,cancelled:true}]) {
    assert.doesNotMatch(render(order),/completedSummary/);
    assert.match(render(order),/orderMain/);
  }
});
