import { getFeatureVisibilitySettings } from "@/app/lib/appSettings";
import BakkerijLogistiekDashboard from "../BakkerijLogistiekDashboard";

export default async function BakkerijLogistiekDagstartPage({searchParams}:{searchParams:Promise<{date?:string;kratten?:string}>}) {
  const [{date,kratten}, settings] = await Promise.all([searchParams, getFeatureVisibilitySettings()]);
  const valid=date && /^20\d{2}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date;
  return <BakkerijLogistiekDashboard initialDate={valid?date:undefined} initialCratesOpen={kratten==="1"} showIceTotals={settings.ijsNavigation} />;
}
