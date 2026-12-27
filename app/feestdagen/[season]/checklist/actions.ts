'use server';

import { requireAdminProfile } from '@/app/lib/auth/session';
import { readOperational, saveOperational } from '@/app/productie/operationalStore.server';
import { ProductionStoreError } from '@/app/productie/documents.server';
import { amsterdamYear } from '../../model';

type Progress = { revision: number; done: string[] };

export async function setAutumnTask(year: number, id: string | string[], checked: boolean) {
  const actor = await requireAdminProfile();
  const ids = Array.isArray(id) ? id : [id];
  if (!Number.isInteger(year) || year < 2027 || year > amsterdamYear() + 5 ||
    !ids.length || ids.length > 100 || typeof checked !== 'boolean' ||
    !ids.every(item => typeof item === 'string' && /^[a-f0-9]{64}$/.test(item))) return null;
  const key = `feestdagen:kerstchecklist:${year}:taken`;
  // Merge only the selected steps into the latest version when two planners work together.
  for (let attempt = 0; attempt < 3; attempt++) {
    const current = await readOperational<Progress>(key, { revision: 0, done: [] });
    const next = new Set(current.done);
    if (ids.every(item => next.has(item) === checked)) return current.done;
    for (const item of ids) {
      if (checked) next.add(item);
      else next.delete(item);
    }
    const done = [...next];
    try {
      await saveOperational(key, current.revision, { revision: current.revision + 1, done }, actor.id);
      return done;
    } catch (error) {
      if (!(error instanceof ProductionStoreError && error.status === 409)) return null;
    }
  }
  return null;
}
