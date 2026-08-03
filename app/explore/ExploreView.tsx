"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import maplibregl from "maplibre-gl";
import { TAGS, KINDS, tagById } from "@/lib/tags";
import { haversineKm } from "@/lib/geo";
import { StampBadgeButton } from "@/components/StampBadge";

type Place = {
  id: number;
  name: string;
  kind: string;
  ward: string;
  address: string;
  lat: number;
  lng: number;
  tags: string[];
  phone: string;
  url: string;
  open_hours: string;
  note: string;
};

type Ev = {
  id: number;
  name: string;
  description: string;
  venue: string;
  address: string;
  ward: string;
  lat: number | null;
  lng: number | null;
  start_date: string;
  end_date: string | null;
  orig_date: string;
  tags: string[];
  target: string;
  url: string;
  source: string;
};

type View = "map" | "calendar";

// 位置情報が取れない場合の基準点（東京駅）
const FALLBACK = { lat: 35.681236, lng: 139.767125 };
const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];

const GSI_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    gsi: {
      type: "raster",
      tiles: ["https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png"],
      tileSize: 256,
      attribution:
        '<a href="https://maps.gsi.go.jp/development/ichiran.html" target="_blank">国土地理院</a>',
    },
  },
  layers: [{ id: "gsi", type: "raster", source: "gsi" }],
};

function ym(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// オープンデータの一部レコードで緯度経度が入れ替わっているため、描画前に補正・検証する
function toLngLat(lat: number, lng: number): [number, number] | null {
  const inRange = (v: number, max: number) => Number.isFinite(v) && Math.abs(v) <= max;
  if (inRange(lat, 90) && inRange(lng, 180)) return [lng, lat];
  if (inRange(lng, 90) && inRange(lat, 180)) return [lat, lng];
  return null;
}

export default function ExploreView({
  initialTags,
  initialView,
}: {
  initialTags: string[];
  initialView: View;
}) {
  const [selected, setSelected] = useState<string[]>(initialTags);
  const [view, setView] = useState<View>(initialView);

  const [places, setPlaces] = useState<Place[]>([]);
  const [origin, setOrigin] = useState<{ lat: number; lng: number } | null>(null);
  const [geoState, setGeoState] = useState<"pending" | "ok" | "denied">("pending");
  const [placeError, setPlaceError] = useState<string | null>(null);

  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [events, setEvents] = useState<Ev[]>([]);
  const [activeDay, setActiveDay] = useState<string | null>(null);
  const [eventError, setEventError] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ lat: number; lng: number } | null>(null);

  const mapRef = useRef<maplibregl.Map | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const placeMarkersRef = useRef<maplibregl.Marker[]>([]);
  const eventMarkersRef = useRef<maplibregl.Marker[]>([]);
  const originMarkerRef = useRef<maplibregl.Marker | null>(null);

  // 現在地取得（拒否されたら東京駅基準にフォールバック）
  useEffect(() => {
    const fallback = () => {
      setOrigin(FALLBACK);
      setGeoState("denied");
    };
    if (!navigator.geolocation) {
      const t = setTimeout(fallback, 0);
      return () => clearTimeout(t);
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoState("ok");
      },
      fallback,
      { timeout: 8000 }
    );
  }, []);

  // 施設取得（タグで絞り込み。地図・一覧どちらでも使う）
  useEffect(() => {
    const q = selected.length ? `?tags=${selected.join(",")}` : "";
    fetch(`/api/places${q}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setPlaceError(d.error);
        else setPlaces(d.places);
      })
      .catch(() => setPlaceError("施設の取得に失敗しました"));
  }, [selected]);

  // イベント取得（表示中の月・タグで絞り込み。カレンダーと地図の両方で使う）
  useEffect(() => {
    const q = new URLSearchParams({ month: ym(month) });
    if (selected.length) q.set("tags", selected.join(","));
    fetch(`/api/events?${q}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setEventError(d.error);
        else {
          setEvents(d.events);
          setEventError(null);
        }
      })
      .catch(() => setEventError("イベントの取得に失敗しました"));
  }, [month, selected]);

  // 距離順に並べ替えた表示用リスト
  const sortedPlaces = useMemo(() => {
    const o = origin ?? FALLBACK;
    return places
      .map((p) => ({ ...p, distanceKm: haversineKm(o.lat, o.lng, p.lat, p.lng) }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [places, origin]);

  const byDay = useMemo(() => {
    const m = new Map<string, Ev[]>();
    for (const e of events) {
      (m.get(e.start_date) ?? m.set(e.start_date, []).get(e.start_date)!).push(e);
    }
    return m;
  }, [events]);

  const cells = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const list: (string | null)[] = Array(first.getDay()).fill(null);
    for (let d = 1; d <= days; d++) {
      list.push(
        `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`
      );
    }
    return list;
  }, [month]);

  const shownEvents = activeDay ? (byDay.get(activeDay) ?? []) : events;

  // 地図初期化（一度だけ。表示切替してもマップは維持し、状態を保つ）
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: GSI_STYLE,
      center: [FALLBACK.lng, FALLBACK.lat],
      zoom: 11,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    map.addControl(new maplibregl.NavigationControl(), "top-right");
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // 地図表示に切り替わった際、レイアウト変更後にサイズを再計算させる
  useEffect(() => {
    if (view === "map") {
      const t = setTimeout(() => mapRef.current?.resize(), 0);
      return () => clearTimeout(t);
    }
  }, [view]);

  // 施設ピン + 現在地ピンの更新
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    placeMarkersRef.current.forEach((m) => m.remove());
    placeMarkersRef.current = [];

    const placeLngLats: [number, number][] = [];
    for (const p of sortedPlaces) {
      const ll = toLngLat(p.lat, p.lng);
      if (!ll) continue;
      placeLngLats.push(ll);
      const kind = KINDS[p.kind] ?? KINDS.jidokan;
      const el = document.createElement("div");
      el.textContent = kind.icon;
      el.style.cssText = `font-size:15px; line-height:1; width:26px; height:26px; display:flex; align-items:center; justify-content:center; border-radius:999px; background:#f1ead9; border:2px solid ${kind.markerColor}; cursor:pointer; box-shadow: 1px 2px 0 0 ${kind.markerColor};`;
      const popup = new maplibregl.Popup({ offset: 14 }).setHTML(
        `<div style="font-weight:bold">${p.name}</div>` +
          `<div style="font-size:12px;color:#5c6a52">${kind.label} / ${p.address}</div>` +
          `<a href="/place/${p.id}" style="font-size:12px;color:${kind.markerColor};font-weight:bold;text-decoration:underline">くわしく見る →</a>`
      );
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat(ll)
        .setPopup(popup)
        .addTo(map);
      placeMarkersRef.current.push(marker);
    }

    if (originMarkerRef.current) originMarkerRef.current.remove();
    if (origin && geoState === "ok") {
      const el = document.createElement("div");
      el.textContent = "📍";
      el.style.cssText = "font-size:24px; line-height:1;";
      originMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat([origin.lng, origin.lat])
        .addTo(map);
    }

    if (placeLngLats.length && !focus) {
      const bounds = new maplibregl.LngLatBounds();
      placeLngLats.slice(0, 10).forEach((ll) => bounds.extend(ll));
      if (origin) bounds.extend([origin.lng, origin.lat]);
      map.fitBounds(bounds, { padding: 60, maxZoom: 14 });
    }
  }, [sortedPlaces, origin, geoState, focus]);

  // イベントピンの更新（同じ地図に、施設とは違う形で重ねて表示する）
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    eventMarkersRef.current.forEach((m) => m.remove());
    eventMarkersRef.current = [];

    for (const e of events) {
      if (e.lat == null || e.lng == null) continue;
      const ll = toLngLat(e.lat, e.lng);
      if (!ll) continue;
      const el = document.createElement("div");
      el.style.cssText = `font-size:13px; line-height:1; width:24px; height:24px; display:flex; align-items:center; justify-content:center; border-radius:6px; transform:rotate(45deg); background:#f1ead9; border:2px dashed var(--color-stamp); cursor:pointer;`;
      const inner = document.createElement("div");
      inner.style.cssText = "transform:rotate(-45deg);";
      inner.textContent = "🗓️";
      el.appendChild(inner);
      const popup = new maplibregl.Popup({ offset: 16 }).setHTML(
        `<div style="font-weight:bold">${e.name}</div>` +
          `<div style="font-size:12px;color:#5c6a52">${Number(e.start_date.slice(5, 7))}/${Number(e.start_date.slice(8))} ・ ${e.ward}${e.venue ? " / " + e.venue : ""}</div>`
      );
      const marker = new maplibregl.Marker({ element: el })
        .setLngLat(ll)
        .setPopup(popup)
        .addTo(map);
      eventMarkersRef.current.push(marker);
    }
  }, [events]);

  // 「地図で見る」で指定した地点へ移動
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focus) return;
    map.flyTo({ center: [focus.lng, focus.lat], zoom: 15 });
  }, [focus]);

  const toggle = (id: string) =>
    setSelected((cur) =>
      cur.includes(id) ? cur.filter((t) => t !== id) : [...cur, id]
    );

  const moveMonth = (diff: number) => {
    setMonth((m) => new Date(m.getFullYear(), m.getMonth() + diff, 1));
    setActiveDay(null);
  };

  const jumpToMap = (lat: number, lng: number) => {
    const ll = toLngLat(lat, lng);
    if (!ll) return;
    setFocus({ lat: ll[1], lng: ll[0] });
    setView("map");
  };

  const eventsWithLocation = events.filter((e) => e.lat != null && e.lng != null).length;

  return (
    <div className="space-y-4">
      {/* 興味スタンプ: 地図・カレンダー共通のフィルタ */}
      <div className="flex flex-wrap items-center gap-2">
        {TAGS.map((t, i) => (
          <StampBadgeButton
            key={t.id}
            tag={t}
            index={i}
            active={selected.includes(t.id)}
            onClick={() => toggle(t.id)}
          />
        ))}
        {selected.length > 0 && (
          <button onClick={() => setSelected([])} className="text-sm text-ink-soft underline px-2">
            クリア
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-soft font-mono-tab">
          学び場 {sortedPlaces.length} 件・{month.getMonth() + 1}月のイベント {events.length} 件
          {eventsWithLocation > 0 ? `（うち地図表示 ${eventsWithLocation} 件）` : ""}
        </p>
        {/* 表示切替: 空間(地図)と時間(カレンダー)、同じデータの2つの見方 */}
        <div className="inline-flex border-2 border-ink/15 rounded-full p-0.5 bg-white/50">
          <button
            onClick={() => setView("map")}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${
              view === "map" ? "bg-pine text-paper" : "text-ink-soft hover:text-ink"
            }`}
          >
            🗺️ 地図
          </button>
          <button
            onClick={() => setView("calendar")}
            className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${
              view === "calendar" ? "bg-sky text-paper" : "text-ink-soft hover:text-ink"
            }`}
          >
            📅 カレンダー
          </button>
        </div>
      </div>

      {placeError && <p className="text-stamp text-sm">{placeError}</p>}

      {/* 地図パネル: 表示切替してもマップは常時マウントし続ける（状態保持・瞬時切替のため） */}
      <div className={view === "map" ? "grid lg:grid-cols-5 gap-4" : "hidden"}>
        <div
          ref={containerRef}
          className="lg:col-span-3 h-[420px] lg:h-[640px] rounded-xl overflow-hidden border-2 border-ink/15 bg-paper-deep"
        />
        <ul className="lg:col-span-2 space-y-2 max-h-[640px] overflow-y-auto pr-1">
          <li className="text-xs text-ink-soft px-1">
            {geoState === "ok"
              ? "現在地から近い順"
              : geoState === "denied"
                ? "東京駅から近い順（位置情報が利用できないため）"
                : "現在地を取得中…"}
            ・破線ダイヤ形 🗓️ はこの月のイベント
          </li>
          {sortedPlaces.map((p) => {
            const kind = KINDS[p.kind] ?? KINDS.jidokan;
            return (
              <li key={p.id}>
                <Link
                  href={`/place/${p.id}`}
                  className="index-card flex gap-3 p-3 hover:shadow-md transition"
                  style={{ borderTopColor: kind.markerColor }}
                >
                  <div className="flex-1 min-w-0">
                    <div className="font-mono-tab text-[10px] text-ink-soft uppercase tracking-wider">
                      {kind.label}・{p.ward}
                    </div>
                    <div className="font-bold truncate">
                      {kind.icon} {p.name}
                    </div>
                    <div className="text-xs text-ink-soft mt-0.5 truncate">{p.address}</div>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {p.tags.map((t) => {
                        const def = tagById.get(t);
                        return def ? (
                          <span
                            key={t}
                            style={{ borderColor: def.color, color: def.color }}
                            className="text-[10px] border rounded-full px-1.5 py-0.5"
                          >
                            {def.icon} {def.label}
                          </span>
                        ) : null;
                      })}
                    </div>
                  </div>
                  <div className="shrink-0 self-center border-l-2 border-dashed border-ink/15 pl-3 text-right font-mono-tab">
                    <div className="text-lg font-bold text-pine">
                      {p.distanceKm < 10 ? p.distanceKm.toFixed(1) : Math.round(p.distanceKm)}
                    </div>
                    <div className="text-[10px] text-ink-soft -mt-1">km</div>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>

      {/* カレンダーパネル */}
      <div className={view === "calendar" ? "grid lg:grid-cols-2 gap-6" : "hidden"}>
        {eventError && <p className="text-stamp text-sm lg:col-span-2">{eventError}</p>}
        <div className="index-card p-4" style={{ borderTopColor: "var(--color-sky)" }}>
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => moveMonth(-1)} className="px-3 py-1 rounded hover:bg-ink/5 font-bold text-lg">
              ←
            </button>
            <div className="font-black text-lg font-mono-tab">
              {month.getFullYear()}-{String(month.getMonth() + 1).padStart(2, "0")}
            </div>
            <button onClick={() => moveMonth(1)} className="px-3 py-1 rounded hover:bg-ink/5 font-bold text-lg">
              →
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-xs font-bold text-ink-soft mb-1 font-mono-tab">
            {WEEKDAYS.map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((day, i) =>
              day === null ? (
                <div key={`x${i}`} />
              ) : (
                <button
                  key={day}
                  onClick={() => setActiveDay((cur) => (cur === day ? null : day))}
                  className={`aspect-square rounded-lg text-sm relative border-2 transition font-mono-tab ${
                    activeDay === day
                      ? "bg-sky text-paper border-sky font-bold"
                      : byDay.has(day)
                        ? "bg-sky/15 border-sky/50 text-sky hover:bg-sky/25 font-bold"
                        : "border-transparent text-ink-soft"
                  }`}
                >
                  {Number(day.slice(8))}
                  {byDay.has(day) && (
                    <span
                      className={`absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] ${
                        activeDay === day ? "text-paper" : "text-sky"
                      }`}
                    >
                      ●{byDay.get(day)!.length}
                    </span>
                  )}
                </button>
              )
            )}
          </div>
          <p className="text-xs text-ink-soft mt-3">
            ※開催日は元データ（更新停止中）の月日を今年にシフトしたデモ表示です
          </p>
        </div>

        <div>
          <h2 className="font-bold mb-2">
            {activeDay
              ? `${Number(activeDay.slice(5, 7))}月${Number(activeDay.slice(8))}日のイベント（${shownEvents.length}件）`
              : `${month.getMonth() + 1}月のイベント（${shownEvents.length}件）`}
          </h2>
          <ul className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
            {shownEvents.map((e) => (
              <li key={e.id} className="index-card p-3" style={{ borderTopColor: "var(--color-sky)" }}>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-bold">{e.name}</span>
                  <span className="text-xs text-ink-soft shrink-0 font-mono-tab">
                    {Number(e.start_date.slice(5, 7))}/{Number(e.start_date.slice(8))}
                    {e.end_date && e.end_date !== e.start_date
                      ? `〜${Number(e.end_date.slice(5, 7))}/${Number(e.end_date.slice(8))}`
                      : ""}
                  </span>
                </div>
                <div className="text-xs text-ink-soft mt-1">
                  {e.ward}
                  {e.venue ? ` / ${e.venue}` : ""}
                  {e.target ? ` / 対象: ${e.target}` : ""}
                </div>
                {e.description && <p className="text-sm text-ink-soft mt-1">{e.description}</p>}
                <div className="flex flex-wrap items-center gap-1 mt-1.5">
                  {e.tags.map((t) => {
                    const def = tagById.get(t);
                    return def ? (
                      <span
                        key={t}
                        style={{ borderColor: def.color, color: def.color }}
                        className="text-[10px] border rounded-full px-1.5 py-0.5"
                      >
                        {def.icon} {def.label}
                      </span>
                    ) : null;
                  })}
                  {e.lat != null && e.lng != null && toLngLat(e.lat, e.lng) && (
                    <button
                      onClick={() => jumpToMap(e.lat as number, e.lng as number)}
                      className="text-[10px] font-bold text-pine underline ml-auto"
                    >
                      🗺️ 地図で見る
                    </button>
                  )}
                </div>
              </li>
            ))}
            {shownEvents.length === 0 && (
              <li className="text-sm text-ink-soft p-3">この条件のイベントはありません</li>
            )}
          </ul>
        </div>
      </div>
    </div>
  );
}
