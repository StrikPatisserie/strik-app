"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { BIRTHDAY_END, BIRTHDAY_IDLE_MS, BIRTHDAY_START } from "./birthdayWindow";
import styles from "./birthdayScreensaver.module.css";

const photoUrl = "/api/productie/verjaardagsfoto";
const colors = ["#fed500", "#a27a8e", "#d75a48", "#fff9ec", "#55765b"];

export default function BirthdayScreensaver({ wallScreen }: { wallScreen: boolean }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const photoRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const photo = photoRef.current;
    if (!dialog || !photo || Date.now() >= BIRTHDAY_END) return;

    let lastActivity = Date.now();
    let pointer: { x: number; y: number } | undefined;
    let previewPending = new URLSearchParams(location.search).get("felicitatie") === "riekie";
    // A personal account only runs this in a tab explicitly opened for testing.
    if (!wallScreen && !previewPending) return;
    let screenLock: WakeLockSentinel | undefined;
    let requestingLock = false;
    let timer: ReturnType<typeof setTimeout>;
    const listeners = new AbortController();
    const capture = { capture: true, signal: listeners.signal };

    async function keepScreenOn() {
      if (!wallScreen || !navigator.wakeLock || requestingLock || (screenLock && !screenLock.released)) return;
      requestingLock = true;
      try {
        const lock = await navigator.wakeLock.request("screen");
        if (listeners.signal.aborted || document.hidden) await lock.release();
        else screenLock = lock;
      } catch {
        // Some devices control sleep themselves. The idle timer still runs.
      } finally {
        requestingLock = false;
      }
    }

    function sync() {
      if (!dialog || !photo) return;
      clearTimeout(timer);
      const now = Date.now();
      if (now >= BIRTHDAY_END) {
        if (dialog.open) dialog.close();
        void screenLock?.release().catch(() => {});
        photo.removeAttribute("src");
        listeners.abort();
        return;
      }
      if (now < BIRTHDAY_START) {
        timer = setTimeout(sync, Math.min(BIRTHDAY_START - now, 86400000));
        return;
      }
      if (!document.hidden) {
        void keepScreenOn();
        // Retry a failed load on the next appearance if the screen was offline.
        if (!photo.hasAttribute("src") || (photo.complete && !photo.naturalWidth && !dialog.open)) {
          photo.src = photoUrl;
        }
        if ((previewPending || now - lastActivity >= BIRTHDAY_IDLE_MS) && !dialog.open) {
          dialog.showModal();
          previewPending = false;
        }
      }
      const next = document.hidden || dialog.open ? BIRTHDAY_END : Math.min(BIRTHDAY_END, lastActivity + BIRTHDAY_IDLE_MS);
      timer = setTimeout(sync, Math.max(0, next - now));
    }

    function activity(event: Event) {
      if (!event.isTrusted) return;
      if (event.type === "pointermove") {
        const { clientX: x, clientY: y } = event as PointerEvent;
        // A changing board or a stationary touchscreen can repeat the same coordinates.
        if (pointer && Math.abs(x - pointer.x) < 2 && Math.abs(y - pointer.y) < 2) return;
        pointer = { x, y };
      }
      lastActivity = Date.now();
      if (!dialog?.open) return; // The existing timer will read the latest activity.
      event.stopImmediatePropagation();
      // Let the browser finish a tap on the modal and generate its click.
      if (event.type === "pointerdown" || event.type === "touchstart" ||
          (event.type === "pointermove" && (event as PointerEvent).buttons)) return;
      if (event.cancelable) event.preventDefault();
      dialog.close();
      sync();
    }

    for (const event of ["pointermove", "pointerdown", "touchstart", "click", "keydown", "wheel", "input"]) {
      window.addEventListener(event, activity, capture);
    }
    function visibility() {
      if (document.hidden && dialog?.open) dialog.close();
      sync();
    }
    document.addEventListener("visibilitychange", visibility, { signal: listeners.signal });
    window.addEventListener("pageshow", sync, { signal: listeners.signal });
    sync();
    return () => {
      clearTimeout(timer);
      listeners.abort();
      void screenLock?.release().catch(() => {});
      if (dialog.open) dialog.close();
    };
  }, [wallScreen]);

  return (
    <dialog ref={dialogRef} className={styles.screen} aria-labelledby="riekie-greeting">
      <div className={styles.poster}>
        <div className={styles.photoArea}>
          <div className={styles.print}>
            <div className={styles.portrait}>
              {/* A protected, date-limited image fetched only on the birthday. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img ref={photoRef} alt="Marieke met een groot confettikanon in de bakkerij" width="1500" height="2000" />
              <ConfettiBurst />
            </div>
          </div>
        </div>
        <div className={styles.message}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={styles.brand} src="/STRIK_LOGO_2021_BW.png" alt="Strik Patisserie" width="110" height="110" loading="lazy" />
          <h1 id="riekie-greeting"><span>Gefeliciteerd</span>{" "}<strong>Riekie!</strong></h1>
          <div className={styles.ribbon} aria-hidden="true"><i /><i /><i /></div>
        </div>
      </div>
      <button type="button" className={styles.close} aria-label="Terug naar de productieplanning">×</button>
    </dialog>
  );
}

// Both the opening and the emitter rotate and scale with the uncropped portrait.
function ConfettiBurst() {
  return (
    <div className={styles.spray} aria-hidden="true">
      {Array.from({ length: 82 }, (_, i) => {
        const angle = (-91 + (i * 37) % 70) * Math.PI / 180;
        const speed = 26 + (i * 19) % 52;
        const dx = Math.cos(angle) * speed;
        const dy = Math.sin(angle) * speed;
        const still = .09 + ((i * 11) % 70) / 100;
        return <i key={i} style={{
          "--color": colors[i % colors.length], "--angle": `${i * 17}deg`,
          "--delay": `${-.74 + (i % 11) * .091 - (i % 2) * 2.2}s`,
          "--apex-x": `${dx * .65}vmin`, "--apex-y": `${dy * .65}vmin`,
          "--fall-x": `${dx}vmin`, "--fall-y": `${dy * .4 + 30}vmin`,
          "--end-x": `${dx * 1.15}vmin`, "--end-y": `${dy * .25 + 75}vmin`,
          "--still-x": `${dx * still}vmin`, "--still-y": `${dy * still + 18 * still * still}vmin`,
        } as CSSProperties} />;
      })}
    </div>
  );
}
