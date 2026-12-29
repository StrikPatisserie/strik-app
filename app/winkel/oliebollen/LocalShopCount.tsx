'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { pickupDateLabel, SHOPS } from '../../oliebollenshop/model';
import type { CountInput, shopCountSheet } from '../../oliebollenshop/shopForecast';
import styles from './count.module.css';

type Sheet = ReturnType<typeof shopCountSheet>;
type Draft = Record<string, Partial<Record<'returned' | 'short', string>>>;
const endpoint = '/api/oliebollenshop/telling';

export default function LocalShopCount({ store, date, back }: { store: string; date: string; back: string }) {
  const [sheet, setSheet] = useState<Sheet>();
  const [draft, setDraft] = useState<Draft>({});
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [stale, setStale] = useState(false);
  const pending = useRef('');
  const name = SHOPS.find(shop => shop.id === store)?.name;

  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(async response => {
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || 'De telling is niet beschikbaar.');
      if (body.store !== store || body.date !== date) throw new Error('De dag of de vestiging is veranderd. Open de telling opnieuw via Start.');
      if (!controller.signal.aborted) setSheet(body);
    }).catch(e => {
      if (!controller.signal.aborted) setError(e.message || 'Ophalen is niet gelukt.');
    });
    return () => controller.abort();
  }, [store, date, reload]);

  function refresh() {
    pending.current = '';
    setSheet(undefined); setDraft({}); setSaved(false); setStale(false); setError('');
    setReload(n => n + 1);
  }

  const counts: CountInput = {};
  const rows = sheet?.rows.map(row => {
    const edit = draft[row.id];
    const returned = edit?.returned ?? String(row.returned ?? '');
    const short = edit?.short ?? String(row.short ?? '');
    if (edit && (returned || short) && (Number(returned) !== row.returned || Number(short) !== row.short)) {
      counts[row.id] = { delivered: row.delivered, returned: Number(returned), short: Number(short) };
    }
    const cleared = row.returned !== null && !returned && !short;
    return { ...row, returned, short, cleared };
  });
  const cleared = rows?.some(row => row.cleared);

  async function save() {
    if (!sheet || busy || stale || cleared || !Object.keys(counts).length) return;
    setBusy(true); setError(''); setSaved(false);
    pending.current ||= crypto.randomUUID();
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ store, date, revision: sheet.revision, id: pending.current, counts }),
      });
      const body = await response.json();
      if (!response.ok) {
        if (response.status === 409 || response.status === 403) setStale(true);
        setError(body.message || 'Opslaan is niet bevestigd.');
        return;
      }
      pending.current = '';
      setSheet(body); setDraft({}); setSaved(true);
    } catch { setError('Opslaan is niet bevestigd. Controleer je verbinding en probeer opnieuw.'); }
    finally { setBusy(false); }
  }

  return <div data-app-background="sand" className={styles.localPage}>
    {busy ? <span>Bezig met opslaan…</span> : <Link href={back}>← Terug</Link>}
    <h1>Retouren &amp; tekorten</h1>
    <form className={styles.sheet} onSubmit={event => { event.preventDefault(); void save(); }}>
      <div className={styles.site}><strong>{name}</strong><strong>{pickupDateLabel(date, false)}</strong></div>
      {!sheet && !error && <p>Telling ophalen…</p>}
      {rows && <>
        <p>Vul de eindstand in stuks in voor winkel en ijssalon samen. Laat een soort leeg als die nog niet geteld is. Vul 0 in als alles precies opging.</p>
        <div className={styles.countGrid}>
          <strong>Soort</strong><strong>Retour</strong><strong>Tekort</strong>
        </div>
        {rows.map(row => <div key={row.id} className={styles.countGrid}>
          <div><strong>{row.id === 'naturel' ? 'Zonder rozijnen' : row.name}</strong>
            <small>{row.delivered} {row.source === 'Planning' ? 'gepland' : row.source === 'Klaargezet' ? 'klaargezet' : 'mee'}{row.opening ? ' + '+row.opening+' van gisteren' : ''}</small>
          </div>
          {(['returned', 'short'] as const).map(field => <input key={field}
            type="number" inputMode="numeric" min={0} step={1} max={100000} disabled={busy || stale}
            aria-label={(row.id === 'naturel' ? 'Zonder rozijnen' : row.name) + (field === 'returned' ? ' retour' : ' tekort')}
            value={row[field]} placeholder={row.returned || row.short ? '0' : '–'}
            onChange={event => {
              const value = event.target.value;
              pending.current = ''; setSaved(false); setError('');
              setDraft(current => ({ ...current, [row.id]: { ...current[row.id], [field]: value } }));
            }} />)}
        </div>)}
      </>}
      {cleared && <p role="alert">Vul 0 in om een eerdere telling op nul te zetten.</p>}
      {error && <p role="alert">{error}</p>}
      {saved && <p className={styles.confirmed} role="status">Telling opgeslagen voor {name}.</p>}
      {(!sheet && error) || stale ? <button type="button" onClick={refresh}>Telling opnieuw ophalen</button> :
        sheet && <div className={styles.actions}>
          <button type="submit" disabled={busy || cleared || !Object.keys(counts).length}>{busy ? 'Opslaan…' : 'Telling opslaan'}</button>
        </div>}
    </form>
  </div>;
}
