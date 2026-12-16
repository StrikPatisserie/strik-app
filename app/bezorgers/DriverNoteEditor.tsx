"use client";

import { useState } from 'react';
import { stopInfo } from './ritmodel.mjs';
import type { Action, Run } from './types';
import styles from './noteEditor.module.css';

type Note = Pick<Action, 'stop' | 'note' | 'popup' | 'scope'>;

export default function DriverNoteEditor({ run, busy, onSave }: {
  run: Run;
  busy: boolean;
  onSave: (note: Note) => Promise<boolean>;
}) {
  const [stopId, setStopId] = useState('');
  const [saved, setSaved] = useState(false);
  const open = run.state.stops.filter(stop => !stop.done);
  const stop = open.find(stop => stop.id === stopId);
  const note = stopId ? stop?.note : run.roundNote;

  return <div className={styles.editor}>
    <label>Opmerking bij
      <select value={stopId} disabled={busy} onChange={event => { setStopId(event.target.value); setSaved(false); }}>
        <option value="">Hele ronde</option>
        {open.map(stop => <option key={stop.id} value={stop.id}>{stopInfo(stop).name}</option>)}
        {stopId && !stop && <option value={stopId}>Stop niet meer open</option>}
      </select>
    </label>
    {(!stopId || stop) && <form key={JSON.stringify([run.id, stopId, note, stop?.noticeId])}
      onChange={() => setSaved(false)}
      onSubmit={async event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const text = String(data.get('note') || '').trim();
        setSaved(await onSave(stop ? {stop: stop.id, note: text, popup: data.has('popup')} : {scope: 'round', note: text}));
      }}>
      <label>Bericht voor de bezorger
        <textarea name="note" rows={2} maxLength={200} defaultValue={note || ''} disabled={busy} />
      </label>
      {stop && <label className={styles.check}><input name="popup" type="checkbox" disabled={busy} defaultChecked={Boolean(stop.noticeId)} /> Toon bij aankomst als melding</label>}
      <button type="submit" disabled={busy}>{busy ? 'Opslaan…' : 'Opmerking opslaan'}</button>
      {saved && <span role="status">Opgeslagen</span>}
    </form>}
  </div>;
}
