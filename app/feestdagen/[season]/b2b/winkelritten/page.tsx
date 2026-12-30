import { notFound } from 'next/navigation';
import { StrikShell } from '../../../../StrikUI';
import { requireCurrentProfile } from '../../../../lib/auth/session';
import { localDate, pickupDates, yearNow } from '../../../../oliebollenshop/model';
import { canOpenBusinessDesk } from '../../../../oliebollenshop/business/access.server';
import { readPickupLabels, readTripDashboard } from '../../../../oliebollenshop/business/shopTrips.server';
import ShopTripsDesk from '../../../../oliebollenshop/business/ShopTripsDesk';

export const dynamic = 'force-dynamic';
export default async function ShopTripsPage({ params, searchParams }: {
  params: Promise<{ season: string }>; searchParams: Promise<{ jaar?: string; dag?: string; van?: string; tab?: string }>;
}) {
  const profile = await requireCurrentProfile();
  if ((await params).season !== 'oud-en-nieuw' || !(await canOpenBusinessDesk(profile))) notFound();
  const query = await searchParams;
  const year = Number(query.jaar || yearNow());
  if (!Number.isInteger(year) || year < 2026 || year > 2099) notFound();
  const dates = pickupDates(year);
  const today = localDate();
  const date = query.dag ?? dates.find(d => d >= today) ?? dates[dates.length - 1];
  if (!dates.includes(date)) notFound();
  const [{ book, demand, business, bons, checks }, labels] = await Promise.all([
    readTripDashboard(year, date), readPickupLabels(year,date,profile.id).catch(()=>null),
  ]);
  const navigation = new URLSearchParams({ jaar: String(year) });
  if (query.van === 'dagstart') navigation.set('van', 'dagstart');
  const fromDayStart = query.van === 'dagstart';
  return <StrikShell extraWide backHref={fromDayStart ? '/bakkerij/logistiek/dagstart?date='+date : `/feestdagen/oud-en-nieuw/b2b?${navigation}&dag=${date}`} backLabel={fromDayStart ? 'Dagstart' : 'Logistiek'}>
    <ShopTripsDesk key={profile.id+':'+date} today={today} navigation={navigation.toString()} dates={dates} demand={demand} initial={book} initialBusiness={business} year={year} bons={bons} checks={checks} labels={labels} />
  </StrikShell>;
}
