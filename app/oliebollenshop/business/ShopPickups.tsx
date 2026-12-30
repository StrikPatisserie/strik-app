import { COLUMNS } from '../crateOverview';
import { crateText, packing } from './dispatch';
import { sumAmounts } from './rounds';
import { crateLabel, type TripShop } from './shopTrips';
import css from './runs.module.css';

export default function ShopPickups({shop,windows}:{shop:string;windows:TripShop['pickups']}) {
  if (!windows.length) return null;
  const totals=sumAmounts(windows.map(w=>w.amounts));
  return <details className={css.pickups}>
    <summary>
      <span className={css.pickupTitle}>
        <svg aria-hidden="true" width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7">
          <circle cx="10" cy="10" r="8"/><path d="M10 5v5l3 2" strokeLinecap="round"/>
        </svg>
        Apart houden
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
        <th scope="col">Kratten</th>
      </tr></thead>
      <tbody>{windows.map(({id,label,amounts})=>{
        const crates=COLUMNS.reduce((n,p)=>n+packing(p.id,amounts[p.id]).crates,0);
        return <tr key={id}>
          <th scope="row">{label}<small>{crateLabel(crates)}</small></th>
          {COLUMNS.map(p=>{
            const count=amounts[p.id];
            return <td key={p.id}>{count ? <><b>{count}</b> st.
              {packing(p.id,count).crates>1 && <small>{crateText(p.id,count)}</small>}
            </> : '–'}</td>;
          })}
          <td><strong>{crateLabel(crates)}</strong></td>
        </tr>;
      })}</tbody>
    </table>
    <small>Nog af te halen · al in het winkeltotaal · per soort apart verpakt</small>
  </details>;
}
