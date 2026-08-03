import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

// タグ・種別で施設を検索する。tags は「いずれかを含む」(&&) で照合
export async function GET(req: NextRequest) {
  const tagsParam = req.nextUrl.searchParams.get("tags")?.trim();
  const tags = tagsParam ? tagsParam.split(",").filter(Boolean) : [];

  try {
    const db = await getDb();
    const where = tags.length ? `WHERE tags && $1::text[]` : "";
    const params = tags.length ? [tags] : [];
    const r = await db.query(
      `SELECT id, name, kind, ward, address, lat, lng, tags, phone, url, open_hours, note
       FROM places ${where} ORDER BY ward, name`,
      params
    );
    return NextResponse.json({ places: r.rows });
  } catch (e) {
    console.error("places query failed:", e);
    return NextResponse.json(
      { error: "施設の取得に失敗しました" },
      { status: 500 }
    );
  }
}
