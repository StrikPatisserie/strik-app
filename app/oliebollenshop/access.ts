import { canAccessLogistiek, canManageProduction, getAllowedWinkelStoreIds, getWinkelIpadStoreId, hasFullAccess } from '../lib/auth/access';
import type { UserProfile } from '../lib/supabase/types';
import { SHOPS } from './model';
const SHOP_MANAGEMENT_EMAILS = new Set([
  'feline@strik-patisserie.nl',
  'roos@strik-patisserie.nl',
  'eva@strik-patisserie.nl',
]);
export const canManageShop = (profile: UserProfile | null) => hasFullAccess(profile) && SHOP_MANAGEMENT_EMAILS.has(profile?.email?.trim().toLowerCase() || '');
export function shopStores(profile: UserProfile | null): string[] {
  if (!profile?.active) return [];
  const ipadStore = getWinkelIpadStoreId(profile);
  if (ipadStore) return [ipadStore];
  return hasFullAccess(profile) || canAccessLogistiek(profile) || canManageProduction(profile) ? SHOPS.map(s => s.id) : getAllowedWinkelStoreIds(profile);
}

export function initialShopStore(profile: UserProfile | null, requested?: string): string {
  const stores = shopStores(profile);
  if (stores.length === 1) return stores[0];
  if (requested === 'alle' && SHOPS.every(shop => stores.includes(shop.id))) return 'alle';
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
