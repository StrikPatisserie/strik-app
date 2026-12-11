const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function load(file) {
  const full = path.resolve(file);
  if (full.endsWith('.json')) return require(full);
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(full + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true }
  }).outputText;
  vm.runInNewContext(code, { exports, Date, Intl, require: id => load(id.startsWith('@/') ? id.slice(2) : path.resolve(path.dirname(full), id)) });
  return exports;
}
const { lastReportMonday, reportDays, reportRevenue, reportProducts } = load('app/management/weekrapport/weekReport');

test('publish at 20:00 Amsterdam in winter and summer, including year boundary', () => {
  for (const [time, week] of [
    ['2026-12-13T18:59Z','2026-11-30'], ['2026-12-13T19:00Z','2026-12-07'],
    ['2026-07-12T17:59Z','2026-06-29'], ['2026-07-12T18:00Z','2026-07-06'],
    ['2027-01-03T19:00Z','2026-12-28'], ['2027-01-04T10:00Z','2026-12-28']
  ]) assert.equal(lastReportMonday(new Date(time)),week);
});
test('cash report compares same weekdays and separates missing closings from closed shops', () => {
  const day = (shop, date, amount) => ({shop, date, amount, source:'dagafsluiting'});
  const dates = reportDays('2026-11-30');
  const current = dates.slice(0,6).map(date=>day('Daalseweg',date,12.12));
  current.push(day('Lent',dates[0],0), {...day('Lent',dates[1],0), shopClosed:true});
  const history=reportDays('2025-12-01').slice(0,6).map(date=>day('Daalseweg',date,10));
  const result=reportRevenue(dates[0],current,history);
  const daal=result.find(r=>r.shop==='Daalseweg'), lent=result.find(r=>r.shop==='Lent');
  assert.equal(daal.amount,72.72); assert.equal(daal.previous,60); assert.equal(daal.missing.length,0);
  assert.equal(lent.missing.length,6); assert.equal(lent.amount,0); assert.equal(lent.previous,null);
  assert.equal(result.find(r=>r.shop==='Heyendaal').amount,null);
});
test('rank final internal shop receipts once, matching mirrored print lines and retaining genuine repeats', () => {
  const day='2026-11-30';
  const line=(name,number='',quantity='5')=>({description:name,articleNumber:number,quantity,unitPrice:3});
  const receipt={customer:'Winkel Ziekerstraat',id:'1',receiptNumber:'01',lines:[
    line('Bossche Bol'),line('Tompouce'),line('Bossche Bol','10100'),line('Tompouce','10101'),line('Tompouce','10101'),
    line('Tompouce','10101','-2'),line('Nieuwe traktatie','','1'),line('Bezorgkosten','31000','300')
  ]};
  const batch={date:day,status:'definitief',importedAt:'2026-11-29T21:00Z',receipts:[
    receipt,receipt,{...receipt,receiptNumber:'02',customer:'Extern Lent'},{...receipt,receiptNumber:'03'}
  ]};
  const result=reportProducts(day,[batch,{...batch,status:'prognose'}, {...batch,date:'2026-12-07'}],[{id:day+':03',removed:true}]);
  assert.deepEqual(Array.from(result.top, x=>[x.name,x.quantity]),[['Tompouce',8],['Bossche Bol',5],['Nieuwe traktatie',1]]);
  assert.equal(result.days,1);
});
