import { useId } from "react";
import { clamp01, mix, progress } from "../motion";
import { theme, tint } from "../theme";
import { useStroke } from "./camera";
import { trackPath, type Box, type Point, type Track } from "./geometry";

export const place = (box: Box): React.CSSProperties => ({
  position: "absolute",
  left: box.x - box.w / 2,
  top: box.y - box.h / 2,
  width: box.w,
  height: box.h,
});

/** 線や点を置く、画面いっぱいの SVG。 */
export const Layer: React.FC<{ children: React.ReactNode; opacity?: number }> = ({ children, opacity = 1 }) => (
  <svg width={1920} height={1080} fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute", inset: 0, overflow: "visible", opacity }}>
    {children}
  </svg>
);

/** 絵の置き場所。show は 0 から 1 で、小さめから元の大きさへ現れる。 */
export const Spot: React.FC<{ box: Box; show?: number; children: React.ReactNode }> = ({ box, show = 1, children }) => (
  <div style={{ ...place(box), opacity: clamp01(show * 2.5), scale: String(mix(0.86, 1, show)) }}>{children}</div>
);

type TextProps = {
  x: number;
  y: number;
  show?: number;
  size?: number;
  weight?: number;
  color?: string;
  align?: "left" | "center" | "right";
  /** 0 から 1。読まれた瞬間に少し大きくして目を引く。 */
  pop?: number;
  children: React.ReactNode;
};

/** 物の名前や値。x は align の側の端、y は行の中央。下から少し上がって現れる。 */
export const Label: React.FC<TextProps> = ({ x, y, show = 1, size = 32, weight = 600, color = theme.ink, align = "center", pop = 0, children }) => (
  <div
    data-text
    style={{
      position: "absolute",
      left: x,
      top: y,
      translate: `${align === "center" ? "-50%" : align === "right" ? "-100%" : "0"} calc(-50% + ${(1 - show) * 14}px)`,
      scale: String(1 + 0.14 * pop),
      transformOrigin: align === "center" ? "50% 50%" : `${align} 50%`,
      whiteSpace: "nowrap",
      fontSize: size,
      lineHeight: 1.35,
      fontWeight: weight,
      color,
      opacity: show,
    }}
  >
    {children}
  </div>
);

/** 値や用語の札。図の線の上に重ねても読めるよう、地を塗る。 */
export const Tag: React.FC<Omit<TextProps, "align" | "pop"> & { mono?: boolean }> = ({ x, y, show = 1, size = 34, weight = 650, color = theme.ink, mono = false, children }) => (
  <div
    data-text
    style={{
      position: "absolute",
      left: x,
      top: y,
      translate: "-50% -50%",
      scale: String(mix(0.9, 1, show)),
      padding: "0.32em 0.72em",
      whiteSpace: "nowrap",
      borderRadius: 14,
      border: `2.5px solid ${color}`,
      background: tint(color),
      color,
      fontFamily: mono ? theme.mono : undefined,
      fontSize: size,
      lineHeight: 1.3,
      fontWeight: weight,
      opacity: clamp01(show * 1.6),
    }}
  >
    {children}
  </div>
);

/** 曲線に沿った線。draw の分だけ伸びる。side で横にずらし、off（0 から 1）で外された線を薄い破線にする。 */
export const Wire: React.FC<{ track: Track; draw?: number; color?: string; width?: number; side?: number; off?: number }> = ({ track, draw = 1, color = theme.line, width = 3.2, side = 0, off = 0 }) => {
  const stroke = useStroke();
  if (draw <= 0.001) return null;
  const path = trackPath(track, side);
  return (
    <>
      <path d={path} pathLength={1} stroke={color} strokeWidth={stroke(width)} strokeDasharray="1 1" strokeDashoffset={1 - draw} opacity={1 - off} />
      {off > 0 ? <path d={path} stroke={color} strokeWidth={stroke(width)} strokeDasharray="2 14" opacity={off * draw * 0.8} /> : null}
    </>
  );
};

/** 上限の目盛りが付いた棒。上限を超えた分は赤になる。flash は目盛りの強調。 */
export const Meter: React.FC<{ x: number; y: number; w: number; value: number; limit: number; max: number; show?: number; flash?: number }> = ({ x, y, w, value, limit, max, show = 1, flash = 0 }) => {
  const clip = useId(); // 一覧では同じ図を何枚も並べるので、id を重ねない
  const height = 16;
  const edge = (limit / max) * w;
  const fill = clamp01(value / max) * w;
  return (
    <Layer opacity={show}>
      <clipPath id={clip}>
        <rect x={x} y={y - height / 2} width={w * show} height={height} rx={height / 2} />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect x={x} y={y - height / 2} width={w} height={height} fill={theme.raised} />
        <rect x={x} y={y - height / 2} width={Math.min(fill, edge)} height={height} fill={theme.green} />
        <rect x={x + edge} y={y - height / 2} width={Math.max(0, fill - edge)} height={height} fill={theme.red} />
      </g>
      <path d={`M ${x + edge} ${y - 17 - 7 * flash} V ${y + 17 + 7 * flash}`} stroke={tint(theme.amber, flash * 100, theme.ink)} strokeWidth={4 + 4 * flash} />
    </Layer>
  );
};

/** 流れる点。trail は少し前の位置を新しい順に並べたもので、速いほど長い尾になる。 */
export const Dot: React.FC<{ at: Point; trail?: Point[]; color: string; radius?: number; opacity?: number }> = ({ at, trail = [], color, radius = 8.5, opacity = 1 }) => {
  const points = [at, ...trail];
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i < points.length; i++) {
    const [a, b] = i ? [points[i - 1]!, points[i]!] : [points[0]!, points[1] ?? points[0]!];
    const length = Math.hypot(a.x - b.x, a.y - b.y);
    if (length < 0.4) continue;
    const half = radius * 0.94 * (1 - i / (points.length - 1));
    const [nx, ny] = [(-(a.y - b.y) / length) * half, ((a.x - b.x) / length) * half];
    left.push(`${points[i]!.x + nx} ${points[i]!.y + ny}`);
    right.unshift(`${points[i]!.x - nx} ${points[i]!.y - ny}`);
  }
  return (
    <g opacity={opacity}>
      {left.length > 1 ? <path d={`M ${[...left, ...right].join(" L ")} Z`} fill={color} opacity={0.38} /> : null}
      <circle cx={at.x} cy={at.y} r={radius} fill={color} />
    </g>
  );
};

/** 話している物を囲んで広がる線。age は合図からの秒数。 */
export const Halo: React.FC<{ box: Box; age: number; color?: string; radius?: number }> = ({ box, age, color = theme.amber, radius = 30 }) => {
  if (age < 0 || age > 1.6) return null;
  return (
    <Layer>
      {[0, 0.45].map((delay) => {
        const p = progress(age - delay, 1.1);
        if (p <= 0) return null;
        const grow = 22 * p;
        return (
          <rect key={delay} x={box.x - box.w / 2 - grow} y={box.y - box.h / 2 - grow} width={box.w + grow * 2} height={box.h + grow * 2} rx={radius + grow} stroke={color} strokeWidth={5} opacity={1 - p} />
        );
      })}
    </Layer>
  );
};
