export type Counts = [number, number, number, number];
export type Stop = {
  id: string; place: string; custom?: { name: string; address: string; note?: string };
  note?: string; noticeId?: string; changed?: string; serviceMinutes?:number; limit?: number; arr?: number; done?: number;
};
export type Action = {
  id: string; kind: 'assign'|'note'|'start'|'arrive'|'leave'|'missed'|'add'|'first'|'crates'|'undo'|'return';
  at: number; stop?: string; driver?: string; note?: string; popup?: boolean; scope?: "round"; place?: string;
  title?: string; address?: string; target?: string; delivered?: Counts; returned?: Counts;
};
export type Event = Action & {driverName?:string; name:string; actor:string; message:string; received:number};
export type State = {driver:string|null; planningDriver?:string; start:number; returnedAt?:number; stops:Stop[]};
export type Run = {
  id:string; bus:string; title:string; day:string; afterPrevious?:boolean; roundNote?:string; roadSeconds?:Record<string,number>; plannedStart:number; initial:Stop[];
  predecessor?:{bus:string;title:string;returnedAt:number};
  state:State; events:Event[]; rev:number; undo:null|{actor:string;id:string;state:State;message:string}
};
export type Driver = {id:string; full_name:string};
export type Stats = Record<string,{n:number;minutes:number}>;
export type DriverAssignment = {
  rounds: {bus: string; rev: number}[];
  driver: string;
  driverName: string;
  started: boolean;
};
export type AssignmentOverview = {assignments: DriverAssignment[]; drivers: Driver[]};
export type Snapshot = {runs:Run[]; drivers:Driver[]; stats:Stats};
export type Balance = {plek:string;naam:string;adres:string;saldo:Counts};
export type Exchange = {id:string;tijd:number;bezorger:string;naam:string;adres:string;geleverd:Counts;retour:Counts};
