#!/usr/bin/env python3
"""アーキテクチャ図を生成する。

    /Library/Developer/CommandLineTools/usr/bin/python3 -m pip install diagrams
    /Library/Developer/CommandLineTools/usr/bin/python3 scripts/architecture.py

出力: docs/architecture.png (graphviz が必要: brew install graphviz)
"""

from pathlib import Path

from diagrams import Cluster, Diagram, Edge
from diagrams.generic.storage import Storage
from diagrams.onprem.client import Client, Users
from diagrams.onprem.container import Docker
from diagrams.onprem.database import PostgreSQL
from diagrams.programming.framework import NextJs
from diagrams.programming.language import NodeJS
from diagrams.saas.cdn import Cloudflare

OUT = Path(__file__).resolve().parent.parent / "docs" / "architecture"
OUT.parent.mkdir(exist_ok=True)

GRAPH_ATTR = {
    "fontsize": "20",
    "bgcolor": "white",
    "splines": "spline",
    "pad": "0.6",
    "nodesep": "0.7",
    "ranksep": "1.1",
    "fontname": "Hiragino Sans",
}
NODE_ATTR = {"fontsize": "12", "fontname": "Hiragino Sans"}
EDGE_ATTR = {"fontsize": "11", "fontname": "Hiragino Sans"}

with Diagram(
    "学校外の学び場マッチングマップ — アーキテクチャ",
    filename=str(OUT),
    outformat="png",
    show=False,
    direction="LR",
    graph_attr=GRAPH_ATTR,
    node_attr=NODE_ATTR,
    edge_attr=EDGE_ATTR,
):
    users = Users("保護者・子ども\n(ブラウザ)")

    with Cluster("事前取り込み (npm run ingest / 開発者の手元)"):
        opendata = Client("東京都オープンデータAPI\nservice.api.metro.tokyo.lg.jp\n(POST・認証不要)")
        geocode = Client("国土地理院\nジオコーディングAPI")
        ingest = NodeJS("scripts/ingest.mjs\n正規化・興味タグ付与\n日付シフト")
        seed = Storage("db/init/02_seed.sql\n施設316件 / イベント148件")

        opendata >> Edge(label="施設・イベント") >> ingest
        geocode >> Edge(label="住所→緯度経度\n(.geocache.json)") >> ingest
        ingest >> Edge(label="生成") >> seed

    with Cluster("本番 (Cloudflare)"):
        with Cluster("Cloudflare Workers — @opennextjs/cloudflare"):
            app = NextJs("Next.js App Router (SSR)\n/ ・/explore ・/place/[id]")
            api = NextJs("Route Handlers\n/api/places ・/api/events")
        hyperdrive = Cloudflare("Hyperdrive\n接続プール (TCP代理)")

        app >> Edge(style="dashed") >> api

    with Cluster("Neon (無料枠)"):
        neon = PostgreSQL("PostgreSQL 16\nplaces / events\ntags text[] + GINインデックス")

    with Cluster("ローカル開発 (npm run dev)"):
        localdb = Docker("Docker PostgreSQL\nlocalhost:5434\nDATABASE_URL で直結")

    tiles = Client("国土地理院タイル\ncyberjapandata.gsi.go.jp")

    users >> Edge(label="HTTPS") >> app
    users >> Edge(label="地図タイル取得\n(MapLibre GL JS)", style="dotted") >> tiles

    api >> Edge(label="pg (SQL)\nenv.HYPERDRIVE") >> hyperdrive
    hyperdrive >> Edge(label="postgres:// (直接接続)") >> neon

    seed >> Edge(label="SQL Editor / psql で投入", style="dashed") >> neon
    seed >> Edge(label="docker compose up で自動投入", style="dashed") >> localdb
