const test = require('node:test');
const assert = require('node:assert/strict');
const {parseMatrix} = require('../app/management/kerstmatrix/matrix.ts');
const {distributionFor, forecastArticle, matrixWithShopPlan, packBreakdown, shopTargets} = require('../app/management/kerstmatrix/shopForecast.ts');
const cell = (text,x,y,vertical=false) => ({text,x,y,vertical,width:5});
function page(pageNumber,group,headers,amounts) {
  return [cell('custom_verdeelmatrix 24-12',20,18),cell('24/12/2026',26,55),
    cell('Volgorde :',190,60),cell(String(group),250,60),cell('TOTAAL',283,70,true),
    ...headers.map((header,i)=>cell(header,350+i*50,70,true)),
    cell('Artikel',26,130),cell('10831',26,148),cell('Dessert (4st)',82,148),
    ...amounts.map((v,i)=>cell(v,303+i*50,150)),
    cell('Afdrukdatum: 15 december 2026 09:44:28',26,550),cell('Pagina: '+pageNumber+' van 2',760,550)];
}
const a=page(1,1,['Kerstklant Lent','Gelijk'],['5,25','1,25','2']);
const b=page(2,2,['Gelijk'],['5,25','2']);
test('herhaalde totaalvelden, winkellijsten, gelijknamige kolommen en decimalen',()=>{
  const r=parseMatrix([a,b]);
  assert.deepEqual(r.items,[{code:'10831',name:'Dessert (4st)',total:5.25,shop:1.25,named:4}]);
  assert.equal(r.namedOrders,2);
  assert.equal(r.distinctNames,1);
});
test('onvolledige matrix en afwijkende som behouden de vorige stand',()=>{
  assert.throws(()=>parseMatrix([a]),/paginareeks/);
  assert.throws(()=>parseMatrix([a,page(2,2,['Gelijk'],['5,25','1'])]),/artikeltotaal/);
});

test('lang artikelnummer op twee regels hoort bij één artikel',()=>{
  const wrapped = [a,b].map(cells => cells.flatMap(c => c.text === '10831'
    ? [{...c,text:'999999999',width:50.4},cell('9',c.x,c.y+11.6)] : [c]));
  const result = parseMatrix(wrapped);
  assert.deepEqual(result.items,[{code:'9999999999',name:'Dessert (4st)',total:5.25,shop:1.25,named:4}]);
  // A separately named row without quantities must still fail validation.
  assert.throws(()=>parseMatrix([[...wrapped[0],cell('Ander artikel',82,159.6)],wrapped[1]]));
});

test('winkelprognose volgt Winkel per datum en vestiging zonder voorbestellingen of opslag', () => {
  const alaska = distributionFor('20831');
  assert.deepEqual(alaska.shops.map(s=>[s.shop, s.dec23, s.dec24]), [
    ['Ziekerstraat',2,1], ['Heyendaal',4,5], ['Daalseweg',2,1], ['Lent',2,1],
  ]);
  assert.equal(alaska.dec23,10);
  assert.equal(alaska.dec24,8);
  const items = shopTargets('dec24');
  assert.equal(new Set(items.map(x=>x.code)).size,items.length);
  for(const [code,extra] of [
    ['20831',8],['20830',17],['20833.658',3],['20833.660',1],
    ['20101.686',14],['20101.689',1],['20106.686',13],['20106.689',1],
    ['25830.208',12],['25830.210',3],['40843',26],['60100',228],['60103',297],
  ]){
    const row = items.find(x=>x.code===code);
    assert.equal(row.total,extra);
    const item = {...row, shop: 6, named: 7, total: 13};
    assert.deepEqual(forecastArticle(item), {extra, total: 13 + extra});
    assert.equal(forecastArticle({...item, named:9, total:15}).total,15+extra);
  }
  assert.equal(forecastArticle({name:'Bezorgkosten Standaard',code:'60103',total:3}),null);
  assert.equal(distributionFor('25830.209'),null);
  assert.equal(distributionFor('20833.660').dec23,null);
  assert.equal(distributionFor('20833.658').shops[0].dec24,0);
  assert.equal(distributionFor('20833.658').shops[2].dec23,null);
  assert.equal(shopTargets('dec23').some(x=>x.code==='10831'),false);
  assert.equal(distributionFor('70005'),null);
});

test('Feest Parel heeft per winkel een eigen afspraak voor elk van de twee dagen', () => {
  const plan = distributionFor('10402');
  assert.equal(plan.source, 'afspraak');
  assert.deepEqual(plan.shops.map(s=>[s.dec23,s.dec24]), [[25,35],[25,35],[25,35],[25,35]]);
  assert.equal(shopTargets('dec23').find(item=>item.code==='10402').total, 100);
  assert.equal(shopTargets('dec24').find(item=>item.code==='10402').total, 140);
});

test('alleen de afgesproken producten hebben een vaste hoeveelheid per winkel', () => {
  for (const [code, name, total, perShop, expected] of [
    ['10402', 'Feest Parel', 12, 35, 152],
    ['10829', 'Kerst Robijn', 38, 50, 238],
    ['10831', 'Tiramisu Dessert (4st)', 31, 25, 131],
    ['160584', 'Zak afbak croissants (5st)', 38, 25, 138],
    ['160583', 'Zak luxe afbakbroodjes (5st)', 32, 25, 132],
    ['65302', 'Petit Four met logo', 29, 0, 29],
  ]) {
    const item = {code, name, shop: 0, named: total, total};
    assert.deepEqual(forecastArticle(item), {extra: perShop*4, total: expected, perShop});
    assert.equal(forecastArticle({...item, shop: 3, total: total + 3}).total, expected + 3);
  }
});

test('zakken blijven de besteleenheid en alleen de totalen worden omgerekend', () => {
  for (const [code, name, shop, named, pieces] of [
    ['160584', 'Zak afbak croissants (5st)', 16, 22, 690],
    ['160583', 'Zak luxe afbakbroodjes (5st)', 23, 9, 660],
  ]) {
    const item = {code, name, shop, named, total: shop + named};
    const estimate = forecastArticle(item);
    assert.equal(estimate.extra, 100);
    assert.deepEqual(packBreakdown(name, item.total), {pieces: (shop + named) * 5, size: 5, unit: 'zakken'});
    assert.deepEqual(packBreakdown(name, estimate.total), {pieces, size: 5, unit: 'zakken'});
  }
  assert.equal(forecastArticle({code:'160582', name:'Zak wit/bruin pistolet (5st)', total:14}), null);
  assert.equal(forecastArticle({code:'65300', name:'Petit Four (p.s.)', total:2}), null);
});

test('vier en vijf per verpakking, zonder persoonsmaten of andere aantallen mee te nemen', () => {
  assert.deepEqual(packBreakdown('Tiramisu Dessert (4st)', 50), {pieces:200, size:4, unit:'doosjes'});
  assert.deepEqual(packBreakdown('Zak Cinnamon Buns (4st)', 1), {pieces:4, size:4, unit:'zak'});
  assert.deepEqual(packBreakdown('Macaron koker 5st', 2), {pieces:10, size:5, unit:'kokers'});
  assert.deepEqual(packBreakdown('Picasso bonbons 5 stuks', 1), {pieces:5, size:5, unit:'doosje'});
  for (const name of ["Amarena's di pasticceria (4 st)", 'Mini gevulde koek per 4', 'Brammetjes 4st.', 'Doosje van 4']) {
    assert.equal(packBreakdown(name, 3).pieces, 12);
  }
  for (const name of ['Cakes klein (5st) vanille Vanille cake', 'Chocolate Chip cookies (per 5)']) {
    assert.equal(packBreakdown(name, 3).pieces, 15);
  }
  for (const name of ['Slagroomtaart 4-6 pers.', 'Petit Creme (15st)', 'Cupcakes (v.a. 25st)', 'Stoer Desem 5 granen 500gr', 'Doosje van 6', 'Per 500gr']) {
    assert.equal(packBreakdown(name, 10), null);
  }
});

test('XMAS Petit Gateau houdt 23 en 24 december, stuks en doosjes gescheiden', () => {
  const loose = {code:'10602.617', name:'Petit Gateau (p.s.) Gesorteerd', shop:51, named:82, total:133};
  const frozen = {code:'10604', name:'Petit Gateau (6st) DIEPVRIES', shop:0, named:1, total:1};
  const box = {code:'10601', name:'Petit Gateau (6st)', shop:0, named:3, total:3};
  const rows = matrixWithShopPlan([loose, frozen, box]);
  const xmas = rows.find(row=>row.code==='10601');
  assert.equal(xmas.name, 'XMAS Petit Gateau (doosje van 6)');
  assert.equal(box.name, 'Petit Gateau (6st)');
  assert.deepEqual(matrixWithShopPlan(rows), rows);
  const plan = distributionFor('10601');
  assert.deepEqual(plan.shops.map(s=>[s.shop, s.dec23, s.dec24]), [
    ['Ziekerstraat',4,11], ['Heyendaal',6,8], ['Daalseweg',2,10], ['Lent',12,11],
  ]);
  assert.equal(plan.dec23, 24);
  assert.equal(plan.dec24, 40);
  assert.equal(forecastArticle(loose), null);
  assert.equal(forecastArticle(frozen), null);
  assert.deepEqual(forecastArticle(xmas), {extra:40, total:43});
  assert.deepEqual(forecastArticle({...box,shop:5,total:8}), {extra:40,total:48});
  const empty = matrixWithShopPlan([loose]);
  assert.equal(empty[1].code,'10601');
  assert.deepEqual(forecastArticle(empty[1]), {extra:40,total:40});
  assert.equal(empty.find(r=>r.code==='20831').total,0);
});

test('gluten- en lactosevrij is één totaal zonder slagroomschuim, echte bonnen veranderen niet', () => {
  const rows = ['10700.949','10700.991','10700.992','10700.993','10704'].map(code=>Object.freeze({code, name:code, shop:2, named:3, total:5}));
  const display = matrixWithShopPlan(Object.freeze(rows));
  assert.equal(display.filter(r=>r.code.startsWith('10700')).length,1);
  assert.equal(display[1],rows[4]);
  assert.deepEqual(display[0],{code:'10700',name:'Gluten- en lactosevrij gebak',shop:8,named:12,total:20});
  assert.deepEqual(forecastArticle(display[0]),{extra:13,total:33});
  assert.deepEqual(distributionFor('10700').shops.map(s=>[s.dec23,s.dec24]),[[2,5],[null,3],[12,2],[13,3]]);
  assert.deepEqual(matrixWithShopPlan(display),display);
  assert.equal(matrixWithShopPlan([{...rows[1],name:"Glutenvrij/Lactose-arm gebakje Aardbei"}])[0].name, "Glutenvrij / lactose-arm gebak");
});
