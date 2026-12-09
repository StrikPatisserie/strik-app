import BestellijstLink from './BestellijstLink';
import { canViewOrders } from './kerst-bestellijst/access';
import LentEmballageNotice from "./LentEmballageNotice";
import { canReceiveLentEmballage } from "./lentEmballage";
import Link from "next/link";
import LokaalVerhaalAccess from "./LokaalVerhaalAccess";
import PersoonlijkeNootLink from "./PersoonlijkeNootLink";
import CompactStaffOverview from "../CompactStaffOverview";
import DepartmentHub from "../DepartmentHub";
import { strikIcons } from "../StrikUI";
import { canAccessStorePresentation, filterAllowedItems } from "../lib/auth/access";
import { getCurrentProfile } from "../lib/auth/session";

const winkelItems = [
  {
    href: "/winkel/oliebollen/bestellen",
    title: "Oliebollen bestellen",
    description: "Winkelshop: voer een bestelling samen met de klant in.",
    icon: strikIcons.winkel,
    accent: "yellow" as const,
  },
  {
    href: "/winkel/oliebollen",
    title: "Oliebollen afhalen",
    description: "31 december: alle bestellingen zoeken en met één klik meegeven.",
    icon: strikIcons.winkel,
    accent: "yellow" as const,
  },
  {
    href: "/winkel/presentatie",
    title: "Winkelpresentatie",
    description: "Bekijk waar de aanbieding deze week hoort te staan.",
    icon: strikIcons.winkel,
    accent: "yellow" as const,
  },
  {
    href: "/winkel/haccp",
    title: "HACCP & werkplannen",
    description: "Openen, afsluiten, schoonmaak en registraties.",
    icon: strikIcons.cleaning,
    accent: "green" as const,
  },
  {
    href: "/bruidstaarten",
    title: "Bruidstaarten",
    description: "Afspraken, studio en inspiratie voor klanten.",
    icon: strikIcons.bruidstaart,
    accent: "coral" as const,
  },
  {
    href: "/info",
    title: "Documenten",
    description: "Handleidingen en praktische informatie voor de winkels.",
    icon: strikIcons.info,
    accent: "yellow" as const,
  },
];

export const dynamic = "force-dynamic";

export default async function WinkelPage() {
  const profile = await getCurrentProfile();
  const storeScopedItems = winkelItems.filter(
    (item) =>
      item.href !== "/winkel/presentatie" ||
      canAccessStorePresentation(profile)
  );
  const visibleItems = filterAllowedItems(storeScopedItems, profile);

  return (
    <DepartmentHub
      eyebrow="Strik winkels"
      title="Winkel"
      description="Alles voor de werkdag in de winkel, rustig bij elkaar."
      icon={strikIcons.winkel}
      items={visibleItems}
      toolbar={canReceiveLentEmballage(profile) ? <LentEmballageNotice /> : undefined}
    >
      {canViewOrders(profile) && <BestellijstLink />}
      <div className="mt-1 px-1">
        <Link
          href="/sint-voor-bedrijven"
          className="inline-flex min-h-10 items-center gap-2 rounded-sm text-sm font-medium text-[#65594e] underline decoration-[#65594e]/35 underline-offset-4 transition hover:text-[#49342d] hover:decoration-current focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#49342d]"
        >
          Sinterklaas- &amp; kerstfolder <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="flex flex-wrap items-center gap-5"><LokaalVerhaalAccess profile={profile}/><PersoonlijkeNootLink/></div>
      <section>
        <CompactStaffOverview />
      </section>
    </DepartmentHub>
  );
}
