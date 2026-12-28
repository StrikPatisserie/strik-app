import { piecesPerCrate } from '../model';
import { tripLoad } from './shopTrips';
import styles from './business.module.css';

type Props = {
  product: string; label: string; value: string; disabled: boolean; required?: boolean;
  onChange: (value: string) => void;
};

export default function TripQuantity({ product, label, value, disabled, required = false, onChange }: Props) {
  const capacity = piecesPerCrate(product);
  if (!capacity) return <small>Geen kratinhoud ingesteld.</small>;
  const pieces = Number(value);
  const max = Math.floor(100000 / capacity) * capacity;
  const load = tripLoad(product, pieces);
  return <div className={styles.pieceField}>
    <div className={styles.pieceControls}>
      <input type="number" inputMode="numeric" min={required ? 1 : 0} max={max} step="1" required={required}
        aria-label={label} placeholder="0" value={value} disabled={disabled}
        onFocus={e=>e.currentTarget.select()} onChange={e=>onChange(e.target.value)}/>
      {[capacity/2, capacity].map(n=><button type="button" key={n} disabled={disabled || !tripLoad(product,pieces+n)}
        aria-label={label+' plus '+n+' stuks'} onClick={()=>onChange(String(pieces+n))}>
        {n===capacity ? '+1 krat' : '+½ krat'}
      </button>)}
    </div>
    <output>{load?.label ?? (pieces ? 'Controleer het aantal' : capacity+' per krat')}</output>
  </div>;
}
