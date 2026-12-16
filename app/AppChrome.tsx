"use client";

import { usePathname } from "next/navigation";
import BottomNav from "./BottomNav";
import LogoutButton from "./LogoutButton";
import NotificationMonitor from "./NotificationMonitor";
import WeddingAppointmentMonitor from "./winkel/WeddingAppointmentMonitor";
import WinkelSidebar from "./WinkelSidebar";
import type { FeatureVisibilitySettings } from "./featureVisibility";
import type { UserProfile } from "./lib/supabase/types";

export default function AppChrome({
  children,
  featureVisibility,
  profile,
}: Readonly<{
  children: React.ReactNode;
  featureVisibility: FeatureVisibilitySettings;
  profile: UserProfile | null;
}>) {
  const pathname = usePathname();
  const isProductionPreview = process.env.NODE_ENV === "development" && (pathname === "/preview/productie" || pathname === "/preview/productie/live" || pathname === "/preview/persoonlijk");
  const isProductionWorkspace = pathname === "/bakkerij/productie" || pathname.startsWith("/bakkerij/productie/");
  const isAuthArea =
    pathname === "/login" ||
    pathname === "/reset-password" ||
    pathname === "/update-password" ||
    pathname.startsWith("/auth/");
  const isPrintArea =
    pathname === "/bakkerij/logistiek/arend-print" ||
    pathname === "/management/prijskaartjes/print";
  const isPublicCampaign =
    pathname === "/sint-voor-bedrijven" ||
    pathname === "/kerst-voor-bedrijven" ||
    pathname === "/lettershop" ||
    pathname === "/oliebollenshop" ||
    pathname === "/menu-preview" ||
    pathname === "/zakelijk" ||
    pathname === "/zakelijk/voorbeeld" ||
    pathname === "/bruidstaart" ||
    pathname === "/bruidstaart/afspraak" ||
    pathname === "/bruidstaarten/agenda/voorbeeld" ||
    pathname === "/bruidstaarten/agenda/voorbeeld/bevestiging" ||
    pathname === "/bruidstaarten/voorbeeld";
  const isWelcomeArea = pathname === "/";
  if (process.env.NODE_ENV === "development" && pathname === "/preview/oliebollen") return <>{children}</>;
  if (process.env.NODE_ENV === "development" && (pathname === "/preview/b2b-productie" || pathname === "/preview/b2b-invoer")) return <>{children}</>;
  if (pathname === "/persoonlijk/mini") return <>{children}</>;

  if (isAuthArea || isPrintArea || isPublicCampaign || isProductionPreview || isProductionWorkspace) {
    return <>{!isAuthArea && !isPrintArea && pathname !== "/menu-preview" && <WeddingAppointmentMonitor key={profile?.id || "guest"} profile={profile} />}{children}</>;
  }

  return (
    <>
      {profile?.role !== "bezorger" && <NotificationMonitor />}
      <WeddingAppointmentMonitor key={profile?.id || "guest"} profile={profile} />
      <LogoutButton profile={profile} />
      <div data-app-frame className="app-frame min-h-dvh">
        <div className="flex min-h-dvh flex-row">
          <WinkelSidebar
            profile={profile}
            featureVisibility={featureVisibility}
          />

          <main
            data-app-content
            className={`relative min-w-0 flex-1 overflow-x-clip pb-[calc(5.75rem+env(safe-area-inset-bottom))] md:pb-0 ${isWelcomeArea ? "bg-[#c3d3bc]" : ""}`}
          >
            {children}
          </main>
        </div>
      </div>
      <BottomNav key={pathname} profile={profile} featureVisibility={featureVisibility} />
    </>
  );
}
