const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
function load(file){const exports={};new Function('exports','require',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(exports,name=>name.startsWith('@/')?load(name.slice(2)+'.ts'):name.startsWith('.')?load(path.resolve(path.dirname(file),name+'.ts')):require(name));return exports;}
const {businessProductLabel}=load('app/lib/businessProductLabels.ts');
const {businessProductTextParts}=load('app/lib/businessProductPresentation.ts');
const {buildB2BOrderPrintData}=load('app/sinterklaas/b2b/orderPrintData.ts');
for(const [input,expected] of require('./fixtures/b2b-product-labels.json'))test(input,()=>{
 assert.equal(businessProductLabel(input),expected);
 assert.equal(businessProductLabel(expected),expected,'Formatting multiple display layers is idempotent');
 assert.equal(businessProductTextParts(input).map(p=>p.text).join(''),expected);
});
test('chosen labels retain row-specific wrapping and prices without mutating saved products',()=>{
 const desc='Amandelletter & gevulde staven · Gevulde speculaasstaaf';
 const order={id:'variant-test',customerName:'Voorbeeld',deliveryMethod:'Afhalen bij Strik Daalseweg',deliveryAddress:'',letterLines:[],letterOrderText:'',orderText:'',packaging:'',logo:'',textInstructions:''};
 const parsed={delivery:'3 december',productLines:[{productId:'staaf',quantity:11,description:desc},{productId:'staaf',quantity:2,description:'Amandelletter & gevulde staven · Gevulde amandelstaaf'}],otherText:`Bij 11 × ${desc}: inclusief cadeaupapier (€ 0,25 incl. btw per letter)`};
 const before=JSON.stringify({order,parsed}); const result=buildB2BOrderPrintData(order,parsed);
 assert.equal(result.lines[0].description,'Gevulde speculaasstaaf');
 assert.equal(result.lines[1].description,'Gevulde amandelstaaf');
 assert.deepEqual(result.lines[0].instructions,['Apart in cadeaupapier']);
 assert.deepEqual(result.lines[1].instructions,[]);
 assert.deepEqual(result.lines.map(r=>r.quantity),[11,2]);
 assert.equal(JSON.stringify({order,parsed}),before);
});
