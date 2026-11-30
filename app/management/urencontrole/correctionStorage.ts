import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "../../lib/supabase/admin";
import type { CorrectionRecord, CorrectionResult, CorrectionState, CorrectionHistory } from "./correctionTypes";

export interface CorrectionStore {
  ready(): Promise<boolean>;
  create(record: CorrectionRecord): Promise<void>;
  get(id: string): Promise<CorrectionRecord | null>;
  claim(id: string, actorId: string): Promise<{ record: CorrectionRecord; acquired: boolean }>;
  finish(id: string, state: CorrectionState, message: string, observed?: unknown, expectedState?: CorrectionState, checkedBy?: string): Promise<void>;
  history(shiftId: string,employeeId?:string): Promise<CorrectionHistory[]>;
}
function db() { return createAdminClient() as unknown as SupabaseClient; }
function fromRow(row: Record<string, unknown>): CorrectionRecord {
  const snapshot=row.rules_snapshot as {format?:string;config?:unknown;verification?:unknown}|null;
  const modern=snapshot?.format==='v2-import-verification';
  return { id: row.id, actorId: row.actor_id, reference: row.reference, before: row.before_snapshot, after: row.after_values, originalNetMinutes: row.original_net_minutes, reason: row.reason, mode: row.mode, payload: row.update_payload, state: row.state, createdAt: row.created_at, expiresAt: row.expires_at, finishedAt: row.finished_at, message: row.result_message, rules: modern?snapshot?.config:row.rules_snapshot,verification:modern?snapshot?.verification:undefined } as CorrectionRecord;
}
export const correctionStore: CorrectionStore = {
  async ready() {
    try { const { error } = await db().from("tamigo_hours_corrections").select("id").limit(1); return !error; } catch { return false; }
  },
  async create(record) {
    const { error } = await db().from("tamigo_hours_corrections").insert({ id: record.id, actor_id: record.actorId, shift_id: record.reference.shiftId, reference: record.reference, before_snapshot: record.before, after_values: record.after, original_net_minutes: record.originalNetMinutes, reason: record.reason, mode: record.mode, rules_snapshot: {format:"v2-import-verification",config:record.rules,verification:record.verification}, update_payload: record.payload, state: "prepared", created_at: record.createdAt, expires_at: record.expiresAt });
    if (error) throw new Error("De oorspronkelijke registratie kon niet worden bewaard. Er is niets gewijzigd.");
  },
  async get(id) {
    const { data, error } = await db().from("tamigo_hours_corrections").select("*").eq("id", id).maybeSingle();
    if (error) throw new Error("Correctiehistorie is niet beschikbaar.");
    return data ? fromRow(data) : null;
  },
  async claim(id, actorId) {
    const { data, error } = await db().rpc("strik_claim_tamigo_hours_correction", { p_id: id, p_actor_id: actorId });
    if (error || !data) throw new Error("Deze correctie is al bezig, verlopen of geblokkeerd door een eerdere onzekere poging voor deze medewerker. Controleer de historie.");
    return { record: fromRow(data.record), acquired: data.acquired === true };
  },
  async finish(id, state, message, observed, expectedState = "applying", checkedBy) {
    const { data, error } = await db().from("tamigo_hours_corrections").update({ state, result_message: message, observed_snapshot: observed ?? null, finished_at: new Date().toISOString(), ...(checkedBy ? { verified_by: checkedBy } : {}) }).eq("id", id).eq("state", expectedState).select("id");
    if (error || data?.length !== 1) throw new Error("De definitieve uitkomst kon niet worden opgeslagen. Controleer Tamigo en de historie; probeer niet opnieuw te verzenden.");
  },
  async history(shiftId,employeeId) {
    const query=()=>{const q=db().from("tamigo_hours_corrections").select("*");return employeeId?q.or(`shift_id.eq.${shiftId},before_snapshot->>employeeId.ilike.${employeeId}`):q.eq("shift_id",shiftId);};
    const [recent,active]=await Promise.all([query().order("created_at",{ascending:false}).limit(10),query().in("state",["applying","unknown"]).order("created_at",{ascending:false}).limit(10)]);
    if(recent.error||active.error)throw new Error("Correctiehistorie is niet beschikbaar.");
    const data=[...(active.data||[]),...(recent.data||[]).filter(row=>!(active.data||[]).some(a=>a.id===row.id))];
    return (data || []).map(value => {
      const row = fromRow(value);
      return { id: row.id, state: row.state, createdAt: row.createdAt, finishedAt: row.finishedAt, reason: row.reason, before: row.before, after: row.after, message: row.message, operation: row.reference.operation };
    });
  },
};
export function correctionResult(record: CorrectionRecord): CorrectionResult {
  return { id: record.id, state: record.state, message: record.message || (record.state === "applying" ? "Deze correctie wordt verwerkt. Verstuur deze niet opnieuw." : "Deze correctie is al verwerkt; er is niets opnieuw verzonden.") };
}

// Minimal read projection for the management overview; no payloads or rule snapshots.
export async function correctionAuditOverview(from:string,to:string):Promise<import("./correctionAudit").CorrectionAuditOverview>{
 try{
  const {data,error,count}=await db().from("tamigo_hours_corrections").select("id,actor_id,shift_id,state,reference,before_snapshot,after_values,observed_snapshot,created_at,finished_at,reason,result_message",{count:"exact"}).in("state",["applied","applying","unknown"]).gte("reference->>date",from).lt("reference->>date",to).order("created_at",{ascending:true}).limit(1000);
  if(error||!data||count===null||count>data.length)return {available:false,corrections:[]};
  const actorIds=[...new Set(data.map(row=>row.actor_id as string).filter(Boolean))];
  const actors=new Map<string,string>();
  if(actorIds.length){const {data:profiles}=await db().from("profiles").select("id,full_name").in("id",actorIds);for(const profile of profiles||[])if(profile.full_name?.trim())actors.set(profile.id,profile.full_name.trim());}
  return {available:true,corrections:data.map(row=>{
   const before=row.before_snapshot as import("./reviewTypes").ReviewShift,after=row.after_values as import("./correctionTypes").CorrectionValues,reference=row.reference as import("./correctionTypes").CorrectionReference,observed=row.observed_snapshot as import("./reviewTypes").ReviewShift|null;
   return {id:row.id,actorName:actors.get(row.actor_id)||"Onbekende beheerder",shiftId:row.shift_id,observedShiftId:observed?.id||null,employeeId:before.employeeId!,departmentId:before.departmentId!,date:reference.date,state:row.state as "applied"|"applying"|"unknown",createdAt:row.created_at,finishedAt:row.finished_at,reason:row.reason,message:row.result_message||"",before:reference.operation === "create" ? {start:null,end:null,breakMinutes:null,netMinutes:null} : {start:before.start.iso,end:before.end.iso,breakMinutes:before.breakMinutes,netMinutes:before.reportedNetMinutes},after:{start:after.start,end:after.end,breakMinutes:after.breakMinutes,netMinutes:after.netMinutes}};
  })};
 }catch{return {available:false,corrections:[]};}
}
