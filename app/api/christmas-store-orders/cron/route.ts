import { hasCronAuthorization } from '../../../lib/auth/cron';
import { sendReminders } from '../../../winkel/kerst-bestellijst/mail.server';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;
export async function GET(request: Request) {
  if (!hasCronAuthorization(request)) return Response.json({ message: 'Geen toegang.' }, { status: 403 });
  try { const result = await sendReminders(); return Response.json(result, { status: result.failed || result.uncertain ? 502 : 200, headers: { 'Cache-Control': 'no-store' } }); }
  catch { return Response.json({ message: 'Herinneringen konden niet worden gecontroleerd.' }, { status: 503 }); }
}
