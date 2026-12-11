import { StrikShell } from "../StrikUI";
import { requireCurrentProfile } from "../lib/auth/session";
import { hasFullAccess, canAccessPath } from "../lib/auth/access";
import { getSeasons } from "./server";
import { amsterdamYear } from "./model";
import { getHolidaySelection } from "./visibility.server";
import HolidayOverview from "./HolidayOverview";

export const dynamic = "force-dynamic";

export default async function FeestdagenPage({ searchParams }: { searchParams: Promise<{ jaar?: string }> }) {
  const profile = await requireCurrentProfile();
  const params = await searchParams;
  const year = /^20\d{2}$/.test(params.jaar || "") ? Number(params.jaar) : amsterdamYear();
  const seasons = await getSeasons();
  const { ids } = await getHolidaySelection(seasons, year);
  const years = Array.from(new Set([amsterdamYear() + 1, amsterdamYear(), year, ...seasons.map(s => s.year)])).sort((a, b) => b - a);
  return <StrikShell extraWide><HolidayOverview
    ids={ids}
    year={year}
    years={years}
    editions={seasons.filter(s => s.year === year)}
    manager={hasFullAccess(profile)}
    b2bSeasons={ids.filter(id => (id === "sint" || id === "kerst") && canAccessPath(profile, id === "sint" ? "/sinterklaas/b2b" : "/kerst/b2b"))}
    mailingSeasons={ids.filter(id => (id === "sint" || id === "kerst") && canAccessPath(profile, id === "sint" ? "/sinterklaas/mailing" : "/kerst/mailing"))}
  /></StrikShell>;
}
