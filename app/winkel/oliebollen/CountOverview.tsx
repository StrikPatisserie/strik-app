import { COLUMNS } from '../../oliebollenshop/crateOverview';
import { dailyCounts } from '../../oliebollenshop/countOverview';
import { EVE_2026 } from '../../oliebollenshop/shopForecast';
import { localDate, pickupDates, pickupDateLabel, type StoreState } from '../../oliebollenshop/model';
import css from './overview.module.css';

type Props = {
  year:number; states: StoreState[]; date:string; ready:boolean;
  selectDay:(date:string)=>void; edit:(shop:string)=>void;
};
const time = new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'});

function Figures({returned,short}:{returned?:number;short?:number}) {
  return <div className={css.figures}>
    <span>{returned ?? '–'}</span>
    <span className={short ? css.warning : undefined}>{short ?? '–'}</span>
  </div>;
}

export default function CountOverview({year,states,date,ready,selectDay,edit}:Props) {
  const today = localDate();
  const {shops,complete} = dailyCounts(states,date);
  return <section className={css.overview}>
    <header>
      <h1>Retouren &amp; tekorten</h1>
      <nav aria-label="Teldag">{pickupDates(year).map(day =>
        <button key={day} type="button" aria-pressed={day===date} onClick={()=>selectDay(day)}>
          {day.slice(-2)} dec
          <small>{day>today ? 'Later' : dailyCounts(states,day).complete+' / '+shops.length+' klaar'}</small>
        </button>)}</nav>
    </header>
    <div className={css.list}>
      <div className={css.caption}><h2>{pickupDateLabel(date,false)}</h2>
        <strong>{date>today ? 'Tellen kan vanaf de leverdag' : complete+' van '+shops.length+' winkels compleet'}</strong>
      </div>
      <div className={css.row}>
        <div className={css.labels}><span>Stuks</span>{COLUMNS.map(p=><span key={p.id}>{p.title}</span>)}</div>
      </div>
      {shops.map(shop => {
        const action = shop.complete ? 'Wijzigen' : shop.filled ? 'Aanvullen' : 'Invullen';
        return <section className={css.row} key={shop.id} aria-label={shop.name}>
          <div className={css.store}><h3>{shop.name}</h3>
            <small className={shop.complete ? css.done : undefined}>
              {shop.complete ? '✓ Compleet' : shop.filled ? shop.filled+' van '+COLUMNS.length+' geteld' : 'Nog niet geteld'}
              {shop.at && ' · '+time.format(new Date(shop.at))}
            </small>
          </div>
          <div className={css.values}>
            <div className={css.figures}><span>Retour</span><span>Tekort</span></div>
            {COLUMNS.map(({id})=><Figures key={id} {...shop.counts?.[id]} />)}
          </div>
          {date<=today && <button type="button" disabled={!ready} aria-label={action+' '+shop.name} onClick={()=>edit(shop.id)}>{action}</button>}
        </section>;
      })}
      {complete===shops.length && <div className={css.row}>
        <strong>Totaal</strong>
        <div className={css.values}>
          <div className={css.figures}><span>Retour</span><span>Tekort</span></div>
          {COLUMNS.map(({id})=><Figures key={id}
            returned={shops.reduce((n,s)=>n+s.counts![id].returned,0)}
            short={shops.reduce((n,s)=>n+s.counts![id].short,0)}/>)}
        </div>
      </div>}
    </div>
    {date === EVE_2026.countDate && <section className={css.list} aria-label="Prognose losse verkoop 31 december">
      <div className={css.caption}><h2>Losse verkoop · 31 dec</h2><strong>Bijstelling tot 21.00 uur</strong></div>
      <table className={css.forecast}>
        <thead><tr><th>Winkel</th>{COLUMNS.map(p=><th key={p.id}>{p.title}</th>)}</tr></thead>
        <tbody>{shops.map(shop => {
          const state = states.find(s => s.store === shop.id);
          return <tr key={shop.id}><th scope="row">{shop.name}</th>
            {COLUMNS.map(({id}) => {
              const value = state?.extra[id];
              const change = state?.feedback?.adjustments[EVE_2026.target]?.[id];
              const note = change && value !== change.applied ? 'Handmatig'
                : !shop.counts?.[id] ? 'Nog te tellen'
                : change?.extraSold === undefined ? 'Niet verwerkt'
                : [change.extraSold ? change.extraSold+' extra op' : '', change.weather ? 'Weer meegeteld' : ''].filter(Boolean).join(' · ');
              return <td key={id}>{value?.toLocaleString('nl-NL') ?? '–'}{note && <small>{note}</small>}</td>;
            })}
          </tr>;
        })}</tbody>
      </table>
      <p className={css.explanation}>De telling van 30 dec weegt voor 60% mee, die van 28 en 29 dec samen voor 40%. Bij tekort of uitverkochte extra levering komt er 3 procentpunt bij voor beter weer. Maximaal 15% omhoog of omlaag. Voor de ritten trekken we de overgebleven beignets af, tellen we de klantbestellingen erbij en ronden we af op hele kratten.</p>
    </section>}
  </section>;
}
