import type { EvaluationReport } from '../report';

export default function EvaluationReportView({ report }: { report: EvaluationReport }) {
  return <div className="space-y-4">
    <section aria-label="Kerncijfers" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {report.metrics.map(m => <article key={m.label} className="rounded-2xl bg-[#a27a8e] p-4 text-white shadow-sm">
        <p className="text-xs font-semibold">{m.label}</p><p className="my-2 text-2xl font-black tabular-nums">{m.value}</p><p className="text-xs leading-relaxed text-white/90">{m.note}</p>
      </article>)}
    </section>
    <section className="rounded-2xl bg-white/95 p-4 sm:p-5">
      <h2 className="text-lg font-bold">Belangrijkste conclusies</h2>
      <ul className="mt-3 space-y-2 pl-5 text-sm leading-relaxed list-disc">{report.conclusions.map(c => <li key={c}>{c}</li>)}</ul>
      {report.openItems.length > 0 && <aside className="mt-4 rounded-xl border-l-4 border-[#fed500] bg-[#fff9d8] p-3 text-sm">
        <p className="font-bold">Nog aan te vullen</p><p className="mt-1">{report.openItems[0]}</p>
        {report.openItems.length > 1 && <details className="mt-2"><summary className="cursor-pointer underline underline-offset-2">Overige open punten ({report.openItems.length - 1})</summary><ul className="mt-2 list-disc space-y-1 pl-5">{report.openItems.slice(1).map(p => <li key={p}>{p}</li>)}</ul></details>}
      </aside>}
    </section>
    <div className="grid items-start gap-4 xl:grid-cols-2">
      {report.sections.map(s => <section key={s.id} id={s.id} className="min-w-0 overflow-hidden rounded-2xl bg-white/95">
        <details open={s.expanded}>
          <summary className="cursor-pointer px-4 py-4 font-bold text-base">{s.title}</summary>
          <div className="border-t border-black/10 px-4 pb-4">
            <p className="my-3 text-xs leading-relaxed text-[#625b53]">{s.note}</p>
            <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={s.title}>
              <table className="w-full text-left text-sm tabular-nums">
                <thead className="bg-[#eaf0e7]"><tr>{s.columns.map((c,i) => <th key={`${c}-${i}`} scope="col" className="px-2 py-2 font-semibold whitespace-nowrap">{c}</th>)}</tr></thead>
                <tbody>{s.rows.map((row,i) => <tr key={i} className="border-b border-black/10 last:border-b-0">{row.map((v,j) => j === 0 ? <th key={j} scope="row" className="px-2 py-2 font-medium">{v}</th> : <td key={j} className="px-2 py-2 whitespace-nowrap">{v}</td>)}</tr>)}</tbody>
              </table>
            </div>
          </div>
        </details>
      </section>)}
    </div>
  </div>;
}
