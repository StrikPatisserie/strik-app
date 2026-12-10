import { redirect } from 'next/navigation';
import { getCurrentProfile } from '../../../lib/auth/session';
import { canManageShop, initialOrderEntryStore, orderEntryStores, shopStores } from '../../../oliebollenshop/access';
import { validYear, yearNow } from '../../../oliebollenshop/model';
import { readConfig } from '../../../oliebollenshop/server';
import StoreShop from '../StoreShop';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: Promise<{ jaar?: string; winkel?: string; voorbeeld?: string }> }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/login?next=%2Fwinkel%2Foliebollen%2Fbestellen');
  const stores = orderEntryStores(profile);
  if (!stores.length) redirect('/');
  const query = await searchParams;
  let year = yearNow(); try { if (query.jaar) year = validYear(Number(query.jaar)); } catch { /* Invalid year falls back to this year. */ }
  return <StoreShop config={await readConfig(year)} stores={stores} overviewStores={shopStores(profile)} initialStore={initialOrderEntryStore(profile, query.winkel)} preview={query.voorbeeld === '1' && canManageShop(profile)} />;
}
