import { useCurrentFrame, useVideoConfig } from "remotion";
import { theme } from "../theme";
import { useCue, useCueFrame } from "./cues";

export type Box = { x: number; y: number; w: number; h: number };
type Tone = "normal" | "accent" | "danger";

const tones: Record<Tone, { border: string; fill: string }> = {
  normal: { border: theme.line, fill: theme.surface },
  accent: { border: theme.accent, fill: theme.accentSoft },
  danger: { border: theme.danger, fill: theme.dangerSoft },
};

/** 図の箱。x, y は中心。at の合図で現れる。 */
export const Node: React.FC<{
  box: Box;
  label: string;
  note?: string;
  icon?: React.ReactNode;
  at?: string;
  delay?: number;
  tone?: Tone;
  opacity?: number;
}> = ({ box, label, note, icon, at = "start", delay = 0, tone = "normal", opacity = 1 }) => {
  const p = useCue(at, delay);
  return (
    <div
      style={{
        position: "absolute",
        left: box.x - box.w / 2,
        top: box.y - box.h / 2,
        width: box.w,
        height: box.h,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 10,
        borderRadius: 20,
        border: `4px solid ${tones[tone].border}`,
        background: tones[tone].fill,
        opacity: p * opacity,
        transform: `translateY(${(1 - p) * 24}px)`,
        textAlign: "center",
      }}
    >
      {icon}
      <div style={{ fontSize: 36, fontWeight: 700, lineHeight: 1.3 }}>{label}</div>
      {note ? <div style={{ fontSize: 30, fontWeight: 500, color: theme.muted }}>{note}</div> : null}
    </div>
  );
};

/** 箱の縁どうしを結ぶ直線の両端。gap は箱と線のすき間。 */
export const edge = (a: Box, b: Box, gap = 14) => {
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

/** at の合図で a から b へ伸びる矢印。 */
export const Arrow: React.FC<{ from: Box; to: Box; at?: string; delay?: number; color?: string; opacity?: number }> = ({
  from,
  to,
  at = "start",
  delay = 0,
  color = theme.muted,
  opacity = 1,
}) => {
  const p = useCue(at, delay);
  if (p < 0.02) return null;
  const { x1, y1, x2, y2 } = edge(from, to);
  const x = x1 + (x2 - x1) * p;
  const y = y1 + (y2 - y1) * p;
  const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
  return (
    <Layer>
      <g opacity={opacity} stroke={color} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <line x1={x1} y1={y1} x2={x} y2={y} />
        <path d="M -18 -12 L 0 0 L -18 12" transform={`translate(${x} ${y}) rotate(${angle})`} />
      </g>
    </Layer>
  );
};

/** at の合図から until まで、from から to へ流れ続ける点。every は間隔（秒）、offset は出だしのずれ（秒）。 */
export const Flow: React.FC<{ from: Box; to: Box; at?: string; until?: string; every?: number; offset?: number; travel?: number; color?: string }> = ({
  from,
  to,
  at = "start",
  until,
  every = 0.9,
  offset = 0,
  travel = 0.7,
  color = theme.accent,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const start = useCueFrame(at);
  const end = useCueFrame(until ?? "end");
  const { x1, y1, x2, y2 } = edge(from, to);
  const now = (frame - start) / fps - offset;
  const dots: React.ReactNode[] = [];
  for (let n = Math.max(0, Math.floor((now - travel) / every)); n * every <= now; n++) {
    const t = (now - n * every) / travel;
    if (t < 0 || t > 1 || start + (n * every + offset) * fps > end) continue;
    dots.push(<circle key={n} cx={x1 + (x2 - x1) * t} cy={y1 + (y2 - y1) * t} r={13} fill={color} />);
  }
  return <Layer>{dots}</Layer>;
};
