import { Fragment } from "react";
import { readOperational } from "../../productie/operationalStore.server";
import { matrixKey, type MatrixSnapshot } from "./matrix";
import {
  christmasHighlights, distributionFor, forecastArticle, forecastDelivery, matrixWithShopPlan, packBreakdown,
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

function ShopDistribution({ code }: { code: string }) {
  const plan = distributionFor(code);
  if (!plan) return null;
  const unit = code === "10601" || code === "10831" ? "doosjes" : code.startsWith("16058") ? "zakken" : "stuks";
  return <tr className={styles.boxRow}>
    <td colSpan={6}>
      <details>
        <summary>
          Winkelverdeling · {plan.dec23 !== null && <span className="whitespace-nowrap">{plan.dec23} {unit} op 23 dec · </span>}
          <span className="whitespace-nowrap">{plan.dec24 ?? "–"} {unit} op 24 dec</span>
        </summary>
        <p>{plan.source === "afspraak"
          ? (plan.dec23 === null ? "Afspraak voor 24 december." : "Afspraak voor 23 en 24 december.")
          : plan.source === "vergelijkbaar"
          ? "Richtgetal op basis van het vergelijkbare artikel uit 2025." : "Losse winkelverkoop op dezelfde dag in 2025."}</p>
        <dl>{plan.shops.map(row => <div key={row.shop}>
          <dt>{row.shop}</dt>
          <dd>23 dec · <strong>{row.dec23 ?? "–"}</strong></dd>
          <dd>24 dec · <strong>{row.dec24 ?? "–"}</strong></dd>
        </div>)}</dl>
        {code === "10601" && plan.dec23 !== null && plan.dec24 !== null &&
          <p>Beide dagen samen · <strong>{plan.dec23 + plan.dec24} doosjes × 6 = {(plan.dec23 + plan.dec24) * 6} stuks</strong></p>}
      </details>
    </td>
  </tr>;
}

export default async function KerstmatrixCard({delivery}: {delivery:string}) {
  const withForecast = delivery === forecastDelivery;
  let snapshot: MatrixSnapshot | null;
  try {
    snapshot = await readOperational<MatrixSnapshot | null>(matrixKey(delivery), null);
  } catch {
    return <p role="status" className="my-3 text-sm">Kerstbestellingen zijn tijdelijk niet beschikbaar.</p>;
  }
  if (!snapshot) return <p className="my-3 text-sm">Kerstbestellingen · 24 december · In afwachting van de eerste verdeelmatrix.</p>;
  const orderedProducts = snapshot.items.filter(a => !/^bezorgkosten\b/i.test(a.name));
  const products = withForecast ? matrixWithShopPlan(orderedProducts) : orderedProducts;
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
        Extra winkel telt alleen 24 december voor de vier winkels. De aantallen komen uit ‘Winkel’ in 2025 of uit de kerstafspraken.
        Bij een streepje is er geen prognose en zie je alleen het bestelde minimum (≥).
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
              const estimate = withForecast ? forecastArticle(item) : null;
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
                {withForecast && christmasHighlights.includes(item.code) && <ShopDistribution code={item.code} />}
              </Fragment>;
            })}
          </tbody>)}
        </table>
      </div>
    </details>
  </section>;
}
