"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import {busAPair} from './rondes';
import {apply,drivingRevision} from './ritmodel.mjs';
import type {Action,Run,Snapshot} from './types';

type Pending={day:string;bus:string;rev:number;driveRev:number;destination?:string;event:Action};
function read<T>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback;}catch{return fallback;}}
class RequestError extends Error{constructor(message:string,readonly status:number){super(message);}}
async function request(url:string,entry?:Pending){
  const res=await fetch(url,{cache:'no-store',method:entry?'POST':'GET',headers:entry?{'Content-Type':'application/json'}:undefined,body:entry?JSON.stringify(entry):undefined});
  const data=await res.json().catch(()=>({}));
  if(!res.ok)throw new RequestError(data.error||'Open de rit opnieuw.',res.status);
  return data;
}

export function useRitten(day:string,office:boolean,actor="",name=""){
 const out='strik-bezorg:v1:'+actor+':uitgaand',key='strik-bezorg:v1:'+actor+':'+day, path='/api/bezorgritten?dag='+day+(office?'&view=planning':'');
 const [data,setData]=useState<Snapshot|null>(null),[pending,setPending]=useState<Pending[]>([]),[error,setError]=useState(''),[blocked,setBlocked]=useState(false),[saving,setSaving]=useState(false);
 const busy=useRef(false),alive=useRef(true);
 const sync=useCallback(async()=>{
   if(busy.current || !alive.current)return;
   busy.current=true;
   try{
     if(!office){
       // Read back after each confirmation so a retry uses the original event ID.
       for(const entry of read<Pending[]>(out,[])){
         await request('/api/bezorgritten?dag='+entry.day,entry);
         const remaining=read<Pending[]>(out,[]).filter(p=>p.event.id!==entry.event.id);
         localStorage.setItem(out,JSON.stringify(remaining));
         if(alive.current)setPending(remaining);
       }
     }
     const snapshot:Snapshot=await request(path);
     if(alive.current){
       setData(snapshot);setError('');setBlocked(false);
       if(!office)localStorage.setItem(key+':dag',JSON.stringify(snapshot));
     }
   }catch(e){
     if(alive.current){
       if(e instanceof RequestError && e.status===403){setData(null);localStorage.removeItem(key+':dag');}
       const conflict=e instanceof RequestError && [400,403,409,422].includes(e.status);
       setBlocked(conflict);setError(conflict?e.message:'Geen verbinding met de planning. We proberen het opnieuw.');
     }
   }finally{busy.current=false;}
 },[key,office,path,out]);
 useEffect(()=>{
   alive.current=true;
   if(!office){setData(read(key+':dag',null));setPending(read(out,[]));}
   void sync();
   const poll=()=>{if(!document.hidden)void sync();};
   const timer=setInterval(poll,7000);
   window.addEventListener('online',poll);document.addEventListener('visibilitychange',poll);
   return ()=>{alive.current=false;clearInterval(timer);window.removeEventListener('online',poll);document.removeEventListener('visibilitychange',poll);};
 },[key,office,sync,out]);
 const runs=(data?.runs||[]).map(original=>pending.reduce((run,p)=>{
   if(day!==p.day||run.bus!==p.bus||run.events.some(e=>e.id===p.event.id))return run;
   try{return apply(run,{...p.event,actor,name}) as Run;}catch{return run;}
 },original));
 async function act(run:Run,fields:Omit<Action,'id'|'at'>){
   const event:Action={...fields,id:crypto.randomUUID(),at:Date.now()};
   const roundVersions=event.kind==='assign'?Object.fromEntries(busAPair(runs).map(r=>[r.bus,r.rev])):undefined;
   const entry={day,roundVersions,bus:run.bus,rev:run.rev,driveRev:drivingRevision(run),event,destination:run.state.stops.find(s=>s.id===event.stop)?.place};
   if(office){
     if(saving)return false;setSaving(true);
     try{await request(path,entry);const fresh=await request(path);if(alive.current){setData(fresh);setError('');}return true;}
     catch(e){setError(e instanceof Error?e.message:'Opslaan is mislukt.');return false;}
     finally{setSaving(false);}
   }
   if(blocked)return false;
   try{
     apply(run,{...event,actor,name});
     const old=read<Pending[]>(out,[]);
     if(old.some(p=>p.event.id===event.id))return true;
     const next=[...old,entry];localStorage.setItem(out,JSON.stringify(next));setPending(next);void sync();return true;
   }catch(e){setError(e instanceof Error?e.message:'Opslaan op dit toestel mislukt.');return false;}
 }
 function discard(){
   const rest=read<Pending[]>(out,[]).slice(1);
   localStorage.setItem(out,JSON.stringify(rest));setPending(rest);setBlocked(false);void sync();
 }
 return {data,runs,error,pending,saving,act,sync,blocked,discard};
}
