import { feeCents, feeEligible, isLaterStage, nextReminder, type LaterStage } from './reminderSchedule';
import type { MailKind, PaymentRequest } from './paymentRequests';
import { DAY, followupDue, isOverdue, mailFields, paymentInput, reminderDue } from './paymentRequests';

export interface PaymentStore {
 insert(input:ReturnType<typeof paymentInput>,actorId:string):Promise<{created:boolean;row:PaymentRequest}>;
 get(id:string):Promise<PaymentRequest>;
 update(id:string,values:Partial<PaymentRequest>):Promise<PaymentRequest>;
 recordPaid(id:string,values:Partial<PaymentRequest>,expected?:PaymentRequest):Promise<PaymentRequest>;
 saveFeeStep(row:PaymentRequest,values:Partial<PaymentRequest>):Promise<PaymentRequest>;
 claimMail(row:PaymentRequest,kind:MailKind,now:string,actor?:string,received?:string):Promise<PaymentRequest|null>;
}
type Dependencies={store:PaymentStore;
 checkOriginal(row:PaymentRequest,requireArchived:boolean):Promise<{paidAt:string|null;archived:boolean}>;
 createLink(row:PaymentRequest,key?:string):Promise<Pick<PaymentRequest,'mollie_link_id'|'checkout_url'|'mode'>>;readPaidAt(row:PaymentRequest):Promise<string|null>;archiveLink(row:PaymentRequest):Promise<void>;send(row:PaymentRequest,kind:MailKind):Promise<void>;now():number};
export class PaymentConflictError extends Error {}
// The original link and principal stay on the record for old previews and reconciliation.
export function currentLink(row:PaymentRequest):PaymentRequest {
 return row.fee_applied_at ? {...row,mollie_link_id:row.fee_link_id,checkout_url:row.fee_checkout_url,amount_cents:row.amount_cents+row.fee_cents} : row;
}
export function createPaymentService(deps:Dependencies) {
 async function sendMail(id:string,kind:Exclude<MailKind,LaterStage>) {
  if(isLaterStage(kind))throw new PaymentConflictError('Open de volgende herinnering eerst in het overzicht.');
  const row=await deps.store.get(id);
  if(row.link_state!=='ready'||row.paid_at||(kind==='reminder'&&!reminderDue(row,deps.now()))||(kind==='followup'&&!followupDue(row,deps.now()))||(kind==='customer_reminder'&&(!row.customer_reminder_requested_at||!isOverdue(row,deps.now()))))return row;
  const {state:field}=mailFields[kind];if(row[field]==='sent')return row;
  const now=new Date(deps.now()).toISOString();
  const claimed=await deps.store.claimMail(row,kind,now);if(!claimed)return deps.store.get(id);
  // Check again immediately before the external side effect.
  if((await deps.store.get(id)).paid_at)return deps.store.get(id);
  try {
   await deps.send(claimed,kind);
   const confirmed=new Date(deps.now()).toISOString();
   return await deps.store.update(id,{[field]:'sent',...(kind==='customer'?{sent_at:row.sent_at||confirmed}:kind==='reminder'?{reminded_at:confirmed}:kind==='customer_reminder'?{customer_reminder_sent_at:confirmed,customer_reminder_due_at:new Date(deps.now()+7*DAY).toISOString()}:{followup_sent_at:confirmed}),last_error:null});
  }catch{
   return deps.store.update(id,{[field]:'failed',last_error:kind==='customer'?'De mail is nog niet bevestigd. Probeer de bestaande mail opnieuw; maak geen nieuw betaalverzoek.':kind==='customer_reminder'?'De herinnering is nog niet bevestigd. Dezelfde mail wordt veilig opnieuw geprobeerd.':'De interne waarschuwing is nog niet bevestigd; wordt opnieuw gecontroleerd.'});
  }
 }
 async function create(actorId:string,input:unknown) {
  const values=paymentInput(input);const inserted=await deps.store.insert(values,actorId);let row=inserted.row;
  if(row.actor_id!==actorId||row.recipient_email!==values.recipient_email||row.amount_cents!==values.amount_cents||row.description!==values.description)throw new PaymentConflictError('Deze verzendpoging hoort bij een ander verzoek. Open een nieuw formulier.');
  if(!inserted.created)return row;
  try {row=await deps.store.update(row.id,{...await deps.createLink(row),link_state:'ready',last_error:null});}
  catch {return deps.store.update(row.id,{link_state:'uncertain',last_error:'Mollie heeft de aanmaak niet bevestigd. Controleer Mollie voordat je een nieuw verzoek maakt; er is geen mail verstuurd.'});}
  return sendMail(row.id,'customer');
 }
 async function archiveManual(row:PaymentRequest){
  if(!row.paid_at||!['bank','store'].includes(row.settlement_method||'')||row.link_archived_at)return row;
  try{await deps.archiveLink(currentLink(row));return await deps.store.update(row.id,{link_archived_at:new Date(deps.now()).toISOString(),archive_error:null,checked_at:new Date(deps.now()).toISOString(),check_error:null});}
  catch{return deps.store.update(row.id,{archive_error:'Handmatig als betaald vastgelegd. De Mollie-link kon nog niet worden gesloten; dit wordt opnieuw geprobeerd.',checked_at:new Date(deps.now()).toISOString()});}
 }
 async function recordMolliePayment(row:PaymentRequest,paidAt:string) {
  const paid=await deps.store.recordPaid(row.id,{paid_at:paidAt,settlement_method:'mollie',checked_at:new Date(deps.now()).toISOString(),check_error:null,last_error:null});
  return closeUnusedLink(paid);
 }
 async function closeUnusedLink(row:PaymentRequest) {
  if(!row.paid_at||!row.fee_link_id||row.fee_applied_at||row.unused_link_closed_at)return row;
  try {
   await deps.archiveLink({...row,mollie_link_id:row.fee_link_id,checkout_url:row.fee_checkout_url,amount_cents:row.amount_cents+feeCents});
   return deps.store.update(row.id,{unused_link_closed_at:new Date(deps.now()).toISOString(),unused_link_error:null});
  }catch{
   return deps.store.update(row.id,{unused_link_error:'De ongebruikte vervangende link kon nog niet worden gesloten.'});
  }
 }
 async function sync(id:string) {
  const row=await deps.store.get(id);if(row.paid_at)return closeUnusedLink(await archiveManual(row));if(row.link_state!=='ready')return row;
  try {
   const paidAt=row.fee_link_id&&!row.fee_applied_at
    ? (await deps.checkOriginal(row,false)).paidAt
    : await deps.readPaidAt(currentLink(row)),checked_at=new Date(deps.now()).toISOString();
   // A concurrent manual payment must never be cleared by an unpaid Mollie read.
   if(paidAt)return recordMolliePayment(row,paidAt);
   return await deps.store.update(id,{checked_at,check_error:null});
  }catch {
   await deps.store.update(id,{checked_at:new Date(deps.now()).toISOString(),check_error:'De betaalstatus kon niet bij Mollie worden gecontroleerd.'});
   throw Error('De betaalstatus kon niet bij Mollie worden gecontroleerd.');
  }
 }
 async function markPaid(id:string,actorId:string,method:'bank'|'store',note:string,expectedCents?:number){
  if(!['bank','store'].includes(method)||typeof note!=='string'||note.length>300||note.includes('\0'))throw Error('Kies bank of winkel en een notitie van maximaal 300 tekens.');
  let row:PaymentRequest;try{row=await sync(id);}catch{row=await deps.store.get(id);}
  if(row.paid_at)return archiveManual(row);
  if(row.link_state!=='ready')throw Error('Controleer eerst de aanmaak van dit betaalverzoek.');
  if(row.fourth_mail_state==='sending'&&row.fourth_mail_attempt_at&&deps.now()-Date.parse(row.fourth_mail_attempt_at)<600000)
   throw new PaymentConflictError('De vierde herinnering wordt verwerkt. Controleer het bedrag opnieuw.');
  if((expectedCents!==undefined||row.fee_cents)&&expectedCents!==currentLink(row).amount_cents)
   throw new PaymentConflictError('Het totaal is gewijzigd. Controleer het ontvangen bedrag opnieuw.');
  row=await deps.store.recordPaid(id,{paid_at:new Date(deps.now()).toISOString(),settlement_method:method,manual_paid_by:actorId,manual_paid_note:note.trim()||null,check_error:null,last_error:null},row);
  return closeUnusedLink(await archiveManual(row));
 }
 async function remindCustomer(id:string,actorId:string){
  let row=await sync(id);if(row.paid_at||row.customer_reminder_mail_state==='sent')return row;
  if(!isOverdue(row,deps.now()))throw new PaymentConflictError('Een klant­herinnering kan vanaf twee weken na verzending.');
  if(!row.customer_reminder_requested_at)row=await deps.store.update(id,{customer_reminder_requested_at:new Date(deps.now()).toISOString(),customer_reminder_requested_by:actorId});
  return sendMail(row.id,'customer_reminder');
 }
 async function applyFee(row:PaymentRequest) {
  // A fixed-price Mollie link cannot simply be increased. Never share the new
  // link until the old one is closed and no payment is pending on it.
  if(row.fee_applied_at)return row;
  if(row.amount_cents+feeCents>10000000)throw new PaymentConflictError('Het totaal met kosten overschrijdt de betaallimiet.');
  const original=await deps.checkOriginal(row,false);
  if(original.paidAt)return recordMolliePayment(row,original.paidAt);
  if(!row.fee_link_id){
   if(original.archived)throw new PaymentConflictError('De oorspronkelijke link is gesloten. Controleer Mollie.');
   // Use one stable POST body and key. Never repeat an uncertain POST outside Mollie's retention window.
   if(row.fee_link_attempt_at&&deps.now()-Date.parse(row.fee_link_attempt_at)>50*60000)
    throw new PaymentConflictError('Controleer de vervangende link bij Mollie. Er wordt geen tweede link aangemaakt.');
   if(!row.fee_link_attempt_at)row=await deps.store.saveFeeStep(row,{fee_link_attempt_at:new Date(deps.now()).toISOString()});
   if(row.paid_at)return row;
   const replacement=await deps.createLink({...row,amount_cents:row.amount_cents+feeCents,description:row.description+' incl. € 25 incassokosten'},row.fourth_mail_id);
   if(!replacement.mollie_link_id||!replacement.checkout_url||replacement.mode!==row.mode||replacement.mollie_link_id===row.mollie_link_id)
    throw Error('Onverwachte betaallink.');
   row=await deps.store.saveFeeStep(row,{fee_link_id:replacement.mollie_link_id,fee_checkout_url:replacement.checkout_url});
   if(row.paid_at)return closeUnusedLink(row);
  }
  const check=await deps.checkOriginal(row,false);
  if(check.paidAt)return recordMolliePayment(row,check.paidAt);
  if(!check.archived)await deps.archiveLink(row);
  const closed=await deps.checkOriginal(row,true);
  if(closed.paidAt)return recordMolliePayment(row,closed.paidAt);
  if(!closed.archived)throw Error('Archivering is niet bevestigd.');
  const updated=await deps.store.saveFeeStep(row,{fee_cents:feeCents,fee_applied_at:new Date(deps.now()).toISOString()});
  return closeUnusedLink(updated);
 }
 async function remindAgain(id:string,actor:string,stage:LaterStage,received?:string) {
  if(!isLaterStage(stage))throw new PaymentConflictError('Onbekende herinnering.');
  let row=await sync(id);
  const now=deps.now(),attempt=new Date(now).toISOString();
  const field=mailFields[stage].state;
  if(row.paid_at||row[field]==='sent')return row;
  const next=nextReminder(row,now);
  if(!next?.ready||next.stage!==stage||row.customer_reminder_mail_state!=='sent')
   throw new PaymentConflictError('Controleer de laatste herinnering en wacht tot de betaaltermijn verstreken is.');
  const notice=row.fee_notice_received_on||received;
  if(stage==='fourth'&&row.fee_notice_received_on&&received!==row.fee_notice_received_on)
   throw new PaymentConflictError('Open de vierde herinnering opnieuw en controleer de vastgelegde ontvangstdatum.');
  if(stage==='fourth'&&(!notice||!feeEligible(row.third_sent_at,notice,now)))
   throw new PaymentConflictError('Controleer de ontvangstdatum. De volledige kosteloze termijn moet verstreken zijn.');
  const claimed=await deps.store.claimMail(row,stage,attempt,actor,notice);
  if(!claimed)return deps.store.get(id);
  row=claimed;
  try {
   if(stage==='fourth')row=await applyFee(row);
   if(row.paid_at)return row;
   row=await sync(id);
   if(row.paid_at||row[field]!=='sending'||row[mailFields[stage].attempt]!==claimed[mailFields[stage].attempt])return row;
   if(stage==='fourth'&&(!row.fee_applied_at||!row.fee_checkout_url||row.fee_cents!==feeCents))throw Error('Bedrag niet bevestigd.');
   await deps.send(row,stage);
  }catch(error){
   const message=error instanceof PaymentConflictError?error.message:
    stage==='fourth'?'De vierde herinnering is niet bevestigd. Controleer Mollie en probeer dezelfde stap opnieuw.':'Verzending niet bevestigd. Probeer dezelfde herinnering opnieuw.';
   const latest=await deps.store.get(id);
   if(latest.paid_at||latest[field]==='sent')return latest;
   return deps.store.update(id,{[field]:'failed',last_error:message});
  }
  return deps.store.update(id,{[field]:'sent',[`${stage}_sent_at`]:new Date(deps.now()).toISOString(),last_error:null});
 }
 async function process(id:string) {
  let row=await sync(id);if(row.link_state!=='ready'||row.paid_at)return row;
  row=await sendMail(id,'customer');
  if(row.customer_reminder_requested_at&&row.customer_reminder_mail_state!=='sent')row=await sendMail(id,'customer_reminder');
  if(reminderDue(row,deps.now()))row=await sendMail(id,'reminder');
  if(followupDue(row,deps.now()))row=await sendMail(id,'followup');
  return row;
 }
 return {create,sync,sendMail,process,markPaid,remindCustomer,remindAgain};
}
