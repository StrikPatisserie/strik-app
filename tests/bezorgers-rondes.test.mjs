import test from 'node:test';
import assert from 'node:assert/strict';
import {assignmentOverview,busAPair,driverChoices,pairedPlan,previousRound,scheduledRound} from '../app/bezorgers/rondes.ts';
import {apply,depotReturn,minute,observations,runStatus} from '../app/bezorgers/ritmodel.mjs';

const day='2026-12-17', start=Date.parse(day+'T07:05Z');
function round(bus,place='ziek',driver='') {
  const stops=place?[{id:'winkel',place,serviceMinutes:5}]:[];
  return {id:day+'-'+bus,day,bus,title:bus,rev:0,plannedStart:start,initial:stops,
    state:{driver,stops,start:0},events:[],afterPrevious:bus.includes('-2'),undo:null};
}
function action(run,kind,minutes,stop) {
  return apply(run,{id:kind+minutes,actor:'sam',name:'Sam',at:start+minutes*minute,kind,stop});
}

test('een eerder toegewezen Bus A krijgt de tweede ronde ook als die later in Dagstart wordt gevuld',()=>{
  const first=round('bus-A-1',null,'sam'),other=round('bus-B-2','hey','bea');
  const reserved=pairedPlan([other,first]);
  assert.deepEqual(reserved.map(r=>r.bus),['bus-B-2','bus-A-1','bus-A-2']);
  assert.deepEqual(busAPair(reserved).map(r=>[r.state.driver,r.state.stops.length]),[['sam',0],['sam',0]]);
  assert.equal(runStatus(reserved[2]),'Wacht op stops');
  assert.throws(()=>action(reserved[2],'start',0),/geen stops/);
  const filled=pairedPlan([first,other,round('bus-A-2','daal')]);
  assert.deepEqual(filled.filter(r=>r.state.driver==='sam').map(r=>r.state.stops.length),[0,1]);
  assert.equal(filled.find(r=>r.bus==='bus-B-2').state.driver,'bea');
  assert.equal(previousRound(filled,filled[1]),undefined);
});

test('zaterdag en extra rondes blijven onderscheiden',()=>{
  const extra=round('bus-A-3-extra-123','lent','jo');
  const paired=pairedPlan([round('bus-A-1-saturday','hey','sam'),extra]);
  assert.deepEqual(busAPair(paired).map(r=>r.bus),['bus-A-1-saturday','bus-A-2-saturday']);
  assert.equal(extra.state.driver,'jo');
});

test('vertrek, terugkomst en vervolgronde in Malden hebben eigen tijden en de laatste rit telt mee voor reistijd',()=>{
  let first=round('bus-A-1','ziek','sam');
  first=action(first,'start',0);
  assert.throws(()=>action(first,'return',1),/alle stops/);
  first=action(first,'arrive',12,'winkel');
  first=action(first,'leave',17,'winkel');
  const second=round('bus-A-2','daal','sam');
  assert.equal(runStatus(first),'Terug naar Malden');
  const back=depotReturn(first,{},start+17*minute);
  assert.equal(back.eta,start+27*minute);
  assert.equal(scheduledRound(second,first,{},start+17*minute).plannedStart,back.eta);
  first=action(first,'return',29);
  assert.equal(runStatus(first),'Afgerond');
  assert.equal(previousRound([first,second],second),first);
  assert.equal(scheduledRound(second,first,{},start+30*minute).plannedStart,start+29*minute);
  assert.equal(observations([first])['ziek>basis'].minutes,12);
  assert.throws(()=>action(first,'return',30),/afgesloten/);
});

test('een rondemelding en een stopmelding zijn afzonderlijk te wijzigen en te wissen',()=>{
  let run=round('bus-C-1','ziek','sam');
  const note=(id,fields)=>{run=apply(run,{id,kind:'note',at:start,actor:'planning',name:'Planning',...fields});};
  note('round-1',{scope:'round',note:'Neem de koelbox mee.'});
  note('stop-1',{stop:'winkel',note:'Bel bij de zijdeur.',popup:true});
  assert.equal(run.roundNote,'Neem de koelbox mee.');
  assert.equal(run.state.stops[0].note,'Bel bij de zijdeur.');
  assert.equal(run.state.stops[0].noticeId,'stop-1');
  run=action(run,'start',1);
  note('round-2',{scope:'round',note:''});
  assert.equal(run.roundNote,'');
  assert.equal(run.state.stops[0].note,'Bel bij de zijdeur.');
  note('stop-2',{stop:'winkel',note:''});
  assert.equal(run.state.stops[0].noticeId,null);
});

test('Dagstart koppelt A1 en A2, toont de overige ritten apart en bewaart de versies per ronde',()=>{
  const a1=round('bus-A-1','hey','sam'), a2=round('bus-A-2','daal','sam');
  const b1=round('bus-B-1','lent','jo'), b2=round('bus-B-2'), c=round('bus-C-1');
  a1.rev=2; a2.rev=5; a2.state.start=start;
  const drivers=[{id:'sam',full_name:'Sam'},{id:'jo',full_name:'Jo'}];
  const {assignments}=assignmentOverview([a2,b1,b2,c,a1],drivers);
  assert.deepEqual(assignments.map(group=>group.rounds.map(r=>r.bus)).sort(),[
    ['bus-A-1','bus-A-2'],['bus-B-1'],['bus-B-2'],['bus-C-1'],
  ]);
  assert.deepEqual(assignments.find(g=>g.driver==='sam'),{
    rounds:[{bus:a1.bus,rev:2},{bus:a2.bus,rev:5}],driver:'sam',driverName:'Sam',started:true,
  });
  assert.equal(assignments.find(g=>g.driver==='jo').started,false);
  assert.equal(assignments.find(g=>g.rounds[0].bus===c.bus).driver,'');
});

test('een plannaam is kiesbaar voor een losse rit en voor beide A-rondes, zonder toegang tot de rit te geven',()=>{
  const name={id:'plannaam:test',full_name:'Testbezorger'};
  const assign={id:'one',kind:'assign',actor:'planner',at:start,driver:name.id,driverName:name.full_name};
  const assigned=apply(round('bus-A-1'),assign);
  assert.equal(assigned.state.driver,null);
  assert.equal(runStatus(assigned),'Klaar voor vertrek');
  const inherited=pairedPlan([assigned,round('bus-A-2')]);
  assert.equal(assignmentOverview(inherited,[name]).assignments[0].driver,name.id);
  const single=apply(round('bus-C-1'),assign);
  assert.equal(assignmentOverview([single],[]).assignments[0].driverName,'Testbezorger');
  assert.throws(()=>action(single,'start',1),/niet aan jou/);
  const withAccount=apply(single,{...assign,id:'two',driver:'sam',driverName:'Sam'});
  assert.equal(withAccount.state.planningDriver,undefined);
  assert.equal(action(withAccount,'start',1).state.start,start+minute);
});

test('de namenlijst combineert bezorgersaccounts met plannamen en accepteert alleen plannaam-IDs uit de instellingen',()=>{
  const account={id:'real',full_name:'Naam A'};
  const named={id:'plannaam:andere',full_name:'Naam B'};
  assert.deepEqual(driverChoices([account],[named,named,{...named,id:'real-account-id',full_name:'Onbekend'},{...named,id:'plannaam:a',full_name:'naam a'}]),[account,named]);
  assert.deepEqual(driverChoices([],null),[]);
});

test('een tussenronde van Bus A houdt de geplande plek bij het koppelen van de vaste rondes',()=>{
 const first=round('bus-A-1','hey','ton'), extra=round('bus-A-extra-123','lent','jaap'), second=round('bus-A-2','daal');
 const ordered=pairedPlan([first,extra,second]);
 assert.deepEqual(ordered.map(r=>r.bus), [first.bus,extra.bus,second.bus]);
 assert.deepEqual(ordered.map(r=>r.state.driver), ['ton','jaap','ton']);
});
