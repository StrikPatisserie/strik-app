import { redirect } from 'next/navigation';
import { getPickupIpadStoreId } from '../../lib/auth/access';
import { getCurrentProfile } from '../../lib/auth/session';
import { canManageShop, initialOrderEntryStore, initialShopStore, shopStores } from '../../oliebollenshop/access';
import { validYear, yearNow } from '../../oliebollenshop/model';
import OrderDesk from './OrderDesk';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: Promise<{ jaar?: string; van?: string; datum?: string; winkel?: string; nieuw?: string; afhaalwinkel?: string; retouren?: string }> }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/login');
  if (!shopStores(profile).length) redirect('/');
  const query = await searchParams;
  let year = yearNow(); try { if (query.jaar) year = validYear(Number(query.jaar)); } catch { /* Invalid year falls back to this year. */ }
  if (query.retouren === '1') {
    if (!canManageShop(profile)) redirect('/');
    return <OrderDesk key={'retouren-'+year} year={year} countsOnly fromHoliday={query.van === 'oud-en-nieuw'} initialDate={query.datum} initialStore="alle" />;
  }
  return <OrderDesk year={year} countStore={getPickupIpadStoreId(profile)} fromHoliday={query.van === 'oud-en-nieuw'} initialDate={query.datum} initialStore={initialShopStore(profile, query.winkel)} startNewOrder={query.nieuw === '1'} initialEntryStore={initialOrderEntryStore(profile, query.afhaalwinkel || query.winkel)} />;
}
