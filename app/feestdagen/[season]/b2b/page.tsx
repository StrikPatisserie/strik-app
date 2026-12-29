import { notFound } from 'next/navigation';
import { StrikShell } from '../../../StrikUI';
import { requireCurrentProfile } from '../../../lib/auth/session';
import { canOpenBusinessDesk } from '../../../oliebollenshop/business/access.server';
import { readOperational } from '../../../productie/operationalStore.server';
import { pickupDates, yearNow } from '../../../oliebollenshop/model';
import { bookKey, emptyBook } from '../../../oliebollenshop/business/rounds';
import BusinessDesk from '../../../oliebollenshop/business/BusinessDesk';
import { readStoreSnapshot } from '../../../oliebollenshop/server';
import { shopPlanning } from '../../../oliebollenshop/business/shopPlanning';

export const dynamic = 'force-dynamic';
export default async function BusinessPage({ params, searchParams }: {
  params: Promise<{ season: string }>; searchParams: Promise<{ jaar?: string; dag?: string; van?: string; tab?: string }>;
}) {
  const profile = await requireCurrentProfile();
  if ((await params).season !== 'oud-en-nieuw' || !(await canOpenBusinessDesk(profile))) notFound();
  const query = await searchParams;
  const year = Number(query.jaar || yearNow());
  if (!Number.isInteger(year) || year < 2026 || year > 2099) notFound();
  const [book, plans] = await Promise.all([
    readOperational(bookKey(year), emptyBook()),
    readStoreSnapshot(year).then(states=>shopPlanning(states,year)).catch(()=>null),
  ]);
  const day = query.dag && (pickupDates(year).includes(query.dag) || book.rounds.some(round => round.date === query.dag))
    ? query.dag : '';
  const fromDayStart = query.van === 'dagstart' && Boolean(day);
  const tab = query.tab === 'deliver' || (fromDayStart && query.tab !== 'plan') ? 'deliver' : 'plan';
  const back = fromDayStart ? `/bakkerij/logistiek/dagstart?date=${day}` : `/feestdagen/oud-en-nieuw?jaar=${year}`;
  return <StrikShell extraWide backHref={back} backLabel={fromDayStart ? 'Dagstart' : 'Oud & Nieuw'}>
    <BusinessDesk key={`${year}:${day}:${tab}`} year={year} initial={book} initialDay={day} initialTab={tab} fromDayStart={fromDayStart} plans={plans}/>
  </StrikShell>;
}
