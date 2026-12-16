import { getFeatureVisibilitySettings } from "@/app/lib/appSettings";
import BakkerijLogistiekDashboard from "../BakkerijLogistiekDashboard";

export default async function BakkerijLogistiekDagstartPage({searchParams}:{searchParams:Promise<{date?:string}>}) {
  const [{date}, settings] = await Promise.all([searchParams, getFeatureVisibilitySettings()]);
  const valid=date && /^20\d{2}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10)===date;
  return <BakkerijLogistiekDashboard initialDate={valid?date:undefined} showIceTotals={settings.ijsNavigation} />;
}
