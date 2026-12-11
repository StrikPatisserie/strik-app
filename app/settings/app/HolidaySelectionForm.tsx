"use client";

import { useActionState, useState } from "react";
import { HOLIDAYS, type HolidayId } from "../../feestdagen/model";
import { saveHolidaySelection } from "./actions";

export default function HolidaySelectionForm({ ids, revision }: { ids: HolidayId[]; revision: number }) {
  const [state, action, pending] = useActionState(saveHolidaySelection, {});
  const [selected, setSelected] = useState(ids);
  return <form action={action} className="max-w-3xl space-y-4 rounded-xl bg-white p-4 sm:p-5">
    <input type="hidden" name="revision" value={revision} />
    <fieldset>
      <legend className="font-bold">Actieve feestdagen</legend>
      <p className="mb-3 text-sm">Iedereen in de Team-app ziet de aangevinkte feestdagen. De rol bepaalt welke onderdelen iemand kan openen.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {HOLIDAYS.map(h => <label key={h.id} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-[#c3d3bc] px-3 text-sm font-bold has-checked:bg-[#c3d3bc]/35">
          <input type="checkbox" name="holidays" value={h.id} checked={selected.includes(h.id)}
            onChange={event => setSelected(event.target.checked ? [...selected, h.id] : selected.filter(id => id !== h.id))} className="size-4 accent-[#315e43]" />
          {h.name}
        </label>)}
      </div>
    </fieldset>
    <div className="flex flex-wrap items-center gap-3">
      <button disabled={pending} className="rounded-lg bg-[#315e43] px-4 py-2 text-sm font-bold text-white disabled:opacity-60">{pending ? "Opslaan…" : "Feestdagen opslaan"}</button>
      <span role="status" className="text-sm">{state.message}</span>
    </div>
  </form>;
}
