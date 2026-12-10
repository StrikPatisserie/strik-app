'use client';
import Image from 'next/image';
import { useId, useRef, useState } from 'react';
import styles from './shop.module.css';

const VIDEO = '/oud-en-nieuw/oliebollen-eigen-bakkerij-v1.mp4';
const POSTER = '/oud-en-nieuw/oliebollen-eigen-bakkerij-v1.jpg';

export default function BakeryVideo() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const descriptionId = useId();

  return <>
    <button type="button" className={styles.bakeryButton} aria-haspopup="dialog" onClick={() => {
      setOpen(true);
      dialog.current?.showModal();
    }}>
      <span className={styles.bakeryThumb}><Image src={POSTER} alt="" width={44} height={44} /><span aria-hidden="true">▶</span></span>
      <span>Zo bakken wij onze oliebollen<small>Een kijkje in onze eigen bakkerij · 8 sec.</small></span>
    </button>
    <dialog ref={dialog} className={styles.bakeryDialog} aria-labelledby={titleId} aria-describedby={descriptionId} onClose={() => setOpen(false)}>
      <header><div><span>VERS VAN STRIK</span><h2 id={titleId}>Uit onze eigen bakkerij</h2></div><button type="button" aria-label="Filmpje sluiten" onClick={() => dialog.current?.close()}>×</button></header>
      {open && <video className={styles.bakeryPlayer} width={720} height={900} controls autoPlay muted playsInline preload="none" poster={POSTER} aria-label="Onze bakkers keren de oliebollen tijdens het bakken. Daarna zie je de goudbruine, versgebakken oliebollen.">
        <source src={VIDEO} type="video/mp4" />
        Je browser kan dit filmpje niet afspelen. <a href={VIDEO}>Bekijk het filmpje</a>.
      </video>}
      <footer><p id={descriptionId}>Zelf gebakken, goudbruin en met liefde gemaakt.</p><button type="button" onClick={() => dialog.current?.close()}>Verder met bestellen →</button></footer>
    </dialog>
  </>;
}
