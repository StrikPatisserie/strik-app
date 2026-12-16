import {redirect} from 'next/navigation';
import {requireCurrentProfile} from '../lib/auth/session';
import {canAccessLogistiek} from '../lib/auth/access';
import {dateOf} from './ritmodel.mjs';
import Ritten from './Ritten';

export default async function Bezorgers(){
 const profile=await requireCurrentProfile(),planner=canAccessLogistiek(profile);
 if(!planner&&profile.role!=='bezorger')redirect('/');
 const day=dateOf();
 return <Ritten key={day+profile.id} day={day} office={false} planner={planner} actor={profile.id} name={profile.full_name||'Bezorger'}/>;
}
