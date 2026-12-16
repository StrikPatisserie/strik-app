const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(file,imports={},expose='') {
 const exports={};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
 vm.runInNewContext(code+'\n'+expose,{exports,require:name=>name==='next/dynamic'?{default:()=>()=>null}:imports[name]||{},Date,Map,Set,URL,Intl});
 return exports;
}
const dates=load('app/lib/businessOrderDeliveries.ts');
const values=load('app/lib/businessReceiptValue.ts',{'./businessOrderDeliveries':dates});
const dashboard=load('app/bakkerij/logistiek/BakkerijLogistiekDashboard.tsx',{'../../lib/businessReceiptValue':values,'./routeHistory':load('app/bakkerij/logistiek/routeHistory.ts')},'exports.totals=dayPlanWithReceiptTotals;exports.stats=buildStats;exports.batchWarning=batchWarningFor;');
const order=(extra={})=>({id:'works',customerName:'B2Works / FoodWerk – eindejaarstaarten 2026',status:'akkoord',deliveryDate:'2026-12-08',deliveryDateEnd:'2026-12-15',deliveryWindowType:'range',...extra});
const receipt=(customer,value,extra={})=>({id:customer,receiptNumber:'123',customer,value,tags:[],time:'12:00',address:'',deliveryAddress:'',fulfillment:'bezorgen',route:'',note:'',internalNote:'',customerNote:'',lines:[],...extra});

test('bon value omits B2B in Bake-it and app routes, keeping receipts and operational pressure',()=>{
 const orders=values.businessValueExclusions([order(),order({id:'ccc',customerName:'CCC Projects b.v. – eindejaarstaarten 2026',status:'offerte'})],'2026-12-09');
 const receipts=[receipt('Winkelklant',100),receipt('B2Works B.V.',3000),receipt('CCC Projects & Engeneering',75,{fulfillment:'afhalen'}),receipt('ProRail',200,{businessOrderId:'pro'}),receipt('Winkel',500,{tags:['intern']}),receipt('IJs',50,{tags:['ijs']})];
 const before=JSON.stringify(receipts);
 const plan=dashboard.totals({date:'2026-12-09'},receipts,orders);
 assert.equal(plan.bonValue,100);assert.equal(plan.orderValue,3375);assert.equal(plan.orderCount,6);assert.equal(plan.orderPressure,'middel');
 assert.equal(JSON.stringify(receipts),before);
 const stats=dashboard.stats(plan,{assortedPastry:0,petitFours:0,marzipanAndCreamCakes:0});
 assert.equal(stats[0].value.replace(/\s/g,''),'€100');assert.equal(stats[0].alert,false);assert.equal(stats[1].value,'6');
});

test('customer recognition uses the date and whole trading name, not unrelated substrings',()=>{
 const orders=values.businessValueExclusions([order()],'2026-12-09');
 for(const name of ['B2Works B.V.','FoodWerk'])assert.equal(values.isBusinessReceiptForValue(receipt(name,10),orders),true,name);
 for(const name of ['B2Worksman','FoodWerkman','Works','Particuliere klant'])assert.equal(values.isBusinessReceiptForValue(receipt(name,10),orders),false,name);
 assert.equal(values.isBusinessReceiptForValue(receipt('B2Works',10),values.businessValueExclusions([order()],'2026-12-16')),false);
 assert.equal(values.isBusinessReceiptForValue(receipt('CCC Onderwijs',10),[{id:'ccc',company:'CCC Projects b.v. – taarten'}]),false);
});

test('completed and pickup B2B orders stay excluded; cancelled or undated orders do not classify receipts',()=>{
 const orders=values.businessValueExclusions([order({delivered:true,deliveryMethod:'Afhalen'}),order({id:'cancelled',cancelled:true}),order({id:'rejected',status:'afgewezen'}),order({id:'undated',deliveryDate:''}),null],'2026-12-09');
 assert.deepEqual(Array.from(orders,o=>o.id),['works']);
 assert.deepEqual(Object.keys(orders[0]).sort(),['company','id']);
});

test('explicit B2B markers work without a matching list and ordinary totals stay unchanged',()=>{
 for(const extra of [{businessOrderId:'order'},{tags:['B2B']},{receiptNumber:'B2B 123'}])assert.equal(values.isBusinessReceiptForValue(receipt('Klant',40,extra),[]),true);
 const plan=dashboard.totals({date:'2026-12-09'},[receipt('Klant',42.5),receipt('Nog een klant',57.5)]);
 assert.equal(plan.bonValue,100);assert.equal(plan.orderValue,100);assert.equal(plan.orderCount,2);
});


test('the ice season switch only controls the IJs/tempex metric', () => {
 const plan = { date: '2026-12-16', orderValue: 100, orderCount: 6, iceTubs: 4, tempexBoxes: 2 };
 const totals = { assortedPastry: 0, petitFours: 0, marzipanAndCreamCakes: 0 };
 const open = dashboard.stats(plan, totals, true);
 const closed = dashboard.stats(plan, totals, false);
 assert.equal(open.find(stat => stat.label === 'IJs/tempex').value, '4 / 2');
 assert.deepEqual(closed, open.filter(stat => stat.label !== 'IJs/tempex'));
});

test('Dagstart only warns when the expected receipts are missing or a read or upload failed', () => {
 const warning = dashboard.batchWarning;
 assert.equal(warning('ready', 'definitief', true, ''), '');
 assert.equal(warning('ready', 'prognose', false, ''), '');
 assert.equal(warning('ready', 'historie', false, ''), '');
 for (const state of ['idle', 'loading']) assert.equal(warning(state, undefined, true, ''), '');
 for (const status of [undefined, 'prognose', 'wacht']) {
   assert.equal(warning('ready', status, true, ''), 'Definitieve bonnen ontbreken.');
 }
 assert.equal(warning('ready', undefined, false, ''), 'Nog geen bonnen ingeladen.');
 assert.equal(warning('error', 'definitief', true, ''), 'Bonnen ophalen is niet gelukt.');
 assert.equal(warning('ready', undefined, true, 'PDF is onleesbaar.'), 'PDF is onleesbaar.');
});
