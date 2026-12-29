// Customer reminders are numbered separately from the original mail and internal notices.
export const stages = ['customer_reminder','second','third','fourth'] as const;
export type CustomerStage = typeof stages[number];
export type LaterStage = Exclude<CustomerStage,'customer_reminder'>;
export const feeCents = 2500;
export const stageName:Record<CustomerStage,string> = {
 customer_reminder:'1e herinnering', second:'2e herinnering', third:'3e herinnering', fourth:'4e herinnering',
};
export function isLaterStage(value:unknown):value is LaterStage {
 return value==='second'||value==='third'||value==='fourth';
}
const dayMs=86_400_000;
const amsterdam=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Amsterdam',year:'numeric',month:'2-digit',day:'2-digit'});
export const localDay=(instant:number|string)=>amsterdam.format(new Date(instant));
export const displayDay=(day:string)=>new Intl.DateTimeFormat('nl-NL',{timeZone:'UTC',dateStyle:'medium'}).format(new Date(day+'T00:00:00Z'));

function easter(year:number) {
 const a=year%19,b=Math.floor(year/100),c=year%100,d=Math.floor(b/4),e=b%4;
 const f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3);
 const h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4;
 const l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451);
 const v=h+l-7*m+114;
 return Date.UTC(year,Math.floor(v/31)-1,v%31+1);
}
// Algemene termijnenwet, including the additional dates in Stcrt. 2025, 24713.
const extraDays=new Set(['2026-01-02','2026-05-15','2027-05-07','2028-04-28','2028-05-26']);
function nonWorkingDay(ms:number) {
 const d=new Date(ms),y=d.getUTCFullYear(),iso=d.toISOString().slice(0,10);
 const kingsDay=Date.UTC(y,3,27);
 return d.getUTCDay()===0||d.getUTCDay()===6||extraDays.has(iso)
  ||['01-01','05-05','12-25','12-26'].includes(iso.slice(5))
  ||ms===kingsDay-(new Date(kingsDay).getUTCDay()===0?dayMs:0)
  ||[-2,1,39,50].includes((ms-easter(y))/dayMs);
}
// Count calendar days, not 24-hour periods. The whole last day is free of charges.
export function lastFreeDay(received:string) {
 if(!/^\d{4}-\d{2}-\d{2}$/.test(received))return null;
 const start=Date.parse(received+'T00:00:00Z');
 if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==received)return null;
 let end=start+14*dayMs;
 while(nonWorkingDay(end))end+=dayMs;
 return new Date(end).toISOString().slice(0,10);
}
export function feeEligible(sent:string|null,received:string,now:number) {
 const last=lastFreeDay(received);
 return !!sent && !!last && received>=localDay(sent) && localDay(now)>last;
}
type Timeline={
 sent_at:string|null; paid_at:string|null; link_state:string; customer_mail_state:string;
 customer_reminder_sent_at:string|null; customer_reminder_due_at:string|null;
 second_sent_at:string|null; third_sent_at:string|null; fourth_sent_at:string|null;
 fee_notice_received_on:string|null;
};
export function nextReminder(r:Timeline,now:number) {
 if(r.paid_at||r.link_state!=='ready'||r.customer_mail_state!=='sent'||!r.sent_at||r.fourth_sent_at)return null;
 if(r.third_sent_at){
  const last=lastFreeDay(r.fee_notice_received_on||localDay(r.third_sent_at))!;
  return {stage:'fourth' as const,ready:localDay(now)>last,wait:'Kosteloos t/m '+displayDay(last)};
 }
 const stage:CustomerStage = r.second_sent_at?'third':r.customer_reminder_sent_at?'second':'customer_reminder';
 const due=r.second_sent_at?Date.parse(r.second_sent_at)+7*dayMs:
   r.customer_reminder_sent_at?Date.parse(r.customer_reminder_due_at||''):Date.parse(r.sent_at)+14*dayMs;
 if(!Number.isFinite(due))return null;
 return {stage,ready:now>=due,wait:'Vanaf '+new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(due)};
}
