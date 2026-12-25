// 色と文字の決まりはここだけで変える。シーンに色コードを直接書かない。
export const theme = {
  bg: "#12151B",
  surface: "#1B2029",
  raised: "#262D38",
  ink: "#F2F4F7",
  muted: "#A6B0BE",
  line: "#566173",
  grid: "#252B36",
  /** 点が通る道。線より目立たない帯にする */
  road: "#1F2630",
  /** 流れるもの、依頼 */
  blue: "#6FAEFF",
  /** 正常、応答 */
  green: "#4CD9A3",
  /** 注目、判断 */
  amber: "#FFC765",
  /** 故障、超過。ほかの意味に使わない */
  red: "#FF6F6F",
  /** 4 種類目以降の区別 */
  purple: "#B99BFF",
  cyan: "#5AD1E8",
  font: "'Inter Variable', 'Noto Sans JP Variable', sans-serif",
  mono: "'JetBrains Mono Variable', 'Noto Sans JP Variable', monospace",
};

/** 動画とサムネイルに共通する、画面の地と文字の設定。 */
export const canvas: React.CSSProperties = { background: theme.bg, color: theme.ink, fontFamily: theme.font, textRendering: "geometricPrecision", fontFeatureSettings: "'palt', 'tnum'" };

/** 色を薄めた塗り。線と文字に使う色を渡す。 */
export const tint = (color: string, amount = 16, base: string = theme.bg) => `color-mix(in srgb, ${color} ${amount}%, ${base})`;

// 1920x1080。図は STAGE の内側に置く。上は章の見出しの場所。
export const STAGE = { left: 96, top: 170, right: 1824, bottom: 1000 };
