"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import {useEffect, useRef, useState} from "react";
import {strikIcons} from "../../StrikUI";
import styles from "./Dagstart.module.css";

const KratOverzicht = dynamic(() => import("../../bezorgers/KratOverzicht"));
const mapImage = "/magazijn/verpakking/strik-magazijn-plattegrond-infographic.svg";
export type Naslag = "kratten" | "havelaar";

function HavelaarPlattegrond({onClose}: {onClose: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoomed, setZoomed] = useState(false);
  useEffect(() => { dialog.current?.showModal(); }, []);

  return <dialog ref={dialog} className={styles.mapDialog} aria-labelledby="havelaar-title" onClose={onClose}>
    <header>
      <h2 id="havelaar-title">Dozenplattegrond</h2>
      <button type="button" aria-label={zoomed ? "Uitzoomen" : "Inzoomen"} title={zoomed ? "Uitzoomen" : "Inzoomen"}
        onClick={() => setZoomed(!zoomed)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
          <circle cx="10.5" cy="10.5" r="7"/><path d="m16 16 5 5M7.5 10.5h6"/>{!zoomed && <path d="M10.5 7.5v6"/>}
        </svg>
      </button>
      <button type="button" aria-label="Sluiten" title="Sluiten" onClick={() => dialog.current?.close()}>×</button>
    </header>
    <div className={styles.mapViewport} data-zoomed={zoomed || undefined} tabIndex={0} role="region" aria-label="Magazijnplattegrond">
      <Image src={mapImage} alt="Magazijnstellingen met de doosnamen en artikelnummers op hun vaste plek" width={842} height={595} unoptimized loading="eager"/>
    </div>
  </dialog>;
}

export default function DagstartNaslag({initialPanel}: {initialPanel?: Naslag}) {
  const [panel, setPanel] = useState(initialPanel);
  const crateButton = useRef<HTMLButtonElement>(null);
  const havelaarButton = useRef<HTMLButtonElement>(null);

  function close() {
    const trigger = panel === "kratten" ? crateButton : havelaarButton;
    setPanel(undefined);
    trigger.current?.focus({preventScroll: true});
  }

  return <div className={styles.referenceButtons}>
    <button ref={crateButton} type="button" aria-label="Kratten per adres" title="Kratten per adres"
      aria-haspopup="dialog" onClick={() => setPanel("kratten")}>
      <Image src={strikIcons.kratten} alt="" width={40} height={40} unoptimized className={styles.breadCrate}/>
    </button>
    <button ref={havelaarButton} type="button" aria-label="Havelaar · dozenplattegrond" title="Havelaar · dozenplattegrond"
      aria-haspopup="dialog" onClick={() => setPanel("havelaar")}>
      <Image src="/magazijn/verpakking/havelaar.ico" alt="" width={26} height={26} unoptimized/>
    </button>
    {panel === "kratten" && <KratOverzicht onClose={close}/>}
    {panel === "havelaar" && <HavelaarPlattegrond onClose={close}/>}
  </div>;
}
