import type { LogisticsRouteDraftRound } from "../bakkerij/logistiek/logisticsTypes";
import { isMaartenskliniekCustomer, maartenskliniekAddress, roadStopAddress } from "../bakkerij/logistiek/roadRouting";
import { addressKey, atHour } from "./ritmodel.mjs";
import type { Run, Stop } from "./types";

export function fromRound(day:string, round:LogisticsRouteDraftRound): Run {
  const match=round.departure.match(/(\d{1,2})[:.](\d{2})/);
  const initial:Stop[]=round.stops.map(stop=>{
    const address=roadStopAddress(stop);
    const shop=stop.sourceId.match(/^(?:manual:)?shop:(heyendaalseweg|ziekerstraat|daalseweg|lent)(?::|$)/)?.[1];
    const shopId=shop && ({heyendaalseweg:'hey',ziekerstraat:'ziek',daalseweg:'daal',lent:'lent'}[shop]);
    return {id:stop.id, place:shopId || (address?addressKey(address):'stop:'+stop.sourceId),
      serviceMinutes:stop.serviceMinutes, custom:{name:stop.label,address,note:stop.detail===address?'':stop.detail}};
  });
  return {id:day+'-'+round.id, bus:round.id, title:[round.title,round.vehicle].filter(Boolean).join(' · '),
    day,afterPrevious:!match,roadSeconds:round.road?.seconds,plannedStart:atHour(day,match?Number(match[1]):8,match?Number(match[2]):0),initial,
    state:{driver:'',start:0,stops:structuredClone(initial)},events:[],rev:0,undo:null};
}

export function currentPlan(planned:Run, saved?:Run):Run {
  if(!saved) return planned;
  if(saved.state.start) return saved;
  const previous=new Map(saved.state.stops.map(stop=>[stop.id,stop]));
  const stops=planned.initial.map(stop=>{
    const old=previous.get(stop.id);
    return old?.place===stop.place ? {...stop,note:old.note,noticeId:old.noticeId}:stop;
  });
  return {...saved,title:planned.title,afterPrevious:planned.afterPrevious,roadSeconds:planned.roadSeconds,plannedStart:planned.plannedStart,initial:planned.initial,state:{...saved.state,stops}};
}

// Keep completed stops and their crate transactions at the address actually recorded.
export function correctPendingClinicStops(run: Run): Run {
  if (run.state.returnedAt) return run;
  let changed = false;
  const stops = run.state.stops.map(stop => {
    const info = stop.custom;
    if (stop.done || !info || info.address === maartenskliniekAddress || !isMaartenskliniekCustomer(info.name)) return stop;
    changed = true;
    const note = info.address ? info.note?.replace(info.address, maartenskliniekAddress) : info.note;
    return { ...stop, place: addressKey(maartenskliniekAddress), custom: { ...info, address: maartenskliniekAddress, note } };
  });
  return changed ? { ...run, roadSeconds: undefined, state: { ...run.state, stops } } : run;
}
