import { canAccessLogistiek, canManageProduction, getAllowedWinkelStoreIds, getWinkelIpadStoreId, hasFullAccess } from '../lib/auth/access';
import type { UserProfile } from '../lib/supabase/types';
import { SHOPS } from './model';
export const canManageShop = (profile: UserProfile | null) => hasFullAccess(profile) && !getWinkelIpadStoreId(profile);
export function shopStores(profile: UserProfile | null): string[] {
  if (!profile?.active) return [];
  const ipadStore = getWinkelIpadStoreId(profile);
  if (ipadStore) return [ipadStore];
  return hasFullAccess(profile) || canAccessLogistiek(profile) || canManageProduction(profile) ? SHOPS.map(s => s.id) : getAllowedWinkelStoreIds(profile);
}

export function initialShopStore(profile: UserProfile | null, requested?: string): string {
  const stores = shopStores(profile);
  if (stores.length === 1) return stores[0];
  if (requested && stores.includes(requested)) return requested;
  const assigned = profile?.store?.trim().toLowerCase() || '';
  return stores.includes(assigned) ? assigned : stores[0] || '';
}

// Entering an order at another pickup shop does not grant access to its desk.
export function orderEntryStores(profile: UserProfile | null): string[] {
  return shopStores(profile).length ? SHOPS.map(s => s.id) : [];
}
export function initialOrderEntryStore(profile: UserProfile | null, requested?: string): string {
  const stores = orderEntryStores(profile);
  return requested && stores.includes(requested) ? requested : initialShopStore(profile);
}
