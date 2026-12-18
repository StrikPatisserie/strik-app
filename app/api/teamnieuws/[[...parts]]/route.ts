import {canAccessPath, hasFullAccess} from '../../../lib/auth/access';
import {getCurrentProfile} from '../../../lib/auth/session';
import {staffWordPress} from '../../../nieuws/wordpress.server';

export const dynamic = 'force-dynamic';
type Context = {params: Promise<{parts?: string[]}>};
const privateHeaders = {'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow'};
const error = (status: number) => Response.json({message: status === 403 ? 'Geen toegang.' : 'Niet beschikbaar.'}, {status, headers: privateHeaders});

async function handle(request: Request, context: Context) {
  const {parts = []} = await context.params;
  const profile = await getCurrentProfile();
  if (!profile?.active) return error(401);
  const read = request.method === 'GET' || request.method === 'HEAD';
  let path: string;
  if (read && parts.length === 3 && parts[0] === 'bestand' && /^[1-9]\d*$/.test(parts[2])) {
    const scope = parts[1];
    if (scope !== 'winkel' && scope !== 'ijs' && scope !== 'nieuws') return error(404);
    const page = scope === 'winkel' ? '/info' : scope === 'ijs' ? '/ijs/info' : '/nieuws';
    if (!canAccessPath(profile, page)) return error(403);
    path = 'team-bestand/' + scope + '/' + parts[2];
  } else {
    if (!canAccessPath(profile, '/nieuws') || (!read && !hasFullAccess(profile))) return error(403);
    const idAction = request.method === 'PUT' || request.method === 'DELETE';
    if (idAction ? parts.length !== 1 || !/^[1-9]\d*$/.test(parts[0]) : parts.length !== 0) return error(404);
    if (!read && request.headers.get('origin') && request.headers.get('origin') !== new URL(request.url).origin) return error(403);
    path = idAction ? 'news/' + parts[0] : 'news';
  }
  const headers = new Headers();
  const body = request.method === 'PUT' || request.method === 'POST' ? await request.text() : undefined;
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  const res = await staffWordPress(path, {method: request.method, headers, body});
  if (!res.ok) return error(res.status >= 400 && res.status < 500 ? res.status : 502);
  const responseHeaders = new Headers(privateHeaders);
  responseHeaders.set('X-Content-Type-Options','nosniff');
  for (const header of ['content-type','content-disposition']) {
    const value = res.headers.get(header);
    if (value) responseHeaders.set(header, value);
  }
  return new Response(res.body, {status: res.status, headers: responseHeaders});
}

export {handle as GET, handle as HEAD, handle as POST, handle as PUT, handle as DELETE};
