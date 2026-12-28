import { redirect } from 'next/navigation';
import { getIjsIpadAccount, getPickupIpadStoreId } from '../../../lib/auth/access';
import { getCurrentProfile } from '../../../lib/auth/session';
import { localDate, pickupDates } from '../../../oliebollenshop/model';
import OrderDesk from '../OrderDesk';
import LocalShopCount from '../LocalShopCount';

export const dynamic = 'force-dynamic';

export default async function Afhalen({ searchParams }: { searchParams: Promise<{ van?: string; telling?: string; nieuw?: string }> }) {
  const profile = await getCurrentProfile();
  const store = getPickupIpadStoreId(profile);
  const today = localDate();
  const year = Number(today.slice(0, 4));
  if (!profile?.active || !store || !pickupDates(year).includes(today)) redirect('/');
  const { van, telling, nieuw } = await searchParams;
  const ice = getIjsIpadAccount(profile.email);
  if (telling === '1') {
    const destinations = new Map([
      ['start', '/'],
      ['oud-en-nieuw', '/feestdagen/oud-en-nieuw?jaar=' + year],
      ['afhalen-start', '/winkel/oliebollen/afhalen?van=start'],
      ['afhalen-oud-en-nieuw', '/winkel/oliebollen/afhalen?van=oud-en-nieuw'],
      ['afhalen', '/winkel/oliebollen/afhalen'],
    ]);
    if (!ice) {
      destinations.set('overzicht', '/winkel/oliebollen');
      destinations.set('overzicht-oud-en-nieuw', '/winkel/oliebollen?jaar=' + year + '&van=oud-en-nieuw');
    }
    const back = destinations.get(van ?? '') ?? (ice ? '/ijs' : '/winkel');
    return <LocalShopCount key={store + today} store={store} date={today} back={back} />;
  }
  return <OrderDesk key={store + today + (nieuw === '1' ? '-nieuw' : '')} startNewOrder={nieuw === '1'}
    year={year} initialStore={store} initialDate={today} fromHoliday={van === 'oud-en-nieuw'}
    pickupOnly={van === 'start' ? 'start' : ice ? 'ijs' : 'winkel'} />;
}
