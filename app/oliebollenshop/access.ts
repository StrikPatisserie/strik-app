import { canAccessLogistiek, canManageProduction, getAllowedWinkelStoreIds, hasFullAccess } from '../lib/auth/access';
import type { UserProfile } from '../lib/supabase/types';
import { SHOPS } from './model';
export const canManageShop = (profile: UserProfile | null) => hasFullAccess(profile);
export function shopStores(profile: UserProfile | null): string[] {
  if (!profile?.active) return [];
  return hasFullAccess(profile) || canAccessLogistiek(profile) || canManageProduction(profile) ? SHOPS.map(s => s.id) : getAllowedWinkelStoreIds(profile);
}
