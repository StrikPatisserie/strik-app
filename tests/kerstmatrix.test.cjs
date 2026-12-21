const test = require('node:test');
const assert = require('node:assert/strict');
const {parseMatrix} = require('../app/management/kerstmatrix/matrix.ts');
const {shopSalesByArticle, forecastArticle, packBreakdown, withPetitGateauBoxes, xmasPetitGateau} = require('../app/management/kerstmatrix/shopForecast.ts');
const catalog = require('../app/data/strik-articles-2026.json');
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

const history = {
  date: '2025-12-24',
  stores: {
    Ziekerstraat: {905: 2, '2523.209': 5, '2523.210': 12, '201.729': 8, '201.730': 3},
    Heyendaal: {905: 3, 505: 10, 1301: 250},
    Daalseweg: {905: 3, 114: 0},
    Lent: {905: 8},
    Wijchen: {905: 100},
  },
};

test('winkelprognose rondt één keer af en telt de actuele bestellingen precies één keer', () => {
  const sales = shopSalesByArticle(history, catalog);
  const item = {code:'60103', name:'Worstenbroodje', shop: 6, named: 7, total: 13};
  assert.deepEqual(forecastArticle(item, sales), {extra: 14, total: 27});
  assert.deepEqual(forecastArticle({...item, named: 9, total: 15}, sales), {extra: 14, total: 29});
  assert.deepEqual(forecastArticle({...item, code:'10100'}, sales), {extra: 0, total: 13});
  assert.equal(forecastArticle({...item, code:'10602.617'}, sales), null);
  assert.equal(forecastArticle({...item, name:'Bezorgkosten Standaard'}, sales), null);
  assert.equal(shopSalesByArticle({...history, date:'2025-12-23'}, catalog), null);
  assert.equal(shopSalesByArticle({...history, stores:{...history.stores, Lent:{}}}, catalog), null);
});

test('vaste winkelverdeling vervangt de kassaprognose en blijft staan bij nieuwe bestellingen', () => {
  const cases = [
    ['20831', 'Bûche Alaska', 25, 15, 85],
    ['10829', 'Kerst Robijn', 38, 50, 238],
    ['10831', 'Tiramisu Dessert (4st)', 31, 25, 131],
    ['160584', 'Zak afbak croissants (5st)', 38, 25, 138],
    ['160583', 'Zak luxe afbakbroodjes (5st)', 32, 25, 132],
    ['65302', 'Petit Four met logo', 29, 0, 29],
    ['10402', 'Feest Parel', 27, 25, 127],
    ['20833.658', 'Nougatine Ster Schuimtaart 6–8p', 25, 15, 85],
    ['20833.660', 'Nougatine Ster Schuimtaart 10–12p', 4, 0, 4],
  ];
  for (const [code, name, total, perShop, expected] of cases) {
    const item = {code, name, shop: 0, named: total, total};
    const extra = perShop * 4;
    for (const sales of [null, new Map([[code, 999]])]) {
      assert.deepEqual(forecastArticle(item, sales), {extra, total: expected, perShop});
      assert.equal(forecastArticle({...item, shop: 3, total: total + 3}, sales).total, expected + 3);
    }
  }
  assert.equal(forecastArticle({code:'20203.658', name:'Nougatine', total: 4}, null), null);
});

test('zakken blijven de besteleenheid en alleen de totalen worden omgerekend', () => {
  for (const [code, name, shop, named, pieces] of [
    ['160584', 'Zak afbak croissants (5st)', 16, 22, 690],
    ['160583', 'Zak luxe afbakbroodjes (5st)', 23, 9, 660],
  ]) {
    const item = {code, name, shop, named, total: shop + named};
    const estimate = forecastArticle(item, null);
    assert.equal(estimate.extra, 100);
    assert.deepEqual(packBreakdown(name, item.total), {pieces: (shop + named) * 5, size: 5, unit: 'zakken'});
    assert.deepEqual(packBreakdown(name, estimate.total), {pieces, size: 5, unit: 'zakken'});
  }
  assert.equal(forecastArticle({code:'160582', name:'Zak wit/bruin pistolet (5st)', total:14}, null), null);
  assert.equal(forecastArticle({code:'65300', name:'Petit Four (p.s.)', total:2}, null), null);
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
  const sales = shopSalesByArticle({
    date:'2025-12-24',
    stores:{Ziekerstraat:{505:11}, Heyendaal:{505:8}, Daalseweg:{505:10}, Lent:{505:11}, Wijchen:{505:2}},
  }, catalog);
  const rows = withPetitGateauBoxes([loose, frozen, box]);
  assert.deepEqual(rows, [loose, {...box, name:'XMAS Petit Gateau (doosje van 6)'}, frozen]);
  assert.equal(box.name, 'Petit Gateau (6st)');
  assert.deepEqual(withPetitGateauBoxes(rows), rows);
  assert.deepEqual(xmasPetitGateau.distribution.map(s=>[s.shop, s.dec23, s.dec24]), [
    ['Ziekerstraat',4,11], ['Heyendaal',6,8], ['Daalseweg',2,10], ['Lent',12,11],
  ]);
  assert.equal(xmasPetitGateau.dec23, 24);
  assert.equal(xmasPetitGateau.dec24, 40);
  assert.equal(sales.get('10601'), xmasPetitGateau.dec24);
  assert.equal(forecastArticle(loose, sales), null);
  assert.equal(forecastArticle(frozen, sales), null);
  assert.deepEqual(forecastArticle(rows[1], sales), {extra:40, total:43});
  assert.deepEqual(forecastArticle({...box,shop:5,total:8}, sales), {extra:40,total:48});
});

test('XMAS-doosje blijft zichtbaar zonder bestellingen of kassakoppeling', () => {
  const [box] = withPetitGateauBoxes([]);
  assert.deepEqual(box, {code:'10601',name:'XMAS Petit Gateau (doosje van 6)',shop:0,named:0,total:0});
  assert.deepEqual(forecastArticle(box, null), {extra:40, total:40});
});

test('kerstmaten blijven gescheiden en de vervangende maat krijgt de verkoop maar één keer', () => {
  const sales = shopSalesByArticle(history, catalog);
  assert.equal(sales.get('25830.208'), 5);
  assert.equal(sales.has('25830.209'), false);
  assert.equal(sales.get('25830.210'), 12);
  assert.equal(sales.get('20100.686'), 8);
  assert.equal(sales.get('20100.687'), 3);
  assert.equal(sales.get('10601'), 10);
  const bonbons = {code:'70005', name:'Bonbons per 100 gr', shop:1.24, named:2, total:3.24};
  assert.deepEqual(forecastArticle(bonbons, sales), {extra:2.25, total:5.49});
});
