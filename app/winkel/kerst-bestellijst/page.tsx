import { redirect } from 'next/navigation';
import { getCurrentProfile } from '../../lib/auth/session';
import { allowedStores, canViewOrders } from './access';
import { localDate } from './model';
import OrderLog from './OrderLog';
export const dynamic = 'force-dynamic';
export default async function Page() {
  const profile = await getCurrentProfile();
  if (!profile) redirect('/login');
  if (!canViewOrders(profile)) redirect('/');
  return <OrderLog stores={allowedStores(profile)} initialYear={Number(localDate().slice(0, 4))} />;
}
