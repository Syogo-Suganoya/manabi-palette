import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/lib/db";
import { KINDS, tagById } from "@/lib/tags";

export default async function PlaceDetail({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  const db = await getDb();
  const r = await db.query(
    `SELECT id, name, kind, ward, address, lat, lng, tags, phone, url, open_hours, note, source
     FROM places WHERE id = $1`,
    [id]
  );
  const p = r.rows[0];
  if (!p) notFound();
  const kind = KINDS[p.kind] ?? KINDS.jidokan;

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <Link href="/explore" className="text-sm text-pine underline font-bold">
        ← さがすにもどる
      </Link>

      <div
        className="index-card p-6 space-y-4"
        style={{ borderTopColor: kind.markerColor }}
      >
        <div>
          <div className="font-mono-tab text-xs text-ink-soft uppercase tracking-wider">
            {kind.icon} {kind.label}・{p.ward}
          </div>
          <h1 className="text-2xl font-black">{p.name}</h1>
        </div>

        <div className="flex flex-wrap gap-1">
          {(p.tags as string[]).map((t) => {
            const def = tagById.get(t);
            return def ? (
              <span
                key={t}
                style={{ borderColor: def.color, color: def.color }}
                className="text-xs border rounded-full px-2 py-0.5"
              >
                {def.icon} {def.label}
              </span>
            ) : null;
          })}
        </div>

        <dl className="space-y-2 text-sm border-t-2 border-dashed border-ink/15 pt-4">
          <div className="flex gap-2">
            <dt className="w-24 shrink-0 font-bold text-ink-soft font-mono-tab text-xs uppercase pt-0.5">住所</dt>
            <dd>{p.address}</dd>
          </div>
          {p.open_hours && (
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 font-bold text-ink-soft font-mono-tab text-xs uppercase pt-0.5">開館時間</dt>
              <dd>{p.open_hours}</dd>
            </div>
          )}
          {p.phone && (
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 font-bold text-ink-soft font-mono-tab text-xs uppercase pt-0.5">電話</dt>
              <dd>{p.phone}</dd>
            </div>
          )}
          {p.note && (
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 font-bold text-ink-soft font-mono-tab text-xs uppercase pt-0.5">備考</dt>
              <dd>{p.note}</dd>
            </div>
          )}
          {p.url && (
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 font-bold text-ink-soft font-mono-tab text-xs uppercase pt-0.5">Web</dt>
              <dd>
                <a
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="text-pine underline break-all"
                >
                  {p.url}
                </a>
              </dd>
            </div>
          )}
        </dl>

        <div className="flex gap-3 pt-2">
          <a
            href={`https://maps.gsi.go.jp/#16/${p.lat}/${p.lng}/`}
            target="_blank"
            rel="noreferrer"
            className="text-sm bg-pine text-paper rounded-full px-4 py-2 font-bold hover:bg-pine-deep transition"
          >
            地理院地図で開く
          </a>
          <a
            href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}
            target="_blank"
            rel="noreferrer"
            className="text-sm border-2 border-pine text-pine rounded-full px-4 py-2 font-bold hover:bg-pine/5 transition"
          >
            経路をしらべる
          </a>
        </div>

        <p className="text-xs text-ink-soft pt-2 font-mono-tab">出典: {p.source}（東京都オープンデータAPI）</p>
      </div>
    </div>
  );
}
