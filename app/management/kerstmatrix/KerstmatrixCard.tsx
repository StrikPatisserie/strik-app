import { readOperational } from "../../productie/operationalStore.server";
import { matrixKey, type MatrixSnapshot } from "./matrix";

const number = new Intl.NumberFormat("nl-NL", {maximumFractionDigits:3});

export default async function KerstmatrixCard({delivery}: {delivery:string}) {
  let snapshot: MatrixSnapshot | null;
  try {
    snapshot = await readOperational<MatrixSnapshot | null>(matrixKey(delivery), null);
  } catch {
    return <p role="status" className="my-3 text-sm">Kerstbestellingen zijn tijdelijk niet beschikbaar.</p>;
  }
  if (!snapshot) return <p className="my-3 text-sm">Kerstbestellingen · 24 december · In afwachting van de eerste verdeelmatrix.</p>;
  const products = snapshot.items.filter(a => !/^bezorgkosten\b/i.test(a.name));
  const costs = snapshot.items.filter(a => /^bezorgkosten\b/i.test(a.name));
  const stamp = new Intl.DateTimeFormat("nl-NL", {day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"UTC"})
    .format(new Date(snapshot.printed+"Z"));
  return <section aria-label="Kerstbestellingen" className="mt-3 max-w-2xl rounded-2xl border border-[#c3d3bc] bg-[#fffaf0] px-4 py-3 text-[#49342d]">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 className="text-sm font-bold">Kerstbestellingen · 24 december</h2>
      <span className="text-xs">Stand {stamp}</span>
    </div>
    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
      <span><strong className="mr-1 text-2xl tabular-nums">{snapshot.namedOrders}</strong> op naam</span>
      <span><strong className="mr-1 text-2xl tabular-nums">{products.length}</strong> verschillende producten</span>
    </div>
    <p className="mt-1 text-xs">Bestellingen op naam komen meestal via de webshop. {snapshot.distinctNames} verschillende namen.</p>
    <details className="mt-2">
      <summary className="w-fit cursor-pointer rounded-full bg-[#c3d3bc]/50 px-3 py-1 text-xs font-bold">Aantallen per artikel</summary>
      <div className="mt-2 max-h-80 overflow-auto">
        <table className="w-full text-left text-xs tabular-nums">
          <thead className="sticky top-0 bg-[#fffaf0]"><tr><th scope="col">Artikel</th><th scope="col" className="text-right">Winkellijsten</th><th scope="col" className="text-right">Op naam</th><th scope="col" className="text-right">Totaal</th></tr></thead>
          {[products, costs].map((rows,index) => <tbody key={index}>
            {index === 1 && rows.length > 0 && <tr><th colSpan={4} className="pt-3 text-left">Bezorgkosten</th></tr>}
            {rows.map(a => <tr key={a.code} className="border-t border-[#c3d3bc]/60">
              <th scope="row" className="py-1 pr-1 font-normal">{a.name} <small className="text-[#655953]">{a.code}</small></th>
              <td className="text-right">{number.format(a.shop)}</td><td className="text-right">{number.format(a.named)}</td><td className="text-right font-bold">{number.format(a.total)}</td>
            </tr>)}
          </tbody>)}
        </table>
      </div>
    </details>
  </section>;
}
