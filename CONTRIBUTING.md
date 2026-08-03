# 開発者向けガイド

## 構成

- Next.js (App Router) + TypeScript + Tailwind CSS
- 地図: MapLibre GL JS + 国土地理院タイル（APIキー不要）
- DB: PostgreSQL 16（Docker、ポート5434）。タグは `text[]` カラム + GINインデックス
- データ: 東京都オープンデータAPI（`service.api.metro.tokyo.lg.jp`）から取り込み
  - 施設316件（板橋・文京・練馬・台東・中野・大田・墨田・豊島・世田谷・中央・荒川）
  - イベント148件（豊島・中央・あきる野）
  - 座標がないデータは国土地理院APIでジオコーディング（結果は `scripts/.geocache.json` にキャッシュ）

## ディレクトリ

| パス | 内容 |
| :--- | :--- |
| `app/` | 画面とAPIルート（`/` ランディング、`/explore` 地図・カレンダー統合画面、`/place/[id]` 施設詳細） |
| `lib/` | DB接続・タグ定義・距離計算 |
| `db/init/` | スキーマ（手書き）とシード（`ingest` で自動生成） |
| `scripts/ingest.mjs` | オープンデータ取り込みスクリプト |
| `scripts/architecture.py` | アーキテクチャ図の生成スクリプト（[diagrams](https://diagrams.mingrammer.com/)） |
| `.github/workflows/deploy.yml` | main への push で Cloudflare Workers へ自動デプロイ（[DEPLOY.md](DEPLOY.md#継続的デプロイgithub-actions)） |

`/explore` は「興味タグ」で絞り込んだ結果を、地図（空間軸）とカレンダー（時間軸）の2つの見方で切り替えて確認できる統合画面（`app/explore/ExploreView.tsx`）。マップは表示切替時も再マウントせず、カレンダー側の「地図で見る」から地点へ即座に飛べるようにしている。

## データの再取得

```bash
npm run ingest                        # APIから再取得して db/init/02_seed.sql を再生成
docker compose down -v && docker compose up -d   # DB再作成
```

取り込み対象のAPI一覧は `scripts/ingest.mjs` の `PLACE_SOURCES` / `EVENT_SOURCES` に定義。
新しい区市町村を追加するときは、[東京都オープンデータAPIカタログ](https://spec.api.metro.tokyo.lg.jp/spec/search)で検索し、
**必ず実呼び出しで生存確認してから**追加する（カタログには廃止済みAPIが混ざっている）。

## Lint / 型チェック

```bash
npm run lint
npx tsc --noEmit
```

## 起動

```bash
docker compose up -d   # DB起動（db/init/ のスキーマ+シードが自動投入される）
npm install
npm run dev            # http://localhost:3000
```
