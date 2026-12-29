import { hasCronAuthorization } from '../../../lib/auth/cron';
import { sendDayReport, sendDeliveryNotices, sendStrikDayReport } from '../../../oliebollenshop/dayReport.server';
import { json } from '../../../oliebollenshop/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!hasCronAuthorization(request)) return json({ message: 'Geen toegang.' }, 403);
  try {
    const now = new Date();
    const [notices, status, internal] = await Promise.all([sendDeliveryNotices(now), sendDayReport(now), sendStrikDayReport(now)]);
    const problem = [...notices, status, internal].some(s => s === 'failed' || s === 'uncertain');
    return json({ status, notices, internal }, problem ? 502 : 200);
  } catch {
    return json({ message: 'De leveringsmails konden niet volledig worden verwerkt.' }, 503);
  }
}
