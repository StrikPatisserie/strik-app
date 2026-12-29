import CustomerIcon from './CustomerIcon';
import { useState } from 'react';
import { COLUMNS } from '../crateOverview';
import { localDate } from '../model';
import { sumAmounts, type Amounts } from './rounds';
import type { ShopPlanning } from './shopPlanning';
import css from './business.module.css';

const modes = {total:'Mee te geven', forecast:'Prognose losse verkoop', ordered:'Klantbestellingen'};
const dayLabel=new Intl.DateTimeFormat('nl-NL',{weekday:'short',day:'numeric',month:'short',timeZone:'Europe/Amsterdam'});
function Figures({counts}:{counts:Amounts}) {
  return <>{COLUMNS.map(({id})=><span key={id}>{counts[id].toLocaleString('nl-NL')}</span>)}</>;
}
export default function ShopPlanningTable({plans,day}:{plans:ShopPlanning|null;day:string}) {
  const [mode,setMode]=useState<keyof typeof modes>('total');
  if(!plans) return <p role="alert" className={css.error}>De winkelprognoses konden niet worden geladen.</p>;
  const days=plans.filter(p=>!day || p.date===day);
  if(!days.length) return null;
  return <section className={css.shopPlan} aria-label="Winkelplanning in stuks">
    <header><h2>Winkels · stuks</h2>
      <select aria-label="Winkelcijfers" value={mode} onChange={e=>setMode(e.target.value as keyof typeof modes)}>
        {Object.entries(modes).map(([key,title])=><option key={key} value={key}>{title}</option>)}
      </select>
    </header>
    <div className={css.planLine}><span>Per dag</span>{COLUMNS.map(({id,title})=><span key={id}>{title}</span>)}</div>
    {days.map(({date,shops})=><details key={date} open={!!day || date===localDate()}>
      <summary className={css.planLine}>
        <span>{dayLabel.format(new Date(date+'T12:00:00Z'))}</span>
        <Figures counts={sumAmounts(shops.map(s=>s[mode]))}/>
      </summary>
      {shops.map(shop=><div className={css.planLine} key={shop.id}><span><CustomerIcon shop/>{shop.name}</span><Figures counts={shop[mode]}/></div>)}
    </details>)}
    <p>{mode==='total'?'Inclusief klantbestellingen en afgerond op kratten, zoals in Ritten.':mode==='forecast'?'Vóór afronding en aftrek van de beignets van gisteren.':'Inclusief gratis stuks.'}</p>
  </section>;
}
