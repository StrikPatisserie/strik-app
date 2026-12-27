/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { HOLIDAYS, type HolidayId, type Season } from "./model";
import styles from "./HolidayOverview.module.css";

type Props = {
  year: number;
  years: number[];
  ids: HolidayId[];
  editions: Season[];
  manager: boolean;
  b2bSeasons: HolidayId[];
  mailingSeasons: HolidayId[];
};

export default function HolidayOverview({ year, years, ids, editions, manager, b2bSeasons, mailingSeasons }: Props) {
  const visible = HOLIDAYS.filter(h => ids.includes(h.id));
  // Keep the two year-end tasks available without reopening the Christmas menu.
  const christmas = ids.includes("oud-en-nieuw") && !ids.includes("kerst")
    ? editions.find(s => s.season === "kerst" && s.state === "active")
    : undefined;
  const christmasOrders = christmas?.config.business && b2bSeasons.includes("kerst");
  const business = editions.find(s => ids.includes(s.season) && b2bSeasons.includes(s.season) && s.state === "active" && s.config.business);
  const mailing = editions.find(s => mailingSeasons.includes(s.season) && s.state === "active" && s.config.mailing);
  return <div className={styles.overview}>
    <header className={styles.heading}>
      <h1>Feestdagen</h1>
      <nav className={styles.years} aria-label="Seizoensjaar">{years.map(y => <Link key={y} href={`/feestdagen?jaar=${y}`} aria-current={y === year ? "page" : undefined}>{y}</Link>)}</nav>
    </header>
    {visible.length ? <nav className={styles.holidays} aria-label={`Feestdagen ${year}`}>{visible.map(h => {
      const edition = editions.find(s => s.season === h.id);
      const configure = !edition && manager && h.id !== "vierdaagse";
      const status = !edition ? (configure ? "Seizoen starten" : "In voorbereiding") : edition.state === "closed" ? "Afgesloten" : edition.state !== "active" ? "Nog afronden" : "";
      return <Link key={h.id} href={`/feestdagen/${h.id}${configure ? "/start" : ""}?jaar=${year}`} className={styles.holiday}>
        <span className={styles.circle}><img src={h.icon} alt="" width={44} height={44} /></span>
        <strong>{h.name}</strong>{status && (edition || h.id !== "vierdaagse") && <small>{status}</small>}
      </Link>;
    })}</nav> : <p className={styles.empty}>Er zijn geen feestdagen geselecteerd.</p>}
    {manager && ids.some(id => ["sint", "kerst", "oud-en-nieuw"].includes(id)) && <nav className={styles.shortcuts} aria-label="Najaarsplanning">
      <Link href={`/feestdagen/najaar/checklist?jaar=${Math.max(2027, year)}`}>Najaarschecklist {Math.max(2027, year)} <span aria-hidden="true">↗</span></Link>
    </nav>}
    {(business || mailing) && <nav className={styles.shortcuts} aria-label="Gezamenlijke onderdelen">
      {business && <Link href={`/feestdagen/bedrijven?seizoen=${business.season}&jaar=${year}`}>B2B-bestellingen <span aria-hidden="true">↗</span></Link>}
      {mailing && <Link href={`/feestdagen/nieuwsbrief?seizoen=${mailing.season}&jaar=${year}`}>Nieuwsbrief <span aria-hidden="true">↗</span></Link>}
    </nav>}
    {christmas && (manager || christmasOrders) && <nav className={styles.shortcuts} aria-label="Kerst afronden">
      {christmasOrders && <Link href={`/feestdagen/bedrijven?seizoen=kerst&jaar=${year}`}>B2B-bestellingen Kerst <span aria-hidden="true">↗</span></Link>}
      {manager && <Link href={`/feestdagen/kerst/evaluatie?jaar=${year}`}>Evaluatie Kerst {year} <span aria-hidden="true">↗</span></Link>}
    </nav>}
    {manager && <Link className="mt-5 inline-block text-sm underline underline-offset-4" href="/settings?tab=feestdagen">Feestdagen kiezen</Link>}
  </div>;
}
