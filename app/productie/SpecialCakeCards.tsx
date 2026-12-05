"use client";

import { useEffect, useState } from "react";
import type { SpecialCakeDay, SpecialCakeWeek } from "./specialCakePlanning";
import styles from "./specialCakePlanning.module.css";

type Snapshot = SpecialCakeWeek & { week: string; error: string };

export function useSpecialCakeWeek(week: string, demo: boolean) {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    let busy = false;
    async function refresh() {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const response = await fetch(`/api/productie/special-cakes?week=${week}`, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.days) || !Array.isArray(data.notices)) throw Error();
        if (!controller.signal.aborted) setSnapshot({ week, days: data.days, notices: data.notices, error: "" });
      } catch {
        if (!controller.signal.aborted) setSnapshot(previous => ({ week, days: previous?.week === week ? previous.days : [], notices: previous?.week === week ? previous.notices : [], error: "Taartenoverzicht niet actueel · controleer B2B" }));
      } finally { busy = false; }
    }
    void refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => { controller.abort(); window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); window.removeEventListener("focus", refresh); window.removeEventListener("online", refresh); };
  }, [week, demo]);
  return demo ? { week, days: [], notices: [], error: "" } : snapshot?.week === week ? snapshot : null;
}

export function SpecialCakeNotices({ snapshot }: { snapshot: Snapshot | null }) {
  return <div className={styles.notices}>
    {!snapshot && <small role="status">Bijzondere taarten laden…</small>}
    {snapshot?.error && <p className={styles.error} role="alert">{snapshot.error}. {snapshot.days.length > 0 && "Laatste bekende aantallen worden getoond."}</p>}
    {snapshot?.notices.map(notice => <div key={notice.id} className={`${styles.notice} ${styles[notice.colour]}`}><strong>{notice.customer}</strong><span>{notice.message}</span></div>)}
  </div>;
}

export default function SpecialCakeCards({ cards }: { cards: SpecialCakeDay[] }) {
  if (!cards.length) return null;
  return <div className={styles.stack}>
    <small className={styles.deadline}>Klaar voor afhalen / leveren</small>
    {cards.map(card => <details className={`${styles.card} ${styles[card.colour]}`} key={card.id}>
      <summary aria-label={`${card.customer}: ${card.total} taarten, ${card.handoff}`}>
        <strong>{card.customer} <span>{card.total}×</span></strong>
        {card.provisional && <small className={styles.provisional}>Voorlopig · offerte</small>}
        {card.done && <small className={styles.provisional}>Gemaakt volgens B2B</small>}
        <ul>{card.sizes.map(item => <li key={item.size}><b>{item.quantity}×</b> {item.size}</li>)}</ul>
        <small className={styles.handoff}>{card.handoff}</small>
        <small className={styles.expand}>Details <span aria-hidden="true">⌄</span></small>
      </summary>
      <div className={styles.details}>
        {card.location && <p>{card.location}</p>}
        {card.notes.map(note => <p key={note}>{note}</p>)}
        <p>Voorbereiding kan eerder. Aantallen volgen de actuele B2B-bestelling.</p>
      </div>
    </details>)}
  </div>;
}
