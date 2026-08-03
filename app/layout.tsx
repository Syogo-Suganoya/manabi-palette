import type { Metadata } from "next";
import Link from "next/link";
import { Compass } from "@/components/Compass";
import "./globals.css";

export const metadata: Metadata = {
  title: "たんけんノート | 学校外の学び場マップ",
  description:
    "子どもの興味に合わせて児童館・図書館・体験イベントを探せる、東京都オープンデータ活用マップ",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="min-h-full flex flex-col text-ink">
        <header className="border-b-2 border-ink/10">
          <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between">
            <Link href="/" className="flex items-center gap-2 text-pine">
              <Compass className="h-8 w-8" />
              <span className="font-bold text-lg tracking-tight">たんけんノート</span>
            </Link>
            <nav className="text-sm font-bold">
              <Link
                href="/explore"
                className="rounded-t-lg border-2 border-b-0 border-transparent hover:border-ink/15 px-4 py-2 hover:bg-white/60"
              >
                🧭 さがす
              </Link>
            </nav>
          </div>
        </header>
        <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-8">
          {children}
        </main>
        <footer className="border-t-2 border-ink/10 text-center text-xs text-ink-soft py-4 px-4 font-mono-tab">
          データ出典: 東京都オープンデータAPI（板橋区・文京区・練馬区・台東区・中野区・大田区・墨田区・豊島区・世田谷区・中央区・荒川区・あきる野市）/ 地図: 国土地理院 / ジオコーディング: 国土地理院API
          <br />
          ※イベントの開催日はオープンデータ更新停止のため、元データの月日を現在の年にシフトして表示しています（デモ用）
        </footer>
      </body>
    </html>
  );
}
