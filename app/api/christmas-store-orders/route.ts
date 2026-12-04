import { getCurrentProfile } from '../../lib/auth/session';
import { allowedStores, canViewOrders } from '../../winkel/kerst-bestellijst/access';
import { localDate, OrderError } from '../../winkel/kerst-bestellijst/model';
import { readOrders, saveOrder } from '../../winkel/kerst-bestellijst/server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
export async function GET(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile || !canViewOrders(profile)) return json({ message: 'Geen toegang tot de kerstbestellijst.' }, 403);
  try { const year = Number(new URL(request.url).searchParams.get('year') || localDate().slice(0, 4)); return json({ orders: await readOrders(profile, year), stores: allowedStores(profile) }); }
  catch (e) { return json({ message: e instanceof OrderError ? e.message : 'Laden is tijdelijk niet gelukt.' }, e instanceof OrderError ? e.status : 503); }
}
export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin || !request.headers.get('content-type')?.startsWith('application/json')) return json({ message: 'Open de kerstbestellijst opnieuw.' }, 403);
  const profile = await getCurrentProfile();
  if (!profile || !canViewOrders(profile)) return json({ message: 'Geen toegang tot de kerstbestellijst.' }, 403);
  try {
    if (Number(request.headers.get('content-length') || 0) > 16000) return json({ message: 'De invoer is te groot.' }, 413);
    const raw = await request.text(); if (raw.length > 16000) return json({ message: 'De invoer is te groot.' }, 413);
    const body = JSON.parse(raw);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new OrderError('Ongeldige invoer.');
    return json({ order: await saveOrder(profile, body) });
  } catch (e) { return json({ message: e instanceof OrderError ? e.message : 'Opslaan is niet gelukt. Controleer de invoer.' }, e instanceof OrderError ? e.status : 400); }
}
