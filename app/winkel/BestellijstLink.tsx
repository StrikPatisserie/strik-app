import Link from 'next/link';
import { strikIcons } from '../StrikUI';

export default function BestellijstLink() {
  return <Link href="/winkel/kerst-bestellijst" className="my-4 inline-flex h-36 w-36 shrink-0 flex-col items-center justify-center gap-2 rounded-full border-2 border-[#a27a8e]/55 bg-[#fffaf0] text-[#49342d] shadow-sm transition hover:-translate-y-1 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#49342d] sm:h-40 sm:w-40">
    <span aria-hidden="true" className="h-9 w-9 bg-[#49342d]" style={{ mask: `url("${strikIcons.kerst}") center / contain no-repeat`, WebkitMask: `url("${strikIcons.kerst}") center / contain no-repeat` }} />
    <strong className="text-base tracking-wide">BESTELIJST</strong>
    <span className="text-xs text-[#76576a]">24 december</span>
  </Link>;
}
