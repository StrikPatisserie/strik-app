"use client";

import Image from "next/image";
import { useEffect, useRef } from "react";
import { LETTERSHOP_SHOPS } from "./shops";

export default function LetterShopClosed() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const shopsHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const restoreScroll = () => { document.body.style.overflow = previousOverflow; };
    dialog.addEventListener("close", restoreScroll);
    return () => {
      dialog.removeEventListener("close", restoreScroll);
      dialog.close();
      restoreScroll();
    };
  }, []);

  function showShops() {
    dialogRef.current?.close();
    shopsHeadingRef.current?.focus();
    shopsHeadingRef.current?.scrollIntoView({ block: "center" });
  }

  return <main className="min-h-dvh bg-[#c3d3bc] px-5 py-8 text-[#3e312c] sm:py-12">
    <div className="mx-auto max-w-3xl">
      <a href="https://strik-patisserie.nl/" className="inline-flex items-center gap-4 rounded-lg text-sm font-bold underline-offset-4 hover:underline">
        <Image src="/strik-logo.png" alt="Strik Patisserie" width={112} height={72} className="h-16 w-auto object-contain" priority />
        <span>← Terug naar Strik</span>
      </a>
      <section className="mt-8 rounded-3xl bg-[#fffdf8] p-6 shadow-sm sm:p-10">
        <p className="text-xs font-bold uppercase tracking-[.18em]">Strik&apos;s chocoladelettershop</p>
        <h1 className="mt-3 text-3xl font-black leading-tight sm:text-4xl">Online gesloten,<br />in de winkel nog volop letters!</h1>
        <p className="mt-5 max-w-xl leading-relaxed">De lettershop is voor dit jaar gesloten. Onze winkels liggen nog vol met heerlijke chocoladeletters. Kom gezellig langs en kies jouw favoriet!</p>
        <p className="mt-4 font-bold">Bedankt voor alle bestellingen. Tot volgend jaar!</p>
      </section>

      <section className="mt-8" aria-labelledby="lettershop-winkels">
        <h2 id="lettershop-winkels" ref={shopsHeadingRef} tabIndex={-1} className="text-2xl font-black">Je bent welkom in onze winkels</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {LETTERSHOP_SHOPS.map((shop) => <li key={shop.id} className="rounded-2xl bg-white/70 px-5 py-4">
            <p className="font-bold">{shop.name}</p>
            <p className="mt-1 text-sm">{shop.address}</p>
          </li>)}
        </ul>
        <a href="https://strik-patisserie.nl/contact/" className="mt-5 inline-flex min-h-12 items-center rounded-full bg-[#3e312c] px-6 py-3 text-sm font-bold text-white">Bekijk adressen & openingstijden →</a>
      </section>
    </div>

    <dialog ref={dialogRef} aria-labelledby="lettershop-gesloten-titel" aria-describedby="lettershop-gesloten-tekst" className="fixed inset-0 m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-3xl border-0 bg-[#fffdf8] p-0 text-[#3e312c] shadow-2xl backdrop:bg-[#3e312c]/60">
      <div className="relative p-7 text-center sm:p-10">
        <button type="button" aria-label="Melding sluiten" onClick={() => dialogRef.current?.close()} className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-2xl hover:bg-[#c3d3bc]/40">×</button>
        <Image src="/strik-logo.png" alt="Strik Patisserie" width={112} height={72} className="mx-auto h-16 w-auto object-contain" />
        <p className="mt-6 text-xs font-bold uppercase tracking-[.16em]">Bedankt voor dit letterseizoen</p>
        <h2 id="lettershop-gesloten-titel" className="mt-3 text-3xl font-black leading-tight">De lettershop is helaas gesloten</h2>
        <p id="lettershop-gesloten-tekst" className="mt-5 leading-relaxed">Onze winkels liggen nog vol met heerlijke chocoladeletters. Kom gezellig langs!</p>
        <p className="mt-4 text-xl font-black">Tot volgend jaar!</p>
        <button type="button" onClick={showShops} className="mt-7 min-h-12 w-full rounded-full bg-[#c3d3bc] px-6 py-3 font-bold hover:bg-[#c3d3bc]/80">Bekijk onze winkels →</button>
      </div>
    </dialog>
  </main>;
}
