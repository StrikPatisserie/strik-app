import "server-only";

import type { Json } from "./supabase/types";
import { createAdminClient } from "./supabase/admin";
import {
  emptyChristmasLettersState,
  normalizeChristmasLettersState,
  type ChristmasLettersState,
} from "../management/kerstbrieven/christmasLettersTypes";

const SETTING_KEY = "management_christmas_letters_v1";

export async function readChristmasLettersState() {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("app_settings")
    .select("value, updated_at")
    .eq("key", SETTING_KEY)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return emptyChristmasLettersState();

  return { ...normalizeChristmasLettersState(data.value), updatedAt: data.updated_at };
}

export class ChristmasLettersConflict extends Error {
  constructor() {
    super("De kerstbrieven zijn intussen bijgewerkt. Probeer opnieuw op te slaan.");
  }
}

export async function writeChristmasLettersState(state: ChristmasLettersState) {
  const nextTime = Math.max(Date.now(), (Date.parse(state.updatedAt) || 0) + 1);
  const normalized = normalizeChristmasLettersState({
    ...state,
    updatedAt: new Date(nextTime).toISOString(),
  });
  const settings = createAdminClient().from("app_settings");
  const row = { value: normalized as unknown as Json, updated_at: normalized.updatedAt };
  const mutation = state.updatedAt
    ? settings.update(row).eq("key", SETTING_KEY).eq("updated_at", state.updatedAt)
    : settings.insert({ ...row, key: SETTING_KEY });
  const { data, error } = await mutation.select("updated_at").maybeSingle();
  if (error?.code === "23505") throw new ChristmasLettersConflict();
  if (error) throw new Error(error.message);
  if (!data) throw new ChristmasLettersConflict();
  return { ...normalized, updatedAt: data.updated_at };
}
