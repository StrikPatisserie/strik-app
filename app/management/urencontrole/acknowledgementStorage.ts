import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createAdminClient } from "../../lib/supabase/admin";
import type { ReviewAcknowledgement, ReviewAcknowledgements } from "./reviewAcknowledgements";

function db() { return createAdminClient() as unknown as SupabaseClient; }
export async function acknowledgementOverview(from: string, to: string): Promise<ReviewAcknowledgements> {
  try {
    const records: ReviewAcknowledgement[] = [];
    // Paginate explicitly: a busy payroll period can contain over 1,000 reviews.
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await db().from("tamigo_hours_reviews")
        .select("row_id, revision, reviewed_at, actor_name").gte("shift_date", from).lt("shift_date", to)
        .is("revoked_at", null).order("row_id").range(offset, offset + 499);
      if (error) throw error;
      for (const item of data || []) records.push({ rowId: item.row_id, revision: item.revision, reviewedAt: item.reviewed_at, actorName: item.actor_name });
      if (!data || data.length < 500) break;
    }
    return { available: true, records };
  } catch { return { available: false, records: [] }; }
}
export async function saveAcknowledgement(record: ReviewAcknowledgement, date: string, employeeId: string, actorId: string) {
  const { error } = await db().from("tamigo_hours_reviews").upsert({
    row_id: record.rowId, shift_date: date, employee_id: employeeId, revision: record.revision,
    reviewed_at: record.reviewedAt, reviewed_by: actorId, actor_name: record.actorName, revoked_at: null, revoked_by: null,
  }, { onConflict: "row_id" });
  if (error) throw new Error("De controle kon niet worden bewaard.");
}
export async function revokeAcknowledgement(rowId: string, revision: string, reviewedAt: string, actorId: string) {
  const { data, error } = await db().from("tamigo_hours_reviews").update({ revoked_at: new Date().toISOString(), revoked_by: actorId })
    .eq("row_id", rowId).eq("revision", revision).eq("reviewed_at", reviewedAt).is("revoked_at", null).select("row_id");
  if (error || !data?.length) throw new Error("De controle is intussen veranderd. Vernieuw het overzicht.");
}
