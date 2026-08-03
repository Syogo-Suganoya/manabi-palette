# デプロイ手順書 — Neon + Cloudflare Workers

| 役割 | サービス | 費用 |
| :--- | :--- | :--- |
| アプリ本体 (Next.js SSR + API) | Cloudflare Workers（`@opennextjs/cloudflare` アダプタ） | 無料枠内（1日10万リクエストまで無料） |
| DB (PostgreSQL) | Neon 無料枠 | 無料（ストレージ0.5GB） |
| DBへの接続 | Cloudflare Hyperdrive | 無料枠内 |

> **なぜこの構成か**: このアプリはトップの件数表示・`/explore`・`/place/[id]` がすべてサーバー側でDBを引くため、
> 静的ホスティング（Cloudflare Pages の静的配信のみ）では動かない。
> また Cloudflare Workers は Node.js の `net` によるTCP接続を直接は張れないため、`pg`（node-postgres）は
> そのままでは動かない。**Hyperdrive** が Workers–Postgres 間の接続をプロキシ・プーリングしてくれるので、
> クエリ発行部分のSQLは変更不要（接続の作り方だけ手順0で差し替える）。
> ローカル開発（`npm run dev` / Docker Postgres）にも影響しない。

> **DBに Cloudflare D1 を使わない理由**: このアプリは興味タグの絞り込みに PostgreSQL の配列型
> （`tags text[]` + GINインデックス + `&&` 演算子）と `date_trunc` / `to_char` を使っている。
> D1（SQLite）ではこれらが使えず、スキーマとクエリの全面的な書き換えが必要になるため、
> Postgres のまま Neon + Hyperdrive を使う。

このリポジトリには既に以下が設定済みなので、コードの変更は不要（`<HYPERDRIVE_ID>` を埋めるだけ）:

- `@opennextjs/cloudflare` / `wrangler` / `pg-cloudflare`（依存関係）
- [`wrangler.jsonc`](wrangler.jsonc)（Workerの設定。`hyperdrive` バインディングのプレースホルダ入り）
- [`open-next.config.ts`](open-next.config.ts)（Cloudflareアダプタの設定）
- [`lib/db.ts`](lib/db.ts)（Workers上では`env.HYPERDRIVE`、ローカルでは`DATABASE_URL`を自動で使い分け）
- `package.json` の `cf:preview` / `cf:deploy` スクリプト

---

## 手順1: Neon でDBを作る（約5分）

1. https://neon.tech を開き、**Sign up** → Googleアカウントでサインアップ
2. プロジェクト作成画面で以下を入力して **Create project**
   - Project name: `manabiba`（任意）
   - Postgres version: そのまま（16以上）
   - Region: **Asia Pacific (Singapore)** など、いちばん近いリージョン
3. 作成直後のダッシュボードに **Connection string** が表示される。
   **「Pooled connection」のチェックを外した**、直接接続の文字列をコピーする
   （`postgresql://ユーザー名:パスワード@ep-xxxx.ap-xxxx.aws.neon.tech/neondb?sslmode=require` の形式。
   Hyperdrive自身がコネクションプーリングを行うため、Neon側のPoolerは経由しない方が安定する）

## 手順2: スキーマとシードデータを投入（約5分）

このアプリは施設・イベントを**事前取り込み方式**で持つため、スキーマに加えてシードSQLの投入が必須。

1. Neon のダッシュボード左メニューから **SQL Editor** を開く
2. [`db/init/01_schema.sql`](db/init/01_schema.sql) の中身を全部コピーして貼り付け、**Run**
3. 続けて [`db/init/02_seed.sql`](db/init/02_seed.sql) の中身を貼り付けて **Run**
4. 左メニューの **Tables** で `places`（316行）と `events`（148行）ができていれば成功

> `02_seed.sql` は464行のINSERTがあり、SQL Editorが重い/タイムアウトする場合がある。
> そのときは半分ずつに分けて実行するか、ローカルから直接流し込む:
>
> ```bash
> psql "postgresql://ユーザー名:パスワード@ep-xxxx.ap-xxxx.aws.neon.tech/neondb?sslmode=require" \
>   -f db/init/01_schema.sql -f db/init/02_seed.sql
> ```

## 手順3: Cloudflareアカウントの準備とログイン（約5分）

1. https://dash.cloudflare.com でアカウントにログイン（付与されたアカウントを使用）
2. ローカルでCLIにログインする

   ```bash
   npx wrangler login
   ```

   ブラウザが開くので、Cloudflareアカウントで認可する

## 手順4: Hyperdrive を作成する（約5分）

Neonの接続文字列をCloudflareに登録し、Hyperdriveの設定を作る。

```bash
npx wrangler hyperdrive create manabiba \
  --connection-string="postgresql://ユーザー名:パスワード@ep-xxxx.ap-xxxx.aws.neon.tech/neondb?sslmode=require"
```

実行すると `id = "xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"` が出力される。この値を
`wrangler.jsonc` の `hyperdrive[0].id` の `<HYPERDRIVE_ID>` と置き換える。

```jsonc
"hyperdrive": [
  {
    "binding": "HYPERDRIVE",
    "id": "ここにコマンド出力のidを貼る",
    "localConnectionString": "postgres://manabiba:manabiba@localhost:5434/manabiba"
  }
]
```

埋めた `id` は**そのままコミットする**（秘匿情報ではなく、GitHub ActionsのCDもこの値を使う）。
`account_id` は設定済み。

> `localConnectionString` はローカルの `wrangler dev` 実行時にDocker PostgresへHyperdrive経由で
> 繋ぐための設定。**本番のNeon接続文字列とは別物**なので変更不要
> （`docker-compose.yml` のポート5434・ユーザー/DB名 `manabiba` と一致している）。

## 手順5: ローカルでビルド・動作確認（約5分）

デプロイ前に、Cloudflare Workers環境を模したローカルプレビューで確認する。

```bash
# Docker PostgresがまだならDBを起動
docker compose up -d

# Cloudflare向けにビルド
npm run cf:preview
```

- 開くURL（デフォルト `http://localhost:8788` 付近）でトップの件数が **316か所・148件** と出ればDB接続OK
- `/explore` で地図にピンが出て、カレンダー表示に切り替えられれば描画もOK

## 手順6: デプロイ

```bash
npm run cf:deploy
```

初回はCloudflareアカウント・プロジェクトの確認を求められる場合がある。
完了すると `https://manabiba.<あなたのサブドメイン>.workers.dev` のURLが発行される。

動作確認チェックリスト:
- [ ] `/` — ヒーローに件数（316か所・148件）が出る（←これがDB接続の確認）
- [ ] `/explore` 地図 — 施設ピンが表示され、興味タグで件数が絞り込まれる
- [ ] `/explore` カレンダー — 月のイベントが出て、「地図で見る」で地図側にジャンプできる
- [ ] `/place/[id]` — 一覧から施設をタップして詳細（住所・開館時間）が表示される

---

## 継続的デプロイ（GitHub Actions）

手順6まで手動で成功したら、以降は **main への push で自動デプロイ**に切り替えられる。
ワークフローは [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) にあり、次の流れで動く。

1. `verify` ジョブ — `npm ci` → `npm run lint` → `npx tsc --noEmit`
2. `deploy` ジョブ — `npm run cf:deploy`

アカウントIDとHyperdrive IDは秘匿情報ではないので `wrangler.jsonc` にコミットしてある。
そのためCIに渡す秘密は **APIトークン1つだけ**。

`*.md` と `docs/` だけの変更ではデプロイしない。手動実行（Actionsタブの **Run workflow**）も可能。
DBのシードはこのワークフローの対象外（[デプロイ後のデータ更新](#デプロイ後のデータ更新)を参照）。

### CD-1: CloudflareのAPIトークンを作る（テンプレートは使わない）

[ダッシュボード → My Profile → API Tokens](https://dash.cloudflare.com/profile/api-tokens) → **Create Token** →
一覧の最下部にある **Create Custom Token** の「Get started」を選ぶ（"Edit Cloudflare Workers" などの
既成テンプレートは、このアプリに不要なゾーン権限まで含むため使わない）。

| 項目 | 設定 |
| :--- | :--- |
| Token name | `manabiba-github-actions` |
| Permissions | `Account` / `Workers Scripts` / **Edit** |
| Permissions | `Account` / `Account Settings` / **Read** |
| Permissions | `Account` / `Hyperdrive` / **Read** |
| Account Resources | `Include` / 対象のアカウントのみ |
| Client IP Address Filtering | 空のまま（GitHub Actionsの送信元IPは固定されない） |
| TTL | 任意（無期限で問題ないが、期限を切るなら更新日をカレンダーに入れる） |

**Continue to summary** → **Create Token**。表示されたトークンはこの画面でしか見られないのでコピーしておく。
ゾーン（DNS）権限は不要 —— `workers.dev` のサブドメインに出すだけで独自ドメインを使っていないため。

> 権限を絞った結果デプロイが `Authentication error [code: 10000]` で落ちる場合は、
> エラーメッセージが要求しているスコープだけを足す。テンプレートに戻さない。

### CD-2: GitHubにSecretを登録する

リポジトリの **Settings → Secrets and variables → Actions → Secrets** で登録する。

| 名前 | 値 |
| :--- | :--- |
| `CLOUDFLARE_API_TOKEN` | CD-1で作ったトークン |

登録するのはこれだけ。アカウントID（`account_id`）とHyperdrive ID（`hyperdrive[0].id`）は
`wrangler.jsonc` にコミット済みのため、Secret / Variable への登録は不要。
**手順4のIDを `wrangler.jsonc` に書いてコミットしていないとデプロイが失敗する**点にだけ注意。

`deploy` ジョブは `environment: production` を指定しているため、
**Settings → Environments** に `production` という名前の環境を作っておく。
承認者（Required reviewers）を設定すれば、デプロイ前に手動承認を挟むこともできる。

### CD-3: 動作確認

```bash
git push origin main
```

Actionsタブでワークフローの成否を確認し、成功したら
`https://manabiba.<あなたのサブドメイン>.workers.dev` を開いて[手順6のチェックリスト](#手順6-デプロイ)を再確認する。

| 症状 | 対処 |
| :--- | :--- |
| `Authentication error [code: 10000]` | `CLOUDFLARE_API_TOKEN` の未登録・誤り、またはトークンの権限不足 |
| Hyperdrive関連のエラーでデプロイが落ちる | `wrangler.jsonc` の `id` が `<HYPERDRIVE_ID>` のままコミットされていないか確認（手順4） |
| `npm ci` が lockfile 不一致で失敗 | ローカルで `npm install` した結果の `package-lock.json` をコミットする |
| Actionsが起動しない | 変更が `*.md` / `docs/` のみでないか確認（`paths-ignore` の対象） |

---

## トラブルシューティング

| 症状 | 対処 |
| :--- | :--- |
| `npm run cf:preview` / `cf:deploy` で `Could not resolve "pg-cloudflare"` | `pg-cloudflare` が依存関係に入っているか確認。`next.config.ts` の `serverExternalPackages: ["pg", "pg-cloudflare"]` が外れていないか確認 |
| クローン直後に `wrangler` 系コマンドが動かない | このリポジトリはnpmのinstallスクリプトをブロックする設定のため、Cloudflareランタイム本体（`workerd`）のダウンロードが保留されることがある。`npm approve-scripts workerd esbuild` で許可してから `npm install` し直す |
| トップの件数が出ない／`/explore` が空 | Hyperdriveの`id`が`wrangler.jsonc`に正しく設定されているか確認。Neonの接続文字列がプールなし（直接接続）になっているか確認 |
| ローカルの`wrangler dev`だけDB接続できない | `docker compose up -d` でPostgresが起動しているか確認。`wrangler.jsonc`の`localConnectionString`のポート（5434）が`docker-compose.yml`と一致しているか確認 |
| 地図タイルだけ表示されない | 国土地理院タイル（`cyberjapandata.gsi.go.jp`）への外部リクエスト。`compatibility_flags` に `global_fetch_strictly_public` が入っているか確認 |
| Neon接続で認証エラー | 接続文字列の `&channel_binding=require` を削除して試す |

## デプロイ後のデータ更新

オープンデータを取り込み直したいとき:

1. ローカルで `npm run ingest` を実行して `db/init/02_seed.sql` を再生成
2. Neon の SQL Editor で `TRUNCATE places, events RESTART IDENTITY;` を実行
3. 新しい `02_seed.sql` を貼り付けて **Run**

アプリ側の再デプロイは不要（データはDBのみ）。

## 費用の目安

- **Neon**: 無料枠（0.5GB / 自動サスペンドあり）で十分。カード登録不要
- **Cloudflare Workers**: 無料枠（1日10万リクエストまで）で十分。カード登録不要
- **Hyperdrive**: 無料枠内（リクエスト数に応じた課金だが、このアプリの規模なら通常は0円）
