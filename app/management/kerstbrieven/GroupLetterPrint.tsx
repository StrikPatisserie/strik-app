"use client";

import { useRef, useState } from "react";
import type { ChristmasLetterEmployee } from "./christmasLettersTypes";
import type { BatchLetter, PrintReceipt } from "./christmasLetterBatch";
import { christmasLetterBatchPage, showLetterDocument } from "./christmasLetterPage";

type Props = {
  year: number;
  title: string;
  employees: ChristmasLetterEmployee[];
  pendingReason: (employee: ChristmasLetterEmployee) => string;
  disabled: boolean;
  register: (receipts: PrintReceipt[]) => Promise<boolean>;
};

const button = "rounded-lg border border-[#d9d1c8] px-3 py-2 text-sm font-bold disabled:opacity-40";
const primary = "rounded-lg bg-[#245c32] px-3 py-2 text-sm font-bold text-white disabled:opacity-40";

export default function GroupLetterPrint({ year, title, employees, pendingReason, disabled, register }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [receipts, setReceipts] = useState<PrintReceipt[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showing, setShowing] = useState(false);
  const options = showing ? employees.map(employee => ({
    employee, reason: pendingReason(employee) || (employee.hasDraft ? "" : "Nog geen brief"),
  })) : [];
  const eligible = options.filter(option => !option.reason).map(option => option.employee);
  const chosen = eligible.filter(employee => selected.includes(employee.id));

  function open() {
    setSelected(employees.filter(employee => employee.hasDraft && !pendingReason(employee)).map(employee => employee.id));
    setReceipts([]);
    setError("");
    setShowing(true);
    dialog.current?.showModal();
  }

  async function printSelection() {
    if (!chosen.length || busy) return;
    const letterWindow = window.open("", "_blank", "width=820,height=920");
    if (!letterWindow) { setError("Sta pop-ups toe om de afdruk te openen."); return; }
    letterWindow.document.body.textContent = "Kerstbrieven voorbereiden…";
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/christmas-letters?year=${year}`, {
        method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "prepare-print-batch", year, recipients: chosen.map(({id, name, category, letterMode}) => ({ id, name, category, mode: letterMode })) }),
      });
      const data = await response.json() as { letters?: BatchLetter[]; message?: string };
      if (!response.ok || !data.letters?.length) throw Error(data.message || "De kerstbrieven konden niet worden geopend.");
      if (letterWindow.closed) return;
      const letters = data.letters;
      await showLetterDocument(letterWindow, christmasLetterBatchPage(letters, title, year), () => {
        if (dialog.current?.open) setReceipts(letters.map(({id, name, mode, category, revision, printCount}) => ({id, name, mode, category, revision, printCount})));
      });
    } catch (reason) {
      letterWindow.close();
      setError(reason instanceof Error ? reason.message : "De afdruk is mislukt.");
    } finally { setBusy(false); }
  }

  async function confirm() {
    if (busy) return;
    setBusy(true);
    try {
      if (await register(receipts)) dialog.current?.close();
      else setError("Registreren is niet bevestigd. Controleer de briefstatus voordat je opnieuw registreert.");
    } finally { setBusy(false); }
  }

  return <>
    <button type="button" disabled={disabled || !employees.length} onClick={open} className={`${button} mt-2 w-full bg-white`}>Print lijst als PDF</button>
    <dialog ref={dialog} onClose={() => setShowing(false)} onCancel={event => { if (busy) event.preventDefault(); }}
      aria-label="Kerstbrieven samen printen" className="fixed inset-0 m-auto max-h-[85dvh] w-[min(28rem,94vw)] rounded-2xl bg-[#fffdf9] p-5 text-[#352720] shadow-xl backdrop:bg-black/35">
      {showing && <>
        <h2 className="text-xl font-black">{title}</h2>
        {receipts.length ? <>
          <p className="my-4">{receipts.length} {receipts.length === 1 ? "brief" : "brieven"} als geprint registreren?</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={busy} onClick={() => dialog.current?.close()}>Sluiten</button>
            <button type="button" className={primary} disabled={busy} onClick={() => void confirm()}>Ja, registreer</button>
          </div>
        </> : <>
          <div className="mt-3 flex items-center justify-between gap-2 text-sm">
            <strong>{chosen.length} geselecteerd</strong>
            <button type="button" disabled={busy || !eligible.length} onClick={() => setSelected(chosen.length === eligible.length ? [] : eligible.map(employee => employee.id))} className="underline">{chosen.length && chosen.length === eligible.length ? "Selectie wissen" : "Selecteer iedereen"}</button>
          </div>
          <div className="my-3 max-h-[45dvh] overflow-y-auto border-y border-[#e4ddd5]">
            {options.map(({employee, reason}) => <label key={employee.id} className="flex items-center gap-2 border-b border-[#eee8e2] py-2 text-sm last:border-0">
              <input type="checkbox" checked={!reason && selected.includes(employee.id)} disabled={busy || !!reason}
                onChange={event => setSelected(event.target.checked ? [...selected, employee.id] : selected.filter(id => id !== employee.id))} />
              <span className="flex-1">{employee.name}</span>
              <small>{reason || (employee.printedAt ? "Geprint" : employee.letterMode === "general" ? "Algemene brief" : employee.status)}</small>
            </label>)}
          </div>
          <p className="mb-3 text-xs">Kies ‘Opslaan als PDF’ in het printvenster voor één bestand.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={busy} onClick={() => dialog.current?.close()}>Annuleren</button>
            <button type="button" className={primary} disabled={busy || !chosen.length} onClick={() => void printSelection()}>{busy ? "Voorbereiden…" : `Print ${chosen.length} ${chosen.length === 1 ? "brief" : "brieven"}`}</button>
          </div>
        </>}
        {error && <p role="alert" className="mt-2 text-sm text-[#91372b]">{error}</p>}
      </>}
    </dialog>
  </>;
}
