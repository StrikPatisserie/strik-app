import { redirect } from "next/navigation";
import { canAccessPath } from "../lib/auth/access";
import { requireCurrentProfile } from "../lib/auth/session";
import { staffWordPress } from "./wordpress.server";
import { StrikPageHeader, StrikShell, strikIcons } from "../StrikUI";
import NieuwsList from "./NieuwsList";
import {
  NewsPost,
  getLatestNewsPost,
  getNewsPostKey,
  isImportantNewsPost,
} from "./newsState";

export const dynamic = "force-dynamic";

export default async function NieuwsPage() {
  const profile = await requireCurrentProfile();
  if (!canAccessPath(profile, "/nieuws")) redirect("/");
  const res = await staffWordPress("news");
  if (!res.ok) throw new Error("Personeelsnieuws kon niet worden geladen.");

  const posts = (await res.json()) as NewsPost[];
  const latestPost = getLatestNewsPost(posts);
  const latestKey = latestPost ? getNewsPostKey(latestPost) : "";
  const latestDate = latestPost?.date || "";

  const important = posts
    .filter(isImportantNewsPost)
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const normal = posts
    .filter((p) => !isImportantNewsPost(p))
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  return (
    <StrikShell wide>
      <StrikPageHeader title="Nieuws" kicker="Winkel" icon={strikIcons.news} />

      <NieuwsList
        important={important}
        normal={normal}
        latestKey={latestKey}
        latestDate={latestDate}
      />
    </StrikShell>
  );
}
