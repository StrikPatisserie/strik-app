import { getCurrentProfile } from '@/app/lib/auth/session';
import { hasFullAccess } from '@/app/lib/auth/access';
import { storeSeasonFile } from '@/app/feestdagen/assortment.server';
import { validateEdition } from '@/app/feestdagen/assortment';
import { revalidatePath } from 'next/cache';

export async function POST(request: Request) {
  const profile = await getCurrentProfile();
  if (!profile?.active || !hasFullAccess(profile)) return Response.json({ error: 'Geen toegang.' }, { status: 403 });
  if (request.headers.get('origin') !== new URL(request.url).origin) return Response.json({ error: 'Open het formulier vanuit de app.' }, { status: 403 });
  // Fits the hosting request limit; the existing server action retains its own limit.
  if (Number(request.headers.get('content-length')) > 4 * 1024 * 1024) return Response.json({ error: 'Kies een bestand van maximaal 4 MB.' }, { status: 413 });
  try {
    const url = new URL(request.url), season = url.searchParams.get('season') || '', year = Number(url.searchParams.get('year'));
    validateEdition(season, year);
    const form = await request.formData(), file = form.get('file');
    if (!(file instanceof File) || !file.size || file.size > 4 * 1024 * 1024) return Response.json({ error: 'Kies een bestand van maximaal 4 MB.' }, { status: 400 });
    const id = await storeSeasonFile(season, year, 'document', file.name, Buffer.from(await file.arrayBuffer()), profile.id);
    revalidatePath(`/feestdagen/${season}`, 'layout');
    revalidatePath('/management/cijfers-evaluaties', 'layout');
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : 'Bewaren is niet gelukt.' }, { status: 400 });
  }
}
