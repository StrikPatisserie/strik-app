import { readOperational } from '../../../productie/operationalStore.server';
import { createCratePdf } from '../../../oliebollenshop/cratePdf.server';
import { createDistributionPdf } from '../../../oliebollenshop/distributionPdf.server';
import { dispatchRows } from '../../../oliebollenshop/business/dispatch';
import { bookKey, emptyBook } from '../../../oliebollenshop/business/rounds';
import { emptyTripBook, tripBookKey } from '../../../oliebollenshop/business/shopTrips';
import { shopSchedule } from '../../../oliebollenshop/business/shopSchedule';
import { getCurrentProfile } from '../../../lib/auth/session';
import { canAccessLogistiek, isWinkelIpadAccount } from '../../../lib/auth/access';
import { beforePickupCutoff, pickupDates } from '../../../oliebollenshop/model';
import { readConfig, readStoreSnapshot } from '../../../oliebollenshop/server';
import { shopDistribution } from '../../../oliebollenshop/shopDistribution';
import { packingOrders } from '../../../oliebollenshop/logistics.server';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store' };

export async function GET(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile || !canAccessLogistiek(profile) || isWinkelIpadAccount(profile)) {
    return Response.json({ message: 'Geen toegang tot daglogistiek.' }, { status: 403, headers });
  }
  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date') ?? '';
  const format = searchParams.get('pdf');
  const year = Number(date.slice(0, 4));
  if (year < 2026 || year > 2099 || !pickupDates(year).includes(date)) {
    return Response.json({ message: 'Kies een afhaaldag van de oliebollenshop.' }, { status: 400, headers });
  }
  try {
    const [states, config, book] = await Promise.all([readStoreSnapshot(year), readConfig(year), readOperational(bookKey(year), emptyBook())]);
    const orders = await packingOrders(date, states, book.rounds);
    if (format === '1' || format === 'verdeelvellen') {
      const now = new Date();
      const name = format === '1' ? 'Krattenlijst' : 'Verdeelvellen';
      const args = [states, config.products, date, orders.rounds, now, beforePickupCutoff(date, now), orders] as const;
      const pdf = format === '1'
        ? await createCratePdf(...args, shopSchedule(states, config.products, date, await readOperational(tripBookKey(year,date), emptyTripBook())))
        : await createDistributionPdf(...args);
      return new Response(new Uint8Array(pdf), { headers: {...headers, 'Content-Type':'application/pdf', 'Content-Disposition':'attachment; filename="'+name+'-'+date+'.pdf"'} });
    }
    return Response.json({ ...shopDistribution(states, config.products, date),
      deliveries: dispatchRows(orders.rounds,date), bonOrders: orders.bonOrders, checks: orders.checks,
      finalImportedAt: orders.finalImportedAt }, { headers });
  } catch {
    return Response.json({ message: 'De winkelverdeling kon niet worden opgehaald.' }, { status: 503, headers });
  }
}
