import { useState, type FormEvent } from 'react';
import { piecesPerCrate } from '../model';
import { deliveryAmounts, isGennep, planned, plannedSupplies, splitRoundAmounts, supplyLabels, ZERO, type Amounts, type Round } from './rounds';
import styles from './business.module.css';

const products = [
  {id:'rozijnen',name:'Met rozijnen'},
  {id:'naturel',name:'Zonder rozijnen'},
  {id:'appelbeignet',name:'Appelbeignets'},
] as const;

export default function SplitRoundForm({round,newRound,busy,save,close}: {
  round:Round;newRound:number;busy:boolean;save:(amounts:Amounts)=>void;close:()=>void;
}) {
  const [counts,setCounts] = useState<Amounts>({...ZERO});
  const crates = isGennep(round.company);
  const unit = crates ? 'kratten' : 'stuks';
  const size = (id:keyof Amounts) => crates ? piecesPerCrate(id)! : 1;
  const target = planned(round);
  const retained = Object.fromEntries(products.map(({id})=>[id,counts[id]*size(id)])) as Amounts;
  let valid = false;
  let validation = 'Vul de aantallen in die in de bestaande ronde blijven.';
  let remainder: Amounts | null = null;
  try {
    remainder = deliveryAmounts(round.company,splitRoundAmounts(round,retained).remainder);
    valid = true;
  } catch (error) {
    if (products.some(({id})=>counts[id]!==0)) validation = error instanceof Error ? error.message : 'Controleer de aantallen.';
  }
  if (newRound>99) {
    valid = false;
    validation = 'Er zijn al 99 rondes voor deze klant op deze dag.';
  }
  const supplies = supplyLabels(plannedSupplies(round));
  const total = (amounts:Amounts) => products.reduce((sum,{id})=>sum+amounts[id]/size(id),0);
  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (valid && !busy) save(retained);
  }
  return <form className={styles.form} onSubmit={submit}>
    <h3>Ronde {round.round} opsplitsen</h3>
    <p>Vul in hoeveel {crates?'hele kratten':'stuks'} in ronde {round.round} blijven. Het restant komt in nieuwe ronde {newRound} op dezelfde dag.</p>
    <div className={styles.preview}><table className={styles.splitTable}>
      <thead><tr><th>Product · {unit}</th><th>Blijft in ronde {round.round}</th><th>Naar ronde {newRound}</th></tr></thead>
      <tbody>{products.map(({id,name})=><tr key={id}>
        <th scope="row">{name}<small>totaal {target[id]/size(id)} {unit}</small></th>
        <td><input aria-label={name+' · blijft in ronde '+round.round+' ('+unit+')'} type="number" inputMode="numeric"
          min="0" max={target[id]/size(id)} step="1" placeholder="0" value={counts[id] || ''} disabled={busy}
          onChange={event=>setCounts({...counts,[id]:Number(event.target.value)})}/></td>
        <td>{remainder ? remainder[id]/size(id) : '–'}</td>
      </tr>)}</tbody>
    </table></div>
    <p role="status">{valid && remainder ? <><b>Ronde {round.round}: {total(retained)} {unit}</b> · Nieuwe ronde {newRound}: {total(remainder)} {unit} · Totaal blijft {total(target)} {unit}.</> : validation}</p>
    {supplies.length>0 && <p>Blijft bij ronde {round.round}: {supplies.join(' · ')}.</p>}
    {round.confirmed && round.forecast && <p>Je verdeelt de bevestigde bestelling. De eerdere prognose blijft bij ronde {round.round}.</p>}
    <div className={styles.buttons}>
      <button className={styles.primary} disabled={busy || !valid}>Opsplitsen en opslaan</button>
      <button type="button" disabled={busy} onClick={close}>Annuleren</button>
    </div>
  </form>;
}
