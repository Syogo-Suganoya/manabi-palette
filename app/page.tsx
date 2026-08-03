import Link from "next/link";
import { TAGS } from "@/lib/tags";
import { getDb } from "@/lib/db";
import { Compass } from "@/components/Compass";
import { StampBadgeLink } from "@/components/StampBadge";

const STEPS = [
  { icon: "①", title: "すきにスタンプを押す", body: "工作・自然・読書など8タグから、気になるものをタップ。" },
  { icon: "②", title: "地図とカレンダーでさがす", body: "「どこにあるか」は地図、「いつ行けるか」はカレンダーで、同じ画面のまま切り替えて確認。" },
  { icon: "③", title: "気になる場所へでかける", body: "施設の詳細ページで住所・開館時間を確認し、そのままおでかけ。" },
];

const OFFSETS = [0, 10, -6, 14, -10, 4, 8, -4];

// 件数をリクエスト毎にDBから取る。ビルド時プリレンダリングだと
// ビルドマシンにDB接続が必要になり、シード更新時に再デプロイが要るため
export const dynamic = "force-dynamic";

export default async function Home() {
  const db = await getDb();
  const [places, events] = await Promise.all([
    db.query<{ kind: string; count: string }>(
      `SELECT kind, count(*)::text AS count FROM places GROUP BY kind`
    ),
    db.query<{ count: string }>(`SELECT count(*)::text AS count FROM events`),
  ]);
  const total = places.rows.reduce((s, r) => s + Number(r.count), 0);

  return (
    <div className="space-y-20">
      {/* ヒーロー: 探検ノートの表紙 */}
      <section className="relative overflow-hidden rounded-3xl border-2 border-ink/10 bg-white/40 px-6 py-14 sm:px-14">
        <Compass
          className="pointer-events-none absolute -right-16 -top-16 h-72 w-72 text-pine/10 rotate-[18deg] sm:h-96 sm:w-96"
        />
        <div className="relative max-w-xl space-y-6">
          <p className="font-mono-tab text-xs tracking-[0.3em] text-stamp uppercase">
            Tokyo Open Data / Field Guide No.13
          </p>
          <h1 className="text-4xl sm:text-5xl font-black leading-tight text-ink">
            きみの「すき」から、
            <br />
            <span className="ink-underline text-pine">学び場</span>へでかけよう
          </h1>
          <p className="text-ink-soft leading-relaxed">
            学校の外にも、好奇心を育てる場所がたくさんある。東京都のオープンデータをもとに、
            児童館・学童・図書館・文化施設と体験イベントを、子どもの興味に合わせて探せます。
          </p>

          <div className="flex flex-wrap gap-3 font-mono-tab text-sm">
            <span className="border-2 border-ink/15 rounded-full px-4 py-1.5 bg-white/60">
              学び場 <b className="text-pine text-base">{total}</b> か所
            </span>
            <span className="border-2 border-ink/15 rounded-full px-4 py-1.5 bg-white/60">
              イベント <b className="text-stamp text-base">{events.rows[0].count}</b> 件
            </span>
          </div>

          <div className="flex flex-wrap gap-4 pt-2">
            <Link
              href="/explore"
              className="bg-pine text-paper font-bold rounded-full px-8 py-3 shadow-[3px_3px_0_0_#1f4038] hover:translate-y-[-2px] transition"
            >
              🧭 さがしにいく
            </Link>
          </div>
        </div>
      </section>

      {/* 興味スタンプ: 署名要素。コルクボードに押した探検スタンプの見た目 */}
      <section>
        <h2 className="text-xl font-black text-center mb-1">
          すきなことに<span className="ink-underline text-stamp">スタンプ</span>を押そう
        </h2>
        <p className="text-sm text-ink-soft text-center mb-8">
          気になるタグをタップすると、対応する学び場を地図とカレンダーでさがせます
        </p>
        <div className="flex flex-wrap justify-center gap-x-5 gap-y-8 max-w-3xl mx-auto">
          {TAGS.map((t, i) => (
            <div key={t.id} style={{ transform: `translateY(${OFFSETS[i % OFFSETS.length]}px)` }}>
              <StampBadgeLink tag={t} index={i} href={`/explore?tags=${t.id}`} />
            </div>
          ))}
        </div>
      </section>

      {/* 使い方: 一筆書きの探検ルート */}
      <section>
        <h2 className="text-xl font-black text-center mb-10">
          使い方は<span className="ink-underline text-pine">3ステップ</span>
        </h2>
        <ol className="relative grid md:grid-cols-3 gap-10 md:gap-6">
          <div
            className="hidden md:block absolute top-6 left-[16.6%] right-[16.6%] border-t-2 border-dashed border-ink/25"
            aria-hidden
          />
          {STEPS.map((s) => (
            <li key={s.title} className="relative flex flex-col items-center text-center gap-2">
              <span className="relative z-10 bg-paper font-mono-tab text-2xl">{s.icon}</span>
              <h3 className="font-bold">{s.title}</h3>
              <p className="text-sm text-ink-soft max-w-[22ch]">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* データについて */}
      <section
        className="index-card p-5 text-sm text-ink-soft space-y-2 max-w-3xl mx-auto"
        style={{ borderTopColor: "var(--color-stamp)" }}
      >
        <h2 className="font-bold text-ink font-mono-tab text-xs tracking-widest uppercase">
          データについて
        </h2>
        <p>
          掲載している施設・イベントは、東京都オープンデータAPIで公開されている自治体のオープンデータ（板橋区・文京区・練馬区・台東区・中野区・大田区・墨田区・豊島区・世田谷区・中央区・荒川区・あきる野市）から取得しています。興味タグは施設種別とイベント内容をもとに機械的に付与したものです。
        </p>
        <p>
          ※イベントの開催日は、元データの更新が停止しているため、月日を保ったまま現在の年にシフトして表示しています（デモ用）。おでかけの際は各施設・自治体の公式情報をご確認ください。
        </p>
      </section>
    </div>
  );
}
