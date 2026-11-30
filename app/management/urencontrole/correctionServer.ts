import "server-only";
import { randomUUID } from "node:crypto";
import { getTamigoStatusCode, tamigoHoursWritesEnabled, updateTamigoActualShift, createTamigoActualShift } from "../../tamigoApi";
import { getTamigoHoursDayStatus } from "./reviewServer";
import { readCorrectionContext, type CorrectionReadReference, type CorrectionContext } from "./correctionContext";
import { importVerification, surroundingShiftsMatch, importResponseSuccess } from "./importVerification";
import { correctionDraft, correctionReference, correctionValues, CorrectionError, originalNet, sameValues, sourceWriteBlockers, updatePayload, creationSourceBlockers, createPayload } from "./correctionRules";
import { buildHoursReview, validateConfig } from "./reviewRules";
import { localDate } from "./reviewTime";
import { correctionResult, correctionStore, type CorrectionStore } from "./correctionStorage";
import type { CorrectionDraft, CorrectionPreview, CorrectionRecord, CorrectionReference, CorrectionResult, TamigoActualWrite } from "./correctionTypes";
import { DEFAULT_REVIEW_CONFIG, type DayStatus, type ReviewConfig, type ReviewShift } from "./reviewTypes";

type Dependencies = {
  read(reference: CorrectionReadReference): Promise<CorrectionContext>;
  day(department: string, date: string): Promise<DayStatus>;
  write(payload: TamigoActualWrite): Promise<unknown>;
  store: CorrectionStore; enabled(shiftId?: string): boolean; now(): number; id(): string;
};
function datesFor(start: string, end: string) {
  return [localDate(Date.parse(start)), localDate(Date.parse(end) - 1)];
}
function protectedFieldsMatch(before: ReviewShift, observed: ReviewShift) {
  return before.employeeId === observed.employeeId && before.departmentId === observed.departmentId && before.kind === observed.kind && before.activity === observed.activity && before.planStatusCode === observed.planStatusCode && before.employeeApproved===observed.employeeApproved && before.comments.every((comment, index) => (comment || "") === (observed.comments[index] || ""));
}
function verifiedResult(record: CorrectionRecord, current: CorrectionContext) {
  const creating = record.reference.operation === "create";
  if (creating && current.before.employeeApproved === true) return false;
  const expected = creating ? { ...record.before, planStatusCode: "3", employeeApproved: current.before.employeeApproved } : record.before;
  return surroundingShiftsMatch(record,current) && sameValues(current.before, record.after) && protectedFieldsMatch(expected, current.before)
    && current.raw.IsAvailable === record.payload.IsAvailable && current.raw.IsExchange === record.payload.IsExchange
    && (current.raw.ShiftActivityId ?? null) === record.payload.ShiftActivityId && !sourceWriteBlockers(current.raw, current.before).length;
}
export function createCorrectionService(deps: Dependencies) {
  async function assess(reference: CorrectionReference, draft: CorrectionDraft, config: ReviewConfig | null) {
    const context = await deps.read(reference);
    const { before } = context;
    if (before.sourceRevision !== reference.revision) throw new CorrectionError("De dienst is inmiddels gewijzigd. Haal het overzicht opnieuw op.", 409);
    const after = correctionValues(draft, before, context.options);
    const creating = reference.operation === "create";
    const row = buildHoursReview({ ...context.dataset, month: before.date.slice(0, 7), period: "calendar" }, config || DEFAULT_REVIEW_CONFIG)
      .find(item => creating ? !item.actual && item.planned?.id === before.id : item.actual?.id === before.id);
    if (creating && (!row || row.candidates.length || !row.flags.some(flag => flag.type === "uren_ontbreken")))
      throw new CorrectionError("De werkelijke uren ontbreken niet eenduidig. Er staat al een registratie of de koppeling is onduidelijk. Vernieuw het overzicht.", 409);
    if (draft.mode === "proposal") {
      const expected = row?.proposal;
      if (!expected || expected.start !== after.start || expected.end !== after.end || Math.abs(expected.breakMinutes - after.breakMinutes) > .001) throw new CorrectionError("Het voorstel past niet meer bij het actuele rooster en de regels. Haal het overzicht opnieuw op of kies Zelf aanpassen.", 409);
    }
    const blockers = creating ? creationSourceBlockers(context.raw, before) : sourceWriteBlockers(context.raw, before);
    if (after.breakMinutes === 0 && after.breakCode !== "0") blockers.push("Een dienst zonder pauze is geblokkeerd zolang de actieve Tamigo-pauzecode 0 van nul minuten niet is bevestigd. Pas deze dienst rechtstreeks in Tamigo aan.");
    if(!creating&&before.start.ms!==null&&before.end.ms!==null&&!(Date.parse(after.start)<before.end.ms&&Date.parse(after.end)>before.start.ms))blockers.push("De nieuwe tijden overlappen de oorspronkelijke dienst niet. De import zou een extra dienst kunnen maken; pas dit rechtstreeks in Tamigo aan.");
    if (!deps.enabled(creating ? undefined : before.id)) blockers.push("Terugschrijven is voor deze dienst nog niet ingeschakeld. De koppeling moet eerst worden vrijgegeven.");
    if (!context.complete) blockers.push("Niet alle afdelingen zijn volledig gelezen. Overlap kan niet betrouwbaar worden uitgesloten.");
    if (Date.parse(after.end) > deps.now()) blockers.push("Werkelijke uren in de toekomst kunnen niet worden opgeslagen.");
    if (!creating && before.start.iso === after.start && before.end.iso === after.end && (before.breakCode || "") === after.breakCode && before.breakMinutes === after.breakMinutes) blockers.push("Er is niets veranderd aan deze dienst.");
    const others = context.dataset.actual.filter(shift => (creating || shift.id !== before.id) && shift.employeeId === before.employeeId);
    if (others.some(shift => shift.start.ms === null || shift.end.ms === null || shift.issues.length || shift.alternatives?.length)) blockers.push("Een andere dienst van deze medewerker is onvolledig; controleer eerst de mogelijke overlap.");
    // An existing overlap may be the reason for this correction. The new interval
    // must overlap the selected original (above) and no other actual shift (below).
    if (others.some(shift => (creating || shift.id!==before.id)&&shift.start.ms!==null&&shift.end.ms!==null&&Date.parse(after.start)<shift.end.ms&&Date.parse(after.end)>shift.start.ms)) blockers.push("De correctie overlapt met een andere werkelijke dienst van deze medewerker.");
    const dates = new Set([...datesFor(after.start, after.end), ...(before.start.iso && before.end.iso ? datesFor(before.start.iso, before.end.iso) : [before.date])]);
    const statuses = await Promise.all([...dates].map(async date => ({ date, status: await deps.day(reference.departmentId, date) })));
    for (const { date, status } of statuses) if (status.state !== "open") blockers.push(status.state === "closed" ? `De urenstaat van ${date} is gesloten. Er worden geen dagen heropend.` : `Dagstatus ${date} niet bevestigd${status.httpStatus ? ` (HTTP ${status.httpStatus})` : ""}. ${status.message}`);
    return { context, after, blockers: [...new Set(blockers)] };
  }
  async function prepare(actorId: string, referenceInput: unknown, draftInput: unknown, configInput: unknown): Promise<CorrectionPreview> {
    const reference = correctionReference(referenceInput), draft = correctionDraft(draftInput);
    let config: ReviewConfig | null = null;
    if (draft.mode === "proposal" || reference.operation === "create") {
      try { config = validateConfig(configInput); } catch { throw new CorrectionError("De controleregels zijn ongeldig. Controleer de instellingen opnieuw."); }
    }
    let assessment: Awaited<ReturnType<typeof assess>>;
    try {
      assessment = await assess(reference, draft, config);
    } catch (error) {
      if (error instanceof CorrectionError) throw error;
      const status = getTamigoStatusCode(error);
      throw new CorrectionError(status === 401 || status === 403
        ? `Tamigo heeft de broncontrole afgewezen (HTTP ${status}). ${status === 401 ? "Controleer de sessie en aanvraagparameters." : "Controleer de bevoegdheden van de koppeling."} Er is geen correctie verstuurd; de uren zijn ongewijzigd.`
        : "De broncontrole kon niet worden voltooid. Probeer de leescontrole opnieuw. Er is geen correctie verstuurd; de uren zijn ongewijzigd.", 503);
    }
    const { context, after, blockers } = assessment;
    const ready = await deps.store.ready();
    if (!ready) blockers.push("De beveiligde correctiehistorie is nog niet beschikbaar. Er kan niets worden opgeslagen.");
    const net = reference.operation === "create" ? null : originalNet(context.before);
    const preview: CorrectionPreview = { id: null, expiresAt: null, before: context.before, after, originalNetMinutes: net, deltaMinutes: net === null ? null : after.netMinutes - net, reason: draft.reason, mode: draft.mode, operation: reference.operation, blockers, warnings: [reference.operation === "create" ? "Je bevestigt dat deze uren zijn gewerkt. Er wordt één werkelijke registratie toegevoegd; het rooster en andere diensten blijven behouden." : "Alleen deze werkelijke dienst wordt aangepast. Planning en oorspronkelijke opmerkingen blijven behouden; er worden geen dagen gesloten."] };
    if (!blockers.length) {
      const record: CorrectionRecord = { id: deps.id(), actorId, reference, before: structuredClone(context.before), after, originalNetMinutes: net, reason: draft.reason, mode: draft.mode, rules: config, verification:importVerification(context), payload: (reference.operation === "create" ? createPayload : updatePayload)(context.raw, context.before, after), state: "prepared", createdAt: new Date(deps.now()).toISOString(), expiresAt: new Date(deps.now() + 10 * 60000).toISOString(), finishedAt: null, message: "" };
      await deps.store.create(record);
      preview.id = record.id; preview.expiresAt = record.expiresAt;
    }
    return preview;
  }
  async function commit(actorId: string, id: string, confirmed: boolean): Promise<CorrectionResult> {
    if (confirmed !== true) throw new CorrectionError("Bevestig eerst de wijziging van deze dienst.");
    const existing = await deps.store.get(id);
    if (!existing || existing.actorId !== actorId) throw new CorrectionError("Deze correctie is niet van deze controlesessie.", 403);
    if (!deps.enabled(existing.reference.operation === "create" ? undefined : existing.before.id)) throw new CorrectionError("Terugschrijven is voor deze dienst niet ingeschakeld. Er is niets gewijzigd.", 503);
    if (existing.state !== "prepared") return correctionResult(existing);
    if (Date.parse(existing.expiresAt) <= deps.now()) throw new CorrectionError("De bevestiging is verlopen. Controleer de dienst opnieuw.", 409);
    const claimed = await deps.store.claim(id, actorId);
    if (!claimed.acquired) return correctionResult(claimed.record);
    const record = claimed.record;
    try {
      const draft: CorrectionDraft = { ...record.after, reason: record.reason, mode: record.mode };
      if(record.payload.PlanStatusCode!==3||record.payload.PlanStatus!=="actual"||record.payload.DepartmentId!==record.before.departmentId||record.verification?.transport!=="v2-import")throw new CorrectionError("Dit voorstel hoort bij de oude schrijfmethode. Bereid de correctie opnieuw voor.",409);
      const checked = await assess(record.reference, draft, record.rules);
      if(!surroundingShiftsMatch(record,checked.context))throw new CorrectionError("De planning of een andere dienst van deze medewerker is intussen gewijzigd. Controleer het voorstel opnieuw.",409);
      if (checked.blockers.length) throw new CorrectionError(checked.blockers.join(" "), 409);
      const payload = (record.reference.operation === "create" ? createPayload : updatePayload)(checked.context.raw, checked.context.before, checked.after);
      if (Object.keys(payload).length !== Object.keys(record.payload).length || !Object.entries(payload).every(([key, value]) => record.payload[key as keyof TamigoActualWrite] === value)) throw new CorrectionError("De dienstvelden zijn gewijzigd. Controleer het voorstel opnieuw.", 409);
    } catch (error) {
      const message = error instanceof CorrectionError ? error.message : "De bron kon niet opnieuw worden gecontroleerd. Er is niets verzonden.";
      await deps.store.finish(id, "rejected", message);
      return { id, state: "rejected", message };
    }
    let response: unknown;
    try { response = await deps.write(record.payload); }
    catch (error) {
      const status = getTamigoStatusCode(error);
      if ([401, 403].includes(status)) {
        try {
          const current = await deps.read({ ...record.reference, revision: "verify",verifyEmployeeId:record.before.employeeId || undefined,verifyAfter:record.after });
          if (current.before.sourceRevision === record.reference.revision && surroundingShiftsMatch(record,current)) {
            const message = status === 401
              ? "Tamigo heeft de correctie afgewezen (HTTP 401). De bron is ongewijzigd teruggelezen. Controleer de sessie, aanvraaginhoud en veldformaten; deze fout bewijst geen ontbrekende schrijfrechten."
              : "Tamigo geeft geen toestemming voor deze correctie (HTTP 403). De bron is ongewijzigd teruggelezen. Controleer de schrijfrechten van de koppeling.";
            await deps.store.finish(id, "rejected", message, current.before);
            return { id, state: "rejected", message };
          }
        } catch { /* retain the uncertain lock if unchanged data cannot be confirmed */ }
      }
      const message = "Tamigo heeft de ontvangst niet bevestigd. Mogelijk is de correctie wel verwerkt. Controleer Tamigo en de historie; deze dienst wordt niet opnieuw verzonden.";
      await deps.store.finish(id, "unknown", message);
      return { id, state: "unknown", message };
    }
    // Read back independently, even after HTTP 200; never report unverified success.
    try {
      const current = await deps.read({ ...record.reference, revision: "verify",verifyEmployeeId:record.before.employeeId || undefined,verifyAfter:record.after });
      if (importResponseSuccess(response) === true && verifiedResult(record, current)) {
        const message = record.reference.operation === "create" ? "Werkelijke uren toegevoegd en teruggelezen in Tamigo. Het rooster en andere diensten zijn ongewijzigd." : "Correctie opgeslagen en teruggelezen in Tamigo. De oorspronkelijke registratie is bewaard in de historie.";
        await deps.store.finish(id, "applied", message, current.before);
        return { id, state: "applied", message };
      }
      if (importResponseSuccess(response) === false && current.before.sourceRevision === record.reference.revision && surroundingShiftsMatch(record,current)) {
        const message = "Tamigo heeft deze correctie afgewezen; de bronregistratie is ongewijzigd teruggelezen. Er wordt niets opnieuw verzonden.";
        await deps.store.finish(id, "rejected", message, current.before);
        return { id, state: "rejected", message };
      }
    } catch { /* unknown until an independent check confirms the exact result */ }
    const message = "De uitkomst is nog niet bevestigd: Tamigo kwam niet exact overeen met de correctie. Controleer Tamigo en de historie. Er wordt niets opnieuw verzonden.";
    await deps.store.finish(id, "unknown", message);
    return { id, state: "unknown", message };
  }
  async function reconcile(actorId: string, id: string): Promise<CorrectionResult> {
    const record = await deps.store.get(id);
    if (!record) throw new CorrectionError("Correctie niet gevonden.", 404);
    if (!["applying", "unknown"].includes(record.state)) return correctionResult(record);
    try {
      const current = await deps.read({ ...record.reference, revision: "verify",verifyEmployeeId:record.before.employeeId || undefined,verifyAfter:record.after });
      if (verifiedResult(record, current)) {
        const message = "De correctie is alsnog exact teruggelezen in Tamigo. Er is niets opnieuw verzonden.";
        await deps.store.finish(id, "applied", message, current.before, record.state, actorId);
        return { id, state: "applied", message };
      }
    } catch { /* Never unlock or resend an uncertain correction based on a failed read. */ }
    return { id, state: record.state, message: "De uitkomst is nog niet bevestigd. Controleer de dienst in Tamigo. De blokkering blijft staan; er is niets opnieuw verzonden." };
  }
  return { prepare, commit, reconcile };
}
export const corrections = createCorrectionService({ read: readCorrectionContext, day: getTamigoHoursDayStatus, write: payload => payload.ShiftId ? updateTamigoActualShift(payload as import("./correctionTypes").TamigoShiftUpdate) : createTamigoActualShift(payload as import("./correctionTypes").TamigoShiftCreate), store: correctionStore, enabled: tamigoHoursWritesEnabled, now: Date.now, id: randomUUID });
