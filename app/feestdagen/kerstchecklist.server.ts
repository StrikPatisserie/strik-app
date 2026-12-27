import 'server-only';
import { createHash } from 'node:crypto';
import { getEvaluationReport } from '../management/cijfers-evaluaties/report.server';
import { deliverSnapshot } from '../oliebollenshop/eveningSummary.server';
import { readOperational } from '../productie/operationalStore.server';
import { amsterdamCalendar } from '../productie/weeklyArchive';
import { getSeason, seasonDb } from './server';
import type { ClosureNotes } from './model';
import { annualChristmasTasks, type ChristmasGroup } from './kerstwerk';
import { autumnSeasons, septemberTasks, sintTasks, oliebolTasks, type AutumnSeason } from './najaar';

const recipient = 'feline@strik-patisserie.nl';
const baseUrl = 'https://app.strik-patisserie.nl/feestdagen';
type Notes = { body?: string; tipsBody?: string };

async function closingNotes(id: AutumnSeason['id'], year: number): Promise<ClosureNotes | undefined> {
  // Read only notes, never the customer orders or letters in an archive.
  const { data, error } = await seasonDb().from('holiday_archives').select('notes')
    .eq('season', id).eq('year', year).maybeSingle();
  if (error) throw error;
  return data?.notes ?? (await getSeason(id, year))?.closure_notes;
}

function tipGroups(tips: string, previous: number, name: string) {
  const groups: ChristmasGroup[] = [];
  let group: ChristmasGroup = { title: `Tips uit ${name} ${previous}`, tasks: [] };
  for (const part of tips.replace(/\r/g, '').split(/\n\s*\n|\n(?=[-•] )/)) {
    const tip = part.trim();
    if (!tip || tip === '-') continue;
    const header = /^Kerst \d{4} [–-] (.+)$/i.exec(tip);
    if (/^Aanbevelingen voor Sinterklaas \d{4}/i.test(tip)) continue;
    if (/^B2B – voorbereiding Sinterklaas \d{4}$/i.test(tip)) {
      groups.push(group);
      group = { title: tip, tasks: [] };
    } else if (header) {
      groups.push(group);
      group = { title: header[1].charAt(0).toUpperCase() + header[1].slice(1), tasks: [] };
    } else if (tip.startsWith('• ') && /bijvoorbeeld\s*$/im.test(group.tasks.at(-1) ?? '')) {
      group.tasks[group.tasks.length - 1] += '\n' + tip;
    } else if (/^(Op 24 december \d{4} was |Voorbeeld |Nog nodig =)/.test(tip)) {
      group.note = [group.note, tip].filter(Boolean).join('\n');
    } else {
      group.tasks.push(tip.replace(/^[-•] /, ''));
    }
  }
  groups.push(group);
  return groups.filter(g => g.tasks.length || g.note);
}

async function readSeason(season: AutumnSeason, previous: number) {
  const edition = `${season.slug}-${previous}`;
  const [document, report, notes] = await Promise.all([
    readOperational<Notes | null>(`holiday_evaluation_document:${edition}`, null),
    getEvaluationReport(edition),
    closingNotes(season.id, previous),
  ]);
  const tips = tipGroups(document?.tipsBody ?? '', previous, season.name);
  const added = [
    { title: 'Verbeterpunten', tasks: notes?.improve?.split('\n') ?? [] },
    { title: season.id === 'kerst' ? 'Voor de volgende kerst' : 'Voor de volgende editie', tasks: notes?.next?.split('\n') ?? [] },
    { title: 'Nog uitzoeken', tasks: report?.openItems ?? [] },
  ];
  for (const group of added) {
    const tasks = group.tasks.map(line => line.trim().replace(/^[-•]\s*/, '')).filter(Boolean);
    if (tasks.length) tips.push({ title: group.title, tasks });
  }
  return { season, tips, notes, report, body: document?.body ?? '' };
}

function groupWithIds(group: ChristmasGroup, topic: string, label: string, annual: boolean) {
  // Retain every existing Christmas checkmark. Other holidays get their own namespace.
  const prefix = topic === 'Kerst' ? '' : topic + '\n';
  return {
    ...group, topic, label, annual,
    tasks: [...new Set(group.tasks)].map(text => ({
      id: createHash('sha256').update(prefix + group.title + '\n' + text).digest('hex'),
      text,
    })),
  };
}

export async function getAutumnChecklist(year: number) {
  const previous = year - 1;
  const evaluations = await Promise.all(autumnSeasons.map(season => readSeason(season, previous)));
  const annual = { sint: sintTasks, kerst: annualChristmasTasks, 'oud-en-nieuw': oliebolTasks };
  const groups = septemberTasks(year).map(group => groupWithIds(group, 'September', 'Eerst regelen', true));
  for (const { season, tips } of evaluations) {
    const { name, id } = season;
    const reminders = tips.map(group => groupWithIds(group, name, `Evaluatie ${previous}`, false));
    if (id === 'kerst' && reminders.length) groups.push(reminders.shift()!);
    groups.push(...annual[id].map(group => groupWithIds(group, name, 'Elk jaar', true)), ...reminders);
  }
  return { groups, evaluations };
}

function safe(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');
}

export async function prepareAutumnChecklist(year: number) {
  const { groups, evaluations } = await getAutumnChecklist(year);
  const previous = year - 1;
  const checklistUrl = `${baseUrl}/najaar/checklist?jaar=${year}`;
  const evaluationLinks = evaluations.map(({ season }) =>
    `<a style="color:#222" href="${baseUrl}/${season.id}/evaluatie?jaar=${previous}">${season.name}</a>`).join(' · ');
  const sections = groups.map(group => ({
    annual: group.annual,
    html: `<h2 style="margin:22px 0 8px;padding:10px 14px;background-color:#c3d3bc;font-size:18px"><small>${safe(group.topic)} · ${safe(group.label)}</small><br>${safe(group.title)}</h2>` +
      group.tasks.map(task => `<p style="margin:9px 0">&#9744;&nbsp; ${safe(task.text)}</p>`).join('') +
      (group.note ? `<p style="font-size:14px">${safe(group.note)}</p>` : ''),
  }));
  // Prioritise all recurring checks, then tips from all three seasons, then report context.
  // Leave room under the 60 kB relay limit for navigation and the closing links.
  let remaining = 55000 - sections.reduce((sum, section) => sum + (section.annual ? Buffer.byteLength(section.html) : 0), 0);
  let shortened = false;
  function fit(html: string) {
    const bytes = Buffer.byteLength(html);
    if (bytes > remaining) { shortened = true; return ''; }
    remaining -= bytes;
    return html;
  }
  const blocks = sections.map(section => section.annual ? section.html : fit(section.html));
  function section(title: string, lines: string[]) {
    const items = lines.map(line => line.trim()).filter(Boolean);
    if (!items.length) return;
    blocks.push(fit(`<h3>${safe(title)}</h3>` + items.map(line => `<p>${safe(line)}</p>`).join('')));
  }
  for (const { season, notes, report } of evaluations) {
    const label = `${season.name} ${previous}`;
    section(`${label} · bijzonderheden`, [notes?.exceptions ?? '']);
    section(`${label} · dit werkte goed`, [notes?.good ?? '']);
    if (report) section(`${label} · ${report.period}`, [
      report.status,
      ...report.metrics.map(m => `${m.label} · ${m.value}${m.note ? ' (' + m.note + ')' : ''}`),
      ...report.conclusions,
    ]);
  }
  // The full Sint dossier includes individual transactions. Keep it and the
  // raw stall return sheets in the protected evaluations behind the links.
  section('Evaluatienotities Kerst', (evaluations.find(e => e.season.id === 'kerst')?.body ?? '').split(/\n\s*\n/));

  return {
    subject: `Najaarschecklist ${year} · Sinterklaas, Kerst en oliebollen`,
    html: `<html lang="nl"><body style="font:16px/1.5 Arial,sans-serif;color:#222">
      <div style="max-width:640px;margin:auto;padding:16px">
        <img src="https://app.strik-patisserie.nl/strik-logo.png" alt="Strik Patisserie" width="72">
        <h1 style="font-size:26px;margin:12px 0">Najaarschecklist ${year}</h1>
        <p>Hi Feline,</p>
        <p>Het is september! Begin met de opening rond pakjesavond, de extra koelruimte in Lent en de afhaaldagen voor de oliebollen.
        Controleer de prijzen en deadlines voor ${year} voordat de folders naar de drukker gaan.</p>
        <p><a style="color:#222;font-weight:bold" href="${checklistUrl}">Open de checklist in de Strik-app</a> om per feestdag af te vinken of te printen.</p>
        ${blocks.join('')}
        ${shortened ? '<p>De evaluatie is te lang voor één mail. Bekijk de overige punten in de app.</p>' : ''}
        <p>Volledige evaluaties ${previous}<br>${evaluationLinks}</p>
      </div></body></html>`,
  };
}

export async function sendAutumnChecklist(now = new Date()) {
  const { date, hour } = amsterdamCalendar(now);
  const year = Number(date.slice(0, 4));
  // One annual job, including the original delivery key. September 2–3 are retries only.
  if (year < 2027 || date < `${year}-09-01` || date > `${year}-09-03` || hour !== 9) return 'skipped';
  return deliverSnapshot(`feestdagen:kerstchecklist:${year}:feline`, recipient, 'CUSTOMER_REMINDER',
    () => prepareAutumnChecklist(year));
}
