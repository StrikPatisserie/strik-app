'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { getChristmasChecklist } from '../../kerstchecklist.server';
import { setChristmasTask } from './actions';
import styles from './checklist.module.css';

type Groups = Awaited<ReturnType<typeof getChristmasChecklist>>['groups'];

export default function Checklist({ year, groups, initial }: { year: number; groups: Groups; initial: string[] }) {
  const [done, setDone] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const tasks = groups.flatMap(group => group.tasks);
  const count = tasks.filter(task => done.includes(task.id)).length;

  async function toggle(id: string, checked: boolean) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const updated = await setChristmasTask(year, id, checked);
      if (!updated) throw Error();
      setDone(updated);
    } catch {
      setError('Opslaan is niet bevestigd. Ververs de pagina en controleer het vinkje.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`evaluation-print-report ${styles.list}`}>
      <header className={styles.header}>
        <h1>Checklist Kerst {year}</h1>
        <p className="evaluation-no-print">Elk jaar op 1 oktober om 09.00 uur in de mail van Feline. De vinkjes worden per kerstjaar bewaard.</p>
        <div className={styles.counter}>
          <progress value={count} max={tasks.length} aria-label="Afgevinkt" />
          <strong aria-live="polite">{busy ? 'Opslaan…' : `${count} van ${tasks.length} klaar`}</strong>
        </div>
        <nav className="evaluation-no-print" aria-label="Checklist">
          <button type="button" aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>Alleen open punten</button>
          <button type="button" onClick={() => window.print()} disabled={busy}>Print lijst</button>
          <Link href={`/feestdagen/kerst/evaluatie?jaar=${year - 1}`}>Evaluatie {year - 1} en tips</Link>
        </nav>
      </header>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {openOnly && count === tasks.length && <p className="evaluation-no-print">Alles is afgevinkt!</p>}
      {groups.map((group, index) => {
        const visible = group.tasks.filter(task => !openOnly || !done.includes(task.id));
        if (openOnly && !visible.length) return null;
        return (
          <section key={index} className={styles.group}>
            <div className={styles.title}>
              <span>{group.label}</span>
              <h2>{group.title}</h2>
            </div>
            {visible.map(task => (
              <label key={task.id}>
                <input type="checkbox" disabled={busy} checked={done.includes(task.id)}
                  onChange={event => toggle(task.id, event.target.checked)} />
                <span>{task.text}</span>
              </label>
            ))}
            {group.note && <p className={styles.note}>{group.note}</p>}
          </section>
        );
      })}
    </div>
  );
}
