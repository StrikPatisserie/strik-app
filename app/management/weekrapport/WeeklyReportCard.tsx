import { readOperational } from "../../productie/operationalStore.server";
import { revenueQuarter, cashWeekKey, type CashWeek } from "./cashIt";
import { addDays, weekLabel } from "../../productie/planning";
import { getIsoWeek } from "../revenueData";
import { latestWeekReport } from "./report.server";
import type { WeekReport } from "./weekReport";

const moneyExact = new Intl.NumberFormat("nl-NL",{style:"currency",currency:"EUR"});
const euros = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
const numbers = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 2 });
const dayLabel = new Intl.DateTimeFormat("nl-NL", { weekday: "short", timeZone: "UTC" });
const amount = (value: number | null) => value === null ? "—" : euros.format(value);

function difference(current: number | null, previous: number | null) {
  if (current === null || previous === null || previous <= 0) return null;
  const percent = Math.round((current / previous - 1) * 1000) / 10;
  return (percent > 0 ? "+" : "") + numbers.format(percent) + "%";
}

export default async function WeeklyReportCard() {
  let report: WeekReport;
  try {
    report = await latestWeekReport();
  } catch {
    return <p role="status" className="my-3 rounded-xl bg-[#fffaf0] p-3 text-sm">Het weekrapport is tijdelijk niet beschikbaar.</p>;
  }
  const { start, shops, products } = report;
  const cash = (await Promise.all(shops.map(row => readOperational<CashWeek|null>(cashWeekKey(start,row.shop),null)))).filter((week): week is CashWeek => week !== null);
  const complete = shops.every(row => row.missing.length === 0);
  const known = shops.some(row => row.amount !== null);
  const sum = known ? shops.reduce((total, row) => total + (row.amount ?? 0), 0) : null;
  const previous = shops.every(row => row.previous !== null) ? shops.reduce((total, row) => total + (row.previous ?? 0), 0) : null;
  const change = complete ? difference(sum, previous) : null;
  const highest = Math.max(1, ...shops.map(row => row.amount ?? 0));
  return (
    <section id="weekrapport" aria-label="Weekrapport" className="mt-3 max-w-2xl rounded-2xl border border-[#c3d3bc] bg-[#fffaf0] px-4 py-3 text-[#49342d]">
      <div className="flex items-baseline justify-between gap-2">
        <strong className="text-sm">Weekrapport · {getIsoWeek(new Date(start))}</strong>
        <span className="text-xs">{weekLabel(start, true)}</span>
      </div>
      <div className="mt-3 grid gap-4 sm:grid-cols-[1fr_1.2fr] sm:items-center">
        <div>
          <div className="text-xs">{complete ? "Winkelomzet" : "Voorlopige winkelomzet"}</div>
          <strong className="block text-3xl leading-tight tabular-nums">{amount(sum)}</strong>
          {change && <span className="mt-1 inline-block rounded-full bg-[#c3d3bc]/50 px-2 py-0.5 text-xs font-semibold">{change} t.o.v. vorig jaar</span>}
        </div>
        <ul className="space-y-1">
          {shops.map(row => <li key={row.shop} className="grid grid-cols-[5rem_1fr_auto] items-center gap-2 text-xs">
            <span>{row.shop}</span>
            <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-[#c3d3bc]/40"><span className="block h-full rounded-full bg-[#627b5c]" style={{width: Math.max(0, (row.amount ?? 0) / highest * 100) + "%"}} /></span>
            <strong className="tabular-nums">{amount(row.amount)}</strong>
          </li>)}
        </ul>
      </div>
      <details className="mt-3 border-t border-[#c3d3bc] pt-2">
        <summary className="cursor-pointer text-xs font-semibold">Winkelverkopen en jaarvergelijking</summary>
      {cash.length>0 && <div className="mt-3 space-y-2"><strong className="text-sm">Cash-it · verkocht per winkel</strong>
        {cash.map(week => {const quarter=revenueQuarter(week);return <details key={week.shop} className="rounded-lg bg-white px-3 py-2 text-sm"><summary className="cursor-pointer font-semibold">{week.shop} · Top 15</summary>
          {quarter && <section className="my-2 rounded-lg bg-[#c3d3bc]/30 p-2"><strong>{quarter.rows.length} producten · {numbers.format(quarter.share)}% van de weekomzet</strong>
            <ol>{quarter.rows.map(i=><li key={i.article+i.name} className="flex justify-between gap-2"><span>{i.name}</span><b>{moneyExact.format(i.cents!/100)}</b></li>)}</ol>
            <p className="border-t pt-1 text-xs">{moneyExact.format(quarter.subtotal/100)} van {moneyExact.format(week.totalCents!/100)} rapportomzet</p></section>}
          {(["stuks","gram"] as const).map(unit=><div key={unit}><p className="mt-2 text-xs font-bold">{unit==="stuks"?"Verkochte aantallen":"Gewogen verkoop (gram)"}</p>
            <ol className="list-decimal pl-5">{week.items.filter(i=>i.unit===unit && i.quantity>0 && !/^(?:Tasje |Fooi |Strik Kadobon)/i.test(i.name)).sort((a,b)=>b.quantity-a.quantity||a.name.localeCompare(b.name,"nl")).slice(0,15).map(i=><li key={i.article+i.name}><span className="flex justify-between gap-2"><span>{i.name}</span><b>{numbers.format(i.quantity)}</b></span></li>)}</ol></div>)}
        </details>})}</div>}
      <div className="mt-4 grid items-start gap-4 grid-cols-1">
        <div>
          <table className="w-full text-left text-xs tabular-nums sm:text-sm">
            <caption className="sr-only">Weekomzet per winkel</caption>
            <thead className="border-b border-[#c3d3bc]"><tr>{["Winkel", "Deze week", "Vorig jaar", "Verschil"].map((label, index) => <th key={label} scope="col" className={index ? "pb-2 text-right" : "pb-2"}>{label}</th>)}</tr></thead>
            <tbody>{shops.map(row => <tr key={row.shop} className="border-b border-[#c3d3bc]/50">
              <th scope="row" className="py-1 font-semibold">{row.shop}
                {row.missing.length > 0 && <span className="block text-xs font-normal">Ontbreekt {row.missing.map(date => dayLabel.format(new Date(date))).join(", ")}</span>}
              </th>
              <td className="text-right">{amount(row.amount)}</td><td className="text-right">{amount(row.previous)}</td>
              <td className="text-right font-semibold">{(!row.missing.length && difference(row.amount, row.previous)) || "—"}</td>
            </tr>)}</tbody>
          </table>
          <p className="mt-2 text-xs">Vorig jaar · {weekLabel(addDays(start, -364))}</p>
        </div>
        <div className="rounded-xl border border-[#c3d3bc] bg-white px-3 py-2">
          <strong className="block py-1 text-sm">Top 10 uitgeleverd aan de winkels
          </strong>
          {products.top.length > 0 ? <ol className="mt-2 list-decimal space-y-1 pl-6 text-sm">
            {products.top.map(row => <li key={row.article} className="pl-1"><span className="flex justify-between gap-2"><span>{row.name}</span><strong className="tabular-nums">{numbers.format(row.quantity)}</strong></span></li>)}
          </ol> : <p className="py-2 text-sm">Er zijn voor deze week nog geen productaantallen op winkelbonnen gevonden.</p>}
          <p className="mt-2 text-xs">Aantallen per artikel op definitieve daglogistiekbonnen · {products.days} {products.days === 1 ? "bondag" : "bondagen"}.</p>
        </div>
      </div>
      </details>
    </section>
  );
}
