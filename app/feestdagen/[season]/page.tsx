import Link from "next/link";
import Image from "next/image";
import {notFound} from "next/navigation";
import {StrikShell,strikIcons} from "../../StrikUI";
import {requireCurrentProfile} from "../../lib/auth/session";
import {hasFullAccess,canAccessPath,canAccessOliebollenB2B,getPickupIpadStoreId} from "../../lib/auth/access";
import {localDate,pickupDates,pickupDateLabel,SHOPS} from "../../oliebollenshop/model";
import {canManageShop} from "../../oliebollenshop/access";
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
 const ipadStore = id === "oud-en-nieuw" ? getPickupIpadStoreId(profile) : "";
 const ipadShop = ipadStore && SHOPS.find(shop => shop.id === ipadStore);
 const days = ipadShop ? pickupDates(year) : [];
 const modules = [
 ...(["sint","kerst","oud-en-nieuw"].includes(id)&&manager?[{href:`/feestdagen/najaar/checklist?jaar=${Math.max(2027,year)}`,title:`Najaarschecklist ${Math.max(2027,year)}`,detail:"September, Sinterklaas, Kerst en oliebollen"}]:[]),
 ...(config?.letters?[{href:"/sinterklaas/letters",title:"Chocoladeletters",detail:"Winkel, lettershop, productie en verdeellijsten"}]:[]),
 ...(config?.business?[{href:`/feestdagen/bedrijven?seizoen=${id}&jaar=${year}`,permission:id==="kerst"?"/kerst/b2b":"/sinterklaas/b2b",title:"B2B-bestellingen",detail:"De gezamenlijke lijst voor Sint en Kerst"}]:[]),
 ...(config?.mailing?[{href:`/feestdagen/nieuwsbrief?seizoen=${id}&jaar=${year}`,permission:id==="kerst"?"/kerst/mailing":"/sinterklaas/mailing",title:"Nieuwsbrief",detail:"Gedeelde contacten, eigen campagne per seizoen en jaar"}]:[]),
 ...(id==="vierdaagse"?[{href:"/vierdaagse",title:"Kraam & bediening",detail:"De bestaande Vierdaagse-werkomgeving"}]:[]),
 ];
 return <StrikShell extraWide backHref={`/feestdagen?jaar=${year}`} backLabel="Feestdagen"><div className={styles.page}><header className={styles.header}><div><p className={styles.eyebrow}>Feestdagen · {year}</p><h1>{h.name}</h1></div>{(season || id !== "vierdaagse") && <span className={`${styles.badge} ${season?.state==="active"?"":styles.off}`}>{season?.state==="active"?"Aan":season?.state==="closed"?"Afgesloten":season?"Nog afronden":"In voorbereiding"}</span>}</header>
 {modules.length>0&&<div className={styles.grid}>{modules.filter(m=>canAccessPath(profile,("permission" in m?m.permission:undefined)||m.href)).map(m=><Link key={m.href} className={styles.card} href={m.href}><h2>{m.title}</h2><p className={styles.muted}>{m.detail}</p><span>Open →</span></Link>)}</div>}
 {id === "oud-en-nieuw" && <nav className={styles.oliebollenMenu} aria-label="Oliebollen">
   {ipadShop && (days.includes(localDate()) ? <>
     <Link className={styles.oliebollenButton} href="/winkel/oliebollen/afhalen?van=oud-en-nieuw">
       <Image src="/evaluation-icons/oud-en-nieuw.svg" width={52} height={52} alt="" />
       <span>{ipadShop.name.replace(/^Strik /, "")}</span><strong>Oliebollen afhalen</strong>
     </Link>
     <Link className={styles.oliebollenButton} href="/winkel/oliebollen/afhalen?telling=1&van=oud-en-nieuw">
       <Image src={strikIcons.afsluitplan} width={52} height={52} alt="" />
       <span>{ipadShop.name.replace(/^Strik /, "")}</span><strong>Retouren &amp; tekorten</strong>
     </Link>
     <Link className={styles.oliebollenButton} href="/winkel/oliebollen/afhalen?nieuw=1&van=oud-en-nieuw">
       <Image src={strikIcons.notities} width={52} height={52} alt="" />
       <span>{ipadShop.name.replace(/^Strik /, "")}</span><strong>Bestelling invoeren</strong>
     </Link>
   </> : <p className={styles.muted}>Bestellingen invoeren, afhalen en tellen bij {ipadShop.name} kan op {days.map(day => pickupDateLabel(day, false)).join(", ")}.</p>)}
   {canAccessPath(profile, "/winkel/oliebollen") && <Link className={styles.oliebollenButton} href={`/winkel/oliebollen?jaar=${year}&van=oud-en-nieuw`}>
     <Image src="/APP_icons_strikk__winkel.svg" width={52} height={52} alt="" />
     <span>Oliebollen</span><strong>Winkel &amp; webshop</strong>
   </Link>}
   {canAccessOliebollenB2B(profile) && <Link className={styles.oliebollenButton} href={`/feestdagen/oud-en-nieuw/b2b?jaar=${year}`}>
     <Image src={strikIcons.logistiek} width={52} height={52} alt="" />
     <span>Oliebollen</span><strong>Logistiek</strong>
   </Link>}
   {canManageShop(profile) && <Link className={styles.oliebollenButton} href={`/winkel/oliebollen?jaar=${year}&van=oud-en-nieuw&retouren=1`}>
     <Image src={strikIcons.afsluitplan} width={52} height={52} alt="" />
     <span>Alle winkels</span><strong>Retouren &amp; tekorten</strong>
   </Link>}
 </nav>}
 {manager&&<details className={styles.managementTools}><summary>Beheer</summary><nav aria-label="Seizoensbeheer">
   <Link href={`/feestdagen/${id}/evaluatie?jaar=${year}`}>Evaluatie {year}</Link>
   {season&&<><Link href={`/feestdagen/${id}/assortiment?jaar=${year}`}>Assortiment {year}</Link><Link href={`/feestdagen/${id}/documenten?jaar=${year}`}>Documenten</Link></>}
   {(!season||season.state==="opening")&&<Link href={`/feestdagen/${id}/start?jaar=${year}`}>{season?"Seizoensstart hervatten":"Seizoen starten"}</Link>}
   {season&&["active","closing"].includes(season.state)&&<Link href={`/feestdagen/${id}/afsluiten?jaar=${year}`}>{season.state==="closing"?"Afsluiting hervatten":"Seizoen afsluiten"}</Link>}
   {season?.state==="closed"&&<Link href={`/feestdagen/${id}/start?jaar=${year+1}`}>Volgende editie inrichten →</Link>}
 </nav></details>}</div></StrikShell>;
}
