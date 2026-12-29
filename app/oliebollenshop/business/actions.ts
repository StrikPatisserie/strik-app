'use server';
import { after } from 'next/server';
import { getCurrentProfile } from '../../lib/auth/session';
import { canOpenBusinessDesk } from './access.server';
import { readOperational, saveOperational } from '../../productie/operationalStore.server';
import { ProductionStoreError } from '../../productie/documents.server';
import { bookKey, changeBook, emptyBook, InputError, type Book, type Change } from './rounds';
import { isGennep } from './dispatch';
import { validFixedAction } from './runStatus';
import { sendDeliveryNotices } from '../dayReport.server';

type Result = { book?: Book; error?: string };
export async function saveRounds(year: number, revision: number, change: Change): Promise<Result> {
  const profile = await getCurrentProfile();
  if (!profile || !(await canOpenBusinessDesk(profile))) return { error: 'Je hebt geen toegang tot de oliebollenlogistiek.' };
  const key = bookKey(year);
  const conflict = 'De lijst is intussen bijgewerkt. Controleer de nieuwe aantallen voordat je opnieuw opslaat.';
  try {
    const book = await readOperational(key, emptyBook());
    if (book.revision !== revision) return { error: conflict, book };
    const round = 'key' in change && book.rounds.find(r=>r.key===change.key);
    if (round && !validFixedAction(round,change)) return {error:'Pas een vaste bestelling aan in Planning.'};
    const next = changeBook(book, year, change, profile.full_name || profile.email, new Date().toISOString());
    if (next !== book) {
      await saveOperational(key, revision, next, profile.id);
      if (year === 2026 && change.kind === 'deliver' &&
          next.rounds.some(r => r.key === change.key && r.receipt && isGennep(r.company))) {
        after(async () => {
          try { await sendDeliveryNotices(new Date(), change.key); }
          catch { /* The scheduled job retries from the saved receipt. */ }
        });
      }
    }
    return { book: next };
  } catch (error) {
    if (error instanceof ProductionStoreError && error.status === 409) return { error: conflict, book: await readOperational(key, emptyBook()) };
    if (error instanceof InputError) return { error: error.message };
    return { error: 'Opslaan kon niet worden bevestigd. Open het overzicht opnieuw om de laatste stand te zien.' };
  }
}
