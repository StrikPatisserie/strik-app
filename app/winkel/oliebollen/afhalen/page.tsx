import { redirect } from 'next/navigation';
import { getIjsIpadAccount, getPickupIpadStoreId } from '../../../lib/auth/access';
import { getCurrentProfile } from '../../../lib/auth/session';
import { localDate, pickupDates } from '../../../oliebollenshop/model';
import OrderDesk from '../OrderDesk';

export const dynamic = 'force-dynamic';

export default async function Afhalen({ searchParams }: { searchParams: Promise<{ van?: string }> }) {
  const profile = await getCurrentProfile();
  const store = getPickupIpadStoreId(profile);
  const today = localDate();
  const year = Number(today.slice(0, 4));
  if (!profile?.active || !store || !pickupDates(year).includes(today)) redirect('/');
  return <OrderDesk year={year} initialStore={store} initialDate={today}
    pickupOnly={(await searchParams).van === 'start' ? 'start' : getIjsIpadAccount(profile.email) ? 'ijs' : 'winkel'} />;
}
