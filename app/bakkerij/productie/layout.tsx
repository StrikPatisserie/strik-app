import type { ReactNode } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireCurrentProfile } from "@/app/lib/auth/session";
import { hasFullAccess, canManageProduction, isBakeryScreenAccount, canManageScreenMessages } from "@/app/lib/auth/access";
import { ProductionSessionProvider } from "@/app/productie/ProductionSession";
import { productionDepartments } from "@/app/productie/access";
import BirthdayScreensaver from "@/app/productie/BirthdayScreensaver";
import { BIRTHDAY_END } from "@/app/productie/birthdayWindow";
import "@/app/productie/production-surfaces.css";
export const metadata: Metadata = { title: "STRAK gepland", icons: { icon: "/strak-gepland/mark.svg", apple: "/strak-gepland/apple-touch-icon.png" }, robots: { index: false, follow: false } };
export default async function ProductionLayout({children}:{children:ReactNode}) {
  const profile=await requireCurrentProfile();
  if(!productionDepartments(profile).length) notFound();
  const wallScreen = isBakeryScreenAccount(profile);
  // This authenticated server layout checks the campaign deadline at request time.
  // eslint-disable-next-line react-hooks/purity
  const showBirthday = Date.now() < BIRTHDAY_END && (wallScreen || canManageScreenMessages(profile));
  return <ProductionSessionProvider value={{accountId:profile.id,canManage:canManageProduction(profile),canManageData:hasFullAccess(profile),departments:productionDepartments(profile)}}><div data-production-workspace>{children}</div>
    {showBirthday && <BirthdayScreensaver wallScreen={wallScreen} />}
  </ProductionSessionProvider>;
}
