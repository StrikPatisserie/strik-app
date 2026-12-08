import 'server-only';
import { createAdminClient } from '@/app/lib/supabase/admin';
import { parseEvaluationReport } from './report';

export async function getEvaluationReport(slug: string) {
  const { data, error } = await createAdminClient().from('app_settings').select('value').eq('key', `holiday_evaluation_report:${slug}`).maybeSingle();
  if (error) throw Error('De evaluatiecijfers konden niet worden geladen. Probeer opnieuw.');
  if (!data) return null;
  const report = parseEvaluationReport(data.value);
  if (!report) throw Error('De opgeslagen evaluatiecijfers konden niet worden gelezen.');
  return report;
}
