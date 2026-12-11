const {test}=require('node:test'), assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(file,imports={},globals={}){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,URL,AbortSignal,...globals,require:name=>imports[name]||{}});return exports;}
const dates=load('app/lib/businessOrderDeliveries.ts',{'./businessSeasons':load('app/lib/businessSeasons.ts')});
const cake=load('app/productie/specialCakePlanning.ts');
const values=load('app/lib/businessReceiptValue.ts',{'./businessOrderDeliveries':dates});
const model=load('app/lib/businessRouteReceipts.ts',{'./businessOrderDeliveries':dates,'../productie/specialCakePlanning':cake,'./businessReceiptValue':values});
const order=(extra={})=>({id:'pro-rail',customerName:'ProRail BV',year:'2026',status:'akkoord',invoiceViaApp:true,deliveryDate:'2026-12-07',deliveryWindowType:'date',deliveryMethod:'Bezorgen',deliveryAddress:'Van Schaeck Mathonsingel 4, 6512 AN Nijmegen',orderText:'200× bonbondoosjes · € 8,30',invoiceInfo:'PRIVATE',customerEmail:'PRIVATE',importantNotes:'PRIVATE',...extra});
test('Monday ProRail delivery is available without a Bake-it batch, never Tuesday or for pickup',()=>{
const result=model.businessRouteReceipts([order()],'2026-12-07');assert.equal(result.receipts.length,1);assert.equal(result.receipts[0].fulfillment,'bezorgen');assert.ok(!JSON.stringify(result).includes('PRIVATE'));assert.ok(!JSON.stringify(result).includes('8,30'));assert.equal(model.businessRouteReceipts([order()],'2026-12-08').receipts.length,0);
for(const change of [{invoiceViaApp:false},{status:'aanvraag'},{status:'offerte'},{cancelled:true},{delivered:true},{deliveryMethod:'Afhalen in Malden'}])assert.equal(model.businessRouteReceipts([order(change)],'2026-12-07').receipts.length,0);
assert.equal(model.businessRouteReceipts([order({deliveryAddress:''})],'2026-12-07').warnings.length,1);
});
test('multi-day cake order uses exact daily quantities and deadline, never copies the whole order each day',()=>{
const o=order({deliveryDate:'2026-12-08',deliveryDateEnd:'2026-12-10',deliveryWindowType:'range',orderText:'Volgorde aantallen: 6–8p / 18–20p = totaal\nDi 08-12: 2 / 3 = 5 taarten\nDo 10-12: 1 / 4 = 5 taarten\nTotaal: 3 / 7 = 10 taarten\nLevering uiterlijk om 09:30'});
const first=model.businessRouteReceipts([o],'2026-12-08');assert.deepEqual(Array.from(first.receipts[0].lines,x=>x.quantity),['2','3']);assert.equal(first.receipts[0].time,'uiterlijk 09:30');assert.equal(model.businessRouteReceipts([o],'2026-12-09').receipts.length,0);assert.equal(model.businessRouteReceipts([o],'2026-12-10').receipts[0].lines[1].quantity,'4');
const unclear=model.businessRouteReceipts([order({deliveryWindowType:'range',deliveryDateEnd:'2026-12-10'})],'2026-12-08');assert.equal(unclear.receipts.length,0);assert.equal(unclear.warnings.length,1);
const bad=model.businessRouteReceipts([{...o,orderText:o.orderText.replace('3 / 7','3 / 8')}],'2026-12-08');assert.equal(bad.receipts.length,0);assert.equal(bad.warnings.length,1);
});
test('matching Bake-it bon prevents duplicate stop and keeps its identity; other addresses/orders remain',()=>{
const b=model.businessRouteReceipts([order()],'2026-12-07').receipts[0];const bon={...b,id:'61000',receiptNumber:'61000',businessOrderId:undefined};
assert.deepEqual(Array.from(model.mergeBusinessRouteReceipts([bon],[b]),x=>x.id),['61000']);
assert.equal(model.mergeBusinessRouteReceipts([{...bon,deliveryAddress:'Anderstraat 4, 6511 AA Nijmegen'}],[b]).length,2);
assert.equal(model.mergeBusinessRouteReceipts([bon],[b,{...b,id:'second',businessOrderId:'second'}]).length,3);
assert.equal(model.mergeBusinessRouteReceipts([{...bon,fulfillment:'afhalen'}],[b]).length,2);
});
test('unavailable or outdated B2B backend warns instead of silently reporting no orders',async()=>{
for(const data of [{orders:[order({invoiceViaApp:undefined})]},{broken:true}]){const server=load('app/lib/businessRouteReceipts.server.ts',{'./businessRouteReceipts':model},{process:{env:{}},fetch:async()=>({ok:true,json:async()=>data})});const result=await server.readBusinessRouteReceipts('2026-12-07');assert.equal(result.receipts.length,0);assert.equal(result.warnings.length,1);assert.equal(result.available,false);}
const server=load('app/lib/businessRouteReceipts.server.ts',{'./businessRouteReceipts':model},{process:{env:{}},fetch:async()=>({ok:true,json:async()=>({orders:[order()]})})});
assert.equal((await server.readBusinessRouteReceipts('2026-12-07')).available,true);
});

test('confirmed bakery pickups are daily handoff notes, including on the Bake-it day, never a delivery stop or a second receipt',()=>{
  const o=order({status:'offerte',invoiceViaApp:false,deliveryMethod:'Afhalen bij Bakkerij Malden',deliveryAddress:'',
    deliveryDate:'2026-12-14',deliveryDateEnd:'2026-12-17',deliveryWindowType:'range',
    importantNotes:'Private contract detail\nAfhaalplanning 14-12-2026: Rondje Limburg | met Bake-it-bon.\nAfhaalplanning 15-12-2026: Rondje Duiven | zonder Bake-it-bon.',
    orderText:'Volgorde aantallen: 10–12p / 14–16p = totaal\nMa 14-12: 2 / 2 = 4 taarten\nDi 15-12: 2 / 4 = 6 taarten\nTotaal: 4 / 6 = 10 taarten'});
  const monday=model.businessRouteReceipts([o],'2026-12-14'),tuesday=model.businessRouteReceipts([o],'2026-12-15');
  assert.equal(monday.receipts.length+tuesday.receipts.length,0);
  assert.match(monday.pickupNotes[0],/Rondje Limburg · 4 taarten.*2 × 10–12p, 2 × 14–16p.*Gebruik de Bake-it-bon/);
  assert.match(tuesday.pickupNotes[0],/Rondje Duiven · 6 taarten.*Afhalen zonder Bake-it-bon/);
  assert(!JSON.stringify(tuesday).includes('Private contract detail'));
  assert.equal(model.businessRouteReceipts([o],'2026-12-16').pickupNotes.length,0);
  assert.equal(model.businessRouteReceipts([{...o,cancelled:true}],'2026-12-14').pickupNotes.length,0);
  const invalid=model.businessRouteReceipts([{...o,orderText:o.orderText.replace('4 / 6 = 10','3 / 6 = 9')}],'2026-12-15');
  assert.equal(invalid.pickupNotes.length,0); assert.equal(invalid.warnings.length,1);
});
