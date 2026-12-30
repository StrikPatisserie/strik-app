import { useState } from 'react';
import { COLUMNS } from '../crateOverview';
import { crateText, packing } from './dispatch';
import { sumAmounts } from './rounds';
import { savePickupLabel } from './shopTripActions';
import { pickupLabelId, type PickupLabels, type TripShop } from './shopTrips';
import css from './runs.module.css';

export default function ShopPickups({shop,shopId,year,date,windows,initial}:{
  shop:string;shopId:string;year:number;date:string;windows:TripShop['pickups'];initial:PickupLabels|null;
}) {
  const [saved,setSaved]=useState(initial);
  const [pending,setPending]=useState<Record<string,boolean|undefined>>({});
  const [error,setError]=useState('');
  if (!windows.length) return null;
  const labels=saved && initial && saved.revision>initial.revision ? saved : initial;
  const checked=(slot:string)=>pending[slot] ?? !!labels?.checked.includes(pickupLabelId(shopId,slot));
  const complete=windows.every(w=>checked(w.id));
  async function toggle(slot:string,label:string,value:boolean) {
    setError('');
    setPending(prev=>({...prev,[slot]:value}));
    try {
      const result=await savePickupLabel(year,date,shopId,slot,value);
      if (result.labels) {
        const next=result.labels;
        setSaved(prev=>prev && prev.revision>next.revision ? prev : next);
      } else setError(label+' · '+result.error);
    } catch {
      setError(label+' · Opslaan van het vinkje niet bevestigd. Controleer het opnieuw.');
    } finally {
      setPending(prev=>({...prev,[slot]:undefined}));
    }
  }
  const totals=sumAmounts(windows.map(w=>w.amounts));
  return <details className={css.pickups}>
    <summary>
      <span className={css.pickupTitle}>
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="10" cy="10" r="8" fill={complete?'currentColor':'none'}/>
          {complete ? <path d="m6 10 3 3 5-6" stroke="white" strokeLinecap="round"/> : <path d="M10 5v5l3 2" strokeLinecap="round"/>}
        </svg>
        Apart houden
        {complete && <span className="sr-only">Alle tijdvakken gelabeld</span>}
      </span>
      {COLUMNS.map(({id,title})=><span key={id} className={css.pickupCount}>
        {totals[id] ? <><b>{totals[id]}</b> st.</> : '–'}<span> {title.toLowerCase()}</span>
      </span>)}
      <span className={css.pickupToggle}>Per tijdvak
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M3 6l5 5 5-5"/>
        </svg>
      </span>
    </summary>
    <table aria-label={'Nog af te halen bij '+shop+' per tijdvak in stuks'}>
      <thead><tr><th scope="col">Afhalen</th>
        {COLUMNS.map(p=><th key={p.id} scope="col">{p.title}</th>)}
        <th scope="col">Erbij</th>
      </tr></thead>
      <tbody>{windows.map(({id,label,amounts})=>
        <tr key={id} data-labelled={checked(id)}>
          <th scope="row">{label}</th>
          {COLUMNS.map(p=>{
            const count=amounts[p.id];
            return <td key={p.id}>{count ? <><b>{count}</b> st.
              {packing(p.id,count).crates>1 && <small>{crateText(p.id,count)}</small>}
            </> : '–'}</td>;
          })}
          <td><label className={css.pickupCheck}>
            <input type="checkbox" aria-label={shop+' '+label+' · BESTELD-label erop en bij de winkelkratten gezet'}
              checked={checked(id)} disabled={!labels || pending[id]!==undefined}
              onChange={event=>void toggle(id,label,event.target.checked)}/>
          </label></td>
        </tr>
      )}</tbody>
    </table>
    {!labels || error ? <small role="alert" className={css.alert}>{error || 'Je vinkjes konden niet worden geladen. Ververs Ritten.'}</small>
      : <small>Vink aan als de kratten met BESTELD-label erbij staan. De aantallen blijven gelijk.</small>}
  </details>;
}
