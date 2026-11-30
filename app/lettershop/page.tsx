import type { Metadata } from "next";
import { getLettershopPickupDates } from "./getPickupDates";
import LetterShopClient from "./LetterShopClient";
import LetterShopClosed from "./LetterShopClosed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Chocoladelettershop · Strik Patisserie",
  description: "Stel jouw chocoladeletterbestelling samen en kies een Strik-winkel om deze af te halen.",
};

export default async function LetterShopPage() {
  const pickupDates = await getLettershopPickupDates().catch(() => null);
  // A failed availability check is not a seasonal closure.
  if (pickupDates === null) return <main className="flex min-h-dvh items-center justify-center bg-[#c3d3bc] p-6 text-[#3e312c]">
    <section className="max-w-lg rounded-3xl bg-[#fffdf8] p-8 text-center shadow-xl">
      <h1 className="text-2xl font-black">De lettershop is even niet bereikbaar</h1>
      <p className="mt-4 leading-relaxed">We kunnen de beschikbare afhaaldatums niet ophalen. Probeer het zo nog eens.</p>
      <a href="/lettershop" className="mt-6 inline-flex min-h-12 items-center rounded-full bg-[#3e312c] px-6 font-bold text-white">Opnieuw proberen</a>
    </section>
  </main>;
  if (pickupDates.length === 0) return <LetterShopClosed />;
  return <LetterShopClient checkoutEnabled={process.env.LETTERSHOP_CHECKOUT_ENABLED === "true"} pickupDates={pickupDates} />;
}
