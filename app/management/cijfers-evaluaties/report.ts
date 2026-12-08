export type EvaluationReport = {
  version: 1;
  updatedAt: string;
  period: string;
  status: string;
  metrics: { label: string; value: string; note: string }[];
  conclusions: string[];
  openItems: string[];
  sections: { id: string; title: string; note: string; columns: string[]; rows: string[][]; expanded: boolean }[];
};

const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.length <= 5000;
const texts = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 100 && v.every(text);

// Reports are stored per edition, separately from editable notes and frozen costs.
export function parseEvaluationReport(value: unknown): EvaluationReport | null {
  if (!record(value) || value.version !== 1 || !text(value.updatedAt) || !text(value.period) || !text(value.status)) return null;
  if (!texts(value.conclusions) || !texts(value.openItems)) return null;
  if (!Array.isArray(value.metrics) || value.metrics.length > 6 || !value.metrics.every(m => record(m) && text(m.label) && text(m.value) && text(m.note))) return null;
  if (!Array.isArray(value.sections) || value.sections.length > 12 || !value.sections.every(s =>
    record(s) && text(s.id) && /^[a-z0-9-]+$/.test(s.id) && text(s.title) && text(s.note) && texts(s.columns) && s.columns.length > 0 && s.columns.length <= 12 && typeof s.expanded === 'boolean' &&
    Array.isArray(s.rows) && s.rows.length <= 100 && s.rows.every(row => texts(row) && row.length === (s.columns as string[]).length)
  )) return null;
  return value as EvaluationReport;
}
