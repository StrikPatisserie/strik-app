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

function ArticleTable({ rows }: { rows: string[][] }) {
  const headers = figures.articles[0].slice(0, 6);
  return <div className="overflow-x-auto"><table className="w-full text-right text-xs leading-tight tabular-nums">
    <thead><tr>{headers.map(label => <th key={label} scope="col" className="bg-[#e6ede1] px-1 py-1.5 first:text-left">{label}</th>)}</tr></thead>
    <tbody>{rows.map(([name, ...values]) => <tr key={name} className="border-b border-[#e4dfd6] even:bg-white">
      <th scope="row" className="px-1 py-1 text-left font-medium">{name}</th>
      {values.slice(0, 5).map((value, i) => <td key={headers[i+1]} className="px-1 py-1 last:font-bold">{value}</td>)}
    </tr>)}</tbody>
  </table></div>;
}

export default function SpeculaasSeasonOverview() {
  const articles = figures.articles.slice(1);
  const brokken = articles.filter(row => row[0].startsWith("Speculaas Brok "));
  const ordered = [...brokken, ...articles.filter(row => !brokken.includes(row))];
  const weeks = figures.weeks.slice(1);
  const peak = Math.max(...weeks.map(row => Number(row.at(-1))));
  return <section className="space-y-3 rounded-xl bg-[#fffdf8] p-3 text-[#49342d]">
    <header><h2 className="font-bold">Verkochte artikelen per winkel</h2>
      <p className="text-xs">24 varianten · augustus–december · aantallen volgens QlikView</p></header>
    <div className="grid gap-2 xl:grid-cols-2 xl:gap-4">
      <ArticleTable rows={ordered.slice(0, 12)} /><ArticleTable rows={ordered.slice(12)} />
    </div>
    <div className="grid gap-4 md:grid-cols-[3fr_2fr]">
      <figure>
        <figcaption className="font-bold">Losse brokken · verkoop per week</figcaption>
        <div className="mt-2 flex items-end gap-1 border-b border-[#a7b3a2]" aria-hidden="true">
          {weeks.map(row => {
            const total = Number(row.at(-1));
            return <div key={row[0]} className="flex-1 rounded-t-sm" title={`Week ${row[0]} · ${total} brokken`}
              style={{height: Math.round(44 * total / peak), backgroundColor: total === peak ? "#a27a8e" : "#91ab89"}} />;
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
    <details><summary className="cursor-pointer text-sm font-bold">Winkelomzet, verkoopeenheden en bezorgen</summary>
      <p className="my-1 text-xs">27.830 kassa-eenheden voor het hele assortiment: stuks, pakken en porties van 100 gram. Bezorgen staat apart.</p>
      <ResultsTable rows={figures.shops} /><ResultsTable rows={figures.articles} /></details>
    <details><summary className="cursor-pointer text-sm font-bold">Exacte brokkenverkoop per week en winkel</summary>
      <p className="my-1 text-xs">Cash-it · Week 31 en 50 zijn gedeeltelijk.</p><ResultsTable rows={figures.weeks} /></details>
    <details><summary className="cursor-pointer text-sm font-bold">Weekverkoop, gemiddelde en piekweek per artikel</summary>
      <p className="my-2 text-sm">Cash-it bevat 20 koekvarianten. Het gemiddelde telt alle 18 volledige weken (32–49), inclusief nulweken.</p>
      {Object.entries(figures.details).map(([name,rows]) => <details key={name}><summary className="cursor-pointer p-2">{name}</summary><ResultsTable rows={rows}/></details>)}</details>
    <details><summary className="cursor-pointer text-sm font-bold">Winkelbonnen en kassaverkoop · 12 oktober t/m 5 december</summary>
      <ResultsTable rows={figures.orders}/><p className="text-sm">Het verschil van 4.159 losse brokken vraagt controle van de bonregels. Derving is hiermee niet vastgesteld.</p></details>
  </section>;
}
