import "server-only";
import { readOperational } from "../productie/operationalStore.server";
import { HOLIDAYS, amsterdamYear, type HolidayId, type Season } from "./model";
import { getSeasons } from "./server";

export const holidayVisibilityKey = "holiday_overview_visibility";
type Selection = { revision: number; ids: HolidayId[] };

export async function getHolidaySelection(editions?: Season[]): Promise<Selection> {
  const saved = await readOperational<Selection | null>(holidayVisibilityKey, null);
  if (saved) return saved;
  const seasons = editions ?? await getSeasons();
  const year = amsterdamYear();
  const ids = HOLIDAYS.filter(h => seasons.some(s => s.year === year && s.season === h.id && s.state !== "closed")).map(h => h.id);
  return { revision: 0, ids };
}
