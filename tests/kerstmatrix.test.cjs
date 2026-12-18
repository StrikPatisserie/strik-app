const test = require('node:test');
const assert = require('node:assert/strict');
const {parseMatrix} = require('../app/management/kerstmatrix/matrix.ts');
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
