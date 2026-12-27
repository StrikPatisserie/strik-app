import { notFound } from 'next/navigation';
import { requireAdminProfile } from '@/app/lib/auth/session';
import { StrikShell } from '@/app/StrikUI';
import { readOperational } from '@/app/productie/operationalStore.server';
import { amsterdamYear } from '../../model';
import { getAutumnChecklist } from '../../kerstchecklist.server';
import Checklist from './Checklist';

export const dynamic = 'force-dynamic';

export default async function AutumnChecklistPage({ params, searchParams }: {
  params: Promise<{ season: string }>;
  searchParams: Promise<{ jaar?: string }>;
}) {
  await requireAdminProfile();
  const { season } = await params;
  const { jaar } = await searchParams;
  const year = jaar === undefined ? Math.max(amsterdamYear(), 2027) : Number(jaar);
  if (!['najaar', 'sint', 'kerst', 'oud-en-nieuw'].includes(season) || !Number.isInteger(year) || year < 2027 || year > amsterdamYear() + 5) notFound();

  const [{ groups }, progress] = await Promise.all([
    getAutumnChecklist(year),
    readOperational<{ done: string[] }>(`feestdagen:kerstchecklist:${year}:taken`, { done: [] }),
  ]);
  return (
    <StrikShell backHref={`/feestdagen?jaar=${year}`} backLabel="Feestdagen">
      <Checklist key={year} year={year} groups={groups} initial={progress.done} />
    </StrikShell>
  );
}
