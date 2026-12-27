import 'server-only';
import { createHash } from 'node:crypto';
import { getEvaluationReport } from '../management/cijfers-evaluaties/report.server';
import { deliverSnapshot } from '../oliebollenshop/eveningSummary.server';
import { readOperational } from '../productie/operationalStore.server';
import { amsterdamCalendar } from '../productie/weeklyArchive';
import { getSeason, seasonDb } from './server';
import type { ClosureNotes } from './model';
import { annualChristmasTasks, type AnnualGroup, type ChristmasGroup } from './kerstwerk';
import { compactChecklist, autumnSeasons, septemberTasks, sintTasks, oliebolTasks, type AutumnSeason } from './najaar';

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

function groupWithIds(group: ChristmasGroup | AnnualGroup, topic: string, label: string, annual: boolean) {
  // Retain every existing Christmas checkmark. Other holidays get their own namespace.
  const prefix = topic === 'Kerst' ? '' : topic + '\n';
  let heading = group.title;
  const tasks = new Map<string, { id: string; text: string; caption: string; heading: string }>();
  for (const entry of group.tasks) {
    const { text, caption } = typeof entry === 'string' ? { text: entry, caption: '' } : entry;
    if (typeof entry !== 'string' && entry.heading) heading = entry.heading;
    tasks.set(text, {
      id: createHash('sha256').update(prefix + group.title + '\n' + text).digest('hex'),
      text, caption, heading,
    });
  }
  return { ...group, topic, label, annual, tasks: [...tasks.values()] };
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
  const { groups } = await getAutumnChecklist(year);
  const panels = compactChecklist(groups, year);
  const checklistUrl = `${baseUrl}/najaar/checklist?jaar=${year}`;
  const links = autumnSeasons.map(s =>
    `<a style="color:#244b34" href="${baseUrl}/${s.id}/evaluatie?jaar=${year - 1}">${s.name}</a>`).join(' · ');
  const colors = ['#c3d3bc', '#d75a48', '#a27a8e', '#fed500'];
  const blocks = panels.map((panel, i) => `
    <tr><td style="padding:10px 14px;border-left:5px solid ${colors[i]};background:#faf9f4">
      <strong>${safe(panel.topic)}</strong> &nbsp; <span style="font-size:13px">${safe(panel.date)}</span><br>
      ${safe(panel.focus)}
    </td></tr>`).join('');
  return {
    subject: `Najaarschecklist ${year} · Sinterklaas, Kerst en oliebollen`,
    html: `<html lang="nl"><body style="font:16px/1.45 Arial,sans-serif;color:#233d30">
      <div style="max-width:500px;margin:auto;padding:12px">
        <img src="https://app.strik-patisserie.nl/strik-logo.png" alt="Strik Patisserie" width="50">
        <h1 style="font-size:23px;margin:10px 0">Najaarschecklist ${year}</h1>
        <p style="margin:0 0 10px">Hi Feline, tijd voor de eerste keuzes! Check het assortiment, de prijzen (ook B2B) en de besteldeadlines op de website.</p>
        <table role="presentation" width="100%" style="border-spacing:0 5px">${blocks}</table>
        <p><a style="display:inline-block;background:#244b34;color:#fff;text-decoration:none;padding:11px 18px;font-weight:bold;border-radius:22px" href="${checklistUrl}">Open checklist en tips →</a></p>
        <p style="font-size:13px">Evaluaties ${year - 1} &nbsp; ${links}</p>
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
