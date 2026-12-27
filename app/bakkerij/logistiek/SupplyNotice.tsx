import { splitOliebollenSupplies } from './roadRouting';
import styles from './SupplyNotice.module.css';

export function SupplyNotice({ labels }: { labels: string[] }) {
  if (!labels.length) return null;
  return <span className={styles.notice}>
    <span className={styles.icon} aria-hidden="true">!</span>
    <span>OOK MEEGEVEN · {labels.join(' · ')}</span>
  </span>;
}

export function OliebollenNote({ note }: { note: string }) {
  const { text, supplies } = splitOliebollenSupplies(note);
  return <>{text}<SupplyNotice labels={supplies} /></>;
}
