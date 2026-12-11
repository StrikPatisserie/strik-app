"use client";

import { useRef, useState, type ReactNode } from "react";
import { revenueQuarter, type CashWeek } from "./cashIt";

const number = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 1 });
const money = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });

export default function WeeklyReportDialog({ weeks, period, children }: {
  weeks: CashWeek[];
  period: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [shop, setShop] = useState<string>(weeks[0]?.shop ?? "");
  const [view, setView] = useState("omzet");
  const week = weeks.find(row => row.shop === shop) ?? weeks[0];
  const quarter = week && revenueQuarter(week);
  const revenue = view === "omzet";
  const rows = revenue ? quarter?.rows ?? [] : (week?.items ?? [])
    .filter(item => item.unit === view && item.quantity > 0 && !/^(?:Tasje |Fooi |Strik Kadobon)/i.test(item.name))
    .sort((a,b) => b.quantity - a.quantity || a.name.localeCompare(b.name, "nl")).slice(0,15);
  const value = (item: CashWeek["items"][number]) => revenue ? item.cents ?? 0 : item.quantity;

  return <>
    <button type="button" onClick={() => dialog.current?.showModal()} className="mt-3 rounded-full bg-[#c3d3bc]/50 px-3 py-1.5 text-xs font-bold">Bekijk weekrapport ↗</button>
    <dialog ref={dialog} aria-label="Weekrapport" className="fixed inset-0 m-auto max-h-[85dvh] w-[min(94vw,36rem)] overflow-hidden rounded-2xl bg-[#fffaf0] p-0 text-[#49342d] shadow-xl backdrop:bg-black/40">
      <div className="flex max-h-[85dvh] flex-col">
        <header className="flex items-center justify-between border-b border-[#c3d3bc] px-4 py-3">
          <div><strong>Weekrapport</strong><small className="block">{period}</small></div>
          <button type="button" onClick={() => dialog.current?.close()} className="rounded-full bg-white px-3 py-2 text-sm">Sluiten</button>
        </header>
        <div className="flex flex-wrap gap-2 px-4 py-3 text-sm">
          <select aria-label="Overzicht" value={view} onChange={event => setView(event.target.value)} className="rounded-lg border bg-white p-2">
            <option value="omzet">25% van de omzet</option><option value="stuks">Top 15 · stuks</option><option value="gram">Top 15 · gram</option><option value="jaar">Jaarvergelijking</option>
          </select>
          {week && view !== "jaar" && <select aria-label="Winkel" value={week.shop} onChange={event => setShop(event.target.value)} className="rounded-lg border bg-white p-2">
            {weeks.map(row => <option key={row.shop}>{row.shop}</option>)}
          </select>}
        </div>
        <div className="overflow-y-auto overscroll-contain px-4 pb-4">
          {view === "jaar" ? children : <>
            {revenue && quarter && <p className="mb-3 rounded-lg bg-[#c3d3bc]/50 p-3 text-sm"><strong>{quarter.rows.length} producten · {number.format(quarter.share)}%</strong><br/>{money.format(quarter.subtotal/100)} van de Cash-it-weekomzet</p>}
            {rows.length ? <ol className="space-y-2">{rows.map((item,index) => <li key={item.article + item.name} className="grid grid-cols-[1.4rem_1fr_auto] items-baseline gap-x-2 text-sm">
              <span className="text-right opacity-70">{index+1}</span><span>{item.name}</span><strong className="tabular-nums">{revenue ? money.format(value(item)/100) : number.format(item.quantity)}</strong>
              <span aria-hidden="true" className="col-start-2 col-end-4 mt-1 h-1 rounded bg-[#c3d3bc]/35"><span className="block h-full rounded bg-[#627b5c]" style={{width: value(item)/value(rows[0])*100+"%"}}/></span>
            </li>)}</ol> : <p className="text-sm">Voor dit overzicht zijn nog geen verkoopcijfers beschikbaar.</p>}
          </>}
        </div>
      </div>
    </dialog>
  </>;
}
