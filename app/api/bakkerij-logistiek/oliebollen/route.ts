import { getCurrentProfile } from '../../../lib/auth/session';
import { canAccessLogistiek, isWinkelIpadAccount } from '../../../lib/auth/access';
import { pickupDates } from '../../../oliebollenshop/model';
import { readConfig, readStoreSnapshot } from '../../../oliebollenshop/server';
import { shopDistribution } from '../../../oliebollenshop/shopDistribution';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessLogistiek(profile) || isWinkelIpadAccount(profile)) {
    return Response.json({ message: 'Geen toegang tot daglogistiek.' }, { status: 403, headers });
  }
  const date = new URL(request.url).searchParams.get('date') ?? '';
  const year = Number(date.slice(0, 4));
  if (year < 2026 || year > 2099 || !pickupDates(year).includes(date)) {
    return Response.json({ message: 'Kies een afhaaldag van de oliebollenshop.' }, { status: 400, headers });
  }
  try {
    const [states, config] = await Promise.all([readStoreSnapshot(year), readConfig(year)]);
    return Response.json(shopDistribution(states, config.products, date), { headers });
  } catch {
    return Response.json({ message: 'De winkelverdeling kon niet worden opgehaald.' }, { status: 503, headers });
  }
}
