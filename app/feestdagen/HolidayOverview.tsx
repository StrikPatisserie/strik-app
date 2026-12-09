/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { HOLIDAYS, type Season } from "./model";
import styles from "./HolidayOverview.module.css";

type Props = {
  year: number;
  years: number[];
  editions: Season[];
  manager: boolean;
  canViewBusiness: boolean;
  canViewMailing: boolean;
};

export default function HolidayOverview({ year, years, editions, manager, canViewBusiness, canViewMailing }: Props) {
  const active = HOLIDAYS.filter(h => editions.some(s => s.season === h.id && s.state !== "closed"));
  const inactive = HOLIDAYS.filter(h => !active.includes(h));
  const business = canViewBusiness && editions.some(s => s.state === "active" && s.config.business);
  const mailing = canViewMailing && editions.some(s => s.state === "active" && s.config.mailing);

  function buttons(list: readonly typeof HOLIDAYS[number][], label: string) {
    return <nav className={styles.holidays} aria-label={label}>{list.map(h => {
      const season = editions.find(s => s.season === h.id);
      if (!season && !manager) return null;
      const status = !season ? "Starten" : season.state === "closed" ? "Archief" : season.state !== "active" ? "Nog afronden" : "";
      const href = `/feestdagen/${h.id}${season ? "" : "/start"}?jaar=${year}`;
      return <Link key={h.id} href={href} className={styles.holiday}>
        <span className={styles.circle}><img src={h.icon} alt="" width={44} height={44} /></span>
        <strong>{h.name}</strong>
        {status && <small>{status}</small>}
      </Link>;
    })}</nav>;
  }

  return <div className={styles.overview}>
    <header className={styles.heading}>
      <h1>Feestdagen</h1>
      <nav className={styles.years} aria-label="Seizoensjaar">{years.map(y => <Link key={y} href={`/feestdagen?jaar=${y}`} aria-current={y === year ? "page" : undefined}>{y}</Link>)}</nav>
    </header>
    {active.length ? buttons(active, `Feestdagen ${year}`) : <p className={styles.empty}>Nog geen feestdagen geopend voor {year}.{!manager && " Management kan een nieuwe editie openen."}</p>}
    {(business || mailing) && <nav className={styles.shortcuts} aria-label="Gezamenlijke onderdelen">
      {business && <Link href={`/feestdagen/bedrijven?jaar=${year}`}>B2B-bestellingen <span aria-hidden="true">↗</span></Link>}
      {mailing && <Link href={`/feestdagen/nieuwsbrief?jaar=${year}`}>Nieuwsbrief <span aria-hidden="true">↗</span></Link>}
    </nav>}
    {manager && inactive.length > 0 && <details className={styles.more} open={!active.length}>
      <summary>Meer feestdagen & archief <span>({inactive.length})</span></summary>
      {buttons(inactive, `Overige feestdagen ${year}`)}
    </details>}
  </div>;
}
