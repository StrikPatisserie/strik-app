import { LETTERSHOP_SHOPS } from '../../lettershop/shops';
export const STORES = LETTERSHOP_SHOPS;
export const SLOTS = [
  { id: '08-09', label: '08:00 – 09:00', color: '#9ab88c' },
  { id: '09-10', label: '09:00 – 10:00', color: '#dda7bb' },
  { id: '10-11', label: '10:00 – 11:00', color: '#9ab7dc' },
  { id: '11-12', label: '11:00 – 12:00', color: '#e1a365' },
  { id: 'after12', label: 'Na 12:00', color: '#ffffff' },
] as const;
export type OrderInput = {
  store: string; orderNumber: string; name: string; phone: string; email: string;
  emailConsent: boolean; date: string; mode: 'pickup' | 'delivery'; slot: string;
  street: string; postcode: string; city: string; paid: boolean; amountCents: number | null;
  enteredBy: string; notes: string;
};
export type OrderEvent = { at: string; actor: string; action: string };
export type Order = { id: string; revision: number; mail_revision: number; state: 'open' | 'collected' | 'cancelled' | 'deleted'; data: OrderInput; events: OrderEvent[]; created_at: string; updated_at: string; mail?: { status: string; sent_at: string | null; last_error: string | null } | null };
export class OrderError extends Error { constructor(message: string, public status = 400) { super(message); } }
const value = (input: unknown, max: number) => {
  if (typeof input !== 'string' || input.length > max) throw new OrderError('Een ingevuld veld is ongeldig of te lang.');
  return input.trim();
};
export function localDate(now = new Date()) { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(now); }
export function validDate(s: string) { return /^20\d\d-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(`${s}T12:00:00Z`).toISOString().slice(0, 10) === s; }
export function dateLabel(s: string) { return new Date(`${s}T12:00:00Z`).toLocaleDateString('nl-NL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Amsterdam' }); }
export function slotLabel(d: OrderInput) { return d.mode === 'delivery' ? '08:00 – 16:00' : SLOTS.find(s => s.id === d.slot)?.label || ''; }
export function locationLabel(d: OrderInput) { return d.mode === 'delivery' ? `${d.street}, ${d.postcode} ${d.city}` : (() => { const s = STORES.find(s => s.id === d.store); return s ? `${s.name} · ${s.address}${s.id === 'lent' ? ', Lent' : ', Nijmegen'}` : ''; })(); }
export function blankOrder(store: string, year: number, enteredBy = ''): OrderInput {
  return { store, orderNumber: '', name: '', phone: '', email: '', emailConsent: false, date: `${year}-12-24`, mode: 'pickup', slot: '', street: '', postcode: '', city: '', paid: false, amountCents: null, enteredBy, notes: '' };
}
export function normalizeOrder(raw: unknown): OrderInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new OrderError('Controleer de bestelling.');
  const r = raw as Record<string, unknown>;
  const d: OrderInput = {
    store: value(r.store, 30), orderNumber: value(r.orderNumber, 30).toUpperCase(), name: value(r.name, 150), phone: value(r.phone, 40), email: value(r.email, 254).toLowerCase(), emailConsent: r.emailConsent === true,
    date: value(r.date, 10), mode: r.mode === 'delivery' ? 'delivery' : 'pickup', slot: value(r.slot, 30), street: value(r.street, 200), postcode: value(r.postcode, 10).toUpperCase(), city: value(r.city, 100), paid: r.paid === true,
    amountCents: r.amountCents === null || r.amountCents === undefined ? null : Number(r.amountCents), enteredBy: value(r.enteredBy, 100), notes: value(r.notes, 3000),
  };
  if (!STORES.some(s => s.id === d.store)) throw new OrderError('Kies een winkel.');
  if (!/^[A-Z0-9][A-Z0-9/-]{0,29}$/.test(d.orderNumber)) throw new OrderError('Vul het bestelnummer van de papieren bon in (letters, cijfers, / of -).');
  if (!d.name || !d.enteredBy) throw new OrderError('Vul de klantnaam en je naam bij Ingevoerd door in.');
  if (d.phone.replace(/\D/g, '').length < 8 || !/^[+\d\s().-]+$/.test(d.phone)) throw new OrderError('Vul een geldig telefoonnummer in.');
  if (d.email && !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(d.email)) throw new OrderError('Controleer het e-mailadres.');
  if (d.emailConsent && !d.email) throw new OrderError('Vul een e-mailadres in voor de herinnering.');
  if (!validDate(d.date)) throw new OrderError('Kies een geldige afhaal- of bezorgdatum.');
  if (!d.date.endsWith('-12-24')) throw new OrderError('De kerstbestellijst is voor 24 december.');
  if (r.mode !== 'pickup' && r.mode !== 'delivery') throw new OrderError('Kies afhalen of bezorgen.');
  if (d.mode === 'pickup') {
    if (!SLOTS.some(s => s.id === d.slot)) throw new OrderError('Kies een afhaaltijdvak.');
    d.street = ''; d.postcode = ''; d.city = '';
  } else {
    if (!d.street || !/^\d{4}\s?[A-Z]{2}$/.test(d.postcode) || !d.city) throw new OrderError('Vul het complete bezorgadres in.');
    d.slot = ''; d.postcode = d.postcode.replace(/\s/g, '').replace(/^(\d{4})/, '$1 ');
  }
  if (d.amountCents !== null && (!Number.isSafeInteger(d.amountCents) || d.amountCents < 0 || d.amountCents > 10000000)) throw new OrderError('Vul een geldig totaalbedrag in.');
  return d;
}
export function matchesSearch(order: Order, search: string) {
  const q = search.trim().toLocaleLowerCase('nl-NL');
  return !q || [order.data.name, order.data.orderNumber, order.data.phone, order.data.email].some(v => v.toLocaleLowerCase('nl-NL').includes(q)) || (q.replace(/\D/g, '').length >= 5 && order.data.phone.replace(/\D/g, '').includes(q.replace(/\D/g, '')));
}
export function reminderLabel(order: Order) {
  if (order.mail?.status === 'SENT') return 'Herinnering verstuurd';
  if (order.state !== 'open') return 'Geen herinnering nodig';
  if (!order.data.emailConsent) return 'Geen herinneringsmail';
  if (order.mail?.status === 'UNCERTAIN') return 'Mailstatus controleren';
  if (order.mail?.status === 'FAILED') return 'Mail nog niet verstuurd';
  if (order.mail?.status === 'SENDING') return 'Mail wordt verstuurd';
  if (order.data.date <= localDate()) return 'Geen herinnering verstuurd';
  return 'Herinnering: dag ervoor om 16:00';
}
