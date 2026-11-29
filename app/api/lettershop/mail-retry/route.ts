import { createClient } from "@supabase/supabase-js";
import { requireSupabasePublicConfig, requireSupabaseServiceRoleKey } from "@/app/lib/supabase/config";
import { sendLettershopCancellationMail, sendLettershopOrderMails } from "@/app/lettershop/sendOrderMail";
import { getCurrentProfile } from "@/app/lib/auth/session";
import { hasFullAccess } from "@/app/lib/auth/access";

export const runtime = "nodejs";

// Retry only the selected order's queued mail; previously sent confirmations
// remain untouched by the outbox sender's status guard.
export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const profile = await getCurrentProfile();
  if (!profile?.active || !hasFullAccess(profile)) return Response.json({ message: "Geen toegang." }, { status: 403, headers });
  if (request.headers.get("origin") !== new URL(request.url).origin) return Response.json({ message: "Ongeldige website." }, { status: 403, headers });
  try {
    const raw = await request.text();
    if (raw.length > 1000) return Response.json({ message: "Ongeldige aanvraag." }, { status: 413, headers });
    const { orderId } = JSON.parse(raw);
    if (typeof orderId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(orderId)) return Response.json({ message: "Ongeldige bestelling." }, { status: 400, headers });
    await sendLettershopOrderMails(orderId);
    const { url } = requireSupabasePublicConfig();
    const db = createClient(url, requireSupabaseServiceRoleKey(), { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: pending, error } = await db.from("letter_mail_outbox").select("id")
      .eq("order_id", orderId).in("template", ["ONLINE_CONFIRMATION", "ORDER_CHANGE"])
      .in("status", ["PENDING", "FAILED", "SENDING"]).limit(1);
    if (error) throw error;
    return Response.json({ sent: !pending?.length }, { headers });
  } catch {
    return Response.json({ message: "Verzenden is nog niet gelukt. De bevestiging blijft klaarstaan." }, { status: 502, headers });
  }
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ message: "Geen toegang." }, { status: 403 });
  }
  try {
    const { url } = requireSupabasePublicConfig();
    const supabase = createClient(url, requireSupabaseServiceRoleKey(), {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const staleBefore = new Date(Date.now() - 10 * 60_000).toISOString();
    await supabase.from("letter_mail_outbox").update({ status: "FAILED", last_error: "Vorige verzendpoging is verlopen." })
      .eq("status", "SENDING").lt("last_attempt_at", staleBefore);
    const { data: jobs, error } = await supabase.from("letter_mail_outbox")
      .select("order_id").in("status", ["PENDING", "FAILED"])
      .in("template", ["ONLINE_CONFIRMATION", "INTERNAL_ORDER_BACKUP", "ORDER_CHANGE"])
      .lt("attempts", 10).order("created_at").limit(100);
    if (error) throw error;
    const orderIds = [...new Set((jobs || []).map((job) => job.order_id))];
    for (const orderId of orderIds) await sendLettershopOrderMails(orderId);
    const { data: cancellations, error: cancellationError } = await supabase.from("letter_mail_outbox")
      .select("id").in("status", ["PENDING", "FAILED"])
      .eq("template", "ORDER_CANCELLATION")
      .order("created_at").limit(100);
    if (cancellationError) throw cancellationError;
    for (const job of cancellations || []) await sendLettershopCancellationMail(job.id);
    return Response.json({ checkedOrders: orderIds.length, checkedCancellations: cancellations?.length || 0 });
  } catch {
    return Response.json({ message: "E-mails opnieuw proberen is mislukt." }, { status: 502 });
  }
}
