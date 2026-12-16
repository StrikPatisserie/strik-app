import {getFeatureVisibilitySettings} from "@/app/lib/appSettings";
import BakkerijLogistiekDashboard from "../BakkerijLogistiekDashboard";

export default async function BakkerijLogistiekDagstartPage({searchParams}: {
  searchParams: Promise<{date?: string; kratten?: string; havelaar?: string}>;
}) {
  const [{date, kratten, havelaar}, settings] = await Promise.all([searchParams, getFeatureVisibilitySettings()]);
  const valid = date && /^20\d{2}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
  const panel = havelaar === "1" ? "havelaar" : kratten === "1" ? "kratten" : undefined;
  return <BakkerijLogistiekDashboard initialDate={valid ? date : undefined} initialPanel={panel} showIceTotals={settings.ijsNavigation}/>;
}
