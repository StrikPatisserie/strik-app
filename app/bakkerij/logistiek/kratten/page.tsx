import {redirect} from 'next/navigation';
import {requireCurrentProfile} from '@/app/lib/auth/session';
import {canAccessLogistiek} from '@/app/lib/auth/access';
import KratOverzicht from '@/app/bezorgers/KratOverzicht';

export default async function Kratten(){
 const profile=await requireCurrentProfile();
 if(!canAccessLogistiek(profile))redirect('/');
 return <KratOverzicht/>;
}
