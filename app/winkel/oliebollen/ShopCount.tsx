'use client';

import { useEffect, useState } from 'react';
import { localDate, pickupDateLabel, SHOPS, type StoreState } from '../../oliebollenshop/model';
import { countRows, EVE_2026, projectCounts, shopTrend, type CountInput } from '../../oliebollenshop/shopForecast';
import type { ShopDelivery } from '../../oliebollenshop/shopDelivery.server';
import styles from './count.module.css';

type Props = {
  states: StoreState[]; date: string; initialStore: string; ready: boolean; busy: boolean;
  onSave: (shop: string, counts: CountInput, revision: number) => void;
};

export default function ShopCount(props: Props) {
  const [shop,setShop] = useState(props.initialStore === 'alle' ? '' : props.initialStore);
  const state = props.states.find(s => s.store === shop);
  return <div className={styles.sheet}>
    <div className={styles.site}>
      {props.initialStore === 'alle' ?
        <select aria-label="Winkel voor telling" disabled={props.busy} value={shop} onChange={event => setShop(event.target.value)}>
          <option value="">Kies winkel</option>
          {SHOPS.map(s => <option key={s.id} value={s.id}>{s.name.replace('Strik ', '')}</option>)}
        </select> : <strong>{SHOPS.find(s=>s.id===shop)?.name}</strong>}
      <strong>{pickupDateLabel(props.date,false)}</strong>
    </div>
    {state && <CountForm key={shop} {...props} state={state} />}
  </div>;
}

type Field = 'delivered' | 'returned' | 'short';
type Draft = Record<string, Partial<Record<Field,string>>>;

function CountForm({state,date,ready,busy,onSave}: Props & {state:StoreState}) {
  const [draft,setDraft] = useState<Draft>({});
  const [delivery,setDelivery] = useState<ShopDelivery>();
  const [failure,setFailure] = useState('');
  const [load,setLoad] = useState(0);
  const [original] = useState(state.feedback?.days[date]);
  const {year,store} = state;
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({year:String(year),winkel:store,telling:date});
    fetch('/api/oliebollenshop/manage?'+params,{cache:'no-store',signal:controller.signal})
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.message || 'De levering is niet beschikbaar.');
        if (!controller.signal.aborted) setDelivery(body.delivery);
      }).catch(e => { if (!controller.signal.aborted) setFailure(e.message || 'Laden mislukt.'); });
    return () => controller.abort();
  },[store,year,date,load]);
  const reload = () => { setDelivery(undefined); setFailure(''); setLoad(n=>n+1); };
  if (failure) return <p role="alert">{failure} <button type="button" onClick={reload}>Opnieuw ophalen</button></p>;
  if (!delivery) return <p>Leveringen ophalen…</p>;

  const future = date > localDate();
  const stale = JSON.stringify(original) !== JSON.stringify(state.feedback?.days[date]);
  const counts: CountInput = {};
  const rows = countRows(state,date).map(row => {
    const {id, saved, planned, ordered} = row;
    const entry = draft[id];
    const delivered = String(delivery[id]?.pieces ?? entry?.delivered ?? saved?.delivered ?? planned);
    const returned = entry?.returned ?? String(saved?.returned ?? '');
    const short = entry?.short ?? String(saved?.short ?? '');
    if (returned || short) counts[id] = {delivered:delivered === '' ? NaN : Number(delivered), returned:Number(returned), short:Number(short)};
    else if (saved) counts[id] = null;
    const loose = Number(delivered) - ordered + row.opening;
    const buffer = Math.max(0, loose - (row.base ?? loose));
    return {...row,delivered,returned,short,loose,buffer};
  });
  let preview: ReturnType<typeof projectCounts> | undefined;
  let warning = '';
  if (!future && Object.keys(counts).length) {
    try { preview = projectCounts(state,date,counts,delivery,new Date()); }
    catch(e) { warning = e instanceof Error ? e.message : 'Controleer de telling.'; }
  }
  function field(id:string, name:string, key:Field, label:string, value:string, fixed=false) {
    return <label>{label}<input type="number" inputMode="numeric" min={0} step={1} max={100000}
      aria-label={name+' '+label} disabled={busy || future} readOnly={fixed} placeholder="–" value={value}
      onChange={event => setDraft({...draft,[id]:{...draft[id],[key]:event.target.value}})} /></label>;
  }
  return <>
    <p>{future ? 'Je kunt op de leverdag tellen.' : 'Vul de eindstand in stuks in. Leeg is nog niet geteld. Vul 0 in als alles precies opging.'}</p>
    {rows.map(({id,name,ordered,delivered,returned,short,loose,buffer,opening,planned}) => {
      const feedback = preview?.next.feedback ?? state.feedback;
      const eve = date === EVE_2026.countDate;
      const trend = feedback && shopTrend(feedback,id,eve ? EVE_2026.target : undefined);
      const source = delivery[id]?.source ?? (state.feedback?.days[date]?.[id] ? 'Telling' : 'Planning');
      return <section className={styles.product} key={id}>
        <div><strong>{name}</strong>{trend && trend.days > 0 && <b>Trend {trend.rate.toLocaleString('nl-NL',{style:'percent',maximumFractionDigits:1,signDisplay:'exceptZero'})}</b>}</div>
        <div className={styles.fields}>
          {field(id,name,'delivered','Totaal mee',delivered,!!delivery[id])}
          {field(id,name,'returned','Retour',returned)}
          {field(id,name,'short','Tekort',short)}
        </div>
        <small>{source}{opening > 0 && ' · '+opening+' van gisteren'} · {ordered} besteld · {Math.max(0,loose)} los{eve
          ? Number(delivered) > planned && ' · '+(Number(delivered)-planned)+' boven de ritplanning'
          : buffer > 0 && ' (waarvan '+buffer+' extra)'}</small>
      </section>;
    })}
    {rows.some(r => !delivery[r.id]) && <p>Controleer het meegegeven aantal waar de planning is ingevuld.</p>}
    {stale && <p role="alert">Deze telling is elders gewijzigd. Open de telling opnieuw.</p>}
    {warning && <p role="alert">{warning}</p>}
    {preview && <section className={styles.preview} aria-live="polite">
      <strong>Prognose losse verkoop</strong>
      {preview.changes.length ? preview.dates.map(day => {
        const lines = preview.changes.filter(c => c.date === day);
        return lines.length > 0 && <div key={day}><b>{day.slice(-2)} dec</b><span>{lines.map(c =>
          <span key={c.id}>{c.name} {c.current} → <b>{c.applied}</b></span>)}</span></div>;
      }) : <p>{preview.dates.length ? 'De aantallen blijven gelijk.' : 'Alle volgende dagen zijn al afgesloten.'}</p>}
    </section>}
    {!future && <>
      {date === EVE_2026.countDate && <p>Voor 31 dec telt vandaag voor 60% en 28 en 29 dec samen voor 40%. Bij tekort of als de extra levering op is, rekenen we 3 procentpunt extra voor beter weer.</p>}
      <p>Alleen retour boven de extra stuks verlaagt de prognose. Maximaal 15% erbij of eraf per soort. De lijst voor morgen sluit om 21.00 uur.</p>
      <div className={styles.actions}>
        <button type="button" disabled={busy} onClick={reload}>Levering verversen</button>
        <button type="button" disabled={!ready || stale || !preview} onClick={()=>onSave(store,counts,state.revision)}>
          {preview?.changes.length ? 'Opslaan en bijstellen' : 'Telling opslaan'}
        </button>
      </div>
    </>}
  </>;
}
