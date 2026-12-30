import { NextResponse } from "next/server";
import { getCurrentProfile } from "@/app/lib/auth/session";
import { canAccessLogistiek } from "@/app/lib/auth/access";
import { getLogisticsRouteDraftForDate } from "@/app/lib/bakeryLogisticsStorage";
import { createAdminClient } from "@/app/lib/supabase/admin";
import type { Json,UserProfile } from "@/app/lib/supabase/types";
import { correctPendingClinicStops,currentPlan,fromRound } from "@/app/bezorgers/planning";
import { driverRoutes } from "@/app/bezorgers/gennep.server";
import { apply,dateOf,drivingRevision,observations } from "@/app/bezorgers/ritmodel.mjs";
import { assignmentOverview,busAPair,driverChoices,driverPlan,nextRound,pairedPlan,previousRound } from "@/app/bezorgers/rondes";
import type { DeliveryDatabase } from "@/app/bezorgers/database";
import type { Action,Driver,Run,Snapshot } from "@/app/bezorgers/types";

export const dynamic='force-dynamic';
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{'Cache-Control':'private, no-store'}});
const fail=(s:string,status:number)=>json({error:s},status);
const uuid=/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
function dayOf(request:Request) {
  const day=new URL(request.url).searchParams.get('dag') || dateOf();
  return /^20\d\d-\d\d-\d\d$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10)===day ? day : '';
}
function allowed(profile:UserProfile|null):profile is UserProfile {
  return Boolean(profile?.active && (profile.role==='bezorger' || canAccessLogistiek(profile)));
}
async function routes(day:string,planner:boolean,userId:string) {
  const admin=createAdminClient<DeliveryDatabase>();
  const {data,error}=await admin.from('bezorg_ritten').select('rit').eq('dag',day);
  if(error)throw error;
  const saved=(data||[]).map(row=>correctPendingClinicStops(row.rit as unknown as Run));
  if(!planner && !saved.some(r=>r.state.driver===userId))return [];
  const draft=await getLogisticsRouteDraftForDate(day,true);
  const original=await driverRoutes(day,draft);
  const result=original.map(round=>currentPlan(fromRound(day,round),saved.find(r=>r.bus===round.id)));
  // A started round keeps the stops actually driven. Keep empty reserved Bus A rounds too.
  for(const old of saved){
    if(result.some(r=>r.bus===old.bus))continue;
    if(old.state.start || (!old.initial.length && /^bus-A-[12](?:-saturday)?$/.test(old.bus)))result.push(old);
  }
  const combined=pairedPlan(result);
  return planner?combined:combined.filter(r=>r.state.driver===userId);
}
async function balances() {
  const db=createAdminClient<DeliveryDatabase>(),rows=[];
  for(let offset=0;;offset+=500){
    const {data,error}=await db.from('bezorg_kratsaldi').select('*').order('plek').range(offset,offset+499);
    if(error)throw error;
    rows.push(...data.map(row=>({...row,saldo:row.saldo.map(Number)})));
    if(data.length<500)break;
  }
  const {data,error}=await db.from('bezorg_kratboek').select('id,tijd,bezorger,naam,adres,geleverd,retour').order('tijd',{ascending:false}).order('id').limit(50);
  if(error)throw error;
  return {balances:rows,history:data};
}

async function availableDrivers(db: ReturnType<typeof createAdminClient<DeliveryDatabase>>): Promise<Driver[]> {
  const [accounts, roster] = await Promise.all([
    db.from('profiles').select('id,full_name').eq('active',true).eq('role','bezorger'),
    db.from('app_settings').select('value').eq('key','bezorg_plannamen_v1').maybeSingle(),
  ]);
  if (accounts.error) throw accounts.error;
  if (roster.error) throw roster.error;
  return driverChoices(accounts.data || [], roster.data?.value);
}

export async function GET(request:Request){
  const profile=await getCurrentProfile();
  if(!allowed(profile))return fail('Meld je aan met je bezorgers- of logistiekaccount.',403);
  const day=dayOf(request), planner=canAccessLogistiek(profile),view=new URL(request.url).searchParams.get('view');
  if(!day)return fail('Ongeldige ritdatum.',400);
  const assignmentView = view === 'toewijzing';
  if((view==='kratten'||view==='planning'||assignmentView) && !planner)return fail('Dit overzicht is voor Logistiek.',403);
  try{
    if(view==='kratten')return json(await balances());
    const office=view==='planning'||assignmentView,db=createAdminClient<DeliveryDatabase>();
    const [allRuns,drivers,history]=await Promise.all([routes(day,office || day === '2026-12-31',profile.id),
      office?availableDrivers(db):[],
      assignmentView?Promise.resolve({data:[],error:null}):db.from('bezorg_ritten').select('rit').lt('dag',day).order('dag',{ascending:false}).limit(150)]);
    if(history.error)throw history.error;
    if (assignmentView) return json(assignmentOverview(allRuns, drivers));
    const stats=observations((history.data||[]).map(r=>r.rit));
    const runs = !office && day === '2026-12-31' ? driverPlan(allRuns,stats,Date.now(),profile.id) : allRuns;
    if(!office){
      const known=new Set(['basis',...runs.flatMap(r=>r.state.stops.map(s=>s.place))]);
      for(const key of Object.keys(stats)){
        const places=key.startsWith('stop:')?[key.slice(5)]:key.split('>');
        if(!places.every(p=>known.has(p)))delete stats[key];
      }
    }
    return json({runs,drivers,stats} satisfies Snapshot);
  }catch{return fail('Het ophalen van de ritgegevens is niet gelukt. Probeer opnieuw.',503);}
}

export async function POST(request:Request){
  const profile=await getCurrentProfile();
  if(!allowed(profile))return fail('Je hebt geen toegang tot deze rit.',403);
  if(request.headers.get('origin') && request.headers.get('origin')!==new URL(request.url).origin)return fail('Open de rit opnieuw.',403);
  const day=dayOf(request);
  const input=await request.json().catch(()=>null);
  const e:Action|undefined=input?.event;
  if(!day || !e || !uuid.test(String(e.id)) || typeof input.bus!=='string' || !Number.isInteger(input.rev) ||
    !['assign','note','start','arrive','leave','missed','add','first','crates','undo','return'].includes(e.kind))return fail('De handeling is onvolledig.',400);
  const office=e.kind==='assign'||e.kind==='note';
  if(office && !canAccessLogistiek(profile))return fail('Alleen Logistiek kan dit wijzigen.',403);
  if(!Number.isSafeInteger(e.at)||e.at>Date.now()+120000||(!office && dateOf(e.at)!==day))return fail('Controleer de ritdatum en de tijd op je telefoon.',422);
  const db=createAdminClient<DeliveryDatabase>();
  try{
    for(let i=0;i<3;i++){
      // Check the whole vehicle chain internally even when successive rounds
      // have different drivers. The ownership check below still limits writes.
      const available=await routes(day,office || day === '2026-12-31',profile.id);
      const run=available.find(r=>r.bus===input.bus);
      if(!run || (!office && run.state.driver!==profile.id))return fail('Deze rit is niet aan jou toegewezen of bestaat niet meer.',403);
      const pair=busAPair(available);
      const group=e.kind==='assign' && pair.length===2 && pair.includes(run)?pair:undefined;
      if(group?.every(r=>r.events.some(old=>old.id===e.id && old.actor===profile.id)))return json({ok:true});
      if(!group && run.events.some(old=>old.id===e.id && old.actor===profile.id))return json({ok:true});
      if(group && (group.some(r=>r.state.start) || (input.roundVersions && group.some(r=>input.roundVersions[r.bus]!==r.rev))))
        return fail('De rondes zijn gewijzigd of al gestart. Bekijk de actuele planning.',409);
      const prev=previousRound(available,run);
      if(e.kind==='start' && prev && (!prev.state.returnedAt || prev.state.returnedAt>e.at))
        return fail('Meld eerst de terugkomst van de vorige ronde in Malden.',422);
      if(e.kind==='undo' && run.state.returnedAt && nextRound(available,run)?.state.start)
        return fail('De volgende ronde is al gestart.',422);
      if(e.kind==='undo' && run.state.returnedAt && pair[0]===run && pair[1]?.state.start)
        return fail('Ronde 2 is al gestart.',422);
      const stop=run.state.stops.find(s=>s.id===e.stop);
      if((e.kind==='crates' || (e.kind==='note' && e.scope!=='round')) && (!stop || input.destination!==stop.place))return fail('Het adres is veranderd. Open de stop opnieuw.',409);
      if(input.rev!==run.rev && e.kind!=='crates' && (office || input.driveRev!==drivingRevision(run)))return fail('De rit is gewijzigd. Bekijk de actuele rit.',409);
      let driverName='';
      if(e.kind==='assign'){
        const driver=(await availableDrivers(db)).find(person=>person.id===e.driver);
        if(!driver)return fail('Kies een bezorger uit de lijst.',422);
        driverName=driver.full_name;
      }
      const action={id:e.id,kind:e.kind,at:office?Date.now():e.at,actor:profile.id,name:profile.full_name||'Bezorger',received:Date.now(),
        driver:e.driver,driverName,wholeBus:Boolean(group),stop:e.stop,target:e.target,place:e.place,title:e.title,address:e.address,
        note:typeof e.note==='string'?e.note.slice(0,200):'',scope:e.kind==='note' && e.scope==='round'?'round':undefined,popup:e.popup===true,delivered:e.delivered,returned:e.returned};
      if(group){
        const rounds=group.map(r=>apply(r,action));
        const {error}=await db.rpc('bezorg_bus_toewijzen',{p_dag:day,p_rondes:rounds as unknown as Json});
        if(!error)return json({ok:true});
        if(error.code==='40001')return fail('De rondes zijn gewijzigd. Bekijk de actuele planning.',409);
        throw error;
      }
      let next:Run;
      try{next=apply(run,action);}catch(error){return fail(error instanceof Error?error.message:'Controleer de invoer.',422);}
      const values={versie:next.rev,rit:next as unknown as Json,bezorger:next.state.driver||null};
      if(!run.rev){
        const {error}=await db.from('bezorg_ritten').insert({dag:day,ronde:run.bus,...values});
        if(!error)return json({ok:true}); if(error.code!=='23505')throw error;
      }else{
        const {data,error}=await db.from('bezorg_ritten').update(values).eq('dag',day).eq('ronde',run.bus).eq('versie',run.rev).select('versie');
        if(error)throw error; if(data?.length)return json({ok:true});
      }
    }
    return fail('De rit wordt tegelijk gewijzigd. Probeer opnieuw.',409);
  }catch{return fail('Opslaan is niet bevestigd. Probeer opnieuw.',503);}
}
