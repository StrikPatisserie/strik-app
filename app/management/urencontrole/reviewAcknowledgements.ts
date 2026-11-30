import { correctionAuditForShift } from "./correctionAudit";
import { missingReviewEmployee } from "./reviewPresentation";
import type { ReviewDataset, ReviewRow, ReviewShift } from "./reviewTypes";

export type ReviewAcknowledgement = { rowId: string; revision: string; reviewedAt: string; actorName: string };
export type ReviewAcknowledgements = { available: boolean; records: ReviewAcknowledgement[] };

// Canonical, semantic snapshot shared by browser and server. Fetch timestamps,
// source ordering and raw API formatting must not invalidate a review.
function shiftSnapshot(shift: ReviewShift | null): unknown {
  if (!shift) return null;
  return [shift.id, shift.employeeId, shift.departmentId, shift.start.iso, shift.start.issue,
    shift.end.iso, shift.end.issue, shift.breakMinutes, shift.breakCode, shift.reportedNetMinutes,
    shift.comments, shift.kind, shift.activity, shift.planStatusCode, [...shift.issues].sort(),
    (shift.alternatives || []).map(shiftSnapshot).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)))];
}
export function reviewAcknowledgementRevision(row: ReviewRow) {
  return JSON.stringify(["review-v1", row.id, row.date, shiftSnapshot(row.actual), shiftSnapshot(row.planned),
    row.candidates.map(shiftSnapshot).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    row.flags.map(flag => [flag.type, flag.message]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
    row.status, row.proposal ? [row.proposal.start, row.proposal.end, row.proposal.breakMinutes, row.proposal.netMinutes] : null,
    (row.overlaps || []).map(item => [shiftSnapshot(item.shift), item.minutes, item.duplicate]).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) ]);
}
export function reviewSourcesComplete(dataset: ReviewDataset) {
  return dataset.departments.length > 0 && dataset.departments.every(department =>
    dataset.coverage.actual.includes(department.id) && dataset.coverage.planned.includes(department.id))
    && !dataset.checks.some(check => check.key === "departments-fallback");
}
export function acknowledgementForRow(row: ReviewRow, overview?: ReviewAcknowledgements) {
  return overview?.available ? overview.records.find(record => record.rowId === row.id && record.revision === reviewAcknowledgementRevision(row)) || null : null;
}
export function canAcknowledgeRow(row: ReviewRow, dataset: ReviewDataset) {
  return reviewSourcesComplete(dataset) && !missingReviewEmployee(row.actual || row.planned!)
    && row.status !== "nog_gepland" && dataset.correctionAudit?.available !== false
    && correctionAuditForShift(row.actual, dataset.correctionAudit)?.status !== "uncertain";
}
