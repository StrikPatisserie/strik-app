import {redirect} from 'next/navigation';
import {requireCurrentProfile} from '@/app/lib/auth/session';
import {canAccessLogistiek} from '@/app/lib/auth/access';

export default async function Bezorgritten({searchParams}:{searchParams:Promise<{dag?:string;voorbeeld?:string}>}){
 const profile=await requireCurrentProfile();
 if(!canAccessLogistiek(profile))redirect('/');
 const {dag, voorbeeld} = await searchParams;
 if (typeof voorbeeld === 'string' && voorbeeld) {
   const query = new URLSearchParams({voorbeeld});
   if (typeof dag === 'string') query.set('dag', dag);
   redirect('/bezorgers?' + query);
 }
 redirect('/bakkerij/logistiek/dagstart' + (typeof dag === 'string' ? '?date=' + encodeURIComponent(dag) : ''));
}
