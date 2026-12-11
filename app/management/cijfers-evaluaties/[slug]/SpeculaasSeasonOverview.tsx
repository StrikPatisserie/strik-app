import figures from "./speculaas2026.json";

function ResultsTable({ rows }: { rows: string[][] }) {
  const [headers, ...body] = rows;
  return <div className="overflow-x-auto"><table className="w-full text-right text-sm tabular-nums">
    <thead><tr>{headers.map(header => <th key={header} scope="col" className="whitespace-nowrap bg-[#e6ede1] p-2 first:text-left">{header}</th>)}</tr></thead>
    <tbody>{body.map(row => <tr key={row[0]} className="border-b border-[#e4dfd6]">
      <th scope="row" className="p-2 text-left font-medium">{row[0]}</th>
      {row.slice(1).map((value, i) => <td key={headers[i+1]} className="whitespace-nowrap p-2">{value}</td>)}
    </tr>)}</tbody>
  </table></div>;
}

export default function SpeculaasSeasonOverview() {
  return <section className="space-y-4 rounded-2xl bg-[#fffdf8] p-4 text-[#49342d]">
    <h2 className="font-black">Verkoop per winkel</h2>
    <ResultsTable rows={figures.shops} />
    <p className="text-sm">QlikView telt stuks, pakken en porties van 100 gram als verkoopeenheden. Heyendaalseweg had de hoogste winkelomzet. Lent verkocht de meeste naturelbrokken en de Ziekerstraat de meeste amandelbrokken.</p>
    <details open><summary className="cursor-pointer font-bold">Losse brokken per week en winkel</summary>
      <p className="my-2 text-sm">Cash-it · De eerste brokken gingen op 15 augustus over de toonbank. Zaterdag 19 september was de drukste dag met 241 stuks. Week 39 bracht 1.028 brokken, week 49 nog eens 833. Week 31 en 50 zijn gedeeltelijk.</p>
      <ResultsTable rows={figures.weeks} /></details>
    <details><summary className="cursor-pointer font-bold">Alle 24 artikelvarianten per winkel</summary>
      <ResultsTable rows={figures.articles} /><p className="text-sm">¹ Bezorgen staat apart van het winkeltotaal. Bron: QlikView.</p></details>
    <details><summary className="cursor-pointer font-bold">Weekverkoop, gemiddelde en piekweek per artikel</summary>
      <p className="my-2 text-sm">Cash-it bevat 20 koekvarianten. Het gemiddelde telt alle 18 volledige weken (32–49), inclusief nulweken.</p>
      {Object.entries(figures.details).map(([name,rows]) => <details key={name}><summary className="cursor-pointer p-2">{name}</summary><ResultsTable rows={rows}/></details>)}</details>
    <details><summary className="cursor-pointer font-bold">Winkelbonnen en kassaverkoop · 12 oktober t/m 5 december</summary>
      <ResultsTable rows={figures.orders}/><p className="text-sm">Het verschil van 4.159 losse brokken vraagt controle van de bonregels. Derving is hiermee niet vastgesteld.</p></details>
  </section>;
}
