import { redirect } from 'next/navigation';
import { getCurrentProfile } from '../../lib/auth/session';
import { shopStores } from '../../oliebollenshop/access';
import { validYear, yearNow } from '../../oliebollenshop/model';
import OrderDesk from './OrderDesk';
export const dynamic = 'force-dynamic';
export default async function Page({ searchParams }: { searchParams: Promise<{ jaar?: string; winkel?: string }> }) {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/login');
  if (!shopStores(profile).length) redirect('/');
  const query = await searchParams;
  let year = yearNow(); try { if (query.jaar) year = validYear(Number(query.jaar)); } catch { /* Invalid year falls back to this year. */ }
  return <OrderDesk year={year} initialStore={shopStores(profile).includes(query.winkel || "") ? query.winkel : undefined} />;
}
