import Link from "next/link";
import {notFound} from "next/navigation";
import {StrikShell} from "../../StrikUI";
import {requireCurrentProfile} from "../../lib/auth/session";
import {hasFullAccess,canAccessPath,canAccessOliebollenB2B} from "../../lib/auth/access";
import {getHolidaySelection} from "../visibility.server";
import {getSeason,getActiveSeason} from "../server";
import {amsterdamYear,holiday} from "../model";
import styles from "../Feestdagen.module.css";
export const dynamic="force-dynamic";
export default async function SeasonPage({params,searchParams}:{params:Promise<{season:string}>;searchParams:Promise<{jaar?:string}>}){
 const {season:id}=await params,query=await searchParams,h=holiday(id);if(!h)notFound();
 const profile=await requireCurrentProfile(),manager=hasFullAccess(profile);
 if(!manager && !(await getHolidaySelection()).ids.includes(h.id))notFound();
 const year=/^20\d{2}$/.test(query.jaar||"")?Number(query.jaar):(await getActiveSeason(h.id))?.year||amsterdamYear();
 const season=await getSeason(id,year);
 const config = season?.state === "active" ? season.config : null;
 const modules = [
 ...(config?.letters?[{href:"/sinterklaas/letters",title:"Chocoladeletters",detail:"Winkel, lettershop, productie en verdeellijsten"}]:[]),
 ...(config?.business?[{href:`/feestdagen/bedrijven?seizoen=${id}&jaar=${year}`,permission:id==="kerst"?"/kerst/b2b":"/sinterklaas/b2b",title:"B2B-bestellingen",detail:"De gezamenlijke lijst voor Sint en Kerst"}]:[]),
 ...(config?.mailing?[{href:`/feestdagen/nieuwsbrief?seizoen=${id}&jaar=${year}`,permission:id==="kerst"?"/kerst/mailing":"/sinterklaas/mailing",title:"Nieuwsbrief",detail:"Gedeelde contacten, eigen campagne per seizoen en jaar"}]:[]),
 ...(id==="vierdaagse"?[{href:"/vierdaagse",title:"Kraam & bediening",detail:"De bestaande Vierdaagse-werkomgeving"}]:[]),
 ];
 return <StrikShell extraWide><div className={styles.page}><Link className={styles.muted} href={`/feestdagen?jaar=${year}`}>← Feestdagen {year}</Link><header className={styles.header}><div><p className={styles.eyebrow}>Feestdagen · {year}</p><h1>{h.name}</h1></div>{(season || id !== "vierdaagse") && <span className={`${styles.badge} ${season?.state==="active"?"":styles.off}`}>{season?.state==="active"?"Aan":season?.state==="closed"?"Afgesloten":season?"Nog afronden":"In voorbereiding"}</span>}</header>
 {modules.length>0&&<div className={styles.grid}>{modules.filter(m=>canAccessPath(profile,("permission" in m?m.permission:undefined)||m.href)).map(m=><Link key={m.href} className={styles.card} href={m.href}><h2>{m.title}</h2><p className={styles.muted}>{m.detail}</p><span>Open →</span></Link>)}</div>}
 {id==="oud-en-nieuw"&&canAccessPath(profile,"/winkel/oliebollen")&&<Link className={styles.assortmentLink} href={`/winkel/oliebollen?jaar=${year}`}><div><h2>Oliebollen winkel & webshop</h2><p>Klantbestellingen, extra winkelvoorraad en productie per winkel</p></div><span>Open →</span></Link>}
 {id==="oud-en-nieuw"&&canAccessOliebollenB2B(profile)&&<Link className={styles.assortmentLink} href={`/feestdagen/oud-en-nieuw/b2b?jaar=${year}`}><div><h2>Oliebollen B2B</h2><p>Prognoses per bedrijf, bijbestellingen en bezorgrondes afvinken</p></div><span>Open →</span></Link>}
 {manager&&<details className={styles.managementTools}><summary>Beheer</summary><nav aria-label="Seizoensbeheer">
   <Link href={`/feestdagen/${id}/evaluatie?jaar=${year}`}>Evaluatie {year}</Link>
   {season&&<><Link href={`/feestdagen/${id}/assortiment?jaar=${year}`}>Assortiment {year}</Link><Link href={`/feestdagen/${id}/documenten?jaar=${year}`}>Documenten</Link></>}
   {(!season||season.state==="opening")&&<Link href={`/feestdagen/${id}/start?jaar=${year}`}>{season?"Seizoensstart hervatten":"Seizoen starten"}</Link>}
   {season&&["active","closing"].includes(season.state)&&<Link href={`/feestdagen/${id}/afsluiten?jaar=${year}`}>{season.state==="closing"?"Afsluiting hervatten":"Seizoen afsluiten"}</Link>}
   {season?.state==="closed"&&<Link href={`/feestdagen/${id}/start?jaar=${year+1}`}>Volgende editie inrichten →</Link>}
 </nav></details>}</div></StrikShell>;
}
