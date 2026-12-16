import {redirect} from 'next/navigation';
import {requireCurrentProfile} from '@/app/lib/auth/session';
import {canAccessLogistiek} from '@/app/lib/auth/access';

export default async function Kratten(){
 const profile=await requireCurrentProfile();
 if(!canAccessLogistiek(profile))redirect('/');
 redirect('/bakkerij/logistiek/dagstart?kratten=1');
}
