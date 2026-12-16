export const shops = {
  basis: {name:'Bakkerij Malden', address:'Ambachtsweg 4, 6581 AX Malden'},
  hey: {name:'Heyendaal', address:'Heyendaalseweg 217, Nijmegen'},
  daal: {name:'Daalseweg', address:'Daalseweg 254, Nijmegen'},
  ziek: {name:'Ziekerstraat', address:'Ziekerstraat 124, Nijmegen'},
  lent: {name:'Lent', address:'Oranje Marieplein 11, Lent'}
};
export const stopInfo = stop => stop.custom || shops[stop.place];
// Planner notes do not change the order of the stops or completed driving actions.
export const drivingRevision = run => run.events.reduce((count,event)=>count+Number(!['note','crates'].includes(event.kind)),0);
const legs = [[0,12,9,10,16],[12,0,9,8,17],[9,9,0,6,12],[10,8,6,0,13],[16,17,12,13,0]];
export function addressKey(address) {
  const clean=text=>String(text).normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/(\d)\s*[-–/]\s*(?=\d)/g,'$1~').replace(/[^a-z0-9~]/g,'');
  const normal=clean(String(address).replace(/\b[1-9]\d{3}\s?[a-z]{2}\b(?=[\s,]+[a-zÀ-ÿ])/gi,''));
  const known=Object.entries(shops).find(([id,s])=>id!=='basis' && clean(s.address)===normal);
  return known?.[0] || 'adres:'+(normal || clean(address));
}
export const crateLabels=['Gebakskrat 60×40','Broodkrat 70×50','Onderstel 60×40','Onderstel 70×50'];
export const minute=60000;
export const dateOf = (value=Date.now()) => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'}).format(value);
export const timeOf = value => new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'}).format(value);
export function atHour(day, hour=8, mins=0) {
  const utc=Date.parse(day+'T'+String(hour).padStart(2,'0')+':00:00Z');
  const localHour=Number(timeOf(utc).split(':')[0]);return utc+(hour-localHour)*60*minute+mins*minute;
}
export function duration(ms) { return ms<minute?'minder dan 1 min':Math.round(ms/minute)+' min'; }
function ensure(ok,message) {if(!ok) throw new Error(message);}
export const isPlanningDriverId = id => typeof id === 'string' && /^plannaam:[a-z0-9-]+$/.test(id);
export const assignedDriverId = run => run.state.driver || run.state.planningDriver || '';
export function runStatus(r) {
  if(r.state.returnedAt)return 'Afgerond';
  if(!r.state.stops.length)return 'Wacht op stops';
  if(r.state.start && r.state.stops.every(s=>s.done))return 'Terug naar Malden';
  return r.state.start?'Onderweg':assignedDriverId(r)?'Klaar voor vertrek':'Nog toewijzen';
}
export function observations(runs) {
  const values={};
  function track(key,ms,min,max) {
    if(ms<min*minute||ms>max*minute)return;
    (values[key] ||= []).push(ms/minute);
  }
  for(const r of runs) {
    let from='basis', departed=r.state.start;
    for(const s of r.state.stops) {
      if(s.arr && departed) track(from+'>'+s.place,s.arr-departed,1,120);
      if(s.arr && s.done) track('stop:'+s.place,s.done-s.arr,1,90);
      if(!s.done)break;
      from=s.place;departed=s.done;
    }
    if(r.state.returnedAt && departed)track(from+'>basis',r.state.returnedAt-departed,1,120);
  }
  return Object.fromEntries(Object.entries(values).map(([key,v])=>{
    v.sort((a,b)=>a-b);
    const mid=Math.floor(v.length/2);
    return [key,{n:v.length,minutes:Math.round((v[mid]+v[Math.floor((v.length-1)/2)])/2)}];
  }));
}
function typical(stats,key,base) { return stats[key]?.n>=3?stats[key].minutes:base; }
export function schedule(run,stats={},now=Date.now()) {
  const ids=Object.keys(shops);
  let previousId='__depot',from='basis',dep=run.state.start||run.plannedStart;
  return run.state.stops.map(s=>{
    const seconds=run.roadSeconds?.[JSON.stringify([previousId,s.id])];
    const base=Number.isFinite(seconds)?Math.ceil(seconds/60):(legs[ids.indexOf(from)]?.[ids.indexOf(s.place)] ?? 15);
    const leg=typical(stats,from+'>'+s.place,base);
    const expected=dep+leg*minute;
    const eta=s.arr || (s.done?null:Math.max(expected,run.state.start?now:0));
    const dwell=typical(stats,'stop:'+s.place,s.serviceMinutes??5);
    const row={...s,eta,plannedTravel:leg,travel:s.arr&&dep&&run.state.start?s.arr-dep:null,service:s.done&&s.arr?s.done-s.arr:null,
      late:Boolean(s.limit&&eta&&eta>s.limit),source:stats[from+'>'+s.place]?.n>=3?'Gemeten ritten':Number.isFinite(seconds)?'Wegroute':'Schatting'};
    previousId=s.id;from=s.place;dep=s.done || Math.max((eta||expected)+dwell*minute,run.state.start?now:0);
    return row;
  });
}
export function depotReturn(run,stats={},now=Date.now()) {
  const stop={id:'__depot',place:'basis',arr:run.state.returnedAt,serviceMinutes:0};
  const rows=schedule({...run,state:{...run.state,stops:[...run.state.stops,stop]}},stats,now);
  return rows[rows.length-1];
}
export function apply(run, event) {
  ensure(!run.events.some(e=>e.id===event.id),'Deze handeling is al verwerkt.');
  const r=structuredClone(run), s=r.state, {kind,at,actor,name}=event;
  const first=s.stops.find(x=>!x.done), stop=s.stops.find(x=>x.id===event.stop);
  const label=stop?stopInfo(stop).name:'';
  const last=r.events.findLast(e=>!['note','crates'].includes(e.kind));
  ensure(!last || last.kind==='assign' || kind==='assign' || kind==='note' || kind==='crates' || at>=last.at,'De tijd op deze telefoon loopt achter op de laatst verwerkte wijziging.');
  let message='';
  const prior=structuredClone(s);
  function toFront() {
    if (stop===first) return;
    ensure(!first?.arr,'Rond eerst de huidige stop af.');
    s.stops.splice(s.stops.indexOf(stop),1);
    s.stops.splice(s.stops.indexOf(first),0,stop);
    stop.changed='Naar voren gehaald door '+name;
  }
  if(kind==='crates') {
    ensure(stop && s.driver && actor===s.driver,'Kies een adres uit je eigen rit.');
    const {delivered,returned}=event;
    for(const counts of [delivered,returned]){
      ensure(Array.isArray(counts) && counts.length===4 && counts.every(n=>Number.isSafeInteger(n) && n>=0 && n<=999),'Vul hele aantallen tussen 0 en 999 in.');
    }
    ensure([...delivered,...returned].some(n=>n>0),'Vul minimaal één aantal in.');
    ensure(stopInfo(stop).address,'Vul in Dagstart eerst het afleveradres in.');
    event={...event,locationKey:stop.place,locationName:stopInfo(stop).name,address:stopInfo(stop).address};
    message='Kratten bij '+label+' · '+delivered.reduce((a,b)=>a+b,0)+' geleverd, '+returned.reduce((a,b)=>a+b,0)+' retour.';
  } else if(kind==='note' && event.scope==='round') {
    ensure(!s.returnedAt,'Deze ronde is al afgesloten.');
    r.roundNote=String(event.note||'').trim().slice(0,200);
    message=r.roundNote?'Ritopmerking opgeslagen.':'Ritopmerking verwijderd.';
  } else if(kind==='note') {
    ensure(stop && !stop.done,'Kies een openstaande stop.');
    const note=String(event.note||'').trim().slice(0,200);
    ensure(!event.popup || note,'Schrijf eerst de melding voor deze stop.');
    stop.noticeId=event.popup ? (stop.note===note && stop.noticeId || event.id) : null;
    stop.note=note;
    message=(stop.noticeId?'Melding bij aankomst opgeslagen voor ':'Bezorgnotitie bijgewerkt voor ')+label+'.';
  } else if(kind==='assign') {
    ensure(!s.start,'Een gestarte rit blijft bij de huidige bezorger.');
    ensure(event.wholeBus || assignedDriverId(r)!==event.driver,'Deze bezorger is al gekozen.');
    if(isPlanningDriverId(event.driver)){
      // Only a linked account UUID belongs in the foreign key and can operate the run.
      s.driver=null;
      s.planningDriver=event.driver;
    }else{
      s.driver=event.driver;
      delete s.planningDriver;
    }
    message=(event.wholeBus?'Bus A (ronde 1 en 2)':'Rit')+' toegewezen aan '+event.driverName+'.';
  } else {
    ensure(actor===s.driver && actor,'Deze rit is niet aan jou toegewezen.');
    if(kind==='undo') {
      ensure(r.undo && r.undo.actor===actor && r.undo.id===event.target,'Je kunt alleen je laatste handeling herstellen.');
      r.state=r.undo.state;message='Hersteld: '+r.undo.message;
    } else if(kind==='start') {
      ensure(!s.start,'De rit is al gestart.');
      ensure(s.stops.length,'Er staan nog geen stops in deze ronde.');
      s.start=at;message='Vertrokken uit Malden.';
    } else {
      ensure(s.start,'Start eerst de rit.');
      ensure(!s.returnedAt,'Deze ronde is al afgesloten in Malden.');
      if(kind==='return') {
        ensure(!first,'Rond eerst alle stops af.');
        s.returnedAt=at;message='Terug bij de bakkerij in Malden.';
      } else if(kind==='add') {
        const custom=event.place==='anders'?{name:String(event.title||'').trim().slice(0,70),address:String(event.address||'').trim().slice(0,160),note:String(event.note||'').trim().slice(0,180)}:null;
        ensure(custom?custom.name&&custom.address:event.place!=='basis' && Object.hasOwn(shops,event.place),'Kies een winkel of vul naam en adres in.');
        ensure(s.stops.length<50,'Deze rit heeft al 50 stops.');
        const position=first?s.stops.indexOf(first)+(first.arr?1:0):s.stops.length;
        s.stops.splice(position,0,{id:event.id,place:custom?addressKey(custom.address):event.place,custom,changed:'Extra bezoek door '+name});
        message='Extra stop toegevoegd · '+(custom||shops[event.place]).name+'.';
      } else {
        ensure(stop && !stop.done,'Deze stop is al afgerond of staat niet in de rit.');
        if(kind==='first'||kind==='arrive'||kind==='missed') {
          ensure(!stop.arr,'Je bent hier al aangekomen.');
          const moved=first!==stop;toFront();
          if(kind==='first') {
            ensure(moved,'Dit is al de volgende stop.');message=label+' naar voren gehaald.';
          } else if(kind==='arrive'){
            stop.arr=at;message='Aangekomen bij '+label+(moved?' · eerder gereden dan gepland.':'.');
          } else {
            stop.done=at;message=label+' afgerond · aankomsttijd onbekend.';
          }
        } else if(kind==='leave') {
          ensure(stop.arr && stop===first,'Registreer eerst je aankomst.');
          stop.done=at;message=label+' afgerond en vertrokken.';
        } else throw new Error('Onbekende handeling.');
      }
    }
  }
  r.rev++;r.events.push({...event,message});
  r.undo=['assign','note','crates','undo'].includes(kind)?null:{id:event.id,actor,state:prior,message};
  return r;
}
