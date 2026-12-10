import { redirect } from 'next/navigation';
import { getCurrentProfile } from '../../lib/auth/session';
import { canManageShop, initialOrderEntryStore, initialShopStore, shopStores } from '../../oliebollenshop/access';
import { validYear, yearNow } from '../../oliebollenshop/model';
import OrderDesk from './OrderDesk';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: Promise<{ jaar?: string; winkel?: string; nieuw?: string; afhaalwinkel?: string; voorbeeld?: string }> }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/login');
  if (!shopStores(profile).length) redirect('/');
  const query = await searchParams;
  let year = yearNow(); try { if (query.jaar) year = validYear(Number(query.jaar)); } catch { /* Invalid year falls back to this year. */ }
  return <OrderDesk year={year} initialStore={initialShopStore(profile, query.winkel)} startNewOrder={query.nieuw === '1'} initialEntryStore={initialOrderEntryStore(profile, query.afhaalwinkel || query.winkel)} previewOnly={query.voorbeeld === '1' && canManageShop(profile)} />;
}
