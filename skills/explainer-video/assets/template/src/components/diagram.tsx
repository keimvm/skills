import { useCurrentFrame, useVideoConfig } from "remotion";
import { theme, tint } from "../theme";
import { useCue, useCueFrame } from "./cues";

/** 図の部品の場所。x, y は中心。矢印や線も同じ Box から引く。 */
export type Box = { x: number; y: number; w: number; h: number };

const place = (box: Box): React.CSSProperties => ({
  position: "absolute",
  left: box.x - box.w / 2,
  top: box.y - box.h / 2,
  width: box.w,
  height: box.h,
});

/** 線画と名前。at の合図で描かれる。名前は絵の下に付き、box には含まれない。 */
export const Node: React.FC<{
  box: Box;
  art: React.FC<{ w: number; h: number; color?: string; draw?: number }>;
  label?: string;
  at?: string;
  delay?: number;
  color?: string;
}> = ({ box, art: Art, label, at = "start", delay = 0, color }) => {
  const p = useCue(at, delay);
  return (
    <div style={{ ...place(box), opacity: Math.min(1, p * 4) }}>
      <Art w={box.w} h={box.h} color={color} draw={p} />
      {label ? (
        <div
          style={{
            position: "absolute",
            top: box.h + 10,
            left: "50%",
            translate: "-50%",
            whiteSpace: "nowrap",
            fontSize: 34,
            fontWeight: 500,
            color: color ?? theme.muted,
            opacity: p,
          }}
        >
          {label}
        </div>
      ) : null}
    </div>
  );
};

/** 数値や用語の札。値は等幅の書体で出す。 */
export const Tag: React.FC<{ box: Box; text: string; at?: string; delay?: number; color?: string; size?: number }> = ({
  box,
  text,
  at = "start",
  delay = 0,
  color = theme.muted,
  size = 38,
}) => {
  const p = useCue(at, delay);
  return (
    <div
      style={{
        ...place(box),
        boxSizing: "border-box",
        display: "grid",
        placeItems: "center",
        whiteSpace: "nowrap",
        borderRadius: 12,
        border: `3px solid ${color}`,
        background: tint(color),
        color,
        fontFamily: theme.mono,
        fontSize: size,
        fontWeight: 600,
        opacity: p,
        scale: String(0.92 + 0.08 * p),
      }}
    >
      {text}
    </div>
  );
};

/** 箱の縁どうしを結ぶ直線の両端。gap は箱と線のすき間。 */
export const edge = (a: Box, b: Box, gap = 16) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  const inset = (box: Box) =>
    Math.min(dx ? (box.w / 2) * (length / Math.abs(dx)) : Infinity, dy ? (box.h / 2) * (length / Math.abs(dy)) : Infinity) + gap;
  const ux = dx / length;
  const uy = dy / length;
  const s = inset(a);
  const e = inset(b);
  return { x1: a.x + ux * s, y1: a.y + uy * s, x2: b.x - ux * e, y2: b.y - uy * e };
};

const Layer: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <svg width={1920} height={1080} style={{ position: "absolute", inset: 0 }}>{children}</svg>
);

/** at の合図で from から to へ伸びる線。head で矢じりを付ける。 */
export const Link: React.FC<{ from: Box; to: Box; at?: string; delay?: number; color?: string; head?: boolean; dashed?: boolean }> = ({
  from,
  to,
  at = "start",
  delay = 0,
  color = theme.line,
  head = false,
  dashed = false,
}) => {
  const p = useCue(at, delay);
  if (p < 0.02) return null;
  const { x1, y1, x2, y2 } = edge(from, to);
  const x = x1 + (x2 - x1) * p;
  const y = y1 + (y2 - y1) * p;
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  return (
    <Layer>
      <g stroke={color} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <line x1={x1} y1={y1} x2={x} y2={y} strokeDasharray={dashed ? "4 14" : undefined} />
        {head ? <path d="M -16 -11 L 0 0 L -16 11" transform={`translate(${x} ${y}) rotate(${angle})`} /> : null}
      </g>
    </Layer>
  );
};

/** at の合図から until まで、from から to へ流れ続ける点。every は間隔（秒）、offset は出だしのずれ（秒）。 */
export const Flow: React.FC<{ from: Box; to: Box; at?: string; until?: string; every?: number; offset?: number; travel?: number; color?: string }> = ({
  from,
  to,
  at = "start",
  until = "end",
  every = 0.9,
  offset = 0,
  travel = 0.7,
  color = theme.blue,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = useCueFrame(at);
  const end = useCueFrame(until);
  const { x1, y1, x2, y2 } = edge(from, to);
  const now = (frame - start) / fps - offset;
  const dots: React.ReactNode[] = [];
  for (let n = Math.max(0, Math.floor((now - travel) / every)); n * every <= now; n++) {
    const t = (now - n * every) / travel;
    if (t < 0 || t > 1 || start + (n * every + offset) * fps > end) continue;
    dots.push(<circle key={n} cx={x1 + (x2 - x1) * t} cy={y1 + (y2 - y1) * t} r={9} fill={color} />);
  }
  return <Layer>{dots}</Layer>;
};
