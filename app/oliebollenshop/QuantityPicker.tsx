'use client';
import { money, type Product } from './model';
import styles from './shop.module.css';
export default function QuantityPicker({ products, quantities, onChange, disabled = false, prices = true }: { products: Product[]; quantities: Record<string, number>; onChange: (quantities: Record<string, number>) => void; disabled?: boolean; prices?: boolean }) {
  return <div className={styles.products}>{products.filter(p => p.active).map(p => <div className={styles.product} key={p.id}>
    <div><strong>{p.name}</strong>{prices && <small>{p.priceCents === null ? 'Prijs volgt' : `${money(p.priceCents)} per stuk`}</small>}</div>
    <div className={styles.quantity}><button type="button" disabled={disabled || !(quantities[p.id] > 0)} aria-label={`Minder ${p.name}`} onClick={() => onChange({ ...quantities, [p.id]: Math.max(0, (quantities[p.id] || 0) - 1) })}>−</button>
      <input aria-label={`Aantal ${p.name}`} type="number" min="0" max={prices ? 999 : 100000} inputMode="numeric" disabled={disabled} value={quantities[p.id] || 0} onChange={e => onChange({ ...quantities, [p.id]: Math.max(0, Math.min(prices ? 999 : 100000, Math.floor(Number(e.target.value) || 0))) })} />
      <button type="button" disabled={disabled} aria-label={`Meer ${p.name}`} onClick={() => onChange({ ...quantities, [p.id]: Math.min(prices ? 999 : 100000, (quantities[p.id] || 0) + 1) })}>+</button></div>
  </div>)}</div>;
}
