import { StrikPageHeader, StrikShell, strikIcons } from "../../StrikUI";
import { requireAdminProfile } from "../../lib/auth/session";
import ChristmasLettersPreview from "./ChristmasLettersPreview";

export default async function ChristmasLettersPage({ searchParams }: {
  searchParams: Promise<{ medewerker?: string }>;
}) {
  const [profile, params] = await Promise.all([requireAdminProfile(), searchParams]);
  return (
    <StrikShell extraWide backHref="/management">
      <StrikPageHeader
        title="Kerstbrieven"
        icon={strikIcons.managementChristmasLetters}
      />
      <ChristmasLettersPreview accountId={profile.id} initialEmployeeId={params.medewerker || ""} />
    </StrikShell>
  );
}
