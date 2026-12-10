import Link from 'next/link';

export default function OliebollenLink({ store = '' }: { store?: string }) {
  return <Link href={`/winkel/oliebollen${store ? `?winkel=${encodeURIComponent(store)}` : ''}`} className="my-4 inline-flex h-36 w-36 shrink-0 flex-col items-center justify-center gap-2 rounded-full border-2 border-[#a27a8e]/55 bg-[#fffaf0] text-[#49342d] shadow-sm transition hover:-translate-y-1 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#49342d] sm:h-40 sm:w-40">
    <span aria-hidden="true" className="h-9 w-9 bg-[#49342d]" style={{ mask: 'url("/evaluation-icons/oud-en-nieuw.svg") center / contain no-repeat', WebkitMask: 'url("/evaluation-icons/oud-en-nieuw.svg") center / contain no-repeat' }} />
    <strong className="text-base tracking-wide">OLIEBOLLEN</strong>
    <span className="text-xs text-[#76576a]">Afhalen & bestellen</span>
  </Link>;
}
