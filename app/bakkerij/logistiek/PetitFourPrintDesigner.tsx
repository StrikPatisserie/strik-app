"use client";

import { useEffect, useState } from "react";
import { createPetitFourPrintHtml, petitFourDesignError, petitFourPrintLayout, renderPetitFourDesign, type PetitFourDesign } from "./petitFourPrint";

export function PetitFourPrintDesigner() {
  const [number, setNumber] = useState("12,5");
  const [caption, setCaption] = useState("jaar");
  const [width, setWidth] = useState("3,5");
  const [quantity, setQuantity] = useState("24");
  const [shape, setShape] = useState<PetitFourDesign["shape"]>("square");
  const [rendered, setRendered] = useState<{ key: string; image: string } | null>(null);
  const [renderError, setRenderError] = useState<{ key: string; message: string } | null>(null);
  const [openError, setOpenError] = useState("");
  const design: PetitFourDesign = { number, caption, widthCm: Number(width.replace(",", ".")), quantity: Number(quantity), shape };
  const validation = petitFourDesignError(design);
  const key = JSON.stringify(design);

  useEffect(() => {
    const current = JSON.parse(key) as PetitFourDesign;
    if (petitFourDesignError(current)) return;
    let active = true;
    void renderPetitFourDesign(current).then(image => {
      if (active) setRendered({ key, image });
    }).catch(() => {
      if (active) setRenderError({ key, message: "Het Strik-lettertype kon niet worden geladen. Open dit venster opnieuw om het nog eens te proberen." });
    });
    return () => { active = false; };
  }, [key]);

  const preview = rendered?.key === key ? rendered.image : "";
  const error = validation || (renderError?.key === key && !preview ? renderError.message : "");
  const layout = validation ? null : petitFourPrintLayout(design);
  function openPrint() {
    if (!preview || error) return;
    const printWindow = window.open("", "_blank", "width=1000,height=800");
    if (!printWindow) { setOpenError("Sta pop-ups voor deze app toe om het printvel te openen."); return; }
    setOpenError("");
    printWindow.document.open();
    printWindow.document.write(createPetitFourPrintHtml(design, preview));
    printWindow.document.close();
    printWindow.focus();
  }
  const field = "mt-2 h-12 w-full rounded-xl border border-[#d6dfd0] bg-white px-3 text-base font-bold text-[#263b30] outline-none focus:border-[#6b8960] focus:ring-2 focus:ring-[#c3d3bc]";

  return <section aria-label="Petitfourprint ontwerpen">
    <div className="grid items-start gap-6 sm:grid-cols-2">
      <div className="rounded-3xl border border-[#e1e6dc] bg-white p-5">
        <p className="text-xs font-bold uppercase tracking-widest text-[#718166]">Jouw petitfourprint</p>
        <div className="mt-5 flex aspect-square items-center justify-center rounded-2xl bg-[#f2f3ee] p-5">
          {/* This is the exact 600 dpi image used on the print sheet. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {preview ? <img src={preview} alt={`Printvoorbeeld: ${number} ${caption}`} className="h-auto w-full max-w-48 shadow-sm" /> : <p className="text-center text-sm text-[#718166]">{error ? "Controleer je ontwerp" : "Voorbeeld maken…"}</p>}
        </div>
        <p className="mt-4 text-center text-sm font-bold text-[#263b30]">{validation ? "Maximaal 4 cm breed" : `${width} × ${width} cm`}</p>
        <p className="mt-1 text-center text-xs leading-relaxed text-[#718166]">Mintgroen · Strik-lettertype<br />Het voorbeeld op je scherm is vergroot.</p>
      </div>
      <div className="space-y-4">
        <label className="block text-sm font-bold text-[#263b30]">Cijfer of getal<input value={number} maxLength={12} onChange={e => setNumber(e.target.value)} placeholder="Bijvoorbeeld 12,5" className={field} /></label>
        <label className="block text-sm font-bold text-[#263b30]">Tekst eronder <span className="font-normal text-[#718166]">(mag leeg)</span><input value={caption} maxLength={32} onChange={e => setCaption(e.target.value)} placeholder="Bijvoorbeeld jaar" className={field} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm font-bold text-[#263b30]">Breedte in cm<input value={width} inputMode="decimal" onChange={e => setWidth(e.target.value)} aria-describedby="petit-four-size-hint" className={field} /></label>
          <label className="block text-sm font-bold text-[#263b30]">Aantal prints<input type="number" min={1} max={1000} step={1} value={quantity} onChange={e => setQuantity(e.target.value)} className={field} /></label>
        </div>
        <p id="petit-four-size-hint" className="text-xs text-[#718166]">Van 1 tot en met 4 cm. Hoogte en breedte zijn gelijk.</p>
        <div role="group" aria-label="Vorm" className="flex gap-2">
          {([{ value: "square", label: "□ Vierkant" }, { value: "round", label: "○ Rond" }] as const).map(item => <button key={item.value} type="button" aria-pressed={shape === item.value} onClick={() => setShape(item.value)} className={`min-h-11 flex-1 rounded-xl border text-sm font-bold ${shape === item.value ? "border-[#91aa86] bg-[#c3d3bc]/50 text-[#263b30]" : "border-[#d6dfd0] bg-white text-[#718166]"}`}>{item.label}</button>)}
        </div>
      </div>
    </div>
    {error && <p role="alert" className="mt-4 rounded-xl bg-[#fff0e9] p-3 text-sm text-[#9b3d2c]">{error}</p>}
    {openError && <p role="alert" className="mt-4 text-sm text-[#9b3d2c]">{openError}</p>}
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#e1e6dc] pt-5">
      <p className="text-xs leading-relaxed text-[#718166]">{layout ? `${design.quantity} prints · ${layout.pages.length} ${layout.pages.length === 1 ? "A4-vel" : "A4-vellen"}` : "Controleer eerst de maat en het aantal."}<br />Afdrukken op 100% / ware grootte.</p>
      <button type="button" disabled={!!error || !preview} onClick={openPrint} className="min-h-12 rounded-full bg-[#263b30] px-6 text-sm font-bold text-white disabled:opacity-40">Printvel openen →</button>
    </div>
  </section>;
}
