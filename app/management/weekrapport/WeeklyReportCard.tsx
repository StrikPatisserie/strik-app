import Link from "next/link";
import { addDays, weekLabel } from "../../productie/planning";
import { getIsoWeek } from "../revenueData";
import { latestWeekReport } from "./report.server";
import type { WeekReport } from "./weekReport";

const euros = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const numbers = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 2 });
const dayLabel = new Intl.DateTimeFormat("nl-NL", { weekday: "short", timeZone: "UTC" });
const amount = (value: number | null) => value === null ? "—" : euros.format(value);

function difference(current: number | null, previous: number | null) {
  if (current === null || previous === null || previous <= 0) return null;
  const percent = Math.round((current / previous - 1) * 1000) / 10;
  return (percent > 0 ? "+" : "") + numbers.format(percent) + "%";
}

export default async function WeeklyReportCard({ compact = false }: { compact?: boolean }) {
  let report: WeekReport;
  try {
    report = await latestWeekReport();
  } catch {
    return <p role="status" className="my-3 rounded-xl bg-[#fffaf0] p-3 text-sm">Het weekrapport is tijdelijk niet beschikbaar.</p>;
  }
  const { start, shops, products } = report;
  const complete = shops.every(row => row.missing.length === 0);
  const known = shops.some(row => row.amount !== null);
  const sum = known ? shops.reduce((total, row) => total + (row.amount ?? 0), 0) : null;
  const previous = shops.every(row => row.previous !== null) ? shops.reduce((total, row) => total + (row.previous ?? 0), 0) : null;
  const change = complete ? difference(sum, previous) : null;
  const above = shops.filter(row => row.amount !== null && row.previous !== null && row.amount > row.previous).length;
  const title = "Weekrapport · week " + getIsoWeek(new Date(start));
  const period = weekLabel(start, true);
  if (compact) return (
    <Link href="/management#weekrapport" className="mt-3 flex max-w-lg items-center justify-between gap-3 rounded-2xl border border-[#c3d3bc] bg-[#fffaf0] px-4 py-3 text-sm shadow-sm hover:bg-white">
      <span><strong className="block">{title}</strong><span>{period} · {amount(sum)}{complete ? " omzet" : " voorlopig"}{change && " · " + change + " t.o.v. vorig jaar"}</span></span>
      <span aria-hidden="true">→</span>
    </Link>
  );
  return (
    <section id="weekrapport" aria-labelledby="weekrapport-titel" className="mt-4 scroll-mt-4 rounded-2xl border border-[#c3d3bc] bg-[#fffaf0] p-4 text-[#49342d] shadow-sm sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="weekrapport-titel" className="text-xl font-black">{title}</h2>
        <span className="text-sm">{period} {addDays(start, 6).slice(0, 4)}</span>
      </div>
      <p className="mt-2 text-sm"><strong className="text-2xl tabular-nums">{amount(sum)}</strong> {complete ? "winkelomzet" : "voorlopige winkelomzet"}
        {change && <span className="ml-2 inline-block rounded-md bg-[#c3d3bc]/65 px-2 py-1 font-bold">{change} t.o.v. vorig jaar</span>}
      </p>
      {complete && previous !== null && <p className="mt-1 text-sm">{above === 4 ? "Alle vier de winkels draaiden meer omzet dan vorig jaar." : above === 0 ? "Geen van de vier winkels kwam boven de omzet van vorig jaar uit." : above === 1 ? "Eén winkel draaide meer omzet dan vorig jaar." : above + " van de 4 winkels draaiden meer omzet dan vorig jaar."}</p>}
      <div className="mt-4 grid items-start gap-4 md:grid-cols-[1.25fr_1fr]">
        <div>
          <table className="w-full text-left text-xs tabular-nums sm:text-sm">
            <caption className="sr-only">Weekomzet per winkel</caption>
            <thead className="border-b border-[#c3d3bc]"><tr>{["Winkel", "Deze week", "Vorig jaar", "Verschil"].map((label, index) => <th key={label} scope="col" className={index ? "pb-2 text-right" : "pb-2"}>{label}</th>)}</tr></thead>
            <tbody>{shops.map(row => <tr key={row.shop} className="border-b border-[#c3d3bc]/50">
              <th scope="row" className="py-2 font-semibold">{row.shop}
                {row.missing.length > 0 && <span className="block text-xs font-normal">Ontbreekt {row.missing.map(date => dayLabel.format(new Date(date))).join(", ")}</span>}
              </th>
              <td className="text-right">{amount(row.amount)}</td><td className="text-right">{amount(row.previous)}</td>
              <td className="text-right font-semibold">{(!row.missing.length && difference(row.amount, row.previous)) || "—"}</td>
            </tr>)}</tbody>
          </table>
          <p className="mt-2 text-xs">Vorig jaar · {weekLabel(addDays(start, -364))}</p>
        </div>
        <details className="rounded-xl border border-[#c3d3bc] bg-white px-3 py-2">
          <summary className="cursor-pointer rounded py-1 font-bold">Top 10 uitgeleverd aan de winkels
            {products.top[0] && <span className="mt-1 block text-sm font-normal">Op 1 · {products.top[0].name} ({numbers.format(products.top[0].quantity)})</span>}
          </summary>
          {products.top.length > 0 ? <ol className="mt-2 list-decimal space-y-1 pl-6 text-sm">
            {products.top.map(row => <li key={row.article} className="pl-1"><span className="flex justify-between gap-2"><span>{row.name}</span><strong className="tabular-nums">{numbers.format(row.quantity)}</strong></span></li>)}
          </ol> : <p className="py-2 text-sm">Er zijn voor deze week nog geen productaantallen op winkelbonnen gevonden.</p>}
          <p className="mt-2 text-xs">Aantallen per artikel op definitieve daglogistiekbonnen · {products.days} {products.days === 1 ? "bondag" : "bondagen"}.</p>
        </details>
      </div>
    </section>
  );
}
