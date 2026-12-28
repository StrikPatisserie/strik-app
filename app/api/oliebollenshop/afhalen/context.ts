import { canAccessPath, getPickupIpadStoreId } from '../../../lib/auth/access';
import { getCurrentProfile } from '../../../lib/auth/session';
import { localDate, pickupDates, ShopError } from '../../../oliebollenshop/model';

// Both iPad screens use the signed-in branch and the Dutch business day.
export async function pickupContext() {
  const profile = await getCurrentProfile();
  const store = getPickupIpadStoreId(profile);
  if (!profile?.active || !store || !canAccessPath(profile, '/winkel/oliebollen/afhalen')) {
    throw new ShopError('Log in met het vaste account van de winkel of ijssalon.', 403);
  }
  const date = localDate();
  const year = Number(date.slice(0, 4));
  if (!pickupDates(year).includes(date)) throw new ShopError('Vandaag is geen afhaaldag.', 403);
  return { profile, store, date, year };
}
