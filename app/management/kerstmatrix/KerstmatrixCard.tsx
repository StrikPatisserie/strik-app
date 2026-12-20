import { readOperational } from "../../productie/operationalStore.server";
import catalog from "../../data/strik-articles-2026.json";
import { matrixKey, type MatrixSnapshot } from "./matrix";
import { forecastArticle, forecastDelivery, forecastPercent, salesKey, shopSalesByArticle, type ShopSales } from "./shopForecast";
import styles from "./KerstmatrixCard.module.css";

const number = new Intl.NumberFormat("nl-NL", {maximumFractionDigits:3});

export default async function KerstmatrixCard({delivery}: {delivery:string}) {
  const withForecast = delivery === forecastDelivery;
  let snapshot: MatrixSnapshot | null;
  let history: ShopSales | null;
  try {
    [snapshot, history] = await Promise.all([
      readOperational<MatrixSnapshot | null>(matrixKey(delivery), null),
      withForecast ? readOperational<ShopSales | null>(salesKey, null).catch(() => null) : null,
    ]);
  } catch {
    return <p role="status" className="my-3 text-sm">Kerstbestellingen zijn tijdelijk niet beschikbaar.</p>;
  }
  if (!snapshot) return <p className="my-3 text-sm">Kerstbestellingen · 24 december · In afwachting van de eerste verdeelmatrix.</p>;
  const sales = shopSalesByArticle(history, catalog);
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
      {sales && <p className="mt-2 text-xs leading-relaxed">
        We tellen {forecastPercent}% van de losse verkoop op 24 dec 2025 in onze vier winkels bij de bestellingen op.
        Bij een streepje ontbreekt een vergelijkbaar cijfer en zie je alleen het minimum (≥).
      </p>}
      {withForecast && !sales && <p className="mt-2 text-xs" role="status">De winkelprognose is tijdelijk niet beschikbaar.</p>}
      <div className={styles.scroll}>
        <table className={sales ? styles.forecast : styles.orders}>
          <thead><tr>
            <th scope="col">Artikel</th>
            <th scope="col">Winkel&shy;lijsten</th>
            <th scope="col">Op naam</th>
            <th scope="col">{sales ? "Besteld" : "Totaal"}</th>
            {sales && <>
              <th scope="col">Extra<br />winkel</th>
              <th scope="col">Voorlopig<br />totaal</th>
            </>}
          </tr></thead>
          {[products, costs].map((rows,index) => <tbody key={index}>
            {index === 1 && rows.length > 0 && <tr><th colSpan={sales ? 6 : 4} className="pt-3">Bezorgkosten</th></tr>}
            {rows.map(item => {
              const estimate = forecastArticle(item, sales);
              return <tr key={item.code}>
                <th scope="row">{item.name} <small>{item.code}</small></th>
                <td>{number.format(item.shop)}</td>
                <td>{number.format(item.named)}</td>
                <td className="font-bold">{number.format(item.total)}</td>
                {sales && <>
                  <td>{estimate ? number.format(estimate.extra) : "—"}</td>
                  <td className={estimate ? undefined : styles.minimum}>
                    {estimate ? number.format(estimate.total) : index === 0 ? "≥ " + number.format(item.total) : "—"}
                  </td>
                </>}
              </tr>;
            })}
          </tbody>)}
        </table>
      </div>
    </details>
  </section>;
}
