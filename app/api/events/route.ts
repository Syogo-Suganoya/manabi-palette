import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

// month=YYYY-MM のイベントを返す。tags 指定時は「いずれかを含む」で絞り込み
export async function GET(req: NextRequest) {
  const month = req.nextUrl.searchParams.get("month")?.trim();
  const tagsParam = req.nextUrl.searchParams.get("tags")?.trim();
  const tags = tagsParam ? tagsParam.split(",").filter(Boolean) : [];

  if (!month || !/^\d{4}-\d{2}$/.test(month)) {
    return NextResponse.json({ error: "month=YYYY-MM is required" }, { status: 400 });
  }

  try {
    const db = await getDb();
    const conds = [`date_trunc('month', start_date) = $1::date`];
    const params: unknown[] = [`${month}-01`];
    if (tags.length) {
      params.push(tags);
      conds.push(`tags && $${params.length}::text[]`);
    }
    const r = await db.query(
      `SELECT id, name, description, venue, address, ward, lat, lng,
              to_char(start_date, 'YYYY-MM-DD') AS start_date,
              to_char(end_date, 'YYYY-MM-DD') AS end_date,
              orig_date, tags, target, url, source
       FROM events WHERE ${conds.join(" AND ")}
       ORDER BY start_date, name`,
      params
    );
    return NextResponse.json({ events: r.rows });
  } catch (e) {
    console.error("events query failed:", e);
    return NextResponse.json(
      { error: "イベントの取得に失敗しました" },
      { status: 500 }
    );
  }
}
