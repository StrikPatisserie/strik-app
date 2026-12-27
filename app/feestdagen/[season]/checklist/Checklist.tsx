'use client';

import { autumnSeasons } from '../../najaar';
import Link from 'next/link';
import { useState } from 'react';
import type { getAutumnChecklist } from '../../kerstchecklist.server';
import { setAutumnTask } from './actions';
import styles from './checklist.module.css';

type Groups = Awaited<ReturnType<typeof getAutumnChecklist>>['groups'];

export default function Checklist({ year, groups, initial }: { year: number; groups: Groups; initial: string[] }) {
  const [done, setDone] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [topic, setTopic] = useState('Alles');
  const selected = groups.filter(group => topic === 'Alles' || group.topic === topic);
  const tasks = selected.flatMap(group => group.tasks);
  const shown = selected.filter(group => !openOnly || group.tasks.some(task => !done.includes(task.id)));
  const count = tasks.filter(task => done.includes(task.id)).length;

  async function toggle(id: string, checked: boolean) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const updated = await setAutumnTask(year, id, checked);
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
        <h1>Najaarschecklist {year}{topic !== 'Alles' && <span className={styles.printTopic}> · {topic}</span>}</h1>
        <p className="evaluation-no-print">Elk jaar op 1 september om 09.00 uur krijgt Feline één mail met de vaste taken en de tips uit {year - 1}. Je vinkjes blijven per jaar bewaard.</p>
        <nav className={`evaluation-no-print ${styles.tabs}`} aria-label="Kies onderdeel">
          {['Alles', 'September', ...autumnSeasons.map(s => s.name)].map(name => (
            <button type="button" key={name} onClick={() => setTopic(name)} aria-pressed={topic === name}>{name}</button>
          ))}
        </nav>
        <div className={styles.counter}>
          <progress value={count} max={tasks.length} aria-label="Afgevinkt" />
          <strong aria-live="polite">{busy ? 'Opslaan…' : `${count} van ${tasks.length} klaar`}</strong>
        </div>
        <nav className="evaluation-no-print" aria-label="Checklist">
          <button type="button" aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>Alleen open punten</button>
          <button type="button" onClick={() => window.print()} disabled={busy}>{topic === 'Alles' ? 'Print lijst' : 'Print ' + topic}</button>
        </nav>
        <div className={`evaluation-no-print ${styles.links}`}>
          <strong>Evaluaties {year - 1}</strong>
          {autumnSeasons.map(s => <Link key={s.id} href={`/feestdagen/${s.id}/evaluatie?jaar=${year - 1}`}>{s.name}</Link>)}
        </div>
      </header>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {openOnly && count === tasks.length && <p className="evaluation-no-print">Alles is afgevinkt!</p>}
      {shown.map((group, index) => {
        const visible = group.tasks.filter(task => !openOnly || !done.includes(task.id));
        const startsTopic = index > 0 && shown[index - 1].topic !== group.topic;
        return (
          <section key={group.topic + index} className={styles.group} data-new-topic={startsTopic}>
            <div className={styles.title}>
              <span>{group.topic} · {group.label}</span>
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
