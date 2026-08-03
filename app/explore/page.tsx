import { TAGS } from "@/lib/tags";
import ExploreView from "./ExploreView";

export default async function ExplorePage({
  searchParams,
}: {
  searchParams: Promise<{ tags?: string; view?: string }>;
}) {
  const { tags, view } = await searchParams;
  const valid = new Set(TAGS.map((t) => t.id));
  const initialTags = (tags?.split(",") ?? []).filter((t) => valid.has(t));
  const initialView = view === "calendar" ? "calendar" : "map";

  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono-tab text-xs tracking-[0.3em] text-stamp uppercase">Explore</p>
        <h1 className="text-2xl font-black">学び場をさがす</h1>
        <p className="text-sm text-ink-soft mt-1">
          興味タグでしぼり込み、「どこにあるか」は地図で、「いつ行けるか」はカレンダーで確認できます。
        </p>
      </div>
      <div className="relative left-1/2 right-1/2 -mx-[50vw] w-screen">
        <div className="max-w-[1600px] mx-auto px-4">
          <ExploreView initialTags={initialTags} initialView={initialView} />
        </div>
      </div>
    </div>
  );
}
