const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),ts=require('typescript');
function loader(globals={}){const cache={};return function load(file){file=path.resolve(file);if(cache[file])return cache[file];const exports=cache[file]={};let source=fs.readFileSync(file,'utf8');if(file.endsWith('SinterklaasB2BClient.tsx'))source+='\nexport {workOverviewEntry, orderedLogoQuantity, parseOrderText};';vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,Intl,Date,Map,Set,URL,URLSearchParams,process:{env:{}},...globals,require(name){if(name.endsWith('.css'))return{default:{}};if(name==='next/link'||name==='next/image')return{default:'a'};if(name.startsWith('.')||name.startsWith('@/')){const base=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name),target=['.ts','.tsx'].map(ext=>base+ext).find(fs.existsSync);if(target)return load(target);}return require(name);}});return exports;};}
const load=loader(),work=load('app/sinterklaas/b2b/workOverview.ts'),api=load('app/sinterklaas/sinterklaasApi.ts');
const {workOverviewEntry}=load('app/sinterklaas/b2b/SinterklaasB2BClient.tsx');
const options={from:'2026-11-25',year:'2026',season:'all',generatedAt:'2026-11-25T09:30:00Z',includeUndated:true,internalNotes:true};
function order(fields={}){return api.normalizeB2BOrder({id:'one',year:'2026',season:'sint',customerName:'Bakkerij klant',status:'akkoord',deliveryWindowType:'date',deliveryDate:'2026-11-25',orderText:'PRODUCTEN EN PRIJS\n20 × Pakket op maat · € 20,00 p.s. ex btw · € 400,00',...fields});}
const rows=(orders,opts={})=>work.workOverviewRows(orders.map(workOverviewEntry),{...options,...opts});
test('includes today, made and packed orders until delivered; excludes older dates and unconfirmed orders',()=>{
 const variants=[{}, {id:'made',productionDone:true}, {id:'packed',packed:true}, {id:'future',deliveryDate:'2026-12-01'},
 {id:'past',deliveryDate:'2026-11-24'},{id:'delivered',delivered:true},{id:'cancelled',cancelled:true},{id:'quote',status:'offerte'},
 {id:'request',status:'aanvraag'},{id:'rejected',status:'afgewezen'},{id:'historie-test'},{id:'old-year',year:'2025'}].map(order);
 assert.deepEqual(Array.from(rows(variants),x=>x.order.id),['made','one','packed','future']);
});
test('ongoing ranges and ISO weeks are included; unknown dates are separate and all seasons are supported',()=>{
 const orders=[order({id:'range',deliveryWindowType:'range',deliveryDate:'2026-11-23',deliveryDateEnd:'2026-11-27'}),
 order({id:'week',deliveryWindowType:'week',deliveryDate:'',deliveryWeek:'2026-W48'}),
 order({id:'past-week',deliveryWindowType:'week',deliveryWeek:'2026-W47'}),order({id:'unknown',deliveryDate:''}),
 order({id:'christmas',season:'kerst'}),order({id:'both',season:'sint-kerst'})];
 const found=rows(orders);assert.equal(found.length,5);assert.equal(found.at(-1).order.id,'unknown');
 assert.equal(found.find(row=>row.order.id==='week').window.end,'2026-11-29');
 assert.deepEqual(Array.from(rows(orders,{season:'kerst'}),row=>row.order.id),['both','christmas']);
 assert.equal(rows(orders,{from:'invalid'}).length,0);
 assert.equal(work.workOverviewToday(new Date('2026-11-24T23:30:00Z')),'2026-11-25');
});
test('package and separate chocolate production retain independent progress and packing instructions',()=>{
 const o=order({department:'beide',productionDone:true,letterProductionDone:false,packed:false,
 letterLines:[{id:'package:1',letter:'G',quantity:20,chocolate:'wit',style:'spuit',size:'klein',exceptions:['notenvrij'],withLogo:true}],
 packaging:'Ieder pakket apart in cadeaupapier',importantNotes:'Eén doos apart houden',textInstructions:'Graag rood lint',deliveryMethod:'Bezorgen',deliveryAddress:'Voorbeeldstraat 3'});
 const before=JSON.stringify(o),entry=workOverviewEntry(o);
 assert.equal(entry.made,false);assert.equal(entry.hasLetters,true);assert.equal(entry.lettersMade,false);
 const ready=workOverviewEntry({...o,productionChecklistReady:true});assert.equal(ready.made,true);assert.equal(ready.lettersMade,true);
 const compact=work.compactWorkRow(rows([o])[0],options),text=JSON.stringify(compact);
 for(const label of ['Gemaakt','Ingepakt','Letters'])assert(compact.states.some(state=>state.label===label&&!state.done));
 for(const expected of ['cadeaupapier','Eén doos apart houden','rood lint','Voorbeeldstraat 3','G · wit spuit · klein','notenvrij','Inbegrepen in de pakketten'])assert(text.includes(expected),expected);
 assert.equal(JSON.stringify(o),before);
});

test('inclusive end dates, invalid ranges, undated opt-in and overlapping weeks are handled explicitly',()=>{
 const orders=[order({id:'first'}),order({id:'last',deliveryDate:'2026-11-27'}),order({id:'after',deliveryDate:'2026-11-28'}),order({id:'undated',deliveryDate:''}),order({id:'overlap',deliveryWindowType:'range',deliveryDate:'2026-11-23',deliveryDateEnd:'2026-11-26'})];
 assert.deepEqual(Array.from(rows(orders,{to:'2026-11-27',includeUndated:false}),row=>row.order.id),['overlap','first','last']);
 assert.equal(rows(orders,{to:'2026-11-24'}).length,0);
 assert.equal(rows(orders,{to:'invalid'}).length,0);
 assert.equal(rows(orders,{from:'2026-02-30'}).length,0);
 assert.equal(work.workOverviewEnd('2026-11-25'),'2026-12-01');
 assert.equal(rows(orders,{to:'2026-11-27',includeUndated:true}).at(-1).order.id,'undated');
});

test('equal letter variants collapse without merging different diets, decorations or instructions',()=>{
 const o=order({letterLines:['A','B','C'].map((letter,i)=>({id:String(i),letter,quantity:i+1,chocolate:'melk',style:'spuit',size:'klein',exceptions:i===2?['vegan']:[],withLogo:true,decoration:i===2?'Pure chocolade':''})),packaging:'Alles apart in cadeaupapier verpakken.'});
 const entry=rows([o])[0];const compact=work.compactWorkRow(entry,options);
 assert(compact.products.some(text=>text.includes('3× melk spuit · klein · eigen logo: 1× A, 2× B')));
 assert(compact.products.some(text=>text.includes('vegan')&&text.includes('3× C')&&text.includes('Pure chocolade')));
 assert.equal(compact.notes.filter(text=>text==='Apart in cadeaupapier').length,1);
 assert(!compact.products.some(text=>text.includes('Apart in cadeaupapier')));
 entry.data.lines.find(line=>line.description.startsWith('A ·')).instructions=['Rood lint'];entry.data.lines.find(line=>line.description.startsWith('B ·')).instructions=['Blauw lint'];
 const split=work.compactWorkRow(entry,options);
 assert(split.products.some(text=>text.includes('1× A')&&text.includes('Rood lint')));
 assert(split.products.some(text=>text.includes('2× B')&&text.includes('Blauw lint')));
});

test('work instructions are retained while internal notes are optional, and no text is treated as HTML',()=>{
 const entry=rows([order({customerName:'<img src=x> & Klant',importantNotes:'Interne administratie',textInstructions:'Niet glutenvrij. Laatste instructie',packaging:'Rood lint'})])[0];
 const compact=work.compactWorkRow(entry,{...options,internalNotes:false});
 assert.equal(compact.customer,'<img src=x> & Klant');
 assert(compact.notes.some(text=>text.includes('Niet glutenvrij. Laatste instructie')));
 assert(compact.notes.includes('Rood lint'));
 assert(!compact.notes.some(text=>text.includes('Interne administratie')));
 assert(work.compactWorkRow(entry,options).notes.includes('Intern: Interne administratie'));
});

const {createCanvas}=require('@napi-rs/canvas');
const {PDFDocument,PDFName}=require('pdf-lib');
let drawn=[];
const canvasDocument={createElement(tag){assert.equal(tag,'canvas');const canvas=createCanvas(1,1),ctx=canvas.getContext('2d'),draw=ctx.fillText.bind(ctx);ctx.fillText=(text,x,y)=>{drawn.push({text,x,y});draw(text,x,y);};return canvas;}};
const pdfPrint={};
new Function('exports','require','document',ts.transpileModule(fs.readFileSync('app/sinterklaas/b2b/workOverviewPdf.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(pdfPrint,name=>name==='./workOverview'?work:require(name),canvasDocument);
test('a representative delivery range fits in two fixed A4 pages with complete instructions',async()=>{
 drawn=[];
 const entries=rows(Array.from({length:22},(_,i)=>order({id:`order-${i}`,customerName:`Klant ${i+1}`,packaging:'Ieder pakket apart in cadeaupapier',textInstructions:'Graag een rood lint',letterLines:[{id:'letter',letter:'G',quantity:20,chocolate:'melk',style:'spuit',size:'klein',exceptions:[],withLogo:true}]})));
 const result=await pdfPrint.createWorkOverviewPdf(entries,{...options,to:'2026-12-01',internalNotes:false});
 const bytes=new Uint8Array(await result.blob.arrayBuffer()),pdf=await PDFDocument.load(bytes);
 assert(result.pages<=2);assert.equal(result.pages,pdf.getPageCount());assert.equal(result.previews.length,result.pages);assert(result.fontSize>=8);
 for(const page of pdf.getPages()){assert(Math.abs(page.getWidth()-210*72/25.4)<.001);assert(Math.abs(page.getHeight()-297*72/25.4)<.001);}
 assert.equal(pdf.catalog.get(PDFName.of('ViewerPreferences')).toString().includes('/PrintScaling /None'),true);
 for(let i=1;i<=22;i++)assert(drawn.some(line=>line.text===`Klant ${i}`));
 assert(drawn.some(line=>line.text.includes('rood lint')));
 assert(drawn.some(line=>line.text.includes('cadeaupapier')));
 if(process.env.PRINT_QA_OUTPUT)fs.writeFileSync('/private/tmp/b2b-range-qa.pdf',bytes);
});
test('long custom orders continue across pages with no clipping or lost final instructions',async()=>{
 drawn=[];
 const entry=rows([order({customerName:'Lang maatwerk'})])[0];
 entry.data.lines=Array.from({length:180},(_,i)=>({quantity:i+1,description:`Onderdeel-${i} met speciale samenstelling voor het pakket en een lange productomschrijving.`}));
 entry.data.notes=['Laatste instructie ALTIJD apart verpakken'];
 const result=await pdfPrint.createWorkOverviewPdf([entry],options);
 assert(result.pages>2);assert(result.fontSize>=8);
 for(let i=0;i<180;i++)assert(drawn.some(line=>line.text.includes(`Onderdeel-${i} `)),`item ${i}`);
 assert(drawn.some(line=>line.text.includes('Laatste instructie ALTIJD apart verpakken')));
 assert(drawn.some(line=>line.text.includes('(vervolg)')));
 for(const line of drawn.filter(line=>line.text.includes('Onderdeel-')))assert(line.y+10<297*72/25.4-35);
});

test('payment selection defaults to invoice and prints the no-invoice warning for store payments',()=>{
 for(const paidInStore of [undefined,false,true]){
  const current=order({paidInStore});
  assert.equal(current.paidInStore,paidInStore===true);
  assert.equal(work.compactWorkRow(rows([current])[0],options).payment,paidInStore?'Al betaald · geen factuur':'Op factuur');
 }
});

test('webshop source and payment remain independent in filters and printed work status',()=>{
 const handling=load('app/sinterklaas/b2b/handling.ts');
 for (const fromWebshop of [false,true]) for (const paidInStore of [false,true]) for (const entered of [false,true]) {
  const o=order({fromWebshop,paidInStore,entered});
  assert.equal(o.fromWebshop,fromWebshop);
  assert.equal(handling.b2bNeedsEntry(o),!fromWebshop&&!entered);
  assert.equal(handling.b2bNeedsInvoice(o),!fromWebshop&&!paidInStore);
  assert.equal(handling.b2bPaymentLabel(o),paidInStore?'Al betaald':fromWebshop?'Nog betalen in winkel':'Op factuur');
  const compact=work.compactWorkRow(rows([o])[0],options);
  assert.equal(compact.states[0].done,fromWebshop||entered);
  assert.equal(compact.states[0].label,fromWebshop?'Via webshop':'Bake-it');
  assert(JSON.stringify(compact).includes(handling.b2bPaymentLabel(o)));
 }
 assert.equal(order().fromWebshop,false);
});

test('store payment is a pending transaction, not a pending invoice or a paid order',()=>{
 const handling=load('app/sinterklaas/b2b/handling.ts');
 const o=order({paymentMethod:'store',paidInStore:false,entered:false});
 assert.equal(o.paymentMethod,'store');assert.equal(handling.b2bNeedsStorePayment(o),true);
 assert.equal(handling.b2bNeedsInvoice(o),false);assert.equal(handling.b2bNeedsEntry(o),true);
 assert.match(handling.b2bPaymentHint(o),/Transactie klaarzetten/);
 assert.equal(work.compactWorkRow(rows([o])[0],options).payment,'Nog betalen in winkel · geen factuur');
 assert.equal(handling.b2bNeedsStorePayment({...o,paidInStore:true}),false);
});

test('app invoices are completed for Bake-it entry while ordinary invoice orders remain pending', () => {
 const handling = load('app/sinterklaas/b2b/handling.ts');
 for(const [fields,needs,label] of [[{invoiceViaApp:true},false,'Factuur via app'],[{paymentMethod:'invoice'},true,'Bake-it'],[{fromWebshop:true},false,'Via webshop']]) {
   const o=order({...fields,entered:false});
   assert.equal(handling.b2bNeedsEntry(o),needs);
   const state=work.compactWorkRow(rows([o])[0],options).states[0];
   assert.equal(state.label,label); assert.equal(state.done,!needs);
 }
});

test('inclusive prices use snapshot VAT rates, corrected gross values and exact invoice total',()=>{
 const {entryPrices}=load('app/sinterklaas/b2b/entryPrices.ts');
 const e={id:'one',rows:[{description:'Gebak',unit:2666,total:85312,quantity:32}],notes:'',total:85312};
 assert.equal(entryPrices(e,null).rows[0].unitIncl,2906);
 assert.equal(entryPrices(e,null).gross,92990);
 const populated=entryPrices(e,{orderId:'one',billing:{net:16972,gross:18500,rows:[
   {description:'Bon 15',quantity:11,unit:137636,net:15138,vat:9,unitGross:150000},
   {description:'Bon 5',quantity:4,unit:45850,net:1834,vat:9,unitGross:50000}]}});
 assert.equal(populated.gross,18500);assert.deepEqual(Array.from(populated.rows,r=>r.unitIncl),[1500,500]);
 const mixed=entryPrices(e,{orderId:'one',billing:{net:2000,gross:2210,rows:[{description:'A',quantity:1,unit:100000,net:1000,vat:0},{description:'B',quantity:1,unit:100000,net:1000,vat:21}]}});
 assert.deepEqual(Array.from(mixed.rows,r=>r.unitIncl),[1000,1210]);
 const missing=entryPrices({...e,total:null,rows:[{description:'Onbekend',unit:null,total:null}]},null);
 assert.equal(missing.gross,null);assert.equal(missing.rows[0].unitIncl,null);
});

test('logo print totals only count ordered pieces with a logo, including letters inside a custom package',()=>{
 const {orderedLogoQuantity,parseOrderText}=load('app/sinterklaas/b2b/SinterklaasB2BClient.tsx');
 const o=order({logo:'Eigen logo volgens orderregels',orderText:'PRODUCTEN EN PRIJS\n32 × Xmas marsepeintaart · eigen logo · € 26,66 p.s. ex btw · € 853,12 · logo € 4,00 p.s. ex btw inbegrepen\n10 × Stollen · € 15,00 p.s. ex btw · € 150,00'});
 assert.equal(orderedLogoQuantity(o,parseOrderText(o.orderText).productLines),32);
 const list=[{id:'one',quantity:11,withLogo:true},{id:'two',quantity:3,withLogo:false},{id:'package:p',quantity:4,withLogo:true}];
 assert.equal(orderedLogoQuantity({...o,letterLines:list},[{productId:'chocoladeletter',withLogo:true,quantity:11}]),15);
 assert.equal(orderedLogoQuantity({...o,letterLines:[],orderText:'Logo afstemmen'},[]),null);
 assert.equal(orderedLogoQuantity({...o,logo:'',letterLines:[],orderText:''},[]),0);
});

test('app invoicing filter and delivery warnings follow the invoice record, independently of other checkboxes', () => {
  const {appInvoiceBadge}=load('app/sinterklaas/b2b/handling.ts');
  const {matchesB2BStatusFilter}=load('app/sinterklaas/b2b/SinterklaasB2BClient.tsx');
  const active=order({invoiceViaApp:true});
  for(const [state,delivered,label] of [
    ['draft',false,'✓ Facturatie via app'], ['draft',true,'! Factuur nog te versturen'],
    ['scheduled',true,'! Factuur nog te versturen'], ['issued',true,'! Factuur nog te versturen'],
    ['sending',true,'! Verzending controleren'], ['failed',true,'! Versturen mislukt'],
    ['sent',false,'✓ Factuur verstuurd'], ['sent',true,'✓ Factuur verstuurd'],
  ]){
    const value=order({...active,appInvoiceState:state,delivered,entered:true,paidInStore:true});
    assert.equal(matchesB2BStatusFilter(value,'facturatie-via-app'),true);
    assert.equal(appInvoiceBadge(value).label,label);
  }
  assert.equal(appInvoiceBadge(order({invoiceViaApp:false,delivered:true})),null);
  assert.equal(matchesB2BStatusFilter(order({paymentMethod:'invoice'}),'facturatie-via-app'),false);
  assert.equal(matchesB2BStatusFilter(order({paymentMethod:'invoice'}),'op-factuur'),true);
  assert.equal(appInvoiceBadge(order({...active,delivered:true,appInvoiceState:'invalid'})).tone,'active');
  assert.equal(appInvoiceBadge(order({...active,delivered:true,cancelled:true,appInvoiceState:'draft'})).tone,'active');
});
