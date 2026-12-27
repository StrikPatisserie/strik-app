'use client';

import { useEffect, useId, useRef } from 'react';
import styles from './shop.module.css';

export const REGULAR_WEBSHOP_URL = 'https://strik-patisserie.nl/webshop';

export default function WebshopExitDialog({ warnAboutOrder, onClose }: {
  warnAboutOrder: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const element = dialog.current!;
    const previousFocus = document.activeElement;
    element.showModal();
    heading.current?.focus();
    return () => {
      element.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus();
    };
  }, []);

  return <dialog ref={dialog} className={styles.reviewDialog} aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className={styles.reviewHeading}>
      <span>STRIK PATISSERIE</span>
      <h2 id={titleId} ref={heading} tabIndex={-1}>Naar de gewone webshop?</h2>
    </header>
    <div className={`${styles.reviewBody} ${styles.webshopExitBody}`}>
      <div id={descriptionId}>
        <p>De gewone webshop opent in een <strong>nieuw tabblad</strong>. Bestellingen in beide webshops staan los van elkaar; je oliebollenmandje gaat niet mee.</p>
        {warnAboutOrder && <p><strong>Je oliebollen zijn nog niet besteld.</strong> Rond je bestelling hier apart af. Laat dit tabblad open: bij sluiten of vernieuwen kunnen je mandje en ingevulde gegevens verdwijnen.</p>}
      </div>
      <div className={styles.reviewActions}>
        <a className={`${styles.reviewConfirm} ${styles.webshopExitConfirm}`} href={REGULAR_WEBSHOP_URL} target="_blank" rel="noopener noreferrer" onClick={onClose}>Open gewone webshop <span aria-hidden="true">↗</span></a>
        <button type="button" className={styles.reviewBack} onClick={onClose}>Blijf bij de oliebollen</button>
      </div>
    </div>
  </dialog>;
}
