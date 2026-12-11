"use server";

import { HOLIDAYS } from "../../feestdagen/model";
import { holidayVisibilityKey } from "../../feestdagen/visibility.server";
import { saveOperational } from "../../productie/operationalStore.server";
import { ProductionStoreError } from "../../productie/documents.server";
import { revalidatePath } from "next/cache";
import {
  FEATURE_VISIBILITY_SETTING_KEY,
  SEASONAL_NAVIGATION_SETTINGS,
  normalizeFeatureVisibilitySettings,
} from "../../featureVisibility";
import { requireAdminProfile } from "../../lib/auth/session";
import { createAdminClient } from "../../lib/supabase/admin";

export type AppSettingsActionState = {
  ok?: boolean;
  message?: string;
};

export async function updateFeatureVisibilityAction(
  _state: AppSettingsActionState,
  formData: FormData
): Promise<AppSettingsActionState> {
  const profile = await requireAdminProfile();
  const settings = normalizeFeatureVisibilitySettings(
    Object.fromEntries(
      SEASONAL_NAVIGATION_SETTINGS.map((setting) => [
        setting.key,
        formData.get(setting.key) === "on",
      ])
    )
  );

  try {
    const supabase = createAdminClient();
    const { error } = await supabase.from("app_settings").upsert(
      {
        key: FEATURE_VISIBILITY_SETTING_KEY,
        value: settings,
        updated_at: new Date().toISOString(),
        updated_by: profile.id,
      },
      { onConflict: "key" }
    );

    if (error) throw new Error(error.message);
  } catch (error) {
    return {
      message:
        error instanceof Error
          ? error.message
          : "App-instellingen opslaan is mislukt.",
    };
  }

  revalidatePath("/", "layout");
  revalidatePath("/settings");
  revalidatePath("/settings/app");
  revalidatePath("/sinterklaas");
  revalidatePath("/ijs");
  revalidatePath("/vierdaagse");

  return {
    ok: true,
    message: "App-instellingen opgeslagen.",
  };
}

export async function saveHolidaySelection(
  _state: AppSettingsActionState,
  form: FormData
): Promise<AppSettingsActionState> {
  const profile = await requireAdminProfile();
  const previous = Number(form.get("revision") ?? NaN);
  const selected = form.getAll("holidays");
  if (!Number.isSafeInteger(previous) || previous < 0 || selected.some(id => !HOLIDAYS.some(h => h.id === id))) {
    return { message: "Ververs de pagina en controleer je selectie." };
  }
  const ids = HOLIDAYS.filter(h => selected.includes(h.id)).map(h => h.id);
  try {
    await saveOperational(holidayVisibilityKey, previous, { revision: previous + 1, ids }, profile.id);
  } catch (error) {
    return { message: error instanceof ProductionStoreError ? error.message : "Opslaan is mislukt." };
  }
  revalidatePath("/feestdagen");
  revalidatePath("/settings");
  return { ok: true, message: "Feestdagen opgeslagen." };
}
