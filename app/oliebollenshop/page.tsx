import type { Metadata } from 'next';
import { getCurrentProfile } from '../lib/auth/session';
import { canManageShop } from './access';
import { readConfig } from './server';
import { yearNow } from './model';
import ShopClient from './ShopClient';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Oliebollenshop · Strik Patisserie', description: 'Bestel oliebollen en appelbeignets voor de jaarwisseling. Afhalen bij jouw Strik-winkel en betalen bij afhalen.' };
export default async function Page({ searchParams }: { searchParams: Promise<{ voorbeeld?: string }> }) {
  const query = await searchParams;
  const preview = query.voorbeeld === '1' && canManageShop(await getCurrentProfile());
  const config = await readConfig(yearNow()).catch(() => null);
  if (!config) return <main className="min-h-dvh bg-[#c3d3bc] p-10 text-center"><h1>De oliebollenshop is even niet bereikbaar</h1><p>Probeer het over een moment opnieuw.</p><a href="/oliebollenshop">Opnieuw proberen</a></main>;
  return <ShopClient config={config} preview={preview} />;
}
