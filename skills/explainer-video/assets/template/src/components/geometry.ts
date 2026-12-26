/** 図の部品の場所。x, y は中心。線や流れも同じ Box から引く。 */
export type Box = { x: number; y: number; w: number; h: number };
export type Point = { x: number; y: number };
/** 3 次ベジェ曲線。始点、制御点 2 つ、終点。 */
export type Curve = [Point, Point, Point, Point];
export type Side = "left" | "right" | "top" | "bottom" | "center";

export const mix = (a: number, b: number, p: number) => a + (b - a) * p;

export const mixBox = (a: Box, b: Box, p: number): Box => ({
  x: a.x + (b.x - a.x) * p,
  y: a.y + (b.y - a.y) * p,
  w: a.w + (b.w - a.w) * p,
  h: a.h + (b.h - a.h) * p,
});

/** 箱の辺の中央から gap だけ外側の点。 */
export const anchor = (box: Box, side: Side, gap = 0): Point => {
  if (side === "left") return { x: box.x - box.w / 2 - gap, y: box.y };
  if (side === "right") return { x: box.x + box.w / 2 + gap, y: box.y };
  if (side === "top") return { x: box.x, y: box.y - box.h / 2 - gap };
  if (side === "bottom") return { x: box.x, y: box.y + box.h / 2 + gap };
  return { x: box.x, y: box.y };
};

/** 横（axis "y" なら縦）に出て横に着く、ケーブルのような曲線。高さがそろっていれば直線になる。 */
export const cable = (from: Point, to: Point, axis: "x" | "y" = "x", bend = 0.5): Curve => {
  const dx = axis === "x" ? (to.x - from.x) * bend : 0;
  const dy = axis === "y" ? (to.y - from.y) * bend : 0;
  return [from, { x: from.x + dx, y: from.y + dy }, { x: to.x - dx, y: to.y - dy }, to];
};

/** まっすぐな線。 */
export const straight = (from: Point, to: Point): Curve => [
  from,
  { x: from.x + (to.x - from.x) / 3, y: from.y + (to.y - from.y) / 3 },
  { x: from.x + ((to.x - from.x) * 2) / 3, y: from.y + ((to.y - from.y) * 2) / 3 },
  to,
];

const raw = ([a, b, c, d]: Curve, u: number): Point => {
  const v = 1 - u;
  const [i, j, k, l] = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
  return { x: a.x * i + b.x * j + c.x * k + d.x * l, y: a.y * i + b.y * j + c.y * k + d.y * l };
};

const STEPS = 24;
const tables = new WeakMap<Curve, number[]>();
const table = (curve: Curve) => {
  let lengths = tables.get(curve);
  if (!lengths) {
    lengths = [0];
    let last = curve[0];
    for (let i = 1; i <= STEPS; i++) {
      const point = raw(curve, i / STEPS);
      lengths.push(lengths[i - 1]! + Math.hypot(point.x - last.x, point.y - last.y));
      last = point;
    }
    tables.set(curve, lengths);
  }
  return lengths;
};

const lengthOf = (curve: Curve) => table(curve)[STEPS]!;

const pointAt = (curve: Curve, s: number, side = 0): Point => {
  const lengths = table(curve);
  const goal = Math.min(1, Math.max(0, s)) * lengths[STEPS]!;
  let i = 1;
  while (i < STEPS && lengths[i]! < goal) i++;
  const span = lengths[i]! - lengths[i - 1]!;
  const u = (i - 1 + (span ? (goal - lengths[i - 1]!) / span : 0)) / STEPS;
  const point = raw(curve, u);
  if (!side) return point;
  const ahead = raw(curve, Math.min(1, u + 0.01));
  const behind = raw(curve, Math.max(0, u - 0.01));
  const length = Math.hypot(ahead.x - behind.x, ahead.y - behind.y) || 1;
  return { x: point.x - ((ahead.y - behind.y) / length) * side, y: point.y + ((ahead.x - behind.x) / length) * side };
};

/** 曲線 1 本か、つながった曲線の列。 */
export type Track = Curve | Curve[];
const pieces = (track: Track): Curve[] => (Array.isArray(track[0]) ? (track as Curve[]) : [track as Curve]);

/** 逆向きの道のり。 */
export const reverse = (track: Track): Curve[] => pieces(track).toReversed().map(([a, b, c, d]) => [d, c, b, a]);

export const trackLength = (track: Track) => pieces(track).reduce((sum, curve) => sum + lengthOf(curve), 0);

/** 道のり全体で s（0 から 1）だけ進んだ点。side は進行方向の右側へのずれ。 */
export const along = (track: Track, s: number, side = 0): Point => {
  const curves = pieces(track);
  let rest = Math.min(1, Math.max(0, s)) * trackLength(track);
  for (const curve of curves) {
    const length = lengthOf(curve);
    if (rest <= length || curve === curves.at(-1)) return pointAt(curve, length ? rest / length : 0, side);
    rest -= length;
  }
  return curves[0]![0];
};

/** 線の形。side だけ横にずらすと、行きと帰りの 2 車線を引ける。 */
export const trackPath = (track: Track, side = 0) => {
  const curves = pieces(track);
  if (!side) return curves.map(([a, b, c, d], i) => `${i ? "" : `M ${a.x} ${a.y} `}C ${b.x} ${b.y} ${c.x} ${c.y} ${d.x} ${d.y}`).join(" ");
  return curves
    .flatMap((curve, k) => Array.from({ length: 33 }, (_, i) => pointAt(curve, i / 32, side)).slice(k ? 1 : 0))
    .map((point, i) => `${i ? "L" : "M"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
    .join(" ");
};
