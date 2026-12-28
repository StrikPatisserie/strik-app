import type { Round } from './business/rounds';
import type { LogisticsOrders } from './business/bon';
import type { ShopSchedule } from './business/shopSchedule';
import { localDate, pickupDateLabel, pickupDates, type Product, type StoreState } from './model';
import { COLUMNS, crateRowLabel, crateOverview, stockLabel, totalCrates, type CrateRow } from './crateOverview';

export function eveningPickupDate(now: Date) {
  const day = localDate(now);
  // Use the same pickup calendar as checkout. Amsterdam is UTC+1 in December.
  if (!day.startsWith('2026-12-') || now < new Date(day + 'T21:00:00+01:00')) return null;
  const tomorrow = localDate(new Date(now.getTime() + 86400000));
  return pickupDates(2026).includes(tomorrow) ? tomorrow : null;
}

function scheduleHtml(schedule: ShopSchedule, escape: (text: string) => string) {
  const cell = 'padding:6px 3px;border-bottom:1px solid #c3d3bc';
  return `<h3 style="margin:22px 0 4px">Winkelritten per aankomsttijd</h3>
    <p style="font-size:14px;margin:0 0 8px">Verdeling van de winkeltotalen hierboven, in stuks.</p>
    <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;table-layout:fixed;font:14px Arial,sans-serif">
      <thead><tr><th width="34%" align="left">Winkel</th>${COLUMNS.map(p=>`<th width="22%">${p.title}</th>`).join('')}</tr></thead>
      <tbody>${schedule.runs.map(run=>`
        <tr><th align="left" colspan="4" style="padding:8px 4px;background-color:#c3d3bc;font-size:16px">${run.arrival} in de winkel · afhalen vanaf ${run.start}</th></tr>
        ${run.rows.map(row=>`<tr><th align="left" scope="row" style="${cell}">${escape(row.name)}</th>${COLUMNS.map(p=>
          `<td align="center" style="${cell}">${row.amounts[p.id] || '–'}</td>`).join('')}</tr>`).join('')}
        <tr><th align="left" style="${cell}">Totaal ${run.arrival}</th>${COLUMNS.map(p=>
          `<td align="center" style="${cell}"><strong>${run.total[p.id] || '–'}</strong></td>`).join('')}</tr>`).join('')}
      </tbody>
    </table>`;
}

export function eveningMail(states: StoreState[], products: Product[], date: string, capturedAt: Date, rounds: Round[] = [], test = false, logistics?: LogisticsOrders, schedule?: ShopSchedule) {
  const { rows, total } = crateOverview(states, products, date, rounds, logistics?.bonOrders);
  const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const dateLabel = pickupDateLabel(date);
  const clock = new Intl.DateTimeFormat('nl-NL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' }).format(capturedAt);
  const small = 'font-size:13px;font-weight:400;color:#514a45';
  const crateBox = (label: string, compact = false) =>
    `<strong style="display:inline-block;box-sizing:border-box;max-width:100%;margin-top:4px;padding:4px 6px;background-color:#000000;color:#ffffff;font-size:${compact ? 14 : 17}px;line-height:1.2;text-align:center;-webkit-print-color-adjust:exact;print-color-adjust:exact">${label}</strong>`;
  const render = (row: CrateRow) => {
    const cell = row === total
      ? 'vertical-align:top;padding:10px 2px;border-top:2px solid #342e29;background-color:#ececec;-webkit-print-color-adjust:exact;print-color-adjust:exact'
      : 'vertical-align:top;padding:10px 2px 6px;border-top:1px solid #c3d3bc';
    const counts = COLUMNS.map(({ id }) =>
      `<td align="center" style="${cell}"><strong style="font-size:16px">${row.amounts[id]}</strong><br>${crateBox(crateRowLabel(row,id) ?? '–')}</td>`
    ).join('');
    const reserved = row.reserved;
    const split = reserved ? `<tr><td style="${small};padding-bottom:8px">Waarvan klantbesteld</td>${COLUMNS.map(({ id }) =>
      `<td align="center" style="${small};padding-bottom:8px">${reserved[id]} st.</td>`).join('')}</tr>` : '';
    const stock = row.stock;
    const loose = stock ? `<tr><td style="${small};padding-bottom:8px">Losse verkoop</td>${COLUMNS.map(({ id }) =>
      `<td align="center" style="${small};padding-bottom:8px">${stockLabel(stock[id])}</td>`).join('')}</tr>` : '';
    const supplies = row.extras.length ? `<tr><td colspan="4" bgcolor="#000000" style="padding:10px 12px;background-color:#000000;color:#ffffff;font-size:16px;line-height:1.45;font-weight:bold;-webkit-print-color-adjust:exact;print-color-adjust:exact">
      <span style="white-space:nowrap"><span aria-hidden="true" style="display:inline-block;width:20px;line-height:20px;text-align:center;border-radius:50%;background-color:#ffffff;color:#000000;font-weight:bold">!</span> OOK MEEGEVEN</span> · ${row.extras.map(escape).join(' · ')}</td></tr>` : '';
    const dayCount = row === total ? '<br>' + crateBox(totalCrates(row),true) : '';
    const detail = row.detail ? `<br><span style="${small}">${escape(row.detail)}</span>` : '';
    return `<tr><th scope="row" align="left" style="${cell};overflow-wrap:anywhere${row === total ? ';padding-left:8px' : ''}">${escape(row.name)}${dayCount}${detail}</th>${counts}</tr>${split}${loose}${supplies}`;
  };
  return {
    subject: (test ? '[TEST] ' : '') + 'Oliebollen klaarzetten per winkel · ' + dateLabel,
    html: `<html lang="nl"><body style="font:16px/1.4 Arial,sans-serif;color:#302b27"><div style="max-width:680px">
      ${test ? '<p><strong>TEST · Voorlopige aantallen. Gebruik voor het inpakken de definitieve avondmail.</strong></p>' : ''}
      <h2 style="margin:0 0 12px;font-size:23px">Oliebollen voor ${dateLabel}</h2>
      <p>Hoi allemaal,</p>
      ${logistics?.checks.map(message => '<p><strong>Controleer · ' + escape(message) + '</strong></p>').join('') ?? ''}
      <p><strong>Print beide pdf’s enkelzijdig.</strong> Bewaar de krattenlijst als totaaloverzicht.${schedule?.runs.length ? ' Op de laatste pagina staan de winkelritten per aankomsttijd.' : ''} Leg bij de kratten van elke winkel of zakelijke klant het eigen verdeelvel.</p>
      <p>In totaal gaan er <strong>${total.amounts.rozijnen} oliebollen met rozijnen, ${total.amounts.naturel} zonder rozijnen en ${total.amounts.appelbeignet} appelbeignets</strong> mee.</p>
      <table cellpadding="0" cellspacing="0" width="100%" style="border-collapse:collapse;table-layout:fixed;font-family:Arial,sans-serif">
        <thead><tr><th width="34%" align="left">Bestemming</th>${COLUMNS.map(p => `<th width="22%" align="center" style="font-size:15px;padding:8px 0">${p.title}</th>`).join('')}</tr></thead>
        <tbody>${rows.map(render).join('')}${render(total)}</tbody>
      </table>
      <p style="${small}">Per krat passen er 60 oliebollen of 90 appelbeignets.</p>
      ${schedule?.runs.length ? scheduleHtml(schedule,escape) : ''}
      <p style="${small}">Stand van ${pickupDateLabel(localDate(capturedAt))} om ${clock} uur</p>
    </div></body></html>`,
  };
}
