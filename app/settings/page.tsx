import Link from "next/link";
import { StrikPageHeader, StrikShell, strikIcons } from "../StrikUI";
import { getAllProfilesForAdmin, requireAdminProfile } from "../lib/auth/session";
import { getFeatureVisibilitySettings } from "../lib/appSettings";
import { getSeasons } from "../feestdagen/server";
import { amsterdamYear } from "../feestdagen/model";
import { getHolidaySelection } from "../feestdagen/visibility.server";
import HolidaySelectionForm from "./app/HolidaySelectionForm";
import AppSettingsClient from "./app/AppSettingsClient";
import UsersAdminClient from "./users/UsersAdminClient";

export const dynamic = "force-dynamic";
const sections = [
  { id: "gebruikers", label: "Gebruikersrollen", href: "/settings" },
  { id: "feestdagen", label: "Feestdagen", href: "/settings?tab=feestdagen" },
  { id: "app", label: "App-menu", href: "/settings?tab=app" },
];

export default async function SettingsPage({ searchParams }: {
  searchParams: Promise<{ user?: string; tab?: string }>;
}) {
  await requireAdminProfile();
  const { user, tab } = await searchParams;
  const current = (!user && sections.find(s => s.id === tab)?.id) || "gebruikers";
  return <StrikShell wide>
    <StrikPageHeader title="Gebruikers & app" icon={strikIcons.management} tone="light" />
    <nav aria-label="Instellingen" className="mb-4 flex flex-wrap gap-1">
      {sections.map(s => <Link key={s.id} href={s.href} aria-current={current === s.id ? "page" : undefined}
        className={`rounded-lg px-3 py-2 text-sm font-bold ${current === s.id ? "bg-[#49342d] text-white" : "bg-white text-[#49342d]"}`}>{s.label}</Link>)}
    </nav>
    {current === "feestdagen" ? <HolidaySelectionForm {...await getHolidaySelection(await getSeasons(), amsterdamYear())} />
      : current === "app" ? <AppSettingsClient featureVisibility={await getFeatureVisibilitySettings()} />
      : <UsersAdminClient profiles={await getAllProfilesForAdmin()} initialProfileId={user} />}
  </StrikShell>;
}
