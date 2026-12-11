import Link from "next/link";
import Icon from "./ProductionIcon";
import s from "./holidayMenu.module.css";

export default function HolidayMenu({ forecastHref }: { forecastHref: string }) {
  return <nav className={s.menu} aria-label="Feestdagen">
    <Link href={forecastHref} className={s.card}>
      <span className={`${s.icon} ${s.forecastIcon}`}><Icon name="stock" size={25} /></span>
      <span><strong>Feestdagenplanning</strong><small>Voorraad tellen en zien wat je nog moet maken</small></span>
      <Icon name="arrow" size={21} />
    </Link>
  </nav>;
}
