"use client";

import {createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode} from "react";
import type {AssignmentOverview, DriverAssignment} from "../../bezorgers/types";
import styles from "./Dagstart.module.css";

type AssignmentContext = {
  day: string;
  overview: AssignmentOverview | null;
  loadError: string;
  refresh: () => Promise<boolean>;
  saveRoute: () => Promise<boolean>;
};

const Assignments = createContext<AssignmentContext | null>(null);

export function DriverAssignments({day, savedAt, saveRoute, children}: {
  day: string; savedAt?: string; saveRoute: () => Promise<boolean>; children: ReactNode;
}) {
  const [overview, setOverview] = useState<AssignmentOverview | null>(null);
  const [loadError, setLoadError] = useState("");
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const response = await fetch(`/api/bezorgritten?dag=${day}&view=toewijzing`, {cache: "no-store"});
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Bezorgers ophalen is mislukt.");
      if (request === latest.current) {
        setOverview(result);
        setLoadError("");
        return true;
      }
    } catch (error) {
      if (request === latest.current) {
        setOverview(null);
        setLoadError(error instanceof Error ? error.message : "Bezorgers ophalen is mislukt.");
      }
    }
    return false;
  }, [day]);

  useEffect(() => {
    void refresh();
    window.addEventListener("focus", refresh);
    return () => { latest.current++; window.removeEventListener("focus", refresh); };
  }, [refresh, savedAt]);

  return <Assignments.Provider value={{day, overview, loadError, refresh, saveRoute}}>{children}</Assignments.Provider>;
}

export function BusDriverPicker({vehicle, routes, disabled}: {
  disabled: boolean; vehicle: string; routes: {id: string; title: string}[];
}) {
  const service = useContext(Assignments)!;
  const dialog = useRef<HTMLDialogElement>(null);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [open, setOpen] = useState(false);
  const groups = (service.overview?.assignments || []).filter(group =>
    group.rounds.some(round => routes.some(route => route.id === round.bus)));
  const missing = routes.some(route => !groups.some(group => group.rounds.some(round => round.bus === route.id)));
  const assignedCount = groups.filter(group => group.driver).length;
  const names = new Set(groups.map(group => group.driverName));
  const allAssigned = !missing && groups.every(group => group.driver);
  const caption = allAssigned && names.size === 1 ? groups[0]?.driverName
    : allAssigned && groups.length ? "Bezorgers per ronde" : assignedCount ? "Deels toegewezen" : "";

  useEffect(() => {
    if (open) dialog.current?.showModal();
  }, [open]);

  async function assign(group: DriverAssignment, driver: string) {
    if (!driver || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      const {bus, rev} = group.rounds[0];
      const response = await fetch(`/api/bezorgritten?dag=${service.day}`, {
        method: "POST", headers: {"Content-Type": "application/json"},
        body: JSON.stringify({bus, rev, roundVersions: Object.fromEntries(group.rounds.map(r => [r.bus, r.rev])),
          event: {id: crypto.randomUUID(), kind: "assign", at: Date.now(), driver}}),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => ({}));
        throw new Error(result.error || "Toewijzen is mislukt.");
      }
      const current = await service.refresh();
      if (current && groups.length === 1 && !missing) dialog.current?.close();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Toewijzen is mislukt.");
      await service.refresh();
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  async function saveMissingRoute() {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (await service.saveRoute()) await service.refresh();
      else setMessage("Opslaan is niet bevestigd. Controleer de route in Dagstart.");
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const drivers = service.overview?.drivers || [];
  return <>
    <button type="button" className={styles.driverTrigger} disabled={disabled} aria-haspopup="dialog"
      aria-label={`Bezorger voor ${vehicle}: ${caption || "Wijs toe aan"}`}
      onClick={() => {setMessage(""); setOpen(true); void service.refresh();}}>
      {caption || "Wijs toe aan"} <span aria-hidden="true">⌄</span>
    </button>
    {open && <dialog ref={dialog} className={styles.driverDialog} aria-label={`Bezorger voor ${vehicle}`}
      onClose={() => setOpen(false)}>
      <div className={styles.driverDialogHead}>
        <h3>{vehicle}</h3>
        <button type="button" aria-label="Sluiten" onClick={() => dialog.current?.close()}>×</button>
      </div>
      {service.loadError ? <div role="alert">{service.loadError} <button type="button" onClick={() => void service.refresh()}>Opnieuw proberen</button></div>
        : !service.overview ? <p role="status">Bezorgers ophalen…</p> : <>
          {groups.map(group => {
            const first = group.rounds[0];
            const label = group.rounds.length === 2 ? "Ronde 1 en 2"
              : groups.length === 1 && !missing ? "Bezorger" : routes.find(route => route.id === first.bus)?.title || "Bezorger";
            return <label key={first.bus}>
              <span>{label}{group.started && " · gestart"}</span>
              <select value={group.driver} disabled={group.started || busy}
                onChange={event => void assign(group, event.target.value)}>
                <option value="" disabled>Kies een naam</option>
                {group.driver && !drivers.some(person => person.id === group.driver) &&
                  <option disabled value={group.driver}>{group.driverName || "Toegewezen bezorger"}</option>}
                {drivers.map(person => <option key={person.id} value={person.id}>{person.full_name || "Bezorger"}</option>)}
              </select>
            </label>;
          })}
          {missing && <div><p>Sla de route op om de nieuwe rondes toe te wijzen.</p>
            <button type="button" disabled={busy} onClick={() => void saveMissingRoute()}>Route opslaan</button></div>}
        </>}
      {busy && <p role="status">Opslaan…</p>}
      {message && <p role="alert">{message}</p>}
    </dialog>}
  </>;
}
