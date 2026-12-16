import {redirect} from 'next/navigation';
import {requireCurrentProfile} from '../lib/auth/session';
import {canAccessLogistiek} from '../lib/auth/access';
import {dateOf} from './ritmodel.mjs';
import Ritten from './Ritten';

export default async function Bezorgers({searchParams}: {searchParams: Promise<{dag?:string; voorbeeld?:string}>}) {
  const profile = await requireCurrentProfile();
  const planner = canAccessLogistiek(profile);
  if (!planner && profile.role !== 'bezorger') redirect('/');
  const {dag, voorbeeld} = await searchParams;
  const previewRound = planner && typeof voorbeeld === 'string' ? voorbeeld : '';
  const validDay = typeof dag === 'string' && /^20\d\d-\d\d-\d\d$/.test(dag)
    && Number.isFinite(Date.parse(dag)) && new Date(dag).toISOString().slice(0,10) === dag;
  const day = previewRound && validDay ? dag : dateOf();
  return <Ritten key={[day,profile.id,previewRound].join(':')} day={day} previewRound={previewRound}
    planner={planner} actor={profile.id} name={profile.full_name || 'Bezorger'} />;
}
