const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
function load(file, imports = {}) {
  const exports = {};
  const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), {compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  }});
  vm.runInNewContext(js.outputText, {exports, URL, Buffer, Date, setTimeout, process:{env:{}},
    require(name) { assert.ok(name in imports, name); return imports[name]; }});
  return exports;
}
const rev = load('app/management/revenueData.ts');
const selection = rev.revenueShops.map((shop,i)=>({
  shop, year:2026, week:50, amount:100+i, kind:'patisserie',
}));
function setup({legacy,ignoreWrite,open}={}) {
  const date = '2026-12-15T11:00:00.000Z';
  const cashDeposits = [...selection, {...selection[0],week:51}].map(({shop,week,year,amount})=>
    rev.normalizeRevenueCashDeposit({year,week,shop,amount,actualAmount:amount,
      depositedAt:date, patisserieClosedAt:open ? undefined : date, iceSeasonOpen:true,
      iceDepositClosedAt:date, iceDepositAmount:34, iceDepositedAt:date,
      cashRecordIds:Array.from({length:7},(_,i)=>rev.createRevenueCashKey('2026-12-'+String(i+7).padStart(2,'0'),shop)),
      createdAt:date, updatedAt:date}));
  const data = rev.embedRevenueCashDataInNotes({records:[],dailyRecords:[],cashDeposits});
  let raw = JSON.parse(JSON.stringify(data));
  raw.dailyRecords=[{date:'2026-12-07',shop:'Lent',amount:527,note:'unchanged'}];
  if(legacy) delete raw.cashDeposits;
  const original=structuredClone(raw);
  let writes=0;
  async function fetchStaffWordPressUrl(url,options){
    if(options.method==='PUT'){
      writes++;
      if(!ignoreWrite)raw=JSON.parse(options.body);
    }
    return {ok:true,status:200,json:async()=>structuredClone(raw)};
  }
  const server=load('app/management/revenueServer.ts',{
    'server-only':{},'@/app/nieuws/wordpress.server':{fetchStaffWordPressUrl},
    './revenueSeed':{excelRevenueSeed:[]},'./patisserieDayCorrection':{},'./revenueData':rev,
  });
  return {server,original,raw:()=>raw,writes:()=>writes};
}
for(const legacy of [true,false]) test('manual confirmation survives reload without changing money, ice, cashbook or adjacent weeks, legacy='+legacy,async()=>{
  const h=setup({legacy});
  const result=await h.server.confirmCashDeposits(selection);
  assert.equal(result.ok,true,result.message);
  assert.equal(h.writes(),1);
  assert.deepEqual(h.raw().dailyRecords,h.original.dailyRecords);
  assert.deepEqual(h.raw().records.at(-1),h.original.records.at(-1));
  const after=(await h.server.getStoredRevenueData()).data.cashDeposits;
  for(const d of rev.normalizeRevenueData(h.original).cashDeposits.filter(d=>d.week===50)){
    const saved=after.find(row=>row.id===d.id);
    assert.ok(saved.patisserieReportedAt);
    assert.match(saved.patisserieReportedBy,/zonder mail/);
    assert.deepEqual({...saved,patisserieReportedAt:undefined,patisserieReportedBy:undefined,updatedAt:d.updatedAt},{...d});
  }
  assert.equal((await h.server.saveRevenueData(h.original)).status,409);
  assert.equal((await h.server.confirmCashDeposits(selection,()=>assert.fail('duplicate email'))).status,409);
  assert.equal(h.writes(),1);
});
test('invalid, changed or open selections never save or notify',async()=>{
  for(const entries of [[],[selection[0],selection[0]],[selection[0],{...selection[1],amount:1}],selection]){
    const h=setup({open:entries===selection});
    assert.equal((await h.server.confirmCashDeposits(entries,()=>assert.fail('unexpected mail'))).status,409);
    assert.equal(h.writes(),0);
  }
});
test('both kinds can be confirmed together, persistence and conflicts are checked',async()=>{
  const both=[selection[0],{...selection[0],kind:'ice',amount:34}];
  const h=setup();
  let sends=0;
  const result=await h.server.confirmCashDeposits(both,async()=>{ sends++; });
  assert.equal(sends,1);
  assert.equal(result.ok,true,result.message);
  const d=result.cashDeposits.find(row=>row.week===50 && row.shop===selection[0].shop);
  assert.ok(d.iceReportedAt && d.patisserieReportedAt);
  assert.equal((await setup({ignoreWrite:true}).server.confirmCashDeposits(selection)).ok,false);
  const concurrent=setup();
  const changed=await concurrent.server.confirmCashDeposits(selection,async()=>{concurrent.raw().updatedAt='newer'});
  assert.equal(changed.status,409);
  assert.equal(concurrent.writes(),0);
});
