import { Suspense } from "react";
import { hasFullAccess } from "../lib/auth/access";
import { getCurrentProfile } from "../lib/auth/session";
import WeeklyReportCard from "./weekrapport/WeeklyReportCard";
import DepartmentHub from "../DepartmentHub";
import { strikIcons } from "../StrikUI";
import ManagementStatusSection from "./ManagementStatusSection";

const managementIconAppearance = {
  accent: "green" as const,
  iconBackground: "#c3d3bc",
  iconColor: "#111111",
};

const managementItems = [
  {
    href: "/management/betaalverzoeken",
    label: "Mollie",
    title: "Snel betaalverzoek",
    description: "E-mailadres, bedrag en versturen. Houd betalingen en openstaande verzoeken bij.",
    icon: strikIcons.managementCashCount,
    ...managementIconAppearance,
  },
  {
    href: "/management/urencontrole",
    label: "Tamigo",
    title: "Urencontrole",
    description: "Maandcontrole van rooster en geregistreerde uren, met voorstellen ter beoordeling.",
    icon: strikIcons.managementSchedule,
    ...managementIconAppearance,
  },
  {
    href: "/management/dashboard",
    label: "Personeel",
    title: "Loonkostenpercentage",
    description: "Omzet, gewerkte uren en loonkosten per winkel.",
    icon: strikIcons.managementLabor,
    ...managementIconAppearance,
  },
  {
    href: "/management/cijfers-evaluaties",
    label: "Evaluaties",
    title: "Cijfers & evaluaties",
    description: "Feestdagen, omzetnotities, assortiment en drukwerk.",
    icon: strikIcons.managementEvaluations,
    ...managementIconAppearance,
  },
  {
    href: "/management/gegevens/geld-tellen",
    label: "Kascontrole",
    title: "Geld tellen",
    description: "Dagcontroles, weekstortingen en maandrapport.",
    icon: strikIcons.managementCashCount,
    ...managementIconAppearance,
  },
  {
    href: "/management/gegevens",
    label: "Beheer",
    title: "Gegevens",
    description: "Agenda, aanbiedingen en nieuws.",
    icon: strikIcons.managementData,
    ...managementIconAppearance,
  },
  {
    href: "/management/rooster",
    label: "Tamigo",
    title: "Rooster",
    description: "Werkrooster en loonkosten.",
    icon: strikIcons.managementSchedule,
    ...managementIconAppearance,
  },
  {
    href: "/management/horeca-mailing",
    label: "Horeca",
    title: "Horecamailing",
    description: "Updates voor vaste horecaklanten.",
    icon: strikIcons.managementMailing,
    ...managementIconAppearance,
  },
  {
    href: "/management/kerstbrieven",
    label: "Personeel",
    title: "Kerstbrieven",
    description: "Persoonlijke notities, eerdere brieven en AI-hulp.",
    icon: strikIcons.managementChristmasLetters,
    ...managementIconAppearance,
  },
  {
    href: "/management/prijskaartjes",
    label: "Winkels",
    title: "Prijskaartjes",
    description: "Kaartjes maken, bewaren en printen op de Evolis.",
    icon: strikIcons.managementPriceCards,
    ...managementIconAppearance,
  },
  {
    href: "/management/winkelpresentatie",
    label: "Winkels",
    title: "Winkelpresentatie",
    description: "Bepaal per aanbieding de vaste plek in de winkel.",
    icon: strikIcons.winkel,
    ...managementIconAppearance,
  },
  {
    href: "/settings",
    label: "Beheer",
    title: "Gebruikers & app",
    description: "Accounts, rechten en app-instellingen beheren.",
    icon: strikIcons.managementUsers,
    ...managementIconAppearance,
  },
  {
    href: "/schoonmaak/overzicht",
    label: "IJssalons",
    title: "Schoonmaak",
    description: "Registraties per datum en locatie.",
    icon: strikIcons.managementCleaning,
    ...managementIconAppearance,
  },
];

export default async function ManagementPage() {
  const profile = await getCurrentProfile();
  return (
    <DepartmentHub
      eyebrow="Strik management"
      title="Management"
      description="Overzichten, brondata en beheer op één rustige plek."
      icon={strikIcons.management}
      items={managementItems}
      overview={hasFullAccess(profile) && <Suspense fallback={null}><WeeklyReportCard /></Suspense>}
    >
      <ManagementStatusSection />
    </DepartmentHub>
  );
}
