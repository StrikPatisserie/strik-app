import 'server-only';
import { getEvaluationReport } from '../management/cijfers-evaluaties/report.server';
import { deliverSnapshot } from '../oliebollenshop/eveningSummary.server';
import { readOperational } from '../productie/operationalStore.server';
import { amsterdamCalendar } from '../productie/weeklyArchive';
import { getSeason, seasonDb } from './server';
import type { ClosureNotes } from './model';

const edition = 'kerst-2026';
const recipient = 'feline@strik-patisserie.nl';
const evaluationUrl = 'https://app.strik-patisserie.nl/feestdagen/kerst/evaluatie?jaar=2026';
type Notes = { body: string; tipsBody: string };

async function closingNotes(): Promise<ClosureNotes | undefined> {
  // Fetch only the notes, never the customer orders or letters in the archive.
  const { data, error } = await seasonDb().from('holiday_archives').select('notes')
    .eq('season', 'kerst').eq('year', 2026).maybeSingle();
  if (error) throw error;
  return data?.notes ?? (await getSeason('kerst', 2026))?.closure_notes;
}

function safe(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br>');
}

export async function prepareChristmasChecklist() {
  const [document, report, notes] = await Promise.all([
    readOperational<Notes | null>(`holiday_evaluation_document:${edition}`, null),
    getEvaluationReport(edition),
    closingNotes(),
  ]);
  if (!document?.tipsBody.trim()) throw Error('De kersttips ontbreken.');

  // Leave room under the mail relay's byte limit for the header, footer and link.
  let remaining = 55000;
  let shortened = false;
  const blocks: string[] = [];
  function add(html: string) {
    const bytes = Buffer.byteLength(html);
    if (bytes > remaining) { shortened = true; return; }
    blocks.push(html);
    remaining -= bytes;
  }
  function heading(title: string) {
    add(`<h2 style="margin:24px 0 10px;padding:10px 14px;background-color:#c3d3bc;font-size:19px">${safe(title)}</h2>`);
  }
  function paragraph(text: string, check = false) {
    add(`<p style="margin:10px 0">${check ? '&#9744;&nbsp; ' : ''}${safe(text)}</p>`);
  }
  function section(title: string, lines: string[], check = false) {
    const items = lines.map(line => line.trim()).filter(Boolean);
    if (!items.length) return;
    heading(title);
    for (const item of items) paragraph(item.replace(/^[-•]\s+/, ''), check);
  }

  // Keep the order and subheadings that Feline sets in “Tips voor volgende keer”.
  for (const part of document.tipsBody.replace(/\r/g, '').split(/\n\s*\n|\n(?=- )/)) {
    const tip = part.trim();
    if (!tip) continue;
    if (/^Kerst 2027 [–-] /.test(tip) && !tip.includes('\n')) {
      const title = tip.replace(/^Kerst 2027 [–-] /, '');
      heading(title.charAt(0).toUpperCase() + title.slice(1));
    } else {
      paragraph(tip.replace(/^- /, ''), !/^(Op 24 december 2026 |Voorbeeld |Nog nodig =)/.test(tip));
    }
  }
  section('Verbeterpunten', notes?.improve?.split('\n') ?? [], true);
  section('Voor de volgende kerst', notes?.next?.split('\n') ?? [], true);
  section('Nog uitzoeken', report?.openItems ?? [], true);
  section('Bijzonderheden', [notes?.exceptions ?? '']);
  section('Dit werkte goed', [notes?.good ?? '']);
  if (report) {
    section(report.period, [
      report.status,
      ...report.metrics.map(m => `${m.label} · ${m.value}${m.note ? ' (' + m.note + ')' : ''}`),
      ...report.conclusions,
    ]);
  }
  section('Evaluatienotities', document.body.split(/\n\s*\n/));

  return {
    subject: 'Checklist Kerst 2027 · Eerst de koelruimte voor Lent regelen',
    html: `<html lang="nl"><body style="font:16px/1.5 Arial,sans-serif;color:#222">
      <div style="max-width:640px;margin:auto;padding:16px">
        <img src="https://app.strik-patisserie.nl/strik-logo.png" alt="Strik Patisserie" width="72">
        <h1 style="font-size:26px;margin:12px 0">Checklist Kerst 2027</h1>
        <p>Hi Feline,</p>
        <p>Het is oktober! Tijd om de afspraken voor de kerstdrukte vast te leggen.
        Begin met Lent, zodat de bakkerij dit jaar eerder kan leveren.</p>
        ${blocks.join('')}
        ${shortened ? '<p>De evaluatie is te lang voor één mail. Je vindt de overige punten in de app.</p>' : ''}
        <p><a style="color:#222;font-weight:bold" href="${evaluationUrl}">Bekijk de volledige evaluatie en de cijfers per winkel</a></p>
      </div></body></html>`,
  };
}

export async function sendChristmasChecklist(now = new Date()) {
  const { date, hour } = amsterdamCalendar(now);
  // One edition only. Later slots are retries using the same persisted delivery ID.
  if (date < '2027-10-01' || date > '2027-10-03' || hour !== 9) return 'skipped';
  return deliverSnapshot('feestdagen:kerstchecklist:2027:feline', recipient, 'CUSTOMER_REMINDER', prepareChristmasChecklist);
}
