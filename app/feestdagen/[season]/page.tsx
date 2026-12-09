import Link from "next/link";
import {notFound} from "next/navigation";
import {StrikShell} from "../../StrikUI";
import {requireCurrentProfile} from "../../lib/auth/session";
import {hasFullAccess,canAccessPath} from "../../lib/auth/access";
import {getSeason,getActiveSeason} from "../server";
import {amsterdamYear,holiday} from "../model";
import styles from "../Feestdagen.module.css";
export const dynamic="force-dynamic";
export default async function SeasonPage({params,searchParams}:{params:Promise<{season:string}>;searchParams:Promise<{jaar?:string}>}){
 const {season:id}=await params,query=await searchParams,h=holiday(id);if(!h)notFound();
 const profile=await requireCurrentProfile(),manager=hasFullAccess(profile),year=/^20\d{2}$/.test(query.jaar||"")?Number(query.jaar):(await getActiveSeason(h.id))?.year||amsterdamYear();
 const season=await getSeason(id,year);
 const modules=season?.state==="active"?[
 ...(season.config.letters?[{href:"/sinterklaas/letters",title:"Chocoladeletters",detail:"Winkel, lettershop, productie en verdeellijsten"}]:[]),
 ...(season.config.business?[{href:`/feestdagen/bedrijven?seizoen=${id}&jaar=${year}`,permission:id==="kerst"?"/kerst/b2b":"/sinterklaas/b2b",title:"B2B-bestellingen",detail:"De gezamenlijke lijst voor Sint en Kerst"}]:[]),
 ...(season.config.mailing?[{href:`/feestdagen/nieuwsbrief?seizoen=${id}&jaar=${year}`,permission:id==="kerst"?"/kerst/mailing":"/sinterklaas/mailing",title:"Nieuwsbrief",detail:"Gedeelde contacten, eigen campagne per seizoen en jaar"}]:[]),
 ...(id==="vierdaagse"?[{href:"/vierdaagse",title:"Kraam & bediening",detail:"De bestaande Vierdaagse-werkomgeving"}]:[]),
 ]:[];
 return <StrikShell extraWide><div className={styles.page}><Link className={styles.muted} href={`/feestdagen?jaar=${year}`}>← Feestdagen {year}</Link><header className={styles.header}><div><p className={styles.eyebrow}>Feestdagen · {year}</p><h1>{h.name}</h1></div><span className={`${styles.badge} ${season?.state==="active"?"":styles.off}`}>{season?.state==="active"?"Aan":season?.state==="closed"?"Afgesloten":season?"Nog afronden":"Uit"}</span></header>
 {modules.length>0&&<div className={styles.grid}>{modules.filter(m=>canAccessPath(profile,("permission" in m?m.permission:undefined)||m.href)).map(m=><Link key={m.href} className={styles.card} href={m.href}><h2>{m.title}</h2><p className={styles.muted}>{m.detail}</p><span>Open →</span></Link>)}</div>}
 {id==="oud-en-nieuw"&&canAccessPath(profile,"/winkel/oliebollen")&&<Link className={styles.assortmentLink} href={`/winkel/oliebollen?jaar=${year}`}><div><h2>Oliebollen & afhalen</h2><p>Klantbestellingen, extra winkelvoorraad en productie per winkel</p></div><span>Open →</span></Link>}
 {manager&&<Link className={styles.assortmentLink} href={`/feestdagen/${id}/evaluatie?jaar=${year}`}><div><h2>Evaluatie {year}</h2><p>Omzet, verkoop, restanten, personeel en afspraken voor volgend jaar</p></div><span>Bekijk →</span></Link>}
 {season&&<Link className={styles.assortmentLink} href={`/feestdagen/${id}/assortiment?jaar=${year}`}><div><h2>Assortiment {year}</h2><p>Producten, prijzen en foto’s van deze editie</p></div><span>Bekijk →</span></Link>}
 {manager&&<div className={styles.smallTools}>{season&&<Link href={`/feestdagen/${id}/documenten?jaar=${year}`}>Documenten</Link>}{(!season||season.state==="opening")&&<Link className={styles.button} href={`/feestdagen/${id}/start?jaar=${year}`}>{season?"Seizoensstart hervatten":"Seizoen starten"}</Link>}{season&&["active","closing"].includes(season.state)&&<Link href={`/feestdagen/${id}/afsluiten?jaar=${year}`}>{season.state==="closing"?"Afsluiting hervatten":"Seizoen afsluiten"}</Link>}{season?.state==="closed"&&<Link className={styles.button} href={`/feestdagen/${id}/start?jaar=${year+1}`}>Volgende editie inrichten →</Link>}</div>}</div></StrikShell>;
}
