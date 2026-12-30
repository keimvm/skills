// 絵の座標は 960×540。キャンバスと出力画素だけを切り替え、文字や線は毎回描き直す。
import { createCanvas, GlobalFonts, Path2D } from "@napi-rs/canvas";

const names = new Set(GlobalFonts.families.map(f => f.family));
const pick = (...values) => values.find(v => names.has(v));
export const sans = pick("Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP", "Yu Gothic", "Meiryo", "IPAexGothic");
export const mincho = pick("Hiragino Mincho ProN", "Noto Serif CJK JP", "Noto Serif JP", "Yu Mincho", "IPAexMincho") ?? sans;
export const fonts = [sans, mincho];
export const ink = "#171222", cream = "#fff2cb", gold = "#f7c260", red = "#bd3928";
export let g;
export const ease = t => (t = Math.min(1, Math.max(0, t)), t * t * (3 - 2 * t));
export const rad = Math.PI / 180;

export function page(width) {
  if (!sans) throw new Error("日本語フォントを確認してください。Noto Sans CJK JP などを使用できます");
  const canvas = createCanvas(width, width * 9 / 16);
  const ctx = canvas.getContext("2d");
  ctx.scale(width / 960, width / 960);
  ctx.lineJoin = "round";
  return canvas;
}
export function begin(canvas) {
  g = canvas.getContext("2d");
  rect(0, 0, 960, 540, ink);
}
export function pose(x, y, k, degrees, fn, ky = k) {
  g.save();
  g.translate(x, y);
  g.rotate(degrees * rad);
  g.scale(k, ky);
  fn();
  g.restore();
}
export function gradient(x, y, a, b, ...colors) {
  const f = g.createLinearGradient(x, y, a, b);
  colors.forEach((color, i) => f.addColorStop(i / (colors.length - 1), color));
  return f;
}
export function glow(x, y, radius, color, outer = "#140b1800") {
  const f = g.createRadialGradient(x, y, 0, x, y, radius);
  f.addColorStop(0, color);
  f.addColorStop(1, outer);
  return f;
}
export function rect(x, y, w, h, color, border, width = 1) {
  if (color) { g.fillStyle = color; g.fillRect(x, y, w, h); }
  if (border) { g.lineWidth = width; g.strokeStyle = border; g.strokeRect(x, y, w, h); }
}
function paint(path, fill, stroke, width) {
  if (fill) { g.fillStyle = fill; g.fill(path); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = width; g.stroke(path); }
}
export function shape(svg, fill, stroke, width = 1) {
  paint(new Path2D(svg), fill, stroke, width);
}
export function poly(points, fill, stroke, width = 1) {
  const path = new Path2D();
  path.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) path.lineTo(points[i], points[i + 1]);
  if (fill) path.closePath();
  paint(path, fill, stroke, width);
}
export const line = (points, color, width = 1) => poly(points, null, color, width);
export function oval(x, y, rx, ry, color, stroke, width = 1) {
  const path = new Path2D();
  path.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  paint(path, color, stroke, width);
}
export function label(text, x, y, size, color = cream, family = sans, max = 900, edge) {
  g.save();
  g.font = 'bold ' + size + 'px "' + family + '"';
  g.textAlign = "center";
  const m = g.measureText(text);
  const base = y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  if (edge) { g.lineWidth = 3; g.strokeStyle = edge; g.strokeText(text, x, base, max); }
  g.fillStyle = color;
  g.fillText(text, x, base, max);
  g.restore();
}

// 固定した版に繊維を重ねる。毎コマ乱数を引くと、紙がちらつき、圧縮でも輪郭が傷む。
let paper;
export function finish(canvas, rows) {
  if (!paper || paper.width !== canvas.width) {
    paper = page(canvas.width);
    const c = paper.getContext("2d");
    let seed = 7;
    const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    for (let i = 0; i < 5600; i++) {
      c.fillStyle = i % 2 ? "#fff7db16" : "#150d232c";
      c.fillRect(rand() * 960, rand() * 540, 0.6 + rand() * 2, 0.35 + rand() * 0.6);
    }
  }
  g.drawImage(paper, 0, 0, 960, 540);
  rect(0, 0, 960, 540, glow(480, 224, 700, "#10081000", "#1208154d"));
  // 底のグラデーションは字幕の出入りで明滅させない。
  rect(0, 394, 960, 146, gradient(0, 394, 0, 540, "#0e091700", "#0e091780", "#0e0917ed"));
  for (const [i, text] of rows.entries()) {
    label(text, 480, 511 - 32 * (rows.length - 1 - i), 22, "white", sans, 880, "#0c0914");
  }
}
