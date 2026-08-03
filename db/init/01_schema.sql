-- 学校外の学び場マッチングマップ スキーマ

CREATE TABLE places (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  kind        text NOT NULL, -- jidokan / gakudo / kids / library / culture
  ward        text NOT NULL,
  address     text NOT NULL DEFAULT '',
  lat         double precision,
  lng         double precision,
  tags        text[] NOT NULL DEFAULT '{}',
  phone       text NOT NULL DEFAULT '',
  url         text NOT NULL DEFAULT '',
  open_hours  text NOT NULL DEFAULT '',
  note        text NOT NULL DEFAULT '',
  source      text NOT NULL DEFAULT ''
);

CREATE INDEX places_tags_gin ON places USING gin (tags);
CREATE INDEX places_kind_idx ON places (kind);

CREATE TABLE events (
  id          serial PRIMARY KEY,
  name        text NOT NULL,
  description text NOT NULL DEFAULT '',
  venue       text NOT NULL DEFAULT '',
  address     text NOT NULL DEFAULT '',
  ward        text NOT NULL,
  lat         double precision,
  lng         double precision,
  start_date  date NOT NULL,
  end_date    date,
  orig_date   text NOT NULL DEFAULT '', -- オープンデータ上の元の開催日（デモ用に日付シフトしているため）
  tags        text[] NOT NULL DEFAULT '{}',
  target      text NOT NULL DEFAULT '',
  url         text NOT NULL DEFAULT '',
  source      text NOT NULL DEFAULT ''
);

CREATE INDEX events_tags_gin ON events USING gin (tags);
CREATE INDEX events_start_idx ON events (start_date);
