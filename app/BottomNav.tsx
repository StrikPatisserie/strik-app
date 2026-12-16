"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { strikIcons } from "./StrikUI";
import {
  filterVisibleMainNavigationItems,
  type FeatureVisibilitySettings,
} from "./featureVisibility";
import { filterAllowedItems } from "./lib/auth/access";
import type { UserProfile } from "./lib/supabase/types";

const items = [
  { href: "/", label: "Home", icon: "/strik-logo.png" },
  { href: "/feestdagen", label: "Feestdagen", icon: strikIcons.feestdagen },
  { href: "/winkel", label: "Winkel", icon: strikIcons.winkel },
  { href: "/ijs", label: "IJssalons", icon: strikIcons.ijs },
  { href: "/bezorgers", label: "Bezorgers", icon: strikIcons.bezorgers },
  { href: "/bakkerij/logistiek", label: "Logistiek", icon: strikIcons.logistiek },
  { href: "/bakkerij/productie", label: "STRAK gepland", icon: strikIcons.productie },
  { href: "/management", label: "Management", icon: strikIcons.management },
  { href: "/persoonlijk", label: "Mijn to-do’s", icon: strikIcons.personalTodo },
];

function isLogistiekPath(pathname: string) {
  return (
    pathname === "/bakkerij/logistiek" ||
    pathname.startsWith("/bakkerij/logistiek/") ||
    pathname === "/magazijn/verpakking" ||
    pathname.startsWith("/magazijn/verpakking/")
  );
}

function isWinkelPath(pathname: string) {
  return (
    pathname === "/winkel" ||
    pathname.startsWith("/winkel/") ||
    pathname.startsWith("/info") ||
    pathname.startsWith("/bruidstaarten")
  );
}

function isIjsPath(pathname: string) {
  return (
    pathname === "/ijs" ||
    pathname.startsWith("/ijs/") ||
    pathname === "/schoonmaak" ||
    (pathname.startsWith("/schoonmaak/") &&
      !pathname.startsWith("/schoonmaak/overzicht"))
  );
}

function isManagementPath(pathname: string) {
  return (
    pathname === "/management" ||
    pathname.startsWith("/management/") ||
    pathname === "/settings" ||
    pathname.startsWith("/settings/") ||
    pathname === "/schoonmaak/overzicht"
  );
}

function isActivePath(pathname: string, href: string) {
  if (href === "/") return pathname === "/";
  if (href === "/winkel") return isWinkelPath(pathname);
  if (href === "/ijs") return isIjsPath(pathname);
  if (href === "/bakkerij/logistiek") return isLogistiekPath(pathname);
  if (href === "/bakkerij/productie") {
    return (
      (pathname === "/bakkerij" || pathname.startsWith("/bakkerij/")) &&
      !isLogistiekPath(pathname)
    );
  }
  if (href === "/feestdagen") {
    return pathname === "/kraamrekenaar" ||
      ["/feestdagen", "/sinterklaas", "/kerst", "/vierdaagse"].some(path => pathname === path || pathname.startsWith(`${path}/`));
  }
  if (href === "/management") return isManagementPath(pathname);

  return pathname === href || pathname.startsWith(`${href}/`);
}

export default function BottomNav({
  featureVisibility,
  profile,
}: Readonly<{
  featureVisibility: FeatureVisibilitySettings;
  profile: UserProfile | null;
}>) {
  const pathname = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const visibleItems = filterAllowedItems(
    filterVisibleMainNavigationItems(items, featureVisibility),
    profile
  );

  const orderedItems = [
    ...visibleItems.filter(item => item.href !== "/bakkerij/productie"),
    ...visibleItems.filter(item => item.href === "/bakkerij/productie"),
  ];
  const hasMore = orderedItems.length > 4;
  const shortcuts = hasMore ? orderedItems.slice(0, 3) : orderedItems;
  const moreItems = hasMore ? orderedItems.slice(3) : [];
  const activeMore = moreItems.some(item => isActivePath(pathname, item.href));

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 48rem)");
    function closeOnDesktop() {
      if (desktop.matches) menu.current?.close();
    }
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  function navLink(item: typeof items[number], inMenu = false) {
    const active = isActivePath(pathname, item.href);
    const iconSize = inMenu ? "h-6 w-6" : "h-8 w-8";
    const mask = `url("${item.icon}") center / contain no-repeat`;
    return (
      <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined}
        onClick={inMenu ? () => menu.current?.close() : undefined}
        className={`flex min-w-0 items-center rounded-xl font-bold ${active ? "text-[#d75a48]" : "text-[#49342d]"} ${inMenu
          ? "min-h-12 gap-3 px-3 text-sm"
          : "min-h-16 flex-1 flex-col justify-center gap-1 px-1 text-center text-[0.625rem]"}`}>
        <span aria-hidden="true" className={`${iconSize} shrink-0 ${active ? "bg-[#d75a48]" : "bg-black"}`}
          style={{ mask, WebkitMask: mask }} />
        <span className="leading-tight">{item.label}</span>
      </Link>
    );
  }

  return (
    <nav data-mobile-nav aria-label="Hoofdnavigatie"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#e8e4de] bg-white px-2 pt-1.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] md:hidden">
      <div className="flex items-stretch gap-1">
        {shortcuts.map(item => navLink(item))}
        {hasMore && <button type="button" aria-haspopup="dialog" aria-controls="mobile-menu" onClick={() => menu.current?.showModal()}
          className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-1 rounded-xl text-[0.625rem] font-bold ${activeMore ? "text-[#d75a48]" : "text-[#49342d]"}`}>
          <span aria-hidden="true" className={`flex h-8 items-center text-[1.65rem] ${activeMore ? "text-[#d75a48]" : "text-black"}`}>···</span>Meer
        </button>}
      </div>
      {hasMore && <dialog id="mobile-menu" ref={menu} aria-labelledby="mobile-menu-title"
        onClick={event => { if (event.target === event.currentTarget) menu.current?.close(); }}
        className="fixed inset-x-0 bottom-0 top-auto mx-auto mb-0 max-h-[85dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-2xl bg-white text-[#49342d] shadow-xl backdrop:bg-black/35">
        <div className="p-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between border-b border-[#e8e4de] px-3">
            <h2 id="mobile-menu-title" className="text-base font-bold">Meer</h2>
            <button type="button" onClick={() => menu.current?.close()} className="min-h-12 px-2 text-sm">Sluiten</button>
          </div>
          <div className="mt-1 grid">{moreItems.map(item => navLink(item, true))}</div>
        </div>
      </dialog>}
    </nav>
  );
}
