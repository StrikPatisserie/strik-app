'use client';
import Image from 'next/image';
import { money, type Product } from './model';
import { productPresentation } from './productPresentation';
import styles from './shop.module.css';
export default function QuantityPicker({ products, quantities, onChange, disabled = false, prices = true, photos = false }: { products: Product[]; quantities: Record<string, number>; onChange: (quantities: Record<string, number>) => void; disabled?: boolean; prices?: boolean; photos?: boolean }) {
  return <div className={photos ? styles.productCards : styles.products}>{products.filter(p => p.active).map(p => {
    const presentation = productPresentation[p.id];
    return <div className={photos ? styles.productCard : styles.product} key={p.id}>
      {photos && presentation && <div className={`${styles.productImage} ${p.id === 'appelbeignet' ? styles.beignetImage : ''}`}><Image src={presentation.image} alt={p.name} fill sizes={p.id === 'appelbeignet' ? '(max-width: 700px) 400px, 800px' : '(max-width: 700px) 120px, 400px'} style={{ objectPosition: presentation.position }} /></div>}
      <div className={photos ? styles.productInfo : undefined}><strong>{p.name}</strong>{photos && presentation && <p>{presentation.description}</p>}{prices && <small>{p.priceCents === null ? 'Prijs volgt' : `${money(p.priceCents)} per stuk`}</small>}</div>
      <div className={styles.quantity}><button type="button" disabled={disabled || !(quantities[p.id] > 0)} aria-label={`Minder ${p.name}`} onClick={() => onChange({ ...quantities, [p.id]: Math.max(0, (quantities[p.id] || 0) - 1) })}>−</button>
        <input aria-label={`Aantal ${p.name}`} type="number" min="0" max={prices ? 999 : 100000} inputMode="numeric" disabled={disabled} value={quantities[p.id] || 0} onChange={e => onChange({ ...quantities, [p.id]: Math.max(0, Math.min(prices ? 999 : 100000, Math.floor(Number(e.target.value) || 0))) })} />
        <button type="button" disabled={disabled} aria-label={`Meer ${p.name}`} onClick={() => onChange({ ...quantities, [p.id]: Math.min(prices ? 999 : 100000, (quantities[p.id] || 0) + 1) })}>+</button></div>
    </div>;
  })}</div>;
}
