"use client";

import DriverNoteEditor from './DriverNoteEditor';
import { useRitten } from './useRitten';

export default function DagstartDriverNotes({ day, bus }: { day: string; bus: string }) {
  const { data, runs, saving, act, error } = useRitten(day, true);
  const run = runs.find(round => round.bus === bus);
  return <div>
    {error && <p role="alert">{error}</p>}
    {!data && !error && <p role="status">Ronde ophalen…</p>}
    {data && !run && <p>Sla deze ronde eerst op in Dagstart.</p>}
    {run?.state.returnedAt ? <p>Deze ronde is afgerond.</p> : run &&
      <DriverNoteEditor run={run} busy={saving} onSave={note => act(run, {kind: 'note', ...note})} />}
  </div>;
}
