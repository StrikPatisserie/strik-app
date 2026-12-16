"use client";
import {useEffect,useState} from "react";
import {crateLabels} from "./ritmodel.mjs";
import type {Balance,Exchange} from "./types";
import styles from "./ritten.module.css";

export default function KratOverzicht(){
  const [data,setData]=useState<{balances:Balance[];history:Exchange[]}|null>(null),[error,setError]=useState(''),[search,setSearch]=useState('');
  useEffect(()=>{
    const abort=new AbortController();
    async function read(){try{
      const res=await fetch('/api/bezorgritten?view=kratten',{cache:'no-store',signal:abort.signal});
      if(!res.ok)throw Error();const next=await res.json();if(!abort.signal.aborted){setData(next);setError('');}
    }catch{if(!abort.signal.aborted)setError('Het krattenoverzicht kon niet worden opgehaald.');}}
    void read();const timer=setInterval(()=>{if(!document.hidden)void read();},8000);return ()=>{abort.abort();clearInterval(timer);};
  },[]);
  const rows=data?.balances.filter(r=>r.saldo.some(n=>n!==0));
  const shown=rows?.filter(r=>(r.naam+' '+r.adres).toLowerCase().includes(search.trim().toLowerCase()));
  return <main className={styles.page}><a href="/bakkerij/logistiek">← Logistiek</a><h1>Kratten per adres</h1>
    <p>Geleverd min retour, vanaf de eerste registratie.</p>
    {error&&<p role="alert">{error}</p>}
    {!data&&!error&&<p>Stand ophalen…</p>}
    {data&&<><section className={styles.card}>
      {rows?.length?<><label>Zoek een adres<input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Winkel, klant of straat"/></label>
      {shown?.map(row=><article key={row.plek} className={styles.balance}><h3>{row.naam}</h3><span>{row.adres}</span>
      <dl>{crateLabels.map((name,i)=><div key={name}><dt>{name}</dt><dd>{row.saldo[i]}</dd></div>)}</dl></article>)}
      {!shown?.length&&<p>Geen adres gevonden.</p>}
      {shown?.some(r=>r.saldo.some(n=>n<0))&&<p>Bij een minstand zijn meer exemplaren retour gemeld dan geleverd sinds de start van de registratie.</p>}</>:<p>Geen openstaande kratten of onderstellen geregistreerd.</p>}
    </section>
    <details className={styles.card}><summary>Laatste registraties</summary>{data.history.length?data.history.map(e=><article className={styles.balance} key={e.id}>
      <strong>{e.naam}</strong><p>{new Date(Number(e.tijd)).toLocaleString('nl-NL',{timeZone:'Europe/Amsterdam',dateStyle:'short',timeStyle:'short'})} · {e.bezorger}</p>
      {crateLabels.map((name,i)=>(e.geleverd[i]>0||e.retour[i]>0)&&<p key={name}>{name} · {e.geleverd[i]} geleverd · {e.retour[i]} retour</p>)}
    </article>):<p>Nog geen registraties.</p>}</details></>}
  </main>;
}
