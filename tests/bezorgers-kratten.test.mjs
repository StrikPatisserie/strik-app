import test from 'node:test';
import assert from 'node:assert/strict';
import {addressKey,apply,drivingRevision} from '../app/bezorgers/ritmodel.mjs';

const stop={id:'stop-1',place:'ziek'};
const run={state:{driver:'sam',start:100,stops:[stop]},events:[],rev:1,undo:null};
const exchange={id:'m1',kind:'crates',actor:'sam',name:'Sam',at:110,stop:stop.id,delivered:[8,5,1,1],returned:[2,0,1,0]};

test('een wissel bewaart beide richtingen bij het fysieke adres en laat de aankomst open',()=>{
  const next=apply(run,exchange);
  assert.deepEqual(next.events[0].delivered,[8,5,1,1]);
  assert.deepEqual(next.events[0].returned,[2,0,1,0]);
  assert.equal(next.events[0].locationKey,'ziek');
  assert.equal(next.events[0].address,'Ziekerstraat 124, Nijmegen');
  assert.deepEqual(next.state,run.state);
  assert.equal(drivingRevision(next),drivingRevision(run));
  assert.throws(()=>apply(next,exchange));
});
test('alleen de eigen rit, geldige stop en vier gehele aantallen per richting',()=>{
  for(const override of [{actor:'jo'},{stop:'andere-stop'},{returned:[0,0,0,-1]},{delivered:[0,3.5,0,1]},{returned:[]},{delivered:[0,0,0,0],returned:[0,0,0,0]}]){
    assert.throws(()=>apply(run,{...exchange,...override}));
  }
});
test('bezoeken aan hetzelfde adres tellen samen, verschillende plaatsen en huisnummers blijven apart',()=>{
  assert.equal(addressKey('Ziekerstraat 124, 6511 LH Nijmegen'),'ziek');
  assert.equal(addressKey('Dorpsstraat 8, 1234 AB Proefdorp'),addressKey('DORPSSTRAAT 8, Proefdorp'));
  assert.notEqual(addressKey('Straat 1-2, Nijmegen'),addressKey('Straat 12, Nijmegen'));
  assert.notEqual(addressKey('Dorpsstraat 8, Lent'),addressKey('Dorpsstraat 8, Nijmegen'));
  assert.notEqual(addressKey('Dorpsstraat 8, 1234 AB'),addressKey('Dorpsstraat 8, 2222 BB'));
});
