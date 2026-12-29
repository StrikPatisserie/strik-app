import { useState, useEffect } from 'react';
import { type Order, localDate, isNewYearsEve } from '../../oliebollenshop/model';
import { pickupWindows } from '../../oliebollenshop/pickupWindows';
import { COLUMNS } from '../../oliebollenshop/crateOverview';
import styles from './desk.module.css';

export default function PickupWindows({orders,date}:{orders:Order[];date:string}) {
  const [now,setNow]=useState(()=>new Date());
  useEffect(()=>{
    const update=()=>setNow(new Date());
    const timer=window.setInterval(update,15000);
    document.addEventListener('visibilitychange',update);
    return ()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',update);};
  },[]);
  const windows=pickupWindows(orders,date,now);
  if (!windows.length) return null;
  const today=date===localDate(now);
  const firstSlot=isNewYearsEve(date)?'08:00':'10:00';
  return <section className={styles.pickupWindows}>
    <h2>Apart houden voor afhalen{today?' vandaag':''} · nog op te halen in stuks</h2>
    <table aria-label="Nog af te halen per tijdvak, in stuks">
      <thead><tr><th>Afhalen</th><th>Apart zetten</th>{COLUMNS.map(p=><th key={p.id}>{p.title}</th>)}</tr></thead>
      <tbody>{windows.map(w=><tr key={w.id} data-due={today && (w.due || w.start===firstSlot)}>
        <th scope="row">{w.label} <small>({w.count})</small></th>
        <td>{today && (w.due || w.start===firstSlot) ? 'Nu apart houden' : 'Om '+w.start}</td>
        {COLUMNS.map(p=><td key={p.id}>{w.amounts[p.id]||'–'}</td>)}
      </tr>)}</tbody>
    </table>
  </section>;
}
