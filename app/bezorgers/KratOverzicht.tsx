"use client";
import {useEffect, useRef, useState} from "react";
import {crateLabels} from "./ritmodel.mjs";
import type {Balance, Exchange} from "./types";
import styles from "./ritten.module.css";

type Overview = {balances: Balance[]; history: Exchange[]};

export default function KratOverzicht({onClose}: {onClose: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    dialog.current?.showModal();
    const abort = new AbortController();
    let loading = false;
    async function read() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const response = await fetch("/api/bezorgritten?view=kratten", {cache: "no-store", signal: abort.signal});
        if (!response.ok) throw Error();
        const overview: Overview = await response.json();
        if (!abort.signal.aborted) {
          setData(overview);
          setError("");
        }
      } catch {
        if (!abort.signal.aborted) setError("Het krattenoverzicht kon niet worden opgehaald.");
      } finally {
        loading = false;
      }
    }
    void read();
    const timer = setInterval(read, 8000);
    document.addEventListener("visibilitychange", read);
    return () => {
      abort.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", read);
    };
  }, []);

  const balances = data?.balances.filter(row => row.saldo.some(n => n !== 0)) || [];
  const query = search.trim().toLocaleLowerCase("nl");
  const matches = balances.filter(row => (row.naam + " " + row.adres).toLocaleLowerCase("nl").includes(query));
  return <dialog ref={dialog} className={`${styles.dialog} ${styles.overview}`}
    aria-labelledby="crate-overview-title" onClose={onClose}>
    <header className={styles.overviewHeader}>
      <h2 id="crate-overview-title">Kratten per adres</h2>
      <button type="button" aria-label="Sluiten" onClick={() => dialog.current?.close()}>×</button>
    </header>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Stand ophalen…</p>}
    {data && <>
      {balances.length > 0 ? <>
        <input type="search" aria-label="Zoek een adres" placeholder="Zoek op winkel, klant of straat"
          value={search} onChange={event => setSearch(event.target.value)} />
        {matches.map(row => <article key={row.plek} className={styles.balance}>
          <h3>{row.naam}</h3><span>{row.adres}</span>
          <dl>{crateLabels.map((label, index) => <div key={label}><dt>{label}</dt><dd>{row.saldo[index]}</dd></div>)}</dl>
        </article>)}
        {!matches.length && <p>Geen adres gevonden.</p>}
        {matches.some(row => row.saldo.some(n => n < 0)) && <p>Een minstand betekent dat er meer is meegenomen dan afgegeven sinds de eerste registratie.</p>}
      </> : <p>Geen openstaande kratten of onderstellen.</p>}
      <details className={styles.crateHistory}>
        <summary>Laatste registraties</summary>
        {data.history.length ? data.history.map(entry => <article className={styles.balance} key={entry.id}>
          <strong>{entry.naam}</strong><p>{entry.adres}</p>
          <p>{new Date(Number(entry.tijd)).toLocaleString("nl-NL", {timeZone: "Europe/Amsterdam", dateStyle: "short", timeStyle: "short"})} · {entry.bezorger}</p>
          {crateLabels.map((label, index) => (entry.geleverd[index] > 0 || entry.retour[index] > 0) &&
            <p key={label}>{label} · {entry.geleverd[index]} afgegeven · {entry.retour[index]} meegenomen</p>)}
        </article>) : <p>Nog geen registraties.</p>}
      </details>
    </>}
  </dialog>;
}
