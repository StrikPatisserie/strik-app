"use client";
import {useState} from "react";
import {crateLabels,stopInfo} from "./ritmodel.mjs";
import type {Counts,Stop} from "./types";
import styles from "./ritten.module.css";

export default function KratForm({stop,save,close,readOnly=false}:{readOnly?:boolean;stop:Stop;save:(delivered:Counts,returned:Counts)=>void;close:()=>void}){
  const [delivered,setDelivered]=useState<Counts>([0,0,0,0]),[returned,setReturned]=useState<Counts>([0,0,0,0]);
  const [mode,setMode]=useState<'delivery'|'return'>('delivery');
  const leaving=mode==='delivery', counts=leaving?delivered:returned;
  const sum=(arr:Counts)=>arr.reduce((a,b)=>a+b,0);
  function change(index:number,n:number){
    const setter=leaving?setDelivered:setReturned;
    setter(old=>old.map((v,i)=>i===index?Math.max(0,Math.min(999,Math.floor(n)||0)):v) as Counts);
  }
  return <form className={styles.form} onSubmit={e=>{e.preventDefault();if(!readOnly && sum(delivered)+sum(returned))save(delivered,returned);}}>
    <header><h3>Kratten bij {stopInfo(stop).name}</h3><p>{stopInfo(stop).address}</p></header>
    <div className={styles.segment}>{(['delivery','return'] as const).map(v=><button type="button" key={v} aria-pressed={mode===v} onClick={()=>setMode(v)}>{v==='delivery'?'Afgegeven':'Meegenomen'}</button>)}</div>
    {crateLabels.map((label,i)=><div className={styles.counter} key={label}>
      <label htmlFor={'krat-'+i}>{label}</label>
      <button type="button" aria-label={'Eén minder '+label} disabled={!counts[i]} onClick={()=>change(i,counts[i]-1)}>−</button>
      <input id={'krat-'+i} type="number" inputMode="numeric" min="0" max="999" value={counts[i]||''} placeholder="0" onChange={e=>change(i,Number(e.target.value))}/>
      <button type="button" aria-label={'Eén meer '+label} onClick={()=>change(i,counts[i]+1)}>+</button>
    </div>)}
    <p>{sum(delivered)} afgegeven · {sum(returned)} meegenomen</p>
    <button className={styles.primary} disabled={readOnly||(!sum(delivered)&&!sum(returned))}>Kratten opslaan</button>
    <button type="button" onClick={close}>Annuleren</button>
  </form>;
}
