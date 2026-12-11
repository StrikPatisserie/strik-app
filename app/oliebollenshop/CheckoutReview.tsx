'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { money, pickupDateLabel, pickupDateOf, PICKUP_COMMITMENT_TEXT, SHOPS, SLOTS, type OrderInput, type OrderLine } from './model';
import styles from './shop.module.css';

export type CheckoutSummary = { order: OrderInput; lines: OrderLine[]; total: number };

export default function CheckoutReview({ summary, store, year, busy, retry, error, onBack, onConfirm }: {
  summary: CheckoutSummary; store: string; year: number; busy: boolean; retry: boolean; error: string;
  onBack: () => void; onConfirm: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const titleId = useId();
  const [accepted, setAccepted] = useState(false);
  const shop = SHOPS.find(s => s.id === store);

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

  return <dialog ref={dialog} className={styles.reviewDialog} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); if (!busy) onBack(); }}>
    <form className={styles.reviewForm} onSubmit={event => { event.preventDefault(); if (accepted && !busy) onConfirm(); }}>
      <header className={styles.reviewHeading}>
        <span>BIJNA OUD &amp; NIEUW <span aria-hidden="true">✦</span></span>
        <h2 id={titleId} ref={heading} tabIndex={-1}>Klopt alles?</h2>
      </header>
      <div className={styles.reviewBody}>
        <div className={styles.reviewPickup}>
          <p><strong>{shop?.name}</strong><br />{shop?.address}</p>
          <p><strong>{pickupDateLabel(pickupDateOf(summary.order, year))}</strong><br />{SLOTS.find(s => s.id === summary.order.slot)?.label}</p>
        </div>
        <div className={styles.reviewLines} aria-label="Je bestelling">
          {summary.lines.map(line => <div key={line.productId}>
            <span>{line.quantity} × {line.name}{line.freeQuantity > 0 && <small>{line.paidQuantity} betaald + {line.freeQuantity} gratis</small>}</span>
            <strong>{money(line.paidQuantity * line.priceCents)}</strong>
          </div>)}
          <div className={styles.reviewTotal}><span>Te betalen bij afhalen<small>Inclusief btw</small></span><strong>{money(summary.total)}</strong></div>
        </div>
        <p className={styles.reviewContact}><strong>{summary.order.name}</strong><br />{summary.order.email} · {summary.order.phone}</p>
        <label className={styles.reviewConsent}>
          <input type="checkbox" required checked={accepted} disabled={busy} onChange={event => setAccepted(event.target.checked)} />
          <span>{PICKUP_COMMITMENT_TEXT}</span>
        </label>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <div className={styles.reviewActions}>
          <button type="submit" className={styles.reviewConfirm} disabled={!accepted || busy}>{busy ? 'Bestelling wordt opgeslagen…' : retry ? 'Dezelfde bestelling opnieuw proberen' : `Definitief bestellen · ${money(summary.total)}`}</button>
          <button type="button" className={styles.reviewBack} disabled={busy} onClick={onBack}>{retry ? 'Sluiten' : 'Nog iets aanpassen'}</button>
        </div>
      </div>
    </form>
  </dialog>;
}
