import { notFound } from 'next/navigation';
import { requireCurrentProfile } from '@/app/lib/auth/session';
import { canAccessLogistiek, hasFullAccess } from '@/app/lib/auth/access';
import { productionDepartments } from '@/app/productie/access';
import ProductionResourceFrame from '@/app/productie/ProductionResourceFrame';
import ComponentProduction from '@/app/productie/b2b/ComponentProduction';
import { todayAmsterdam } from '@/app/productie/workspaceData';
export default async function ComponentsPage({searchParams}:{searchParams:Promise<{year?:string}>}){
 const profile=await requireCurrentProfile(),query=await searchParams,departments=productionDepartments(profile);
 if(!departments.length&&!canAccessLogistiek(profile))notFound();
 const year=/^20\d{2}$/.test(query.year||'')?query.year!:todayAmsterdam().slice(0,4);
 return <ProductionResourceFrame title="Feestdagen" active="holidays" departments={departments} canManage={hasFullAccess(profile)}><ComponentProduction initialYear={year}/></ProductionResourceFrame>;
}
