import Link from 'next/link';
import { getPickupIpadStoreId } from '../lib/auth/access';
import type { UserProfile } from '../lib/supabase/types';
import { localDate, pickupDates, SHOPS } from '../oliebollenshop/model';

export default function OliebollenAfhalenLink({ profile, home = false }: { profile: UserProfile | null; home?: boolean }) {
  const shop = SHOPS.find(s => s.id === getPickupIpadStoreId(profile));
  const today = localDate();
  if (!profile?.active || !shop || !pickupDates(Number(today.slice(0, 4))).includes(today)) return null;
  const button = 'inline-flex min-h-16 items-center gap-3 rounded-2xl py-3 pl-4 pr-5 text-[#132337] shadow-sm transition hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-4';
  return <div className="my-4 flex flex-wrap gap-3">
    <Link href={home ? '/winkel/oliebollen/afhalen?van=start' : '/winkel/oliebollen/afhalen'}
      className={button + ' bg-[#fed500]'}>
      <span aria-hidden="true" className="h-9 w-9 shrink-0 bg-current" style={{ mask: 'url("/evaluation-icons/oud-en-nieuw.svg") center / contain no-repeat', WebkitMask: 'url("/evaluation-icons/oud-en-nieuw.svg") center / contain no-repeat' }} />
      <span className="grid gap-0.5">
        <strong className="text-lg font-black leading-tight">Oliebollen afhalen</strong>
        <span className="text-sm font-semibold">{shop.name} · Afvinken</span>
      </span>
      <span aria-hidden="true" className="ml-1 text-xl font-black">→</span>
    </Link>
    <Link href={home ? '/winkel/oliebollen/afhalen?telling=1&van=start' : '/winkel/oliebollen/afhalen?telling=1'}
      className={button + ' border border-[#aebba7] bg-white'}>
      <span className="grid gap-0.5">
        <strong className="text-lg font-black leading-tight">Retouren &amp; tekorten</strong>
        <span className="text-sm font-semibold">{shop.name} · Oliebollen</span>
      </span>
      <span aria-hidden="true" className="ml-1 text-xl font-black">→</span>
    </Link>
    <Link href={home ? '/winkel/oliebollen/afhalen?nieuw=1&van=start' : '/winkel/oliebollen/afhalen?nieuw=1'}
      className={button + ' border border-[#aebba7] bg-white'}>
      <span className="grid gap-0.5">
        <strong className="text-lg font-black leading-tight">Bestelling invoeren</strong>
        <span className="text-sm font-semibold">{shop.name} · Oliebollen</span>
      </span>
      <span aria-hidden="true" className="ml-1 text-xl font-black">＋</span>
    </Link>
  </div>;
}
