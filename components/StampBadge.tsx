import Link from "next/link";
import type { CSSProperties } from "react";
import type { TagDef } from "@/lib/tags";

// このアプリの署名要素: 興味タグを「インクスタンプ」として表現するバッジ。
// トップの大きな台紙にも、マップ/イベントの絞り込みバーにも同じ見た目で使う。

const ROTATIONS = [-3, 2, -1, 3, -2, 1, -3, 2];

type CommonProps = {
  tag: TagDef;
  index?: number;
  size?: "lg" | "sm";
};

function Icon({ tag, size }: { tag: TagDef; size: "lg" | "sm" }) {
  return (
    <span className={size === "lg" ? "text-3xl" : "text-base"}>{tag.icon}</span>
  );
}

export function StampBadgeLink({
  tag,
  index = 0,
  size = "lg",
  href,
}: CommonProps & { href: string }) {
  const rotate = ROTATIONS[index % ROTATIONS.length];
  return (
    <Link
      href={href}
      style={{ "--stamp-color": tag.color, transform: `rotate(${rotate}deg)` } as CSSProperties}
      className={`stamp-badge flex flex-col items-center justify-center gap-1 font-bold text-center transition hover:scale-105 ${
        size === "lg" ? "aspect-square p-4" : "px-3 py-1 flex-row gap-1.5 text-sm"
      }`}
    >
      <Icon tag={tag} size={size} />
      <span className={size === "lg" ? "text-sm leading-tight" : ""}>{tag.label}</span>
    </Link>
  );
}

export function StampBadgeButton({
  tag,
  index = 0,
  size = "sm",
  active,
  onClick,
}: CommonProps & { active: boolean; onClick: () => void }) {
  const rotate = active ? 0 : ROTATIONS[index % ROTATIONS.length] * 0.4;
  return (
    <button
      type="button"
      onClick={onClick}
      data-active={active}
      style={{ "--stamp-color": tag.color, transform: `rotate(${rotate}deg)` } as CSSProperties}
      className={`stamp-badge flex items-center gap-1.5 font-bold ${
        size === "lg" ? "aspect-square flex-col p-4 text-center" : "px-3 py-1.5 text-sm"
      }`}
    >
      <Icon tag={tag} size={size} />
      <span>{tag.label}</span>
    </button>
  );
}
