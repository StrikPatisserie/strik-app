import {staffWordPress} from './nieuws/wordpress.server';
import {getCurrentProfile} from './lib/auth/session';
import {canAccessPath} from './lib/auth/access';

export type FileItem = { id: string | number; url: string; date: string; title: string };

export async function fetchWordPressPdfFilesByLabel(label: 'winkel' | 'ijs'): Promise<FileItem[]> {
  const profile = await getCurrentProfile();
  if (!canAccessPath(profile, label === 'winkel' ? '/info' : '/ijs/info')) return [];
  const res = await staffWordPress('team-documenten/' + label);
  if (!res.ok) throw Error('Personeelsdocumenten konden niet worden geladen.');
  return await res.json() as FileItem[];
}
