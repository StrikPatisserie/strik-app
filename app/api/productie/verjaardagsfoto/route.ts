import { readFile } from "node:fs/promises";
import path from "node:path";
import { canManageScreenMessages, isBakeryScreenAccount } from "@/app/lib/auth/access";
import { getCurrentProfile } from "@/app/lib/auth/session";
import { BIRTHDAY_END, BIRTHDAY_START } from "@/app/productie/birthdayWindow";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };

export async function GET() {
  const now = Date.now();
  if (now < BIRTHDAY_START || now >= BIRTHDAY_END) {
    return new Response(null, { status: 404, headers });
  }
  const profile = await getCurrentProfile();
  if (!isBakeryScreenAccount(profile) && !canManageScreenMessages(profile)) {
    return new Response(null, { status: 403, headers });
  }
  const bytes = await readFile(path.join(process.cwd(), "app/api/productie/verjaardagsfoto/marieke.webp"));
  return new Response(new Uint8Array(bytes), { headers: { ...headers, "Content-Type": "image/webp" } });
}
