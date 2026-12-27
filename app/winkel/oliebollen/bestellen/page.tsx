import { redirect } from 'next/navigation';
import { getCurrentProfile } from '../../../lib/auth/session';
import { initialOrderEntryStore, orderEntryStores, initialShopStore } from '../../../oliebollenshop/access';
import { validYear, yearNow } from '../../../oliebollenshop/model';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: Promise<{ jaar?: string; van?: string; winkel?: string }> }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/login?next=%2Fwinkel%2Foliebollen%2Fbestellen');
  const stores = orderEntryStores(profile);
  if (!stores.length) redirect('/');
  const query = await searchParams;
  let year = yearNow(); try { if (query.jaar) year = validYear(Number(query.jaar)); } catch { /* Invalid year falls back to this year. */ }
  const params = new URLSearchParams({ jaar: String(year), nieuw: '1', winkel: initialShopStore(profile, query.winkel), afhaalwinkel: initialOrderEntryStore(profile, query.winkel) });
  if (query.van === 'oud-en-nieuw') params.set('van', 'oud-en-nieuw');
  redirect(`/winkel/oliebollen?${params}`);
}
