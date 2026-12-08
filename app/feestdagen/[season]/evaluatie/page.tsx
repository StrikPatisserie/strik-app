import { notFound } from 'next/navigation';
import { amsterdamYear, holiday } from '../../model';
import ManagementHolidayEvaluationPage from '@/app/management/cijfers-evaluaties/[slug]/page';

export const dynamic = 'force-dynamic';

// Both entrances render the same edition and read the same notes/costs/report.
export default async function Page({ params, searchParams }: {
  params: Promise<{ season: string }>;
  searchParams: Promise<{ jaar?: string }>;
}) {
  const { season } = await params;
  const h = holiday(season);
  if (!h) notFound();
  const { jaar } = await searchParams;
  const year = /^20\d{2}$/.test(jaar || '') ? jaar! : String(amsterdamYear());
  return ManagementHolidayEvaluationPage({ params: Promise.resolve({ slug: `${h.slug}-${year}` }) });
}
