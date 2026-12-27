'use server';

import { requireAdminProfile } from '@/app/lib/auth/session';
import { readOperational, saveOperational } from '@/app/productie/operationalStore.server';
import { ProductionStoreError } from '@/app/productie/documents.server';
import { amsterdamYear } from '../../model';

type Progress = { revision: number; done: string[] };

export async function setChristmasTask(year: number, id: string, checked: boolean) {
  const actor = await requireAdminProfile();
  if (!Number.isInteger(year) || year < 2027 || year > amsterdamYear() + 5 ||
    typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id) || typeof checked !== 'boolean') return null;
  const key = `feestdagen:kerstchecklist:${year}:taken`;
  // Merge a single checkbox into the latest version when two planners work together.
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await readOperational<Progress>(key, { revision: 0, done: [] });
    if (current.done.includes(id) === checked) return current.done;
    const done = checked ? [...current.done, id] : current.done.filter(item => item !== id);
    try {
      await saveOperational(key, current.revision, { revision: current.revision + 1, done }, actor.id);
      return done;
    } catch (error) {
      if (!(error instanceof ProductionStoreError && error.status === 409)) return null;
    }
  }
  return null;
}
