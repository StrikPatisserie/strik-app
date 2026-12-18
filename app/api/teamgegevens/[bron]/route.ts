import {canAccessPath, canAccessWeddingCakes, hasFullAccess} from "@/app/lib/auth/access";
import {getCurrentProfile} from "@/app/lib/auth/session";
import {fetchInternalRecord} from "@/app/lib/interneWordpress.server";
import {getNoteShop} from "@/app/management/notities/notesApi";

export const dynamic = "force-dynamic";
const headers = {"Cache-Control":"private, no-store", "X-Robots-Tag":"noindex, nofollow", "X-Content-Type-Options":"nosniff"};
type Context = {params: Promise<{bron: string}>};

function unavailable(status: number) {
  return Response.json({message:"Niet beschikbaar."}, {status, headers});
}
async function handle(request: Request, context: Context) {
  const {bron} = await context.params;
  const profile = await getCurrentProfile();
  if (!profile?.active) return unavailable(401);
  const url = new URL(request.url);
  const read = request.method === "GET" || request.method === "HEAD";
  if (!read && request.headers.get("origin") && request.headers.get("origin") !== url.origin) return unavailable(403);
  const params = new URLSearchParams();
  switch (bron) {
    case "notes": {
      const shop = url.searchParams.get("winkel") || "";
      if (!hasFullAccess(profile)) return unavailable(403);
      if (!getNoteShop(shop)) return unavailable(400);
      if (!read && request.method !== "PUT") return unavailable(405);
      params.set("winkel", shop);
      break;
    }
    case "team-agenda":
      if (!canAccessPath(profile,"/strik-agenda") || (!read && !hasFullAccess(profile))) return unavailable(403);
      if (!read && request.method !== "PUT") return unavailable(405);
      break;
    case "bookings":
      if (!read) return unavailable(405);
      if (!canAccessWeddingCakes(profile)) return unavailable(403);
      break;
    case "wedding-cakes":
      if (!canAccessWeddingCakes(profile)) return unavailable(403);
      for (const key of ["search","deliveryDate","year","limit","code"]) {
        const value = url.searchParams.get(key);
        if (value) params.set(key,value);
      }
      break;
    default:
      return unavailable(404);
  }
  const body = request.method === "PUT" ? await request.text() : undefined;
  const res = await fetchInternalRecord(bron, params, {
    method:request.method, body, headers: body === undefined ? undefined : {"Content-Type":"application/json"}
  });
  if (!res.ok) return unavailable(res.status);
  return new Response(res.body,{status:res.status,headers:{...headers,"Content-Type":"application/json; charset=utf-8"}});
}
export {handle as GET, handle as HEAD, handle as PUT, handle as DELETE};
