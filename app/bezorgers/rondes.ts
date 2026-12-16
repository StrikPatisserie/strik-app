import { assignedDriverId, depotReturn, isPlanningDriverId } from './ritmodel.mjs';
import type { AssignmentOverview, Driver, Run, Stats } from './types';

export function busAPair(runs:Run[]) {
  const members=runs.filter(r=>/^bus-a-[12](?:-|$)/i.test(r.bus));
  const find=(number:number)=>members.find(r=>new RegExp('^bus-a-'+number+'(?:-saturday)?$','i').test(r.bus))
    ||members.find(r=>new RegExp('^bus-a-'+number+'-','i').test(r.bus));
  return [find(1),find(2)].filter((r):r is Run=>Boolean(r));
}

export function assignmentGroups(runs:Run[]):Run[][] {
  const pair = busAPair(runs);
  return runs.flatMap(run => pair.includes(run) ? (run === pair[0] ? [pair] : []) : [[run]]);
}

export function driverChoices(accounts: Driver[], roster: unknown): Driver[] {
  const choices = [...accounts];
  const names = new Set(accounts.map(person => person.full_name.trim().toLocaleLowerCase('nl')));
  const ids = new Set(accounts.map(person => person.id));
  if (Array.isArray(roster)) {
    for (const person of roster) {
      if (!person || !isPlanningDriverId(person.id) || typeof person.full_name !== 'string') continue;
      const name = person.full_name.trim();
      const key = name.toLocaleLowerCase('nl');
      if (!name || ids.has(person.id) || names.has(key)) continue;
      choices.push({id: person.id, full_name: name});
      ids.add(person.id);
      names.add(key);
    }
  }
  return choices.sort((a, b) => a.full_name.localeCompare(b.full_name, 'nl'));
}

export function assignedDriverName(run: Run, drivers: Driver[]) {
  const id = assignedDriverId(run);
  if (!id) return '';
  return drivers.find(driver => driver.id === id)?.full_name
    || run.events.findLast(event => event.kind === 'assign' && event.driver === id)?.driverName
    || run.events.findLast(event => event.kind === 'start')?.name || '';
}

export function assignmentOverview(runs:Run[], drivers:Driver[]):AssignmentOverview {
  const assignments = assignmentGroups(runs).map(group => {
    const run = group[0];
    const id = assignedDriverId(run);
    const driver = group.every(round => assignedDriverId(round) === id) ? id : "";
    const driverName = driver ? assignedDriverName(run, drivers) : "";
    return {
      rounds: group.map(({bus, rev}) => ({bus, rev})),
      driver, driverName, started: group.some(round => Boolean(round.state.start)),
    };
  });
  return {assignments, drivers};
}

export function pairedPlan(runs:Run[]):Run[] {
  const pair=busAPair(runs);
  if(!pair.length)return runs;
  const first=pair.find(r=>/^bus-a-1\b/i.test(r.bus));
  const second=pair.find(r=>/^bus-a-2\b/i.test(r.bus));
  const sample=pair[0];
  function empty(number:number):Run {
    const bus='bus-A-'+number+(sample.bus.endsWith('-saturday')?'-saturday':'');
    return {id:sample.day+'-'+bus, day:sample.day,bus,title:'Ronde '+number+' · Bus A',
      plannedStart:sample.plannedStart,afterPrevious:number===2,initial:[],state:{driver:'',start:0,stops:[]},events:[],rev:0,undo:null};
  }
  const a=first||empty(1),b=second||empty(2);
  // A single assignment from before bus planning also covers the other round.
  const inherit=(run:Run,other:Run)=>assignedDriverId(run) || !assignedDriverId(other) ? run :
    {...run,state:{...run.state,driver:other.state.driver,planningDriver:other.state.planningDriver}};
  const rounds=[inherit(a,b),inherit(b,a)];
  if(first && second)return runs.map(r=>r===first?rounds[0]:r===second?rounds[1]:r);
  return runs.flatMap(r=>r===sample?rounds:[r]);
}

export function previousRound(runs:Run[],run:Run) {
  const [first,second]=busAPair(runs);
  return second?.bus===run.bus && first?.state.stops.length ? first : undefined;
}

export function scheduledRound(run:Run,previous:Run|undefined,stats:Stats,now:number) {
  if(!previous||run.state.start)return run;
  const back=depotReturn(previous,stats,now).eta;
  return {...run,plannedStart:run.afterPrevious?back:Math.max(back,run.plannedStart)};
}
