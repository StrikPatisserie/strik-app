import 'server-only';
import { getHolidaySelection } from '../../feestdagen/visibility.server';
import { canAccessOliebollenB2B, hasFullAccess } from '../../lib/auth/access';
import type { UserProfile } from '../../lib/supabase/types';

export async function canOpenBusinessDesk(profile: UserProfile | null) {
  if (!canAccessOliebollenB2B(profile)) return false;
  return hasFullAccess(profile) || (await getHolidaySelection()).ids.includes('oud-en-nieuw');
}
