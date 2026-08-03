// 興味関心タグのカタログ。施設・イベントの tags カラムの値と対応する
// color はスタンプのインク色(CSS変数 --color-tag-*)を指すキー
export type TagDef = { id: string; label: string; icon: string; color: string };

export const TAGS: TagDef[] = [
  { id: "asobi", label: "遊び・交流", icon: "🎈", color: "var(--color-tag-asobi)" },
  { id: "craft", label: "工作・ものづくり", icon: "🎨", color: "var(--color-tag-craft)" },
  { id: "book", label: "読書・おはなし", icon: "📚", color: "var(--color-tag-book)" },
  { id: "nature", label: "自然・生き物", icon: "🌳", color: "var(--color-tag-nature)" },
  { id: "science", label: "科学・プログラミング", icon: "🔬", color: "var(--color-tag-science)" },
  { id: "sports", label: "スポーツ・運動", icon: "⚽", color: "var(--color-tag-sports)" },
  { id: "art", label: "芸術・音楽", icon: "🎭", color: "var(--color-tag-art)" },
  { id: "afterschool", label: "放課後の居場所", icon: "🏠", color: "var(--color-tag-afterschool)" },
];

export const tagById = new Map(TAGS.map((t) => [t.id, t]));

export const KINDS: Record<string, { label: string; icon: string; markerColor: string }> = {
  jidokan: { label: "児童館", icon: "🎈", markerColor: "#b23a48" },
  kids: { label: "キッズプラザ", icon: "🛝", markerColor: "#c1440e" },
  gakudo: { label: "学童クラブ", icon: "🏠", markerColor: "#a9782f" },
  library: { label: "図書館", icon: "📚", markerColor: "#2f5d50" },
  culture: { label: "文化施設", icon: "🎭", markerColor: "#7b4b94" },
};
