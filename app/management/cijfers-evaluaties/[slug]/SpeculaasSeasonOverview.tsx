import figures from "./speculaas2026.json";

function ResultsTable({ rows }: { rows: string[][] }) {
  const [headers, ...body] = rows;
  return <div className="overflow-x-auto"><table className="w-full text-right text-xs tabular-nums">
    <thead><tr>{headers.map(header => <th key={header} scope="col" className="whitespace-nowrap bg-[#e6ede1] p-2 first:text-left">{header}</th>)}</tr></thead>
    <tbody>{body.map(row => <tr key={row[0]} className="border-b border-[#e4dfd6]">
      <th scope="row" className="p-2 text-left font-medium">{row[0]}</th>
      {row.slice(1).map((value, i) => <td key={headers[i+1]} className="whitespace-nowrap p-2">{value}</td>)}
    </tr>)}</tbody>
  </table></div>;
}

export default function SpeculaasSeasonOverview() {
  const weeks = figures.weeks.slice(1);
  const peak = Math.max(...weeks.map(row => Number(row.at(-1))));
  return <section className="space-y-3 rounded-xl bg-[#fffdf8] p-3 text-[#49342d]">
    <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
      <figure>
        <figcaption className="font-bold">Verkochte brokken per week</figcaption>
        <div className="mt-2 flex items-end gap-1 border-b border-[#a7b3a2]" aria-hidden="true">
          {weeks.map(row => {
            const total = Number(row.at(-1));
            return <div key={row[0]} className="flex-1 rounded-t-sm" title={`Week ${row[0]} · ${total} brokken`}
              style={{height: Math.round(68 * total / peak), backgroundColor: total === peak ? "#a27a8e" : "#91ab89"}} />;
          })}
        </div>
        <div className="flex justify-between text-[10px] text-[#645b54]"><span>Week 31</span><span>40</span><span>50</span></div>
        <p className="mt-1 text-xs">Septemberactie: 1.028 in week 39. Vóór pakjesavond: 833 in week 49.</p>
      </figure>
      <div><h2 className="font-bold">Zakelijk geleverd</h2>
        <p className="mb-1 text-xs">B2B-deelstand t/m 3 december · apart van de kassa</p>
        <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          {[["593","brokken met letter"],["355","speculaasplakken"],["275","boterkoeken"],["125","snackboxen"]].map(([count,label]) =>
            <div key={label} className="flex flex-col-reverse"><dt>{label}</dt><dd className="text-base font-bold">{count}</dd></div>)}
        </dl>
      </div>
    </div>
    <div><h2 className="text-sm font-bold">Winkelomzet</h2>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">{figures.shops.slice(1,5).map(([shop,,amount]) =>
        <div key={shop} className="rounded-md bg-[#e8eee5] px-2 py-1"><dt className="text-xs">{shop}</dt><dd className="text-sm font-bold">{amount}</dd></div>)}</dl>
    </div>
    <details><summary className="cursor-pointer text-sm font-bold">Winkeltotalen en brokken per week</summary>
      <ResultsTable rows={figures.shops} /><p className="my-2 text-xs">Week 31 en 50 zijn gedeeltelijk. De drukste dag was 19 september met 241 brokken.</p>
      <ResultsTable rows={figures.weeks} /></details>
    <details><summary className="cursor-pointer text-sm font-bold">Alle 24 artikelvarianten per winkel</summary>
      <ResultsTable rows={figures.articles} /><p className="text-sm">¹ Bezorgen staat apart van het winkeltotaal. Bron: QlikView.</p></details>
    <details><summary className="cursor-pointer text-sm font-bold">Weekverkoop, gemiddelde en piekweek per artikel</summary>
      <p className="my-2 text-sm">Cash-it bevat 20 koekvarianten. Het gemiddelde telt alle 18 volledige weken (32–49), inclusief nulweken.</p>
      {Object.entries(figures.details).map(([name,rows]) => <details key={name}><summary className="cursor-pointer p-2">{name}</summary><ResultsTable rows={rows}/></details>)}</details>
    <details><summary className="cursor-pointer text-sm font-bold">Winkelbonnen en kassaverkoop · 12 oktober t/m 5 december</summary>
      <ResultsTable rows={figures.orders}/><p className="text-sm">Het verschil van 4.159 losse brokken vraagt controle van de bonregels. Derving is hiermee niet vastgesteld.</p></details>
  </section>;
}
