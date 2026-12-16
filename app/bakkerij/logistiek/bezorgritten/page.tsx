import {redirect} from 'next/navigation';
import {requireCurrentProfile} from '@/app/lib/auth/session';
import {canAccessLogistiek} from '@/app/lib/auth/access';
import {dateOf} from '@/app/bezorgers/ritmodel.mjs';
import Ritten from '@/app/bezorgers/Ritten';

export default async function Bezorgritten({searchParams}:{searchParams:Promise<{dag?:string;voorbeeld?:string}>}){
 const profile=await requireCurrentProfile();
 if(!canAccessLogistiek(profile))redirect('/');
 const {dag:requested,voorbeeld}=await searchParams;
 const day=requested && /^20\d\d-\d\d-\d\d$/.test(requested) && Number.isFinite(Date.parse(requested)) && new Date(requested).toISOString().slice(0,10)===requested?requested:dateOf();
 return <Ritten key={day+profile.id} day={day} office planner actor={profile.id} name={profile.full_name||'Planning'} previewRound={typeof voorbeeld==='string'?voorbeeld:undefined}/>;
}
