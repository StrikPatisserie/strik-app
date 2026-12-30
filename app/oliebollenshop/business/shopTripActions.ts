'use server';

import { getCurrentProfile } from '../../lib/auth/session';
import { ProductionStoreError } from '../../productie/documents.server';
import { saveOperational } from '../../productie/operationalStore.server';
import { ShopError, SLOTS, validStore } from '../model';
import { canOpenBusinessDesk } from './access.server';
import { PRODUCTS, type Amounts } from './rounds';
import { applyTripChange, pickupLabelId, tripBookKey, type TripChange } from './shopTrips';
import { pickupLabelsKey, readPickupLabels, readShopTrips, readTripDashboard } from './shopTrips.server';

export async function savePickupLabel(year:number, date:string, shop:string, slot:string, product:keyof Amounts, checked:boolean) {
  const profile=await getCurrentProfile();
  if (!profile || !(await canOpenBusinessDesk(profile))) return {error:'Je hebt geen toegang tot Ritten.'};
  try {
    if (typeof checked!=='boolean' || !SLOTS.some(s=>s.id===slot)) throw new ShopError('Kies een geldig afhaaltijdvak.');
    if (!PRODUCTS.some(p=>p.id===product)) throw new ShopError('Kies een geldige soort.');
    const id=pickupLabelId(validStore(shop),slot,product);
    const key=pickupLabelsKey(year,date,profile.id);
    // Merge a simultaneous tick from another device without overwriting other slots.
    for (let attempt=0;attempt<2;attempt++) {
      const current=await readPickupLabels(year,date,profile.id);
      if (current.checked.includes(id)===checked) return {labels:current};
      const labels={revision:current.revision+1,checked:checked?[...current.checked,id]:current.checked.filter(k=>k!==id)};
      try {
        await saveOperational(key,current.revision,labels,profile.id);
        return {labels};
      } catch (error) {
        if (!(error instanceof ProductionStoreError && error.status===409)) throw error;
      }
    }
  } catch (error) {
    if (error instanceof ShopError) return {error:error.message};
  }
  return {error:'Vinkje niet opgeslagen. Probeer het opnieuw.'};
}

export type PackBon = {kind:'packBon'; id:string; signature:string; ready:boolean};
export async function saveShopTrip(year: number, date: string, revision: number, change: TripChange | PackBon) {
  const profile = await getCurrentProfile();
  if (!profile || !(await canOpenBusinessDesk(profile))) return { error: 'Je hebt geen toegang tot Ritten.' };
  const conflict = 'De ritten zijn intussen bijgewerkt. Controleer de nieuwe aantallen.';
  try {
    const key = tripBookKey(year, date);
    if(change.kind==='packBon'){
      const {book,bons}=await readTripDashboard(year,date);
      if (revision!==book.revision || typeof change.ready!=='boolean' ||
        !bons.some(b=>b.id===change.id && b.signature===change.signature)) return {error:conflict,book};
      const packedBons={...book.packedBons};
      if(change.ready) packedBons[change.id]={signature:change.signature,by:profile.full_name||profile.email,at:new Date().toISOString()};
      else delete packedBons[change.id];
      const next={...book,revision:book.revision+1,packedBons};
      await saveOperational(key,revision,next,profile.id);
      return {book:next};
    }
    const { book, demand } = await readShopTrips(year, date);
    if (revision !== book.revision) return { error: conflict, book };
    const next = applyTripChange(book, demand, change, profile.full_name || profile.email, new Date().toISOString());
    if (next !== book) await saveOperational(key, revision, next, profile.id);
    return { book: next };
  } catch (error) {
    if (error instanceof ShopError) return { error: error.message };
    if (error instanceof ProductionStoreError && error.status === 409) return { error: conflict };
    return { error: 'Opslaan kon niet worden bevestigd. Controleer de laatste invoer voordat je opnieuw registreert.' };
  }
}
