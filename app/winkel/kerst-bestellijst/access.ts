import { getAllowedWinkelStoreIds, canAccessLogistiek } from '../../lib/auth/access';
import type { UserProfile } from '../../lib/supabase/types';
import { STORES } from './model';
export function allowedStores(profile: UserProfile | null): string[] { return !profile?.active ? [] : canAccessLogistiek(profile) ? STORES.map(s => s.id) : getAllowedWinkelStoreIds(profile); }
export function canViewOrders(profile: UserProfile | null) { return allowedStores(profile).length > 0; }
