"use client";

import { folderPaymentLabel, type FolderPaymentMethod } from "./lib/businessFolderPayment";
import styles from "./BusinessFolderLogo.module.css";

export default function BusinessFolderPayment({ value, onChange, disabled = false }: {
  value: FolderPaymentMethod | "";
  onChange: (value: FolderPaymentMethod) => void;
  disabled?: boolean;
}) {
  return <fieldset className={styles.panel} disabled={disabled}>
    <legend>Hoe wil je betalen? *</legend>
    <div className={styles.choices}>
      {(["invoice", "store"] as const).map(method => <label key={method} className={styles.option}>
        <input type="radio" name="payment-method" value={method} required checked={value === method} onChange={() => onChange(method)} />
        <span><strong>{folderPaymentLabel(method)}</strong><small>{method === "invoice" ? "Je ontvangt een factuur voor je bestelling." : "Je rekent af in een van onze winkels."}</small></span>
      </label>)}
    </div>
  </fieldset>;
}
