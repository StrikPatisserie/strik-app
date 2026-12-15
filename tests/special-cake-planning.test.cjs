const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
function load(file,imports={}) { const exports={}; vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:n=>imports[n]||{},Date,Intl,URL,Request,Response}); return exports; }
const planning=load('app/productie/planning.ts'), cakes=load('app/productie/specialCakePlanning.ts',{'./planning':planning});
const base={id:'cake',year:'2026',customerName:'CCC Projects b.v.',contactName:'',status:'offerte',cancelled:false,productionDone:false,deliveryDate:'2026-12-08',deliveryDateEnd:'2026-12-18',deliveryMethod:'Afhalen bij Bakkerij Malden',deliveryAddress:'',importantNotes:'Vroeg afhalen',invoiceEmail:'private@example.invalid',price:999};
const ccc={...base,orderText:`Volgorde aantallen: 10–12p / 14–16p / 20–22p / 25p / 50p = totaal taarten.
08-12: 1 / 1 / 3 / 0 / 0 = 5 taarten (85 personen).
09-12: 2 / 0 / 0 / 0 / 0 = 2 taarten (20 personen).
10-12: 3 / 1 / 3 / 0 / 1 = 8 taarten (155 personen).
11-12: 2 / 0 / 0 / 1 / 0 = 3 taarten (45 personen).
14-12: 1 / 2 / 0 / 0 / 0 = 3 taarten (40 personen).
15-12: 1 / 2 / 3 / 0 / 0 = 6 taarten (100 personen).
16-12: 2 / 0 / 1 / 0 / 0 = 3 taarten (40 personen).
17-12: 2 / 1 / 2 / 0 / 0 = 5 taarten (75 personen).
18-12: 1 / 1 / 0 / 0 / 0 = 2 taarten (25 personen).
Totaal: 15 / 8 / 12 / 1 / 1 = 37 taarten, 585 personen.`};
const b2={...base,id:'b2',customerName:'B2Works / FoodWerk',status:'akkoord',deliveryMethod:'Bezorgen',deliveryDateEnd:'2026-12-15',deliveryAddress:'B2Works\nTestadres\nNijmegen\nUiterlijk 09:30',importantNotes:'Oranje marsepein; rechthoekige print; beide logo’s volledig zichtbaar. Factuur private@example.invalid €999.',orderText:`Volgorde aantallen: 6–8p / 10–12p / 18–20p = totaal.
Di 08-12: 1 / 5 / 5 = 11 taarten.
Wo 09-12: 3 / 4 / 3 = 10 taarten.
Do 10-12: 4 / 1 / 6 = 11 taarten.
Vr 11-12: 0 / 2 / 4 = 6 taarten.
Ma 14-12: 0 / 3 / 0 = 3 taarten.
Di 15-12: 2 / 1 / 2 = 5 taarten.
Totaal: 10 / 16 / 20 = 46 taarten.
08-12: 1 / 5 / 5 = 11 taarten. Per-klant lijst mag niet dubbel meetellen.`};
const milien={...base,id:'milien',customerName:'Sint Anna Orthodontistenpraktijk',contactName:'Milien de Waard - Phan',deliveryDate:'',deliveryDateEnd:'',orderText:'PRODUCT\nCirca 45 feestelijke seizoensvlaaien, formaat 10–12 personen per vlaai.\n\nLEVERING — VERSPREID PER DAG\nWEEK 51 ÉN BEGIN WEEK 52 van 2026.\nGEEN LEVERING OP VRIJDAG.\n\nKERSTKAARTJES\nKaartje toevoegen.'};
test('current multi-day cake tables are counted exactly once on their own days and weeks',()=>{
 const week=cakes.specialCakeWeek([ccc,b2,milien],'2026-12-07');assert.equal(week.days.length,8);assert.equal(week.days.filter(d=>d.customer==='CCC').reduce((s,d)=>s+d.total,0),18);assert.equal(week.days.filter(d=>d.customer==='B2Works').reduce((s,d)=>s+d.total,0),38);assert.equal(week.notices.length,0);
 const next=cakes.specialCakeWeek([ccc,b2,milien],'2026-12-14');assert.equal(next.days.reduce((s,d)=>s+d.total,0),27);assert.equal(next.notices.length,1);
 assert.equal(week.days.find(d=>d.customer==='CCC'&&d.date==='2026-12-10').sizes.find(s=>s.size==='50p').quantity,1);
 assert.equal(week.days.some(d=>d.date==='2026-12-07'),false);
});
test('period-only order remains an attention item; no invented daily quantities or Friday production',()=>{
 for(const week of ['2026-12-14','2026-12-21']){const result=cakes.specialCakeWeek([milien],week);assert.equal(result.days.length,0);assert.equal(result.notices.length,1);assert.match(result.notices[0].message,/Circa 45.*10–12p/);assert.match(result.notices[0].message,/geen vrijdag/);assert.equal(result.notices[0].colour,'green');}
 assert.equal(cakes.specialCakeWeek([milien],'2027-12-20').notices.length,0);
 const friday={...milien,deliveryDate:'2026-12-18',orderText:'GEEN LEVERING OP VRIJDAG.\nVolgorde aantallen: 10–12p = totaal.\nVr 18-12: 45 = 45 taarten.\nTotaal: 45 = 45 taarten.'};
 const result=cakes.specialCakeWeek([friday],'2026-12-14');assert.equal(result.days.length,0);assert.equal(result.notices.length,1);
});
test('wrong totals, missing totals, invalid dates and duplicate dates cannot yield a partial production schedule',()=>{
 for(const text of [ccc.orderText.replace('= 8 taarten','= 9 taarten'),ccc.orderText.replace('Totaal: 15','Totaal: 16'),ccc.orderText.split('Totaal:')[0],ccc.orderText.replace('09-12:','08-12:'),ccc.orderText.replace('09-12:','31-11:'),b2.orderText.replace('Di 08-12:','Wo 08-12:')]){
  const result=cakes.specialCakeWeek([{...ccc,orderText:text}],'2026-12-07');assert.equal(result.days.length,0);assert.equal(result.notices.length,1);
 }
});
test('latest order changes flow through, cancellations disappear, and production sees no financial or contact data',()=>{
 const result=cakes.specialCakeWeek([ccc,b2],'2026-12-07');assert(result.days.filter(d=>d.customer==='CCC').every(d=>d.provisional));assert(result.days.filter(d=>d.customer==='B2Works').every(d=>!d.provisional));
 assert.match(result.days.find(d=>d.customer==='B2Works').handoff,/09:30/);assert(result.days.find(d=>d.customer==='B2Works').notes.includes('Rechthoekige print'));
 assert(!JSON.stringify(result).includes('private@example.invalid'));assert(!JSON.stringify(result).includes('999'));
 assert.equal(cakes.specialCakeWeek([{...ccc,cancelled:true},{...b2,status:'afgewezen'}],'2026-12-07').days.length,0);
 const updated={...ccc,status:'akkoord',orderText:ccc.orderText.replace('08-12: 1 / 1 / 3 / 0 / 0 = 5','08-12: 2 / 1 / 3 / 0 / 0 = 6').replace('Totaal: 15 / 8 / 12 / 1 / 1 = 37','Totaal: 16 / 8 / 12 / 1 / 1 = 38')};
 const changed=cakes.specialCakeWeek([updated],'2026-12-07').days[0];assert.equal(changed.total,6);assert.equal(changed.provisional,false);
});
test('a dated pickup exception and pending size proposal stay on their own days',()=>{
 const order={...ccc,deliveryDate:'2026-12-07',importantNotes:'Dinsdag t/m vrijdag vroeg afhalen.\nAfhalen 07-12: vanaf 10:00.\nMatenvoorstel 08-12: akkoord CCC nodig.',orderText:ccc.orderText.replace('08-12: 1','07-12: 0 / 0 / 0 / 1 / 0 = 1 taarten.\n08-12: 1').replace('Totaal: 15 / 8 / 12 / 1 / 1 = 37','Totaal: 15 / 8 / 12 / 2 / 1 = 38')};
 const result=cakes.specialCakeWeek([order],'2026-12-07');assert.equal(result.notices.length,0);
 const mon=result.days.find(d=>d.date==='2026-12-07'),tue=result.days.find(d=>d.date==='2026-12-08'),wed=result.days.find(d=>d.date==='2026-12-09');
 assert.equal(mon.handoff,'Afhalen vanaf 10:00');assert(!mon.notes.includes('Matenvoorstel · akkoord CCC nodig'));
 assert.equal(tue.handoff,'Vroeg afhalen · Malden');assert(tue.notes.includes('Matenvoorstel · akkoord CCC nodig'));assert(!wed.notes.includes('Matenvoorstel · akkoord CCC nodig'));
 const invalid=cakes.specialCakeWeek([{...order,importantNotes:order.importantNotes.replace('10:00','25:90')}],'2026-12-07');assert(!invalid.days.some(d=>d.handoff.includes('25:90')));
});
const access=load('app/lib/auth/access.ts');
test('Van Eldik shows the quoted cakes once on each delivery date, with operational details only',()=>{
 const order={...base,id:'eldik',customerName:'Van Eldik & Van Eldik Notarissen',deliveryDate:'2026-12-16',deliveryDateEnd:'2026-12-17',deliveryMethod:'Bezorgen',deliveryAddress:'Van Eldik\nRijksweg 66\n6581 EP Malden',importantNotes:'Logo €4 nog navragen. private@example.invalid',logo:'Voorlopig zonder logo geoffreerd.',orderText:`31 × Xmas marsepeintaart 6–8 personen · chipolata · € 22,66 p.s. ex btw · € 702,46
Alle taarten met chipolatavulling in de standaard groene XMAS-uitvoering.
Volgorde aantallen: 6–8p = totaal taarten.
Wo 16-12: 16 = 16 taarten.
Do 17-12: 15 = 15 taarten.
Totaal: 31 = 31 taarten.`};
 const week=cakes.specialCakeWeek([order],'2026-12-14');
 assert.equal(week.notices.length,0);
 assert.deepEqual(JSON.parse(JSON.stringify(week.days.map(d=>({date:d.date,total:d.total,sizes:d.sizes})))),[
  {date:'2026-12-16',total:16,sizes:[{size:'6–8p',quantity:16}]},
  {date:'2026-12-17',total:15,sizes:[{size:'6–8p',quantity:15}]},
 ]);
 assert(week.days.every(d=>d.customer==='Van Eldik'&&d.colour==='purple'&&d.provisional));
 assert(week.days.every(d=>d.notes.includes('Chipolatavulling')&&d.notes.some(n=>n.includes('Groene XMAS'))&&d.notes.some(n=>n.includes('zonder logo'))));
 assert(week.days.every(d=>d.handoff==='Leveren · tijd afstemmen'));
 assert(!JSON.stringify(week).includes('€'));assert(!JSON.stringify(week).includes('private@example.invalid'));
 assert.equal(cakes.specialCakeWeek([order],'2026-12-07').days.length,0);
 assert.equal(cakes.specialCakeWeek([{...order,cancelled:true}],'2026-12-14').days.length,0);
 assert(cakes.specialCakeWeek([{...order,status:'akkoord'}],'2026-12-14').days.every(d=>!d.provisional));
 assert.equal(cakes.specialCakeWeek([{...order,orderText:'31 kerststollen'}],'2026-12-14').days.length,0);
});
test('updated Van Eldik finish and daily quantities reach both production cards', () => {
  const order = {
    ...base, customerName: 'Van Eldik & Van Eldik Notarissen', logo: 'Eigen logo volgens orderregels',
    orderText: [
      '32 × Xmas marsepeintaart 6–8 personen · chipolata',
      'Bordeauxrode marsepein en chipolatavulling. Eigen logo op elke taart.',
      'Volgorde aantallen: 6–8p = totaal taarten.',
      'Wo 16-12: 16 = 16 taarten.',
      'Do 17-12: 16 = 16 taarten.',
      'Totaal: 32 = 32 taarten.',
    ].join('\n'),
  };
  const week = cakes.specialCakeWeek([order], '2026-12-14');
  assert.equal(week.notices.length, 0);
  assert.deepEqual(Array.from(week.days, d => [d.date, d.total]), [['2026-12-16', 16], ['2026-12-17', 16]]);
  for (const day of week.days) assert.deepEqual(Array.from(day.notes), ['Chipolatavulling', 'Bordeauxrode marsepein', 'Eigen logo op elke taart']);
});
const prodAccess=load('app/productie/access.ts',{'../lib/auth/access':access,'./planning':planning});
function api(profile,fail=false){let reads=0;return{reads:()=>reads,route:load('app/api/productie/special-cakes/route.ts',{'@/app/lib/auth/session':{getCurrentProfile:async()=>profile},'@/app/productie/access':prodAccess,'@/app/productie/planning':planning,'@/app/productie/specialCakePlanning':cakes,'@/app/sinterklaas/sinterklaasServerApi':{loadProductionB2BOrders:async()=>{reads++;if(fail)throw Error('private upstream token');return[ccc,b2];}}})};}
test('production endpoint checks permissions before source reads and returns only projected production fields',async()=>{
 for(const profile of [null,{role:'winkel',active:true,permissions:{}},{role:'manager',active:false,permissions:{}}]){const a=api(profile);assert.equal((await a.route.GET(new Request('https://test.invalid?week=2026-12-07'))).status,403);assert.equal(a.reads(),0);}
 const baker={role:'bakkerij',active:true,permissions:{'bakkerij.patisserie':true}},a=api(baker);
 const response=await a.route.GET(new Request('https://test.invalid?week=2026-12-08'));assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');assert.equal((await response.json()).days.length,8);
 const bad=api(baker);assert.equal((await bad.route.GET(new Request('https://test.invalid?week=2026-02-30'))).status,400);assert.equal(bad.reads(),0);
 const fail=await api(baker,true).route.GET(new Request('https://test.invalid?week=2026-12-07'));assert.equal(fail.status,503);assert(!(await fail.text()).includes('token'));
});

test('the operational pickup plan confirms only the named day of an open quote',()=>{
  const order={...ccc,importantNotes:'Afhaalplanning 14-12-2026: Rondje Limburg | met Bake-it-bon.'};
  const next=cakes.specialCakeWeek([order],'2026-12-14').days;
  assert.equal(next.find(d=>d.date==='2026-12-14').provisional,false);
  assert.equal(next.find(d=>d.date==='2026-12-15').provisional,true);
  assert.equal(order.status,'offerte');
});
