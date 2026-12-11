import Image from 'next/image';
import voorkant from '../../../public/nieuws/kerst-2026/bestellijst-voorkant.jpg';
import binnenkant from '../../../public/nieuws/kerst-2026/bestellijst-binnenkant.jpg';
import { StrikPageHeader, StrikShell, strikIcons } from '../../StrikUI';

const toppers = [
  { name: 'De Kerstkroon', file: 'kerstkroon.jpg', alt: 'De Kerstkroon: kruidig biscuit, krokante rijstbodem, hazelnootcrémeux en hazelnootsoesjes.' },
  { name: 'Bûche Alaska', file: 'buche-alaska.jpg', alt: 'Bûche Alaska met framboos- en vanille-ijs, witte chocolade en meringueschuim.' },
  { name: 'Tiramisu', file: 'tiramisu.jpg', alt: 'Vier tiramisudesserts: twee klassiek en twee met pistache.' },
];
const base = '/nieuws/kerst-2026/';

export const metadata = { title: 'Onze kersttoppers 2026 | Strik', robots: { index: false, follow: false } };

export default function ChristmasHighlightsPage() {
  return (
    <StrikShell wide backHref="/nieuws">
      <StrikPageHeader title="Onze kersttoppers van 2026" icon={strikIcons.news} />
      <p className="mb-6 max-w-2xl text-sm leading-relaxed text-[#2b3e32]">
        Kerst met een Strik! Bekijk onze drie blikvangers. Tik op een foto om hem groot te openen.
      </p>
      <div className="grid items-start gap-5 md:grid-cols-3">
        {toppers.map((item, index) => (
          <a key={item.file} href={base + item.file} target="_blank" rel="noopener noreferrer" aria-label={`${item.name} groot bekijken (nieuw tabblad)`} className="overflow-hidden rounded-2xl bg-white shadow-sm transition hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d75a48]">
            <Image src={base + item.file} alt={item.alt} width={2250} height={4000} sizes="(max-width: 767px) 100vw, 33vw" priority={index === 0} className="h-auto w-full" />
          </a>
        ))}
      </div>
      <section id="bestellijst" className="mt-10 scroll-mt-6 rounded-2xl bg-white/90 p-4 sm:p-6">
        <h2 className="text-xl font-bold">De complete kerstbestellijst</h2>
        <p className="mb-5 mt-2 text-sm leading-relaxed text-[#5b6358]">Bestellen t/m dinsdag 22 december · afhalen of bezorgen op 24 december. Tik op een zijde om alle producten en prijzen te bekijken.</p>
        <div className="grid gap-5 lg:grid-cols-2">
          {[{ name: 'Voorkant', image: voorkant }, { name: 'Binnenkant', image: binnenkant }].map(item => (
            <a key={item.name} href={item.image.src} target="_blank" rel="noopener noreferrer" className="rounded-xl border border-[#c3d3bc] p-2 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d75a48]" aria-label={`${item.name} bestellijst groot bekijken (nieuw tabblad)`}>
              <Image src={item.image} alt={`${item.name} kerstbestellijst 2026 met assortiment, prijzen en bestelinformatie`} width={1754} height={1240} sizes="(max-width: 1023px) 100vw, 50vw" className="h-auto w-full rounded-lg" />
              <span className="mt-2 block text-center text-sm font-bold">{item.name} bekijken ↗</span>
            </a>
          ))}
        </div>
      </section>
    </StrikShell>
  );
}
