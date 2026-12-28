import { hasCronAuthorization } from '../../../lib/auth/cron';
import { sendDayReport, sendDeliveryNotices } from '../../../oliebollenshop/dayReport.server';
import { json } from '../../../oliebollenshop/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!hasCronAuthorization(request)) return json({ message: 'Geen toegang.' }, 403);
  try {
    const now = new Date();
    const [notices, status] = await Promise.all([sendDeliveryNotices(now), sendDayReport(now)]);
    const problem = [...notices, status].some(s => s === 'failed' || s === 'uncertain');
    return json({ status, notices }, problem ? 502 : 200);
  } catch {
    return json({ message: 'De leveringsmails konden niet volledig worden verwerkt.' }, 503);
  }
}
