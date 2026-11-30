"use client";

import { useState } from "react";
import { canAcknowledgeRow, reviewAcknowledgementRevision, type ReviewAcknowledgement } from "./reviewAcknowledgements";
import { formatStamp } from "./reviewTime";
import type { ReviewConfig, ReviewDataset, ReviewRow } from "./reviewTypes";
import styles from "./hoursReview.module.css";

export default function ReviewCheck({ row, record, dataset, config, demo, onSaved }: {
  row: ReviewRow; record: ReviewAcknowledgement | null; dataset: ReviewDataset; config: ReviewConfig; demo: boolean;
  onSaved: (record: ReviewAcknowledgement | null) => void;
}) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  async function save() {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const revision = reviewAcknowledgementRevision(row);
      if (demo) { onSaved(record ? null : { rowId: row.id, revision, reviewedAt: new Date().toISOString(), actorName: "Demo" }); return; }
      const response = await fetch("/api/tamigo-hours-review/acknowledgements", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(record ? { action: "undo", rowId: row.id, revision: record.revision, reviewedAt: record.reviewedAt }
          : { action: "acknowledge", rowId: row.id, revision, month: dataset.month, period: dataset.period || "calendar", config }),
      });
      const result = await response.json();
      if (!response.ok || (record ? result.undone !== true : !result.record)) throw new Error(result.message || "De controle kon niet worden opgeslagen.");
      onSaved(record ? null : result.record);
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Opslaan mislukt; de melding blijft te controleren."); }
    finally { setBusy(false); }
  }
  const available = demo || (dataset.acknowledgements?.available && (record || canAcknowledgeRow(row, dataset)));
  return <div className={styles.reviewCheck}>
    <div><button type="button" disabled={busy || !available} onClick={() => void save()}>{busy ? "Controle bewaren…" : record ? "Opnieuw controleren" : "✓ Klopt"}</button>
      <span>{record ? `Gecontroleerd door ${record.actorName} · ${formatStamp(record.reviewedAt)}` : "Klopt deze melding? Vink af zonder de uren te wijzigen."}</span></div>
    {error ? <p role="alert" className={styles.error}>{error}</p> : null}
  </div>;
}
