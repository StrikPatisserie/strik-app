import { hasCronAuthorization } from '@/app/lib/auth/cron';
import { sendChristmasChecklist } from '@/app/feestdagen/kerstchecklist.server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function reply(status: string, code = 200) {
  return Response.json({ status }, { status: code, headers: { 'Cache-Control': 'private, no-store' } });
}

export async function GET(request: Request) {
  if (!hasCronAuthorization(request)) return reply('forbidden', 403);
  if (process.env.VERCEL_ENV !== 'production') return reply('skipped');
  try {
    const status = await sendChristmasChecklist();
    return reply(status, status === 'failed' || status === 'uncertain' ? 502 : 200);
  } catch {
    return reply('unavailable', 503);
  }
}
