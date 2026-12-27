import 'server-only';
import { createHash } from 'node:crypto';
import { getEvaluationReport } from '../management/cijfers-evaluaties/report.server';
import { deliverSnapshot } from '../oliebollenshop/eveningSummary.server';
import { readOperational } from '../productie/operationalStore.server';
import { amsterdamCalendar } from '../productie/weeklyArchive';
import { getSeason, seasonDb } from './server';
import type { ClosureNotes } from './model';
import { annualChristmasTasks, type ChristmasGroup } from './kerstwerk';

const recipient = 'feline@strik-patisserie.nl';
const baseUrl = 'https://app.strik-patisserie.nl/feestdagen/kerst';
type Notes = { body?: string; tipsBody?: string };

async function closingNotes(year: number): Promise<ClosureNotes | undefined> {
  // Read only notes, never the customer orders or letters in an archive.
  const { data, error } = await seasonDb().from('holiday_archives').select('notes')
    .eq('season', 'kerst').eq('year', year).maybeSingle();
  if (error) throw error;
  return data?.notes ?? (await getSeason('kerst', year))?.closure_notes;
}

function tipGroups(tips: string, previous: number) {
  const groups: ChristmasGroup[] = [];
  let group: ChristmasGroup = { title: `Tips uit Kerst ${previous}`, tasks: [] };
  for (const part of tips.replace(/\r/g, '').split(/\n\s*\n|\n(?=[-•] )/)) {
    const tip = part.trim();
    if (!tip || tip === '-') continue;
    const header = /^Kerst \d{4} [–-] (.+)$/i.exec(tip);
    if (header) {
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

export async function getChristmasChecklist(year: number) {
  const previous = year - 1;
  const edition = `kerst-${previous}`;
  const [document, report, notes] = await Promise.all([
    readOperational<Notes | null>(`holiday_evaluation_document:${edition}`, null),
    getEvaluationReport(edition),
    closingNotes(previous),
  ]);
  const tips = tipGroups(document?.tipsBody ?? '', previous);
  const added = [
    { title: 'Verbeterpunten', tasks: notes?.improve?.split('\n') ?? [] },
    { title: 'Voor de volgende kerst', tasks: notes?.next?.split('\n') ?? [] },
    { title: 'Nog uitzoeken', tasks: report?.openItems ?? [] },
  ];
  for (const group of added) {
    const tasks = group.tasks.map(line => line.trim().replace(/^[-•]\s*/, '')).filter(Boolean);
    if (tasks.length) tips.push({ title: group.title, tasks });
  }
  // The first priority from the last evaluation (Lent for 2027) comes before the annual list.
  const first = tips.shift();
  const groups = [
    ...(first ? [{ ...first, label: `Eerst regelen · uit ${previous}` }] : []),
    ...annualChristmasTasks.map(group => ({ ...group, label: 'Elk jaar' })),
    ...tips.map(group => ({ ...group, label: `Uit de evaluatie van ${previous}` })),
  ].map(group => ({
    ...group,
    tasks: [...new Set(group.tasks)].map(text => ({
      // A reordered task keeps its checkmark. Reworded items need a new review.
      id: createHash('sha256').update(group.title + '\n' + text).digest('hex'),
      text,
    })),
  }));
  return { groups, notes, report, body: document?.body ?? '' };
}

function safe(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');
}

export async function prepareChristmasChecklist(year: number) {
  const { groups, notes, report, body } = await getChristmasChecklist(year);
  const previous = year - 1;
  const evaluationUrl = `${baseUrl}/evaluatie?jaar=${previous}`;
  const checklistUrl = `${baseUrl}/checklist?jaar=${year}`;
  const lent = year === 2027 && /\bLent\b/i.test(groups[0].title);
  // Reserve enough space for every annual task even if the free-form notes are very long.
  const render = (group: typeof groups[number]) =>
    `<h2 style="margin:22px 0 8px;padding:10px 14px;background-color:#c3d3bc;font-size:18px"><small>${safe(group.label)}</small><br>${safe(group.title)}</h2>` +
    group.tasks.map(task => `<p style="margin:9px 0">&#9744;&nbsp; ${safe(task.text)}</p>`).join('') +
    (group.note ? `<p style="font-size:14px">${safe(group.note)}</p>` : '');

  const sections = groups.map(group => ({ annual: group.label === 'Elk jaar', html: render(group) }));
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
  section('Bijzonderheden', [notes?.exceptions ?? '']);
  section('Dit werkte goed', [notes?.good ?? '']);
  if (report) {
    section(report.period, [
      report.status,
      ...report.metrics.map(m => `${m.label} · ${m.value}${m.note ? ' (' + m.note + ')' : ''}`),
      ...report.conclusions,
    ]);
  }
  section('Evaluatienotities', body.split(/\n\s*\n/));

  return {
    subject: `Checklist Kerst ${year} · ${lent ? 'Eerst de koelruimte voor Lent regelen' : 'Van assortiment tot uitlevering'}`,
    html: `<html lang="nl"><body style="font:16px/1.5 Arial,sans-serif;color:#222">
      <div style="max-width:640px;margin:auto;padding:16px">
        <img src="https://app.strik-patisserie.nl/strik-logo.png" alt="Strik Patisserie" width="72">
        <h1 style="font-size:26px;margin:12px 0">Checklist Kerst ${year}</h1>
        <p>Hi Feline,</p>
        <p>Het is oktober! ${lent ? 'Begin met de extra koelruimte in Lent. ' : ''}Leg deze maand het assortiment, de prijzen en alle besteldeadlines vast.
        Controleer de dagen en tijden opnieuw voor ${year}.</p>
        <p><a style="color:#222;font-weight:bold" href="${checklistUrl}">Open de afvinklijst voor Kerst ${year}</a></p>
        ${blocks.join('')}
        ${shortened ? '<p>De evaluatie is te lang voor één mail. Je vindt de overige punten in de app.</p>' : ''}
        <p><a style="color:#222;font-weight:bold" href="${evaluationUrl}">Bekijk de volledige evaluatie van Kerst ${previous}</a></p>
      </div></body></html>`,
  };
}

export async function sendChristmasChecklist(now = new Date()) {
  const { date, hour } = amsterdamCalendar(now);
  const year = Number(date.slice(0, 4));
  // Oct 2 and 3 are retry windows. Reuse the original 2027 key to avoid duplicates.
  if (year < 2027 || date < `${year}-10-01` || date > `${year}-10-03` || hour !== 9) return 'skipped';
  return deliverSnapshot(`feestdagen:kerstchecklist:${year}:feline`, recipient, 'CUSTOMER_REMINDER',
    () => prepareChristmasChecklist(year));
}
