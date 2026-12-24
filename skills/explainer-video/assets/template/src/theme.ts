// 色と文字の決まりはここだけで変える。シーンに色コードを直接書かない。
export const theme = {
  bg: "#1E2124",
  surface: "#292D32",
  ink: "#F1F3F5",
  muted: "#AEB5BD",
  line: "#6B737C",
  blue: "#5AA9FF",
  green: "#45D195",
  amber: "#FFB547",
  red: "#FF7070",
  purple: "#C08CFF",
  cyan: "#45CBEA",
  font: "'Noto Sans JP Variable', sans-serif",
  mono: "'JetBrains Mono Variable', 'Noto Sans JP Variable', monospace",
};

/** 章の色。番号順に使い、足りなければ先頭へ戻る。 */
export const chapterColors = [theme.blue, theme.green, theme.amber, theme.purple, theme.cyan, theme.red];

/** 色を薄めた塗り。線と文字に使う色を渡す。 */
export const tint = (color: string) => `color-mix(in srgb, ${color} 18%, ${theme.bg})`;

// 1920x1080。図は STAGE の内側に置く。上は章の見出しの場所。
// script.json の captions を true にするときは bottom を 850 とみなす。
export const STAGE = { left: 100, top: 170, right: 1820, bottom: 1000 };
