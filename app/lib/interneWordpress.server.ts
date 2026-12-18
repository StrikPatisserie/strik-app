import "server-only";
import { fetchStaffWordPressUrl } from "../nieuws/wordpress.server";

export function fetchInternalRecord(
  name: "notes" | "bookings" | "team-agenda" | "wedding-cakes",
  params: URLSearchParams,
  init: RequestInit = {},
) {
  const url = new URL("https://strik-patisserie.nl/wp-json/strik/v1/" + name);
  url.search = params.toString();
  if (name !== "bookings") url.searchParams.set("key", process.env.WORDPRESS_STRIK_API_KEY || "schoonmaak-ijs-strik");
  return fetchStaffWordPressUrl(url, init);
}
