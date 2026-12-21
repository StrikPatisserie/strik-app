import { Fragment } from "react";
import { readOperational } from "../../productie/operationalStore.server";
import catalog from "../../data/strik-articles-2026.json";
import { matrixKey, type MatrixSnapshot } from "./matrix";
import {
  forecastArticle, forecastDelivery, forecastPercent, packBreakdown, salesKey, shopSalesByArticle,
  withPetitGateauBoxes, xmasPetitGateau, type ShopSales,
} from "./shopForecast";
import styles from "./KerstmatrixCard.module.css";

const number = new Intl.NumberFormat("nl-NL", {maximumFractionDigits:3});

function ArticleTotal({ name, amount, minimum = false }: { name: string; amount: number; minimum?: boolean }) {
  const pack = packBreakdown(name, amount);
  const prefix = minimum ? "≥ " : "";
  if (!pack) return <>{prefix}{number.format(amount)}</>;
  return <>
    {prefix}{number.format(pack.pieces)} st.
    <small className={styles.breakdown}>{number.format(amount)} {pack.unit} ×&nbsp;{pack.size}</small>
  </>;
}

function PetitGateauDistribution() {
  const { distribution, dec23, dec24 } = xmasPetitGateau;
  const boxes = dec23 + dec24;
  return <tr className={styles.boxRow}>
    <td colSpan={6}>
      <details>
        <summary>
          Winkelverdeling · <span className="whitespace-nowrap">{dec23} doosjes op 23 dec</span>
          {" · "}<span className="whitespace-nowrap">{dec24} doosjes op 24 dec</span>
        </summary>
        <p>Voor de losse winkelverkoop nemen we de aantallen van 2025 over.</p>
        <dl>
          {distribution.map(row => <div key={row.shop}>
            <dt>{row.shop}</dt>
            <dd>23 dec · <strong>{row.dec23}</strong></dd>
            <dd>24 dec · <strong>{row.dec24}</strong></dd>
          </div>)}
        </dl>
        <p>Voor beide dagen samen zijn dat <strong>{boxes} doosjes × 6 = {boxes * 6} stuks</strong>, exclusief voorbestellingen.</p>
      </details>
    </td>
  </tr>;
}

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
  const orderedProducts = snapshot.items.filter(a => !/^bezorgkosten\b/i.test(a.name));
  const products = withForecast ? withPetitGateauBoxes(orderedProducts) : orderedProducts;
  const costs = snapshot.items.filter(a => /^bezorgkosten\b/i.test(a.name));
  const stamp = new Intl.DateTimeFormat("nl-NL", {day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"UTC"})
    .format(new Date(snapshot.printed+"Z"));
  return <section aria-label="Kerstbestellingen" className="mt-3 max-w-2xl rounded-2xl border border-[#c3d3bc] bg-[#fffaf0] px-4 py-3 text-[#49342d]">
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
      <h2 className="text-sm font-bold">Kerstbestellingen · 24 december</h2>
      <span className="text-xs">Stand {stamp}</span>
    </div>
    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm">
      <span><strong className="mr-1 text-2xl tabular-nums">{snapshot.namedOrders}</strong> bij ‘Besteld webshop’</span>
      <span><strong className="mr-1 text-2xl tabular-nums">{orderedProducts.length}</strong> verschillende producten</span>
    </div>
    <p className="mt-1 text-xs">We tellen alle bestellingen op naam mee bij de webshop ({snapshot.distinctNames} verschillende namen).</p>
    <details className="mt-2">
      <summary className="w-fit cursor-pointer rounded-full bg-[#c3d3bc]/50 px-3 py-1 text-xs font-bold">Aantallen per artikel</summary>
      {withForecast && <p className="mt-2 text-xs leading-relaxed">
        Extra winkel is het totaal voor vier winkels. {sales
          ? <>Voor artikelen zonder vaste verdeling rekenen we met {forecastPercent}% van de losse verkoop op 24 dec 2025.</>
          : <span role="status">De verkoopcijfers van vorig jaar zijn tijdelijk niet beschikbaar.</span>}
        {" "}Bij een streepje zie je alleen het minimum (≥).
      </p>}
      <div className={styles.scroll}>
        <table className={withForecast ? styles.forecast : styles.orders}>
          <thead><tr>
            <th scope="col">Artikel</th>
            <th scope="col">Besteld<br />winkel</th>
            <th scope="col">Besteld<br />webshop</th>
            <th scope="col">{withForecast ? <>Totaal<br />besteld</> : "Totaal"}</th>
            {withForecast && <>
              <th scope="col">Extra<br />winkel</th>
              <th scope="col">Voorlopig<br />totaal</th>
            </>}
          </tr></thead>
          {[products, costs].map((rows,index) => <tbody key={index}>
            {index === 1 && rows.length > 0 && <tr><th colSpan={withForecast ? 6 : 4} className="pt-3">Bezorgkosten</th></tr>}
            {rows.map(item => {
              const estimate = withForecast ? forecastArticle(item, sales) : null;
              return <Fragment key={item.code}><tr>
                <th scope="row">{item.name} <small>{item.code}</small></th>
                <td>{number.format(item.shop)}</td>
                <td>{number.format(item.named)}</td>
                <td className="font-bold"><ArticleTotal name={item.name} amount={item.total} /></td>
                {withForecast && <>
                  <td>
                    {estimate ? number.format(estimate.extra) : "—"}
                    {estimate?.perShop !== undefined && <small className={styles.breakdown}>{estimate.perShop} per winkel</small>}
                  </td>
                  <td className={estimate ? undefined : styles.minimum}>
                    {index === 0 ? <ArticleTotal name={item.name} amount={estimate?.total ?? item.total} minimum={!estimate} /> : "—"}
                  </td>
                </>}
              </tr>
                {withForecast && item.code === xmasPetitGateau.code && <PetitGateauDistribution />}
              </Fragment>;
            })}
          </tbody>)}
        </table>
      </div>
    </details>
  </section>;
}
