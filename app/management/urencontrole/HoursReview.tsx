"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { StrikPageHeader, StrikShell, strikIcons } from "../../StrikUI";
import { buildHoursReview, effectiveRules, validateConfig } from "./reviewRules";
import { DEFAULT_REVIEW_VIEW, focusFlags, missingReviewEmployee, selectReviewRows, visibleReviewDepartment, type ReviewSort, type ReviewView } from "./reviewPresentation";
import { reviewAccessSummary } from "./reviewAccess";
import { createHoursReviewDemo } from "./demo";
import CorrectionEditor from "./CorrectionEditor";
import ReviewCheck from "./ReviewCheck";
import { acknowledgementForRow, canAcknowledgeRow, type ReviewAcknowledgement } from "./reviewAcknowledgements";
import {correctionAuditForShift,correctionChangeText,type CorrectionAuditOverview} from "./correctionAudit";
import { formatMinutes, formatStamp, formatTime, localDate, reviewPeriodBounds, reviewPeriodLabel } from "./reviewTime";
import { DEFAULT_REVIEW_CONFIG, FLAG_LABELS, TIME_ZONE, type DayStatus, type FlagType, type ReviewConfig, type ReviewDataset, type ReviewRow, type ReviewShift, type ReviewThresholds } from "./reviewTypes";
import styles from "./hoursReview.module.css";

const STATUS_LABELS: Record<ReviewRow["status"], string> = {
  te_beoordelen: "Ter beoordeling", uitzondering: "Verklaarde uitzondering · beoordelen", geen_melding: "Geen melding · niet beoordeeld", niet_werk: "Verlof / andere activiteit", nog_gepland: "Nog gepland · niet beoordeeld",
};
const THRESHOLDS: { key: keyof Omit<ReviewThresholds, "breakEnabled">; label: string; suffix: string }[] = [
  { key: "fullDayMinutes", label: "Pauzecontrole bij geplande duur strikt boven", suffix: "minuten, vóór pauze" },
  { key: "minimumBreakMinutes", label: "Minimale geregistreerde pauze", suffix: "minuten" },
  { key: "deviationMinutes", label: "Vroege / late tijden signaleren vanaf", suffix: "minuten verschil" },
  { key: "shortMinutes", label: "Korte dienst: korter dan", suffix: "minuten" },
  { key: "longMinutes", label: "Lange dienst: langer dan", suffix: "minuten" },
  { key: "matchingMinutes", label: "Mogelijke roosterkoppeling binnen", suffix: "minuten van geplande start" },
  { key: "netToleranceMinutes", label: "Verschil tussen Tamigo-netto en tijd minus pauze", suffix: "minuten tolerantie" },
];
function pauseText(minutes: number | null) { return minutes === null ? "Pauze onbekend" : `${Number(minutes.toFixed(2))} min pauze`; }
function originalTime(value: ReviewShift["start"]) { return value.iso ? formatTime(value.iso) : value.raw || "Ontbreekt"; }
function SourceTimes({ shift }: { shift: ReviewShift | null }) {
  if (!shift) return <span className={styles.muted}>Geen registratie</span>;
  const nextDay = shift.start.ms !== null && shift.end.ms !== null && localDate(shift.start.ms) !== localDate(shift.end.ms);
  return <><strong title={`${formatStamp(shift.start.iso)} — ${formatStamp(shift.end.iso)}`}>{originalTime(shift.start)} – {originalTime(shift.end)}{nextDay ? " (+1 dag)" : ""}</strong><span>{pauseText(shift.breakMinutes)}{shift.breakCode ? ` · code ${shift.breakCode}` : ""}</span></>;
}
function RulesEditor({ config, departments, onChange }: { config: ReviewConfig; departments: ReviewDataset["departments"]; onChange: (config: ReviewConfig) => void }) {
  const [target, setTarget] = useState("");
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const values = effectiveRules(config, target || null);
  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const changes = Object.fromEntries(THRESHOLDS.map(field => [field.key, Number(form.get(field.key))]));
    const next = { ...changes, breakEnabled: form.get("breakEnabled") === "on" } as ReviewThresholds;
    try {
      onChange(validateConfig(target ? { ...config, departmentOverrides: { ...config.departmentOverrides, [target]: next } } : { ...config, ...next }));
      setError(""); setRevision(revision + 1);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Controleer de drempels."); }
  }
  return <details className={styles.utility}>
    <summary>Regels & drempels</summary>
    <p className={styles.muted}>Pauze: gepland strikt meer dan {formatMinutes(config.fullDayMinutes)} · minimum {config.minimumBreakMinutes} min</p>
    <div className={styles.rulesIntro}>
      <p>Vóór de geplande start: voorstel op de geplande start. Later begonnen: omhoog naar het volgende kwartier. Eindtijd: omlaag naar het vorige kwartier. Exacte kwartieren blijven gelijk. Zonder betrouwbare planning blijft de start behouden.</p>
      <p>De pauzecontrole gebruikt de geplande duur vóór pauzeaftrek. Precies {formatMinutes(values.fullDayMinutes)} valt niet onder de regel. Een expliciete verklaring dat geen pauze is genomen krijgt geen automatische aftrek. Een kortere geregistreerde pauze wordt alleen gemarkeerd.</p>
    </div>
    <label className={styles.settingTarget}>Instellingen voor<select value={target} onChange={event => { setTarget(event.target.value); setError(""); }}><option value="">Alle afdelingen · standaard</option>{departments.map(department => <option key={department.id} value={department.id}>{department.name}{config.departmentOverrides[department.id] ? " · eigen drempels" : ""}</option>)}</select></label>
    <form key={`${target}:${revision}`} onSubmit={apply}>
      <div className={styles.settingsGrid}>{THRESHOLDS.map(field => <label key={field.key}>{field.label}<input name={field.key} type="number" min="0" max={field.key === "longMinutes" ? "2880" : "1440"} step="1" required defaultValue={values[field.key]} /><span>{field.suffix}</span></label>)}</div>
      <label className={styles.check}><input name="breakEnabled" type="checkbox" defaultChecked={values.breakEnabled} />Pauzecontrole toepassen · basis: geplande duur vóór pauze</label>
      <div className={styles.actions}><button type="submit">Drempels toepassen op dit overzicht</button>{target && config.departmentOverrides[target] ? <button type="button" onClick={() => { const remaining = { ...config.departmentOverrides }; delete remaining[target]; onChange({ ...config, departmentOverrides: remaining }); setRevision(revision + 1); }}>Standaard voor deze afdeling herstellen</button> : null}</div>
      <p className={styles.muted}>Instellingen gelden voor deze controlesessie. Elk voorstel bevat de gebruikte regels; er wordt nog geen gedeeld beleid of goedkeuring opgeslagen.</p>
      {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    </form>
  </details>;
}
function SourceDetails({ row, demo }: { row: ReviewRow; demo: boolean }) {
  const [dayStatus, setDayStatus] = useState<DayStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const source = row.actual || row.planned!;
  async function loadDay() {
    setLoading(true);
    try {
      if (demo) { setDayStatus({ state: "unknown", message: "Voorbeeldweergave: er wordt geen Tamigo-verzoek uitgevoerd.", employeeApprovalIsNotManagerApproval: true }); return; }
      const response = await fetch(`/api/tamigo-hours-review?mode=day-status&department=${encodeURIComponent(source.departmentId || "")}&date=${encodeURIComponent(source.date)}`, { cache: "no-store" });
      if (!response.ok) throw new Error("Dagstatus niet beschikbaar. Controleer toegang en verbinding.");
      setDayStatus(await response.json());
    } catch { setDayStatus({ state: "unknown", message: "Dagstatus kon niet worden gelezen; niet als open of goedgekeurd aangenomen.", employeeApprovalIsNotManagerApproval: true }); }
    finally { setLoading(false); }
  }
  return <details className={styles.sourceDetails}>
    <summary>Brongegevens & uitleg van het voorstel</summary>
    <div className={styles.sourceGrid}>
      <div><h4>Ongewijzigde bronregistratie</h4><dl>
        <dt>Medewerker-ID</dt><dd>{source.employeeId || "Ontbreekt"}</dd>
        <dt>Dienst-ID werkelijk</dt><dd>{row.actual?.id || "Ontbreekt"}</dd>
        <dt>Dienst-ID planning</dt><dd>{row.planned?.id || "Niet gekoppeld"}</dd>
        <dt>Start uit bron</dt><dd>{source.start.raw || "Ontbreekt"}</dd>
        <dt>Einde uit bron</dt><dd>{source.end.raw || "Ontbreekt"}</dd>
        <dt>Werkelijke werklocatie</dt><dd>{row.actual ? `${row.actual.departmentName} · ${row.actual.departmentId || "ID ontbreekt"}` : "Geen werkelijke registratie"}</dd>
        <dt>Activiteit</dt><dd>{source.activity || (source.kind === "work" ? "Werk" : "Niet bevestigd")}</dd>
        <dt>Netto bron</dt><dd>{row.originalNetSource === "Tamigo" ? "Tamigo ShiftHours; geen extra pauze afgetrokken" : row.originalNetSource === "berekend" ? "Berekend uit oorspronkelijke tijden minus geregistreerde pauze" : "Onbekend"}</dd>
        <dt>Bronstatuscode</dt><dd>{source.planStatusCode || "Niet beschikbaar"}{source.planStatusCode === "5" ? " · gesloten dienst" : source.planStatusCode === "3" ? " · werkelijk; dagstatus niet bevestigd" : source.planStatusCode === "2" ? " · geautoriseerde planning" : source.planStatusCode === "1" ? " · conceptplanning" : ""}</dd>
        <dt>Akkoord medewerker</dt><dd>{source.employeeApproved === null ? "Niet beschikbaar" : source.employeeApproved ? "Ja; dit is geen managersgoedkeuring" : "Nee; dit zegt niets over managersgoedkeuring"}</dd>
      </dl>{source.alternatives?.length ? <><h4>Afwijkende bronversies met dezelfde dienst-ID</h4><ul>{source.alternatives.map((alternative, index) => <li key={index}>Medewerker-ID {alternative.employeeId || "onbekend"} · {alternative.departmentName} · start {alternative.start.raw || "ontbreekt"} · einde {alternative.end.raw || "ontbreekt"} · pauze {pauseText(alternative.breakMinutes)} · statuscode {alternative.planStatusCode || "onbekend"}{alternative.comments.filter(Boolean).map((comment, commentIndex) => <blockquote key={commentIndex}>{comment}</blockquote>)}</li>)}</ul></> : null}</div>
      <div><h4>Voorstel ter beoordeling</h4>{row.proposal ? <><ul>{row.proposal.reasons.map(reason => <li key={reason}>{reason}</li>)}</ul><p className={styles.muted}>Gebruikte pauzegrens: gepland &gt; {formatMinutes(row.proposal.rules.fullDayMinutes)}; minimum {row.proposal.rules.minimumBreakMinutes} minuten. Pauze wordt eenmaal van de voorgestelde bruto duur afgetrokken.</p></> : <p>Geen betrouwbaar volledig voorstel beschikbaar. Lees de meldingen en behoud de oorspronkelijke registratie.</p>}
        {row.candidates.length ? <><h4>Mogelijke koppelingen · niet automatisch gekozen</h4><ul>{row.candidates.map(candidate => <li key={candidate.id}>{candidate.departmentName} · {formatStamp(candidate.start.iso)} – {formatStamp(candidate.end.iso)} · dienst-ID {candidate.id}</li>)}</ul></> : null}
        <button type="button" disabled={loading || !source.departmentId || !source.date} onClick={loadDay}>{loading ? "Dagstatus ophalen…" : "Open/gesloten dagstatus alleen-lezen opvragen"}</button>
        {dayStatus ? <p role="status"><strong>{dayStatus.state === "closed" ? "Dag gesloten" : dayStatus.state === "open" ? "Dag open" : "Dagstatus onbekend"}.</strong> {dayStatus.message}</p> : <p className={styles.muted}>Dagstatus en managersgoedkeuring zijn nog niet bevestigd. Deze controle sluit of opent geen dagen.</p>}
      </div>
    </div>
  </details>;
}
function OverlapComparison({ pair, onClose }: { pair: [ReviewShift, ReviewShift] | null; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (pair && dialog.current && !dialog.current.open) dialog.current.showModal(); }, [pair]);
  if (!pair) return null;
  return <dialog ref={dialog} className={styles.correctionDialog} onClose={onClose} aria-labelledby="overlap-title">
    <div className={styles.dialogHeading}><div><h2 id="overlap-title">Overlappende diensten vergelijken</h2><p>{pair[0].employeeName} · oorspronkelijke registraties</p></div><button type="button" aria-label="Vergelijking sluiten" onClick={() => dialog.current?.close()}>×</button></div>
    <div className={styles.overlapComparison}>{pair.map((shift, index) => <section key={shift.id}>
      <h3>{index ? "Andere dienst" : "Deze dienst"}</h3><strong>{shift.departmentName}</strong>
      <p>{formatStamp(shift.start.iso)} – {formatStamp(shift.end.iso)}</p>
      <p>{pauseText(shift.breakMinutes)} · {formatMinutes(shift.reportedNetMinutes)} netto uit Tamigo</p>
      {shift.comments.filter(comment => comment?.trim()).map((comment, commentIndex) => <blockquote className={styles.originalComment} key={commentIndex}>{comment}</blockquote>)}
      <p className={styles.muted}>Dienst-ID {shift.id}</p>
    </section>)}</div>
    <p className={styles.muted}>Twee afzonderlijke werkelijke registraties. Controleer in Tamigo of beide horen te bestaan; deze vergelijking wijzigt geen dienst.</p>
  </dialog>;
}
function CompactShiftRange({shift}:{shift:ReviewShift|null}){
 if(!shift)return <>—</>;
 const nextDay=shift.start.ms!==null&&shift.end.ms!==null&&localDate(shift.start.ms)!==localDate(shift.end.ms);
 return <span title={`${formatStamp(shift.start.iso)} — ${formatStamp(shift.end.iso)}`}>{originalTime(shift.start)} – {originalTime(shift.end)}{nextDay?" (+1 dag)":""}</span>;
}
function ReviewCard({ row, demo, expanded, onToggle, config, reviewMonth, onChanged, onCompare, correctionAudit, acknowledgement, dataset, onReviewed }: { acknowledgement: ReviewAcknowledgement | null; dataset: ReviewDataset; onReviewed: (record: ReviewAcknowledgement | null) => void; correctionAudit?:CorrectionAuditOverview; row: ReviewRow; demo: boolean; expanded: boolean; onToggle: () => void; config: ReviewConfig; reviewMonth: string; onChanged: () => void; onCompare: (current: ReviewShift, other: ReviewShift) => void }) {
  const source = row.actual || row.planned!;
  const unassigned = missingReviewEmployee(source);
  const employeeLabel = unassigned ? (!source.employeeId || source.employeeId === "00000000-0000-0000-0000-000000000000" ? "Open dienst · niet ingevuld" : "Naam medewerker onbekend") : source.employeeName;
  const audit=correctionAuditForShift(row.actual,correctionAudit);
  const flags = focusFlags(row);
  const commentCount = row.actual?.comments.filter(comment => comment?.trim()).length || 0;
  const detailId = `review-detail-${row.id}`;
  const proposalTimes = row.proposal ? <strong title={`${formatStamp(row.proposal.start)} — ${formatStamp(row.proposal.end)}`}>{formatTime(row.proposal.start)} – {formatTime(row.proposal.end)}{localDate(Date.parse(row.proposal.start)) !== localDate(Date.parse(row.proposal.end)) ? " (+1 dag)" : ""}</strong> : <strong>Te beoordelen</strong>;
  return <article className={`${styles.reviewRow} ${unassigned ? styles.unassignedRow : row.flags.length ? styles.hasFlags : ""}`} data-review-row={row.id}>
    <button type="button" className={`${styles.rowSummary} ${styles.rowGrid}`} aria-expanded={expanded} aria-controls={detailId} aria-label={`${expanded ? "Sluit" : "Bekijk"} dienst ${employeeLabel}, ${row.date || "datum onbekend"}`} onClick={onToggle}>
      <span className={styles.identity}><strong>{employeeLabel}{acknowledgement ? <span className={styles.auditBadge}>✓ Klopt</span> : null}{audit?<span className={`${styles.auditBadge} ${audit.status!=="corrected"?styles.auditNeedsReview:""}`} title={audit.status==="corrected"?"Via Strik gecorrigeerd; de actuele registratie komt overeen":audit.status==="uncertain"?"Er is een correctie waarvan de uitkomst nog gecontroleerd moet worden":"Er is eerder gecorrigeerd, maar de actuele registratie wijkt daarvan af"}>{audit.status==="corrected"?"✓ Gecorrigeerd":audit.status==="uncertain"?"Correctie controleren":"Eerder gecorrigeerd"}</span>:null}</strong><span>{row.date ? new Intl.DateTimeFormat("nl-NL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(`${row.date}T12:00:00Z`)) : "Datum onbekend"} · {source.departmentName}</span></span>
      <span className={`${styles.timeCell} ${styles.planSummary}`}><small className={styles.mobileLabel}>Gepland</small><SourceTimes shift={row.planned} /></span>
      <span className={styles.timeCell}><small className={styles.mobileLabel}>Geregistreerd</small>{row.actual ? <><strong title={`${formatStamp(row.actual.start.iso)} — ${formatStamp(row.actual.end.iso)}`}>{originalTime(row.actual.start)} – {originalTime(row.actual.end)}{row.actual.start.ms !== null && row.actual.end.ms !== null && localDate(row.actual.start.ms) !== localDate(row.actual.end.ms) ? " (+1 dag)" : ""}</strong><span>{formatMinutes(row.originalNetMinutes)} netto · {pauseText(row.actual.breakMinutes)}</span></> : <strong>Ontbreekt</strong>}</span>
      <span className={`${styles.timeCell} ${styles.proposed}`}><small className={styles.mobileLabel}>Voorstel</small>{proposalTimes}{row.proposal ? <><span>{formatMinutes(row.proposal.netMinutes)} netto · {pauseText(row.proposal.breakMinutes)}</span>{row.proposal.basis === "planning" ? <span>Volgens planning</span> : null}</> : <span>Geen volledig voorstel</span>}</span>
      <span className={styles.difference}><small className={styles.mobileLabel}>Verschil</small><strong className={row.deltaMinutes ? styles.changed : ""}>{row.deltaMinutes === null ? "—" : formatMinutes(row.deltaMinutes, true)}</strong></span>
      <span className={styles.focus}><strong>{unassigned ? "Zonder medewerker" : flags[0] ? FLAG_LABELS[flags[0].type] : row.status === "nog_gepland" ? "Nog gepland" : row.status === "niet_werk" ? "Verlof / andere activiteit" : "Geen melding"}{!unassigned && flags.length > 1 ? <span className={styles.moreFlags}>+{flags.length - 1}</span> : null}</strong><span>{unassigned ? "Apart van de urencontrole" : flags[0]?.type === "overlap" ? "Open voor de andere dienst en overlappende tijden" : row.status === "uitzondering" ? "Verklaring aanwezig · beoordelen" : row.flags.length ? "Ter beoordeling" : "Niet beoordeeld"}{commentCount ? " · opmerking" : ""}</span></span>
      <span className={`${styles.chevron} ${expanded ? styles.chevronOpen : ""}`} aria-hidden="true">⌄</span>
    </button>
    <div id={detailId} className={styles.rowDetail} hidden={!expanded}>
    {row.actual && row.overlaps?.length ? <div className={styles.overlapLinks}>{row.overlaps.map(overlap => <div key={overlap.shift.id}>
      <span><strong>{overlap.duplicate ? "Mogelijk dubbel" : "Tegelijk geregistreerd"}:</strong> {overlap.shift.departmentName} · {formatStamp(overlap.shift.start.iso)} – {formatStamp(overlap.shift.end.iso)} · {formatMinutes(overlap.minutes)} overlap</span>
      <button type="button" onClick={() => onCompare(row.actual!, overlap.shift)} aria-label={`Vergelijk met dienst bij ${overlap.shift.departmentName} vanaf ${formatStamp(overlap.shift.start.iso)}`}>Vergelijk dienst</button>
    </div>)}</div> : null}
    {audit?<section className={styles.auditPanel} aria-label="Wijzigingen aan deze dienst"><h3>Wijzigingen</h3><ul>{audit.records.map(item=><li key={item.id}><strong>{item.actorName||"Onbekende beheerder"}</strong><time dateTime={item.finishedAt||item.createdAt}>{new Intl.DateTimeFormat("nl-NL",{timeZone:TIME_ZONE,day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}).format(new Date(item.finishedAt||item.createdAt))}</time><span>{correctionChangeText(item)}</span>{item.state!=="applied"?<em>Nog niet bevestigd</em>:null}</li>)}</ul>{audit.status==="changed"?<small>Actuele registratie wijkt af van de laatste correctie.</small>:null}</section>:null}
    <ReviewCheck row={row} record={acknowledgement} dataset={dataset} config={config} demo={demo} onSaved={onReviewed} />
    <div className={styles.detailHeading}><strong>{acknowledgement ? "Gecontroleerd · klopt" : STATUS_LABELS[row.status]}</strong></div>
    <div className={styles.detailComparison}><table><caption className="sr-only">Planning, registratie en voorstel vergelijken</caption><thead><tr><th scope="col">Dienst</th><th scope="col">Tijden</th><th scope="col">Pauze</th><th scope="col">Netto</th></tr></thead><tbody>
      <tr><th scope="row">Gepland</th><td><CompactShiftRange shift={row.planned}/></td><td>{row.planned?formatMinutes(row.planned.breakMinutes):"—"}</td><td>{row.planned?formatMinutes(row.planned.reportedNetMinutes):"—"}</td></tr>
      <tr><th scope="row">Tamigo</th><td><CompactShiftRange shift={row.actual}/></td><td>{row.actual?formatMinutes(row.actual.breakMinutes):"—"}</td><td>{formatMinutes(row.originalNetMinutes)}</td></tr>
      <tr className={styles.proposalDetail}><th scope="row">Voorstel{row.proposal?.basis==="planning"?<small>volgens planning</small>:null}</th><td>{proposalTimes}</td><td>{row.proposal?formatMinutes(row.proposal.breakMinutes):"—"}</td><td>{row.proposal?formatMinutes(row.proposal.netMinutes):"—"}</td></tr>
    </tbody></table></div>
    <CorrectionEditor row={row} config={config} reviewMonth={reviewMonth} demo={demo} onChanged={onChanged} />
    {row.actual?.comments.some(comment => comment?.trim()) ? <div className={styles.comments}>{row.actual.comments.map((comment, index) => comment?.trim() ? <blockquote key={index}><strong>Oorspronkelijke {index ? "extra opmerking" : "opmerking"}</strong>{comment}</blockquote> : null)}</div> : null}
    {flags.length ? <details className={styles.explanation}><summary>Waarom dit voorstel? <span>{flags.length}</span></summary><ul className={styles.flags}>{flags.map((flag,index)=><li key={`${flag.type}:${index}`}><strong>{FLAG_LABELS[flag.type]}:</strong> {flag.message}</li>)}</ul></details> : <p className={styles.noFlags}>{row.status==="nog_gepland"?"Nog gepland":"Geen controlepunten"}</p>}
    <SourceDetails row={row} demo={demo} />
    </div>
  </article>;
}
export default function HoursReview({ demo = false }: { demo?: boolean }) {
  const [month, setMonth] = useState(() => localDate(Date.now()).slice(0, 7));
  const [dataset, setDataset] = useState<ReviewDataset | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [config, setConfig] = useState<ReviewConfig>(DEFAULT_REVIEW_CONFIG);
  const [period, setPeriod] = useState<"calendar" | "payroll">("payroll");
  const [comparison, setComparison] = useState<[ReviewShift, ReviewShift] | null>(null);
  const [department, setDepartment] = useState("");
  const [employee, setEmployee] = useState("");
  const [flagType, setFlagType] = useState("");
  const [view, setView] = useState<ReviewView>(DEFAULT_REVIEW_VIEW);
  const [sort, setSort] = useState<ReviewSort>("priority");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showNonWork, setShowNonWork] = useState(false);
  const [page, setPage] = useState(1);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      setLoading(true); setError(""); setDataset(null);
      try {
        if (demo) { setDataset({ ...createHoursReviewDemo(month), period }); return; }
        const response = await fetch(`/api/tamigo-hours-review?month=${encodeURIComponent(month)}&period=${period}`, { cache: "no-store", signal: controller.signal });
        const data = await response.json();
        if (!response.ok || !Array.isArray(data.actual) || !Array.isArray(data.planned)) throw new Error(data.message || "Onbekend antwoord voor de urencontrole.");
        if (!controller.signal.aborted) setDataset(data);
      } catch (failure) { if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Urencontrole kon niet worden geladen."); }
      finally { if (!controller.signal.aborted) setLoading(false); }
    }
    if (/^\d{4}-\d{2}$/.test(month)) void load();
    return () => controller.abort();
  }, [month, period, refresh, demo]);
  const rows = useMemo(() => dataset ? buildHoursReview(dataset, config).filter(row => visibleReviewDepartment((row.actual || row.planned!).departmentName)) : [], [dataset, config]);
  const departments = useMemo(() => {
    const values = new Map((dataset?.departments || []).map(item => [item.id, item]));
    for (const row of rows) for (const shift of [row.actual, row.planned]) if (shift?.departmentId) values.set(shift.departmentId, { id: shift.departmentId, name: shift.departmentName });
    return [...values.values()].filter(item => visibleReviewDepartment(item.name)).sort((a, b) => a.name.localeCompare(b.name, "nl"));
  }, [dataset, rows]);
  const employees = useMemo(() => {
    const people = new Map<string, string>();
    for (const row of rows) {
      const source = row.actual || row.planned!;
      if (department && source.departmentId !== department) continue;
      if (source.employeeId && !missingReviewEmployee(source)) people.set(source.employeeId, source.employeeName);
    }
    return [...people.entries()].sort((a, b) => a[1].localeCompare(b[1], "nl"));
  }, [rows, department]);
  const acknowledged = useMemo(() => new Map(rows.flatMap(row => {
    const record = dataset && canAcknowledgeRow(row, dataset) ? acknowledgementForRow(row, dataset.acknowledgements) : null;
    return record ? [[row.id, record] as const] : [];
  })), [rows, dataset]);
  const { rows: filtered, counts } = selectReviewRows(rows, { department, employee, flagType, showNonWork, view, sort, reviewedIds: new Set(acknowledged.keys()) });
  function reviewed(rowId: string, record: ReviewAcknowledgement | null) {
    setDataset(current => current ? { ...current, acknowledgements: { available: true, records: [
      ...(current.acknowledgements?.records || []).filter(item => item.rowId !== rowId), ...(record ? [record] : []),
    ] } } : current);
    setExpandedId(null);
  }
  const pages = Math.max(1, Math.ceil(filtered.length / 25)), currentPage = Math.min(page, pages);
  const shown = filtered.slice((currentPage - 1) * 25, currentPage * 25);
  const { incompleteSources, dayBlocked, notice } = reviewAccessSummary(dataset?.checks || []);
  const bounds = /^\d{4}-(0[1-9]|1[0-2])$/.test(month) && +month.slice(0, 4) >= 2000 && +month.slice(0, 4) <= 2100 ? reviewPeriodBounds(month, period) : null;
  return <StrikShell extraWide backHref="/management"><div className={styles.root}>
    <StrikPageHeader title="Urencontrole" icon={strikIcons.managementSchedule} />
    {demo ? <p className={styles.demo}>Preview met fictieve diensten · geen Tamigo-verzoeken</p> : null}
    <section className={styles.panel}>
      <div className={styles.heading}><p><strong>{sort === "employee" ? "Medewerkers op alfabet." : sort === "date" ? "Diensten op datum en begintijd." : "Meldingen eerst."}</strong> Open een dienst voor de details.</p><button type="button" disabled={loading} onClick={() => { setRefresh(refresh + 1); setExpandedId(null); }}>Vernieuwen</button></div>
      <div className={styles.filters}>
        <label>Periode<select value={period} onChange={event => { setPeriod(event.target.value as "calendar" | "payroll"); setPage(1); setExpandedId(null); }}><option value="payroll">{bounds ? reviewPeriodLabel(month, "payroll") : "Loonperiode"}</option><option value="calendar">{bounds ? reviewPeriodLabel(month, "calendar") : "Kalendermaand"}</option></select></label>
        <label>{period === "payroll" ? `Loonperiode${bounds ? ` ${Number(month.slice(5))}` : ""}` : "Maand"}<input type="month" min="2000-01" max="2100-12" value={month} onChange={event => { setMonth(event.target.value); setPage(1); setExpandedId(null); if (!event.target.value) setDataset(null); }} /></label>
        <label>Afdeling / winkel<select value={department} onChange={event => { setDepartment(event.target.value); setEmployee(""); setPage(1); }}><option value="">Alle afdelingen</option>{departments.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Medewerker<select value={employee} onChange={event => { setEmployee(event.target.value); setPage(1); }}><option value="">Alle medewerkers</option>{employees.map(([id, name]) => <option key={id} value={id}>{name} · {id.slice(-6)}</option>)}</select></label>
        <label>Meldingstype<select value={flagType} onChange={event => { setFlagType(event.target.value); if (event.target.value && view !== "unassigned") setView("attention"); setPage(1); setExpandedId(null); }}><option value="">Alle meldingen</option>{Object.entries(FLAG_LABELS).map(([id, label]) => <option key={id} value={id as FlagType}>{label}</option>)}</select></label>
      </div>
      {dataset?.correctionAudit?.available===false?<p className={styles.warning}>De correctiehistorie kon niet volledig worden geladen. Ontbrekende correctiemarkeringen betekenen niet dat een dienst nooit is aangepast.</p>:null}
      {dataset?.acknowledgements?.available === false ? <p className={styles.warning}>Opgeslagen controles zijn niet beschikbaar. Alle meldingen blijven zichtbaar; probeer Vernieuwen.</p> : null}
      <div className={styles.tools}>
      <label className={styles.check}><input type="checkbox" checked={showNonWork} onChange={event => { setShowNonWork(event.target.checked); setPage(1); }} />Verlof / andere activiteiten ({rows.filter(row => row.status === "niet_werk").length})</label>
    <RulesEditor config={config} departments={departments} onChange={next => { setConfig(next); setPage(1); }} />
    {dataset ? <details className={styles.utility}>
      <summary>Tamigo-koppeling{incompleteSources.length ? ` · ${incompleteSources.length} bronnen onvolledig` : dayBlocked ? " · correcties geblokkeerd" : ""}</summary>
      <p className={styles.muted}>Opgehaald {formatStamp(dataset.generatedAt)} · {TIME_ZONE} · regelversie {dataset.sourceVersion}. Lege bronwaarden blijven onbekend. Handmatige invoer en managersgoedkeuring worden niet door de API bevestigd.</p>
      <div className={styles.sourceChecks}>{dataset.checks.map(check => <div key={check.key}><strong>{check.label} · {check.state === "available" ? "beschikbaar" : check.state === "partial" ? "gedeeltelijk" : check.state === "unknown" ? "niet bevestigd" : "niet beschikbaar"}</strong><p>{check.message}</p>{check.fields?.length ? <small>Aanwezige velden: {check.fields.join(", ")}</small> : null}</div>)}</div>
    </details> : null}
      </div>
    </section>
    {notice ? <p role="note" className={styles.warning}><strong>{notice.title}:</strong> {notice.message}</p> : null}
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
    {loading ? <p role="status" className={styles.panel}>Rooster en werkelijke registraties alleen-lezen ophalen…</p> : dataset ? <>
      <div className={styles.resultHeader}>
        <div className={styles.views} role="group" aria-label="Diensten selecteren">{([["attention", "Te controleren"], ["reviewed", "Gecontroleerd"], ["no_flags", "Zonder melding"], ["all", "Alle medewerkers"], ["unassigned", "Zonder medewerker"]] as const).map(([key, label]) => <button key={key} type="button" aria-pressed={view === key} onClick={() => { setView(key); setFlagType(""); setPage(1); setExpandedId(null); }}>{label}<b>{counts[key]}</b></button>)}</div>
        <label className={styles.sortControl}>Sorteren op<select value={sort} onChange={event => { setSort(event.target.value as ReviewSort); setPage(1); setExpandedId(null); }}><option value="priority">Controlepunten eerst</option><option value="employee">Medewerker · A–Z</option><option value="date">Datum · oud naar nieuw</option></select></label>
      </div>
      {view === "unassigned" ? <p className={styles.muted}>Diensten zonder medewerker of zonder beschikbare naam staan apart. Zonder medewerker-ID gaat het waarschijnlijk om een open dienst; een ontbrekende naam alleen bewijst dat niet.</p> : null}
      {shown.length ? <div className={styles.rows}>
        <div className={`${styles.listHeader} ${styles.rowGrid}`} aria-hidden="true"><span>Medewerker / dienst</span><span>Gepland</span><span>Geregistreerd</span><span>Voorstel</span><span>Verschil</span><span>Controlepunt</span><span /></div>
        {shown.map(row => <ReviewCard key={`${dataset.generatedAt}:${row.id}`} row={row} dataset={dataset} acknowledgement={acknowledged.get(row.id) || null} onReviewed={record => reviewed(row.id, record)} correctionAudit={dataset.correctionAudit} demo={demo} expanded={expandedId === row.id} onToggle={() => setExpandedId(expandedId === row.id ? null : row.id)} config={config} reviewMonth={row.actual?.date.slice(0, 7) || month} onCompare={(current, other) => setComparison([current, other])} onChanged={() => { setExpandedId(null); setRefresh(value => value + 1); }} />)}
      </div> : <p className={styles.panel}>{incompleteSources.length ? "Geen passende registraties getoond. Er ontbreken brongegevens; dit betekent niet dat er geen diensten of afwijkingen zijn." : "Geen diensten voor deze selectie. Pas de filters aan."}</p>}
      <div className={styles.footer}><p className={styles.muted}>Geen melding is geen goedkeuring. Voorstellen vragen altijd beoordeling; een melding is geen bewijs van een fout.</p><span className={styles.muted}>{filtered.length} {filtered.length === 1 ? "dienst" : "diensten"}{flagType ? ` · ${FLAG_LABELS[flagType as FlagType]}` : ""} · {sort === "employee" ? "medewerker A–Z, daarna datum" : sort === "date" ? "datum en begintijd oplopend" : "belangrijkste controlepunten eerst"}</span></div>
      {pages > 1 ? <nav className={styles.pagination} aria-label="Pagina's van het urenoverzicht"><button type="button" disabled={currentPage <= 1} onClick={() => { setPage(currentPage - 1); setExpandedId(null); }}>Vorige</button><span>Pagina {currentPage} van {pages} · 25 diensten per pagina</span><button type="button" disabled={currentPage >= pages} onClick={() => { setPage(currentPage + 1); setExpandedId(null); }}>Volgende</button></nav> : null}
    </> : null}
    <OverlapComparison pair={comparison} onClose={() => setComparison(null)} />
  </div></StrikShell>;
}
