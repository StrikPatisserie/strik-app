'use client';
import Image from 'next/image';
import { useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { pickupDateLabel } from '../model';
import { COLUMNS } from '../crateOverview';
import { loadLabel } from './shopTrips';
import { planned, plannedSupplies, supplyLabels, type Round } from './rounds';
import css from './runs.module.css';

export function PrintButton({ rounds, label }: {rounds:Round[]; label:string}) {
  const [printing,setPrinting] = useState(false);
  function print() {
    // Render outside the app shell so iPad printing never includes the menu.
    flushSync(()=>setPrinting(true));
    const cleanup=()=>setPrinting(false);
    window.addEventListener('afterprint',cleanup,{once:true});
    window.print();
  }
  return <>
    <button type="button" className={css.printButton} aria-label={'Print '+label} title={'Print '+label} onClick={print}>
      <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 9V3h12v6M6 17H3V9h18v8h-3M6 14h12v7H6zM17 11.5h2"/>
      </svg>{rounds.length>1 && <span>Alle AH-bonnen</span>}
    </button>
    {printing && createPortal(<div className={css.paper}>
      {rounds.map(r=>{
        const load=r.receipt ?? r.prepared ?? {amounts:planned(r),supplies:plannedSupplies(r)};
        const extras=supplyLabels(load.supplies);
        return <article key={r.key}>
          <header><Image src="/STRIK_LOGO_2021_BW.png" unoptimized loading="eager" width={76} height={80} alt="Strik Patisserie"/>
            <div>{pickupDateLabel(r.date)}<br/>Ronde {r.round}</div></header>
          <h1>{r.company}</h1>
          <p>{r.deliveryAddress}</p>
          <h2>{r.receipt?'Geleverd':r.prepared?'Klaargezet · nog niet geleverd':r.confirmed?'Bestelling · nog niet geleverd':'Prognose · nog niet geleverd'}</h2>
          <table><thead><tr><th>Product</th><th>Stuks</th><th>Krattenspecificatie</th></tr></thead>
          <tbody>{COLUMNS.map(({id,title,detail})=><tr key={id}><th>{title} <small>{detail}</small></th>
            <td>{load.amounts[id]}</td><td>{loadLabel(id,load.amounts[id])}</td></tr>)}</tbody></table>
          {extras.length>0 && <p className={css.packages}>{extras.join(' · ')}</p>}
          {r.receipt && <p>Afgevinkt om {new Date(r.receipt.at).toLocaleTimeString('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',minute:'2-digit'})} · Ontvangen door {r.receipt.recipient}</p>}
          <footer><span>Bezorger</span><span>Ontvanger</span></footer>
        </article>;
      })}
    </div>,document.body)}
  </>;
}
