"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

export default function AutoUpdateRefresh({ currentVersion }: { currentVersion: string }) {
  const pathname = usePathname();
  return pathname === "/" && currentVersion !== "development"
    ? <HomeUpdate currentVersion={currentVersion} />
    : null;
}

function HomeUpdate({ currentVersion }: { currentVersion: string }) {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function check() {
      if (pending || document.visibilityState !== "visible") return;
      pending = true;
      try {
        const response = await fetch("/api/app-version", { cache: "no-store", signal: controller.signal });
        if (response.ok) {
          const { version } = await response.json();
          if (!controller.signal.aborted) setAvailable(typeof version === "string" && !!version && version !== currentVersion);
        }
      } catch {
        // Check again when the home screen becomes visible or reconnects.
      } finally {
        pending = false;
      }
    }
    void check();
    const timer = window.setInterval(check, 30 * 60 * 1000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    window.addEventListener("focus", check);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      window.removeEventListener("focus", check);
    };
  }, [currentVersion]);

  return available ? <button type="button" className="fixed right-4 bottom-24 z-40 rounded-full bg-[#214631] px-4 py-2 font-bold text-white shadow md:bottom-4" onClick={() => window.location.reload()}>App bijwerken</button> : null;
}
