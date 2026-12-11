import { notFound } from 'next/navigation';
import { StrikShell } from '../../../StrikUI';
import { requireCurrentProfile } from '../../../lib/auth/session';
import { canOpenBusinessDesk } from '../../../oliebollenshop/business/access.server';
import { readOperational } from '../../../productie/operationalStore.server';
import { yearNow } from '../../../oliebollenshop/model';
import { bookKey, emptyBook } from '../../../oliebollenshop/business/rounds';
import BusinessDesk from '../../../oliebollenshop/business/BusinessDesk';

export const dynamic = 'force-dynamic';
export default async function BusinessPage({ params, searchParams }: {
  params: Promise<{ season: string }>; searchParams: Promise<{ jaar?: string }>;
}) {
  const profile = await requireCurrentProfile();
  if ((await params).season !== 'oud-en-nieuw' || !(await canOpenBusinessDesk(profile))) notFound();
  const year = Number((await searchParams).jaar || yearNow());
  if (!Number.isInteger(year) || year < 2026 || year > 2099) notFound();
  const book = await readOperational(bookKey(year), emptyBook());
  return <StrikShell extraWide><BusinessDesk key={year} year={year} initial={book} /></StrikShell>;
}
