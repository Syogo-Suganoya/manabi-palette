// 東京都オープンデータAPIから施設・イベントを取得し、db/init/02_seed.sql を生成する
// 使い方: npm run ingest → docker compose down -v && docker compose up -d で再投入
import { writeFileSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const BASE = "https://service.api.metro.tokyo.lg.jp/api";
const GEOCACHE_PATH = join(ROOT, "scripts", ".geocache.json");

// ---------- 東京都オープンデータAPI ----------
async function fetchAll(apiId) {
  const res = await fetch(`${BASE}/${apiId}/json?limit=1000`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`Tokyo API ${apiId} responded ${res.status}`);
  const data = await res.json();
  return data.hits ?? [];
}

// ---------- 国土地理院ジオコーディング（結果はファイルにキャッシュ） ----------
const geocache = existsSync(GEOCACHE_PATH)
  ? JSON.parse(readFileSync(GEOCACHE_PATH, "utf8"))
  : {};

async function geocode(address) {
  if (!address) return null;
  if (address in geocache) return geocache[address];
  const res = await fetch(
    `https://msearch.gsi.go.jp/address-search/AddressSearch?q=${encodeURIComponent(address)}`,
    { signal: AbortSignal.timeout(10000) }
  );
  const candidates = await res.json();
  const coords = candidates?.[0]?.geometry?.coordinates;
  const v = coords ? { lat: coords[1], lng: coords[0] } : null;
  geocache[address] = v;
  await new Promise((r) => setTimeout(r, 150)); // 公共APIへの連続アクセスを抑制
  return v;
}

// ---------- タグ付け ----------
// 施設種別からのルールベース付与（元データにタグは存在しないため）
const KIND_TAGS = {
  jidokan: ["asobi", "craft"],
  kids: ["asobi", "craft"],
  gakudo: ["afterschool"],
  library: ["book"],
  culture: ["art"],
};

// イベント名・説明のキーワードマッチ
const EVENT_TAG_RULES = [
  ["craft", /工作|ものづくり|クラフト|手づくり|手作り|折り紙|陶芸/],
  ["nature", /自然|昆虫|生き物|生きもの|植物|農|野鳥|花|川あそび|水辺|公園たんけん/],
  ["book", /読書|絵本|おはなし|図書|ブックト/],
  ["science", /科学|実験|プログラミング|ロボット|天文|星空|プラネタ/],
  ["sports", /スポーツ|運動|体操|ダンス|マラソン|水泳|武道/],
  ["art", /音楽|コンサート|美術|アート|演劇|映画|寄席|伝統|茶道|華道/],
  ["asobi", /こども|子ども|子供|親子|キッズ|ファミリー|まつり|祭/],
];

function eventTags(text) {
  const tags = EVENT_TAG_RULES.filter(([, re]) => re.test(text)).map(([t]) => t);
  return tags.length ? tags : ["asobi"];
}

// ---------- 施設ソース定義 ----------
// map() は API の1行を共通形式 {name, kind, ward, address, lat, lng, phone, url, open_hours, note} に変換する
const s = (v) => (v == null ? "" : String(v).trim());
const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n !== 0 ? n : null;
};

// 推奨データセット標準フォーマット（練馬区・公立図書館情報など）
function mapStandard(kind, ward) {
  return (h) => ({
    name: s(h["名称"]),
    kind,
    ward,
    address: s(h["所在地_連結表記"]) || `東京都${ward}${s(h["所在地_町字"])}${s(h["所在地_番地以下"])}`,
    lat: num(h["緯度"]),
    lng: num(h["経度"]),
    phone: s(h["電話番号"]),
    url: s(h["URL"]),
    open_hours: [s(h["開始時間"]), s(h["終了時間"])].filter(Boolean).join("〜"),
    note: s(h["利用可能時間特記事項"]),
  });
}

const PLACE_SOURCES = [
  {
    label: "板橋区 CAP'S(児童館)一覧",
    apiId: "t131199d0000000811-917e985e0ceeddab5978f85a8a8f2082-0",
    map: (h) => ({
      name: s(h["名称"]), kind: "jidokan", ward: "板橋区",
      address: s(h["住所"]), lat: num(h["緯度"]), lng: num(h["経度"]),
      phone: s(h["電話番号"]), url: s(h["関連ホームページ"]), open_hours: "", note: "",
    }),
  },
  {
    label: "文京区 児童館",
    apiId: "t131059d0213040002-5307dc892bee1f5700297325147f63ee-0",
    map: (h) => ({
      name: s(h["施設名"]), kind: "jidokan", ward: "文京区",
      address: s(h["住所"]), lat: num(h["緯度"]), lng: num(h["経度"]),
      phone: s(h["電話番号"]), url: "",
      open_hours: [s(h["開館時刻"]), s(h["閉館時刻"])].filter(Boolean).join("〜"),
      note: s(h["休館日"]) ? `休館日: ${s(h["休館日"])}` : "",
    }),
  },
  {
    label: "練馬区 児童館",
    apiId: "t131202d0000000078-16059ddab92cdbaa21f09213f1b8b56a-0",
    map: mapStandard("jidokan", "練馬区"),
  },
  {
    label: "練馬区 単独学童クラブ",
    apiId: "t131202d0000000079-aba352edae4252b63973afe0dd7f79d3-0",
    map: mapStandard("gakudo", "練馬区"),
  },
  {
    label: "台東区 児童館・こどもクラブ",
    apiId: "t131067d0000000080-189da315ae57317af6b9d65be282390d-0",
    map: (h) => ({
      name: s(h["名称"]),
      kind: s(h["小分類"]).includes("こどもクラブ") ? "gakudo" : "jidokan",
      ward: "台東区",
      address: `東京都台東区${s(h["所在地"])}`,
      lat: num(h["Y座標"]), lng: num(h["X座標"]), // このデータはX=経度/Y=緯度
      phone: s(h["電話番号"]), url: "", open_hours: "", note: s(h["情報"]),
    }),
  },
  {
    label: "中野区 児童館・学童・キッズプラザ",
    apiId: "t131148d0000000045-a0217c302a10aeab3ae8c78fad0e43b0-0",
    map: (h) => {
      const name = s(h["名称"]);
      const kind = /キッズ/.test(name) ? "kids" : /学童/.test(name) ? "gakudo" : "jidokan";
      return {
        name, kind, ward: "中野区",
        address: s(h["住所"]), lat: null, lng: null, // 座標なし→ジオコーディング
        phone: s(h["電話番号"]),
        url: "", open_hours: [s(h["開始時間"]), s(h["終了時間"])].filter(Boolean).join("〜"),
        note: s(h["利用可能曜日"]),
      };
    },
  },
  {
    label: "中野区 文化施設",
    apiId: "t131148d0000000049-144d725ca49b90a2bad079bb1e73a15c-0",
    map: (h) => ({
      name: s(h["名称"]), kind: "culture", ward: "中野区",
      address: s(h["住所"]), lat: null, lng: null,
      phone: s(h["電話番号"]), url: "", open_hours: "", note: "",
    }),
  },
  {
    label: "大田区 図書館一覧",
    apiId: "t131113d0000000021-6aacaf22bea70d65eec21d76a7648811-0",
    map: (h) => ({
      name: s(h["名称"]), kind: "library", ward: "大田区",
      address: s(h["住所"]), lat: num(h["緯度"]), lng: num(h["経度"]),
      phone: s(h["電話番号"]), url: "", open_hours: "", note: "",
    }),
  },
  {
    label: "墨田区 図書館",
    apiId: "t131075d0000000097-169a7613eafdcdeae15b62b00b6bcfb5-0",
    map: (h) => ({
      name: s(h["施設名称"]), kind: "library", ward: "墨田区",
      address: s(h["所在地"]), lat: num(h["緯度"]), lng: num(h["経度"]),
      phone: s(h["電話番号"]), url: s(h["URL"]), open_hours: "", note: "",
    }),
  },
  {
    label: "豊島区 公立図書館情報",
    apiId: "t131164d3100000005-18137db6df605e9987aac00f5b6f69d9-0",
    map: mapStandard("library", "豊島区"),
  },
  {
    label: "文京区 公立図書館情報",
    apiId: "t131059d3100000005-5549a866e2f79c5e0000d266297a2988-0",
    map: mapStandard("library", "文京区"),
  },
  {
    label: "板橋区 公立図書館情報",
    apiId: "t131199d3100000005-2822e6da469fa95f7eb2856147b7ee40-0",
    map: mapStandard("library", "板橋区"),
  },
  {
    label: "世田谷区 公立図書館情報",
    apiId: "t131121d3100000005-2abbbbf0dff4b973bc7c2fd067918c8f-0",
    map: mapStandard("library", "世田谷区"),
  },
  {
    label: "中央区 公立図書館情報",
    apiId: "t131024d3100000005-ac22dcc8d09db8443dd99c5689e481b8-0",
    map: mapStandard("library", "中央区"),
  },
  {
    label: "荒川区 公立図書館情報",
    apiId: "t131181d3100000005-b10fc602357d9aed33ed19eb72e224c7-0",
    map: mapStandard("library", "荒川区"),
  },
];

// ---------- イベントソース定義 ----------
const EVENT_SOURCES = [
  {
    label: "豊島区 イベント一覧",
    apiId: "t131164d0000000006-1b4fb1857d1b7d9f06823942e3a8abda-0",
    ward: "豊島区",
  },
  {
    label: "中央区 イベント一覧",
    apiId: "t131024d0000000041-e5e6d00248bbe97738bfb80d0d3d3e00-0",
    ward: "中央区",
  },
  {
    label: "あきる野市 イベント一覧",
    apiId: "t132284d0000000001-09f2644897c9c0e441eff89bf321c3c4-0",
    ward: "あきる野市",
    // このAPIは「緯度」列に経度、「経度」列に緯度が入っており、列名と中身が逆
    swapLatLng: true,
  },
];

// 開催日はオープンデータ上では2018〜2023年で更新停止のため、
// 月日を保ったまま「今日から1年以内」に収まる年へシフトしてデモ利用する
function parseDate(raw) {
  const m = s(raw).match(/(?:(\d{4})[/.年-])?\s*(\d{1,2})[/.月-]\s*(\d{1,2})/);
  if (!m) return null;
  return { month: Number(m[2]), day: Number(m[3]) };
}

function shiftDate({ month, day }, today) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  let year = today.getFullYear();
  const d = new Date(year, month - 1, day);
  if (Number.isNaN(d.getTime())) return null;
  if (d < today) year += 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// ---------- SQL生成 ----------
const q = (v) => `'${String(v).replaceAll("'", "''")}'`;
const qn = (v) => (v == null ? "NULL" : String(v));
const qa = (arr) => `ARRAY[${arr.map(q).join(",")}]::text[]`;

async function main() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const lines = ["-- 自動生成: scripts/ingest.mjs（東京都オープンデータAPI取得結果）", ""];
  let geocoded = 0;

  // 施設
  let placeCount = 0;
  for (const src of PLACE_SOURCES) {
    const hits = await fetchAll(src.apiId);
    let kept = 0;
    for (const h of hits) {
      const p = src.map(h);
      if (!p.name) continue;
      if (p.lat == null || p.lng == null) {
        const g = await geocode(p.address);
        if (!g) continue; // 座標が得られない施設は地図に載せられないため除外
        p.lat = g.lat;
        p.lng = g.lng;
        geocoded++;
      }
      const tags = KIND_TAGS[p.kind] ?? [];
      lines.push(
        `INSERT INTO places (name, kind, ward, address, lat, lng, tags, phone, url, open_hours, note, source) VALUES (` +
          [q(p.name), q(p.kind), q(p.ward), q(p.address), qn(p.lat), qn(p.lng), qa(tags),
           q(p.phone), q(p.url), q(p.open_hours), q(p.note), q(src.label)].join(", ") + `);`
      );
      kept++;
      placeCount++;
    }
    console.log(`${src.label}: ${kept}/${hits.length} 件`);
  }

  // イベント
  lines.push("");
  let eventCount = 0;
  for (const src of EVENT_SOURCES) {
    const hits = await fetchAll(src.apiId);
    let kept = 0;
    for (const h of hits) {
      const name = s(h["イベント名"]);
      const startRaw = s(h["開始日"]);
      const md = parseDate(startRaw);
      if (!name || !md) continue;
      const start = shiftDate(md, today);
      if (!start) continue;
      const endMd = parseDate(s(h["終了日"]));
      const end = endMd ? shiftDate(endMd, today) : null;
      const address = s(h["住所"]) || s(h["場所名称"] ? `${src.ward}` : "");
      let lat = num(h["緯度"]), lng = num(h["経度"]);
      if (src.swapLatLng) [lat, lng] = [lng, lat];
      if ((lat == null || lng == null) && s(h["住所"])) {
        const g = await geocode(s(h["住所"]));
        if (g) { lat = g.lat; lng = g.lng; geocoded++; }
      }
      const desc = s(h["説明"]);
      lines.push(
        `INSERT INTO events (name, description, venue, address, ward, lat, lng, start_date, end_date, orig_date, tags, target, url, source) VALUES (` +
          [q(name), q(desc), q(s(h["場所名称"])), q(address), q(src.ward), qn(lat), qn(lng),
           q(start), end && end >= start ? q(end) : "NULL", q(startRaw),
           qa(eventTags(`${name} ${desc}`)), q(s(h["対象者"])), q(s(h["URL"]) || s(h["コンテンツURL"])), q(src.label)].join(", ") + `);`
      );
      kept++;
      eventCount++;
    }
    console.log(`${src.label}: ${kept}/${hits.length} 件`);
  }

  writeFileSync(join(ROOT, "db", "init", "02_seed.sql"), lines.join("\n") + "\n");
  writeFileSync(GEOCACHE_PATH, JSON.stringify(geocache));
  console.log(`\n施設 ${placeCount} 件 / イベント ${eventCount} 件（うちジオコーディング ${geocoded} 件）→ db/init/02_seed.sql`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
