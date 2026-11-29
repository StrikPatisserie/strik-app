"use client";

import { createPortal } from "react-dom";
import type { ProductionBatchSeed } from "./ProductionPlanningClient";
import { productionRemaining, productionSurplus, productionTotals } from "./productionChecklist";
import { productionRowIsComplete, productionSections, productionVariant } from "./productionPresentation";
import { productionRecipientsFor, productionSourceBreakdown, productionDeliveryDates } from "./productionSources";
import styles from "./ProductionPrint.module.css";
import { useProductionPrint, type PrepareProductionPrint } from "./useProductionPrint";
import { productionSplitText } from "./productionSplit";

const PRINT_CRATES = [
  { id: "winkel", number: 1, label: "Winkelbestelling", lines: ["Winkel-", "bestelling"] },
  { id: "voorraad", number: 2, label: "Winkelvoorraad", lines: ["Winkel-", "voorraad"] },
  { id: "online", number: 3, label: "Online Lettershop", lines: ["Online", "Lettershop"] },
  { id: "b2b", number: 4, label: "B2B", lines: ["B2B", "bestelling"] },
] as const;

function printDate(value: string) {
  return new Intl.DateTimeFormat("nl-NL", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Amsterdam" }).format(new Date(`${value}T12:00:00Z`));
}

function printDeadline(value?: string) {
  if (!value) return "de besteldeadline";
  return new Intl.DateTimeFormat("nl-NL", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Amsterdam" }).format(new Date(value));
}

function printQuantity(quantity: number) {
  return `${quantity} ${quantity === 1 ? "stuk" : "stuks"}`;
}

export function ProductionPrintSheet({ batch }: Readonly<{ batch: ProductionBatchSeed }>) {
  const totals = productionTotals(batch.rows);
  const planned = totals.orders + totals.stock;
  const date = printDate(batch.startDate);
  const split = batch.split ? productionSplitText(batch.split) : undefined;
  const unknownQuantity = batch.rows.reduce((sum, row) => sum + (productionSourceBreakdown(row).find(source => source.id === "onbekend")?.quantity || 0), 0);

  return <article className={`${styles.sheet} ${styles.productionSheet}`} aria-label="Productielijst voor zwart-wit afdrukken">
    <header className={styles.header}>
      <div className={styles.titleRow}>
        <div>
          <p className={styles.brand}>Strik Patisserie / Bakkerij</p>
          <h2>{split ? `Productielijst · ${split.title}` : batch.supplementName ? `${batch.supplementName} · chocoladeletters` : "Productielijst chocoladeletters"}</h2>
          <p className={styles.date}>{date}</p>
          {batch.split && <p className={styles.splitSubtitle}>{batch.split.subtitle}</p>}
        </div>
        <span className={styles.version} data-provisional={!batch.checklist?.lockedAt}>{batch.checklist?.lockedAt ? <>Vastgezet<strong>Versie {batch.checklist.planRevision}</strong></> : <>Voorlopig<strong>Nog wijzigbaar</strong></>}</span>
      </div>
      {split && <div className={styles.splitSummary}><strong>{split.total}</strong><p>{split.progress}</p><p>{split.parts}</p><b>Deze lijst is {split.title.toLowerCase()}. Gebruik ook het andere deel.</b></div>}
      <div className={styles.summary}>
        <dl>
          <div><dt>Totaal</dt><dd>{planned}</dd></div>
          <div><dt>Gemaakt</dt><dd>{totals.produced}</dd></div>
          <div className={styles.openTotal}><dt>Nog te maken</dt><dd>{productionRemaining(batch.rows)}</dd></div>
        </dl>
        <p>{batch.checklist?.lockedAt ? `Vastgezet: ${printDeadline(batch.checklist.lockedAt)}` : batch.supplementId ? "Voorlopig: vastzetten bij printen. Extra letters kunnen tot die tijd worden toegevoegd." : `Voorlopig: aantallen kunnen wijzigen tot ${printDeadline(batch.deadlineAt)}.`}</p>
      </div>
      {!!batch.checklist?.changes.length && <p className={styles.warning}><strong>LET OP</strong> {batch.checklist.changes.length} wijziging(en) nog niet overgenomen. Controleer deze eerst in de app.</p>}
      {unknownQuantity > 0 && <p className={styles.warning}><strong>HERKOMST CONTROLEREN:</strong> {printQuantity(unknownQuantity)} nog niet aan een krat toegewezen. Deze staan wel in het totaal en zijn hieronder gemarkeerd.</p>}
      <p className={styles.crateGuide}><strong>Verdelen over 4 kratten:</strong> 1 Winkelbestelling · 2 Winkelvoorraad · 3 Online Lettershop · 4 B2B. <strong>Let op de bijzonderheden per regel.</strong></p>
      <div className={styles.writeFields}>
        <p>Bakker <span /></p><p>Datum / tijd gereed <span /></p>
      </div>
    </header>

    <div className={styles.groups}>
      {productionSections(batch.rows).flatMap(section => section.groups.map(group => <table key={`${section.key}-${group.key}`} className={styles.table}>
        <caption>{section.label} / {group.label}</caption>
        <colgroup><col className={styles.letterCol} />{PRINT_CRATES.map(crate => <col key={crate.id} className={styles.quantityCol} />)}<col className={styles.totalCol} /><col className={styles.doneCol} /><col className={styles.deliveryCol} /><col /></colgroup>
        <thead>
          {split && <tr className={styles.splitPageHeading}><th colSpan={9}>{split.title} · {date} — {split.total} · {split.progress}</th></tr>}
          <tr className={styles.groupHeading}><th scope="colgroup" colSpan={9}><div><h3><span>{section.label}</span> {group.label}</h3><span>{printQuantity(group.rows.reduce((sum, row) => sum + row.orders + row.stock, 0))}</span></div></th></tr>
          <tr className={styles.columns}>
            <th scope="col">Letter</th>
            {PRINT_CRATES.map(crate => <th key={crate.id} scope="col" className={styles.crateColumn} aria-label={`Krat ${crate.number}: ${crate.label}`}><span className={styles.crateNumber}>{crate.number}</span><span className={styles.crateLabel}>{crate.lines[0]}<br />{crate.lines[1]}</span></th>)}
            <th scope="col">Nog te maken</th><th scope="col">Gereed</th><th scope="col">Leverdatum</th><th scope="col">Bijzonderheden / notities</th>
          </tr>
        </thead>
        <tbody>{group.rows.map(row => {
          const total = row.orders + row.stock;
          const remaining = productionRemaining([row]);
          const surplus = productionSurplus([row]);
          const variant = productionVariant(row.label);
          const printLabel = variant.style === "staf" ? "Staf" : variant.style === "krans" ? "Krans" : variant.letter;
          const complete = productionRowIsComplete(row);
          const sources = new Map(productionSourceBreakdown(row).map(source => [source.id, source.quantity]));
          const unknown = sources.get("onbekend") || 0;
          const logoRecipients = variant.extras.some(extra => extra.toLowerCase() === "logo")
            ? productionSourceBreakdown(row).flatMap(source => productionRecipientsFor(row, source.id))
            : [];
          return <tr key={row.key} className={styles.row} data-special={variant.extras.length > 0 || unknown > 0}>
            <th scope="row" className={styles.letter} data-product-name={printLabel.length > 1} aria-label={variant.letter}>{printLabel}</th>
            {PRINT_CRATES.map(crate => <td key={crate.id} className={`${styles.quantity} ${styles.crateQuantity}`} data-source={crate.id} aria-label={`${crate.label}: ${sources.get(crate.id) || 0}`}>{sources.get(crate.id) || "—"}</td>)}
            <td className={styles.total} aria-label={`Nog te maken: ${remaining}. Totaal: ${total}. Al gemaakt: ${row.produced}.`}>
              <strong>{remaining}</strong>
              <small><span>Totaal {total}</span>{" · "}<span>{row.produced} gemaakt</span></small>
              {surplus > 0 && total > 0 && <small className={styles.surplus}>{surplus} te veel gemaakt</small>}
            </td>
            <td className={styles.done}>
              {total > 0 ? <span className={styles.checkBox} aria-label={complete ? "Gereed" : "Nog af te vinken"}>{complete ? "✓" : ""}</span> : <span>-</span>}
            </td>
            <td className={styles.delivery} aria-label="Leverdatums en aantallen">
              {productionDeliveryDates(row).map(({date, quantity}) => <div key={date}>
                <strong>{date === "onbekend" ? "Nog onbekend" : date === "voorraad" ? "Vrije voorraad" : new Intl.DateTimeFormat("nl-NL", {day:"numeric",month:"short",timeZone:"UTC"}).format(new Date(`${date}T12:00:00Z`))}</strong><span>{quantity} st.</span>
              </div>)}
            </td>
            <td className={styles.notes}>
              {variant.extras.length > 0 && <div className={styles.extras}>
                <span className={styles.attention}>LET OP</span>
                <div className={styles.extraDetails}>
                  <strong>{variant.extras.join(" · ")}</strong>
                  {logoRecipients.length > 0 && <ul className={styles.logoRecipients} aria-label="Logo per klant of bedrijf">
                    {logoRecipients.map((recipient, index) => <li key={`${recipient.source}:${recipient.id}:${index}`}>
                      <strong>{recipient.quantity}×</strong>{" "}
                      {recipient.unresolved || !recipient.customerName.trim() ? "Bedrijf controleren" : recipient.customerName}
                    </li>)}
                  </ul>}
                </div>
              </div>}
              {unknown > 0 && <div className={styles.extras}><span className={styles.attention}>CONTROLE</span><strong>Herkomst onbekend: {printQuantity(unknown)}. Eerst controleren, daarna over de kratten verdelen.</strong></div>}
              {total === 0 && row.produced > 0 && <strong className={styles.cancelled}>Vervallen bestelling · {row.produced} al gemaakt</strong>}
              <span className={styles.writingLine} aria-hidden="true" />
            </td>
          </tr>;
        })}</tbody>
      </table>))}
      {batch.rows.length === 0 && <p className={styles.empty}>Geen letters op deze productielijst.</p>}
    </div>
    <footer className={styles.footer}><p><strong>Afwerken:</strong> controleer smaak en formaat; verdeel de aantallen over de vier kratten. Bijzonderheden gelden voor alle letters op dezelfde regel. Houd afwijkende uitvoeringen herkenbaar per krat.</p><p>Vink pas af wanneer de letters gemaakt zijn en werk de voortgang daarna bij in de app. Printen verandert de productievoortgang niet.</p></footer>
  </article>;
}

export default function ProductionPrintPreviewDialog({ batch, onClose, onPreparePrint }: Readonly<{ batch: ProductionBatchSeed; onClose: () => void; onPreparePrint?: PrepareProductionPrint }>) {
  const printing = useProductionPrint(batch, onPreparePrint);
  return createPortal(<div className={`${styles.overlay} ${printing.unconfirmed ? styles.unconfirmedPrint : ""}`} role="dialog" aria-modal="true" aria-labelledby="production-print-title">
    <div className={styles.toolbar}>
      <div><h2 id="production-print-title">Productielijst / printvoorbeeld</h2><p>A4 staand · compact · zwart-wit · verdeling over 4 kratten</p></div>
      <div className={styles.actions}><button type="button" disabled={printing.busy} onClick={onClose}>Sluiten</button><button type="button" disabled={printing.busy} onClick={printing.print} className={styles.printButton}>{printing.busy ? "Vastzetten…" : printing.unconfirmed ? "Vastzetten en printen" : "Print productielijst"}</button></div>
    </div>
    {printing.error && <p className={styles.toolbar} role="alert">{printing.error}</p>}
    {printing.unconfirmed && <p className={styles.toolbar}>Bij ‘Vastzetten en printen’ staat deze lijst vast, ook als je het printvenster annuleert. Nieuwe letters plan je daarna op een andere productiedag.</p>}
    <p className={styles.printGuard}>Deze extra productiedag staat nog niet vast. Gebruik ‘Vastzetten en printen’ in de app.</p>
    <div className={styles.paperViewport}><ProductionPrintSheet batch={printing.batch} /></div>
  </div>, document.body);
}
