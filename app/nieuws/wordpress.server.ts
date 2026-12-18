import 'server-only';
import {cache} from 'react';
import {createAdminClient} from '../lib/supabase/admin';

const serviceKey = cache(async () => {
  const {data, error} = await createAdminClient().from('app_settings')
    .select('value').eq('key', 'wp_staff_content_service_v1').single();
  if (error || typeof data?.value !== 'string' || !data.value) throw Error('Personeelskoppeling niet beschikbaar.');
  return data.value;
});

export async function staffWordPress(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set('X-Strik-Staff', await serviceKey());
  return fetch('https://strik-patisserie.nl/wp-json/strik/v1/' + path, {
    ...init, headers, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(30000),
  });
}
