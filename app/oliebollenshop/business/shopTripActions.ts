'use server';

import { getCurrentProfile } from '../../lib/auth/session';
import { ProductionStoreError } from '../../productie/documents.server';
import { saveOperational } from '../../productie/operationalStore.server';
import { ShopError } from '../model';
import { canOpenBusinessDesk } from './access.server';
import { applyTripChange, tripBookKey, type TripChange } from './shopTrips';
import { readShopTrips, readTripDashboard } from './shopTrips.server';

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
