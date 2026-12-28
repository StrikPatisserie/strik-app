import { redirect } from 'next/navigation';
import { getIjsIpadAccount, getPickupIpadStoreId } from '../../../lib/auth/access';
import { getCurrentProfile } from '../../../lib/auth/session';
import { localDate, pickupDates } from '../../../oliebollenshop/model';
import OrderDesk from '../OrderDesk';
import LocalShopCount from '../LocalShopCount';

export const dynamic = 'force-dynamic';

export default async function Afhalen({ searchParams }: { searchParams: Promise<{ van?: string; telling?: string }> }) {
  const profile = await getCurrentProfile();
  const store = getPickupIpadStoreId(profile);
  const today = localDate();
  const year = Number(today.slice(0, 4));
  if (!profile?.active || !store || !pickupDates(year).includes(today)) redirect('/');
  const { van, telling } = await searchParams;
  const ice = getIjsIpadAccount(profile.email);
  if (telling === '1') {
    const back = van === 'start' ? '/' :
      van === 'afhalen-start' ? '/winkel/oliebollen/afhalen?van=start' :
      van === 'afhalen' ? '/winkel/oliebollen/afhalen' :
      van === 'overzicht' && !ice ? '/winkel/oliebollen' : ice ? '/ijs' : '/winkel';
    return <LocalShopCount key={store + today} store={store} date={today} back={back} />;
  }
  return <OrderDesk year={year} initialStore={store} initialDate={today}
    pickupOnly={van === 'start' ? 'start' : ice ? 'ijs' : 'winkel'} />;
}
