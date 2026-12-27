'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { autumnSeasons, compactChecklist } from '../../najaar';
import type { getAutumnChecklist } from '../../kerstchecklist.server';
import { setAutumnTask } from './actions';
import styles from './checklist.module.css';

type Groups = Awaited<ReturnType<typeof getAutumnChecklist>>['groups'];
type Item = Groups[number]['tasks'][number];

export default function Checklist({ year, groups, initial }: { year: number; groups: Groups; initial: string[] }) {
  const [done, setDone] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [topic, setTopic] = useState('Alles');
  const [expanded, setExpanded] = useState('');
  const [explain, setExplain] = useState(false);
  const panels = useMemo(() => compactChecklist(groups, year), [groups, year]);
  const selected = panels.filter(panel => topic === 'Alles' || panel.topic === topic);
  const finished = new Set(done);
  const complete = (task: Item) => finished.has(task.id);
  const visible = (task: Item) => !openOnly || !complete(task);
  const rows = selected.flatMap(panel => panel.rows);
  const count = rows.filter(row => row.tasks.every(complete)).length;
  const empty = openOnly && count === rows.length && !selected.some(p => p.tips.some(g => g.tasks.some(visible)));

  async function toggle(tasks: Item[], checked: boolean) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const updated = await setAutumnTask(year, tasks.map(task => task.id), checked);
      if (!updated) throw Error();
      setDone(updated);
    } catch {
      setError('Opslaan mislukt. Ververs de pagina en controleer je vinkje.');
    } finally {
      setBusy(false);
    }
  }

  function steps(tasks: Item[]) {
    return tasks.filter(visible).map(task => (
      <label className={styles.step} key={task.id}>
        <input type="checkbox" disabled={busy} checked={complete(task)}
          onChange={event => toggle([task], event.target.checked)} />
        <span>{explain || !task.caption ? task.text : task.caption}</span>
      </label>
    ));
  }

  return (
    <div className={`evaluation-print-report ${styles.list}`}>
      <header className={styles.header}>
        <div className={styles.heading}>
          <div className={styles.logo} aria-hidden="true" />
          <h1>Najaarschecklist <span>{year}</span></h1>
          <div className={styles.status} aria-live="polite">
            <progress value={count} max={rows.length || 1} aria-label="Hoofdtaken klaar" />
            <strong>{busy ? 'Opslaan…' : `${count}/${rows.length} klaar`}</strong>
          </div>
          <button type="button" className={`evaluation-no-print ${styles.print}`}
            onClick={() => window.print()} disabled={busy || empty}>Print A4</button>
        </div>
        <nav className={`evaluation-no-print ${styles.tabs}`} aria-label="Filter checklist">
          {['Alles', ...panels.map(panel => panel.topic)].map(name => (
            <button type="button" key={name} onClick={() => { setTopic(name); setExpanded(''); }}
              aria-pressed={topic === name}>{name}</button>
          ))}
          <button type="button" className={styles.filter} aria-pressed={openOnly}
            onClick={() => setOpenOnly(!openOnly)}>{openOnly && '✓ '}Alleen open</button>
        </nav>
      </header>
      {error && <p className={styles.error} role="alert">{error}</p>}
      {empty && <p role="status">Alles afgevinkt!</p>}
      <div className={styles.grid} data-single={topic !== 'Alles'}>
        {selected.map(panel => {
          const totals = panel.rows.filter(row => row.tasks.every(complete)).length;
          const remaining = panel.rows.filter(row => row.tasks.some(visible));
          const tips = panel.tips.filter(g => g.tasks.some(visible) || (!openOnly && g.note));
          const openTips = tips.flatMap(g => g.tasks).filter(task => !complete(task)).length;
          const hasTips = Boolean(tips.length || panel.notes.length);
          if (!remaining.length && !tips.length) return null;
          const showTips = expanded === panel.topic;
          const season = autumnSeasons.find(s => s.name === panel.topic);
          return (
            <section key={panel.topic} className={styles.group} data-topic={panel.topic}>
              <div className={styles.title}>
                <span aria-hidden="true" className={styles.icon} style={{ backgroundImage: `url("${panel.icon}")` }} />
                <div>
                  <h2>{panel.topic}</h2>
                  <p>{panel.date}</p>
                </div>
                <span className={styles.score}>{totals}/{panel.rows.length}</span>
              </div>
              {remaining.map(({ text, tasks }) => {
                const marked = tasks.filter(complete).length;
                const full = marked === tasks.length;
                const partial = marked > 0 && !full;
                const active = expanded === text;
                return (
                  <div className={styles.row} key={text}>
                    <div className={styles.line}>
                      <input type="checkbox" aria-label={`Alle stappen · ${text}`} disabled={busy}
                        ref={node => { if (node) node.indeterminate = partial; }}
                        checked={full} onChange={event => toggle(tasks, event.target.checked)} />
                      <button type="button" aria-expanded={active} onClick={() => { setExpanded(active ? '' : text); setExplain(false); }}>
                        <span>{text}</span>
                        {partial && <small>{marked}/{tasks.length}</small>}
                      </button>
                    </div>
                    {active && (
                      <div className={`evaluation-no-print ${styles.details}`}>
                        {steps(tasks)}
                        <button className={styles.explain} type="button" aria-pressed={explain}
                          onClick={() => setExplain(!explain)}>{explain ? 'Kort' : 'Toon uitleg'}</button>
                      </div>
                    )}
                  </div>
                );
              })}
              {hasTips && (
                <div className={styles.tips}>
                  <button type="button" aria-expanded={showTips} onClick={() => setExpanded(showTips ? '' : panel.topic)}>
                    {season ? `Tips uit ${year - 1}` : 'Check de oliebollenshop'}
                    {season && <small>{openTips ? `${openTips} open` : '✓'}</small>}
                  </button>
                  {showTips && (
                    <div className={`evaluation-no-print ${styles.details}`}>
                      {panel.notes.map(note => <p key={note}>{note}</p>)}
                      {tips.map((group, i) => (
                        <details key={group.title + i} open={tips.length === 1}>
                          <summary>{group.title}</summary>
                          {steps(group.tasks)}
                          {group.note && <p>{group.note}</p>}
                        </details>
                      ))}
                      {season && <Link href={`/feestdagen/${season.id}/evaluatie?jaar=${year - 1}`}>Hele evaluatie ↗</Link>}
                    </div>
                  )}
                </div>
              )}
              <p className={styles.focus}>{panel.focus}</p>
            </section>
          );
        })}
      </div>
      <footer className={styles.paper}><h2>Niet vergeten</h2><div /><div /><div /></footer>
      <footer className={`evaluation-no-print ${styles.links}`}>
        <strong>Evaluaties {year - 1}</strong>
        {autumnSeasons.map(s => <Link key={s.id} href={`/feestdagen/${s.id}/evaluatie?jaar=${year - 1}`}>{s.name}</Link>)}
      </footer>
    </div>
  );
}
