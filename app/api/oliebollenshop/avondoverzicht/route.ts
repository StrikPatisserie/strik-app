import { hasCronAuthorization } from '../../../lib/auth/cron';
import { sendEveningSummary } from '../../../oliebollenshop/eveningSummary.server';
import { json } from '../../../oliebollenshop/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!hasCronAuthorization(request)) return json({ message: 'Geen toegang.' }, 403);
  try {
    const status = await sendEveningSummary();
    return json({ status }, status === 'failed' || status === 'uncertain' ? 502 : 200);
  } catch {
    return json({ message: 'Het avondoverzicht kon niet volledig worden verwerkt.' }, 503);
  }
}
