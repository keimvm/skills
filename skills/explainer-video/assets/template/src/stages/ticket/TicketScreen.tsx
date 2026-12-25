import { useId } from "react";
import { clamp01, mix } from "../../motion";
import { theme, tint } from "../../theme";

/**
 * チケット購入の画面。値はどれも 0 から 1。
 * open は発売が始まったか、far は遠景か。遠景では読めない文字を出さず、結果の印だけを大きく見せる。
 */
export type Screen = { open?: number; press?: number; waiting?: number; error?: number; done?: number; far?: number; t?: number };

export const TicketScreen: React.FC<Screen> = ({ open = 1, press = 0, waiting = 0, error = 0, done = 0, far = 0, t = 0 }) => {
  const words = clamp01(1 - far * 2.5); // 文字が消えてから、代わりの印が出る
  return (
    <>
      <Poster />
      <div style={{ position: "absolute", left: 24, top: 296, right: 24 }}>
        <div style={{ opacity: words }}>
          <div style={{ fontSize: 27, fontWeight: 750, lineHeight: 1.3 }}>WINTER LIVE</div>
          <div style={{ marginTop: 6, fontSize: 18, fontWeight: 500, color: theme.muted }}>1月16日（土） 18:00 開演</div>
          <div style={{ marginTop: 26, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span style={{ fontSize: 18, fontWeight: 500, color: theme.muted }}>一般 1枚</span>
            <span style={{ fontSize: 28, fontWeight: 700 }}>¥8,800</span>
          </div>
        </div>
        {[[190, 22, theme.ink], [130, 16, theme.line], [90, 16, theme.line]].map(([width, height, color], i) => (
          <div key={i} style={{ position: "absolute", left: 0, top: 8 + i * 44, width, height, borderRadius: 11, background: color, opacity: 0.85 * clamp01(far * 2.5 - 1.5) }} />
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          left: 24,
          right: 24,
          top: 494,
          height: 70,
          borderRadius: 20,
          display: "grid",
          placeItems: "center",
          background: tint(theme.blue, open * 100, theme.raised),
          color: theme.bg,
          fontSize: 25,
          fontWeight: 750,
          scale: String(1 - 0.06 * press + 0.05 * Math.sin(Math.PI * open)),
          filter: `brightness(${1 - 0.18 * Math.max(press, waiting)})`,
        }}
      >
        <span style={{ gridArea: "1/1", color: theme.muted, fontSize: 22, opacity: 1 - clamp01(open * 2) }}>10:00 発売開始</span>
        <span style={{ gridArea: "1/1", opacity: clamp01(open * 2 - 1) * (1 - clamp01(waiting * 2)) * words }}>購入する</span>
        <svg width={36} height={36} viewBox="0 0 36 36" style={{ gridArea: "1/1", opacity: clamp01(waiting * 2 - 1), rotate: `${t * 300}deg` }}>
          <circle cx={18} cy={18} r={13} fill="none" stroke={theme.bg} strokeWidth={4.5} strokeLinecap="round" strokeDasharray="54 100" />
        </svg>
      </div>
      <Sheet show={error} far={far} color={theme.red} title="つながりません" note="アクセスが集中しています">
        <path d="M 30 13 V 34 M 30 47 V 47.1" />
      </Sheet>
      <Sheet show={done} far={far} color={theme.green} title="購入できました" note="チケットを発行しました">
        <path d="M 15 31 L 26 42 L 46 19" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - clamp01(done * 1.8 - 0.8)} />
      </Sheet>
    </>
  );
};

/** 画面の下からせり上がる結果の表示。 */
const Sheet: React.FC<{ show: number; far: number; color: string; title: string; note: string; children: React.ReactNode }> = ({ show, far, color, title, note, children }) =>
  show <= 0 ? null : (
    <>
      <div style={{ position: "absolute", inset: 0, background: theme.bg, opacity: 0.62 * clamp01(show * 1.5) }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 334, translate: `0 ${mix(100, 0, show)}%`, borderRadius: "34px 34px 0 0", background: tint(color, 14, theme.raised), textAlign: "center" }}>
        <div style={{ margin: "44px auto 0", width: 96, height: 96, borderRadius: 48, display: "grid", placeItems: "center", background: color, translate: `0 ${75 * far}px`, scale: String(1 + 0.8 * far) }}>
          <svg width={60} height={60} viewBox="0 0 60 60" fill="none" stroke={theme.bg} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round">
            {children}
          </svg>
        </div>
        <div style={{ opacity: clamp01(1 - far * 5) }}>
          <div style={{ marginTop: 26, fontSize: 28, fontWeight: 750 }}>{title}</div>
          <div style={{ marginTop: 8, fontSize: 18, fontWeight: 500, color: theme.muted }}>{note}</div>
        </div>
      </div>
    </>
  );

/** 照明を浴びるマイクの絵。 */
const Poster: React.FC = () => {
  const id = useId();
  return (
    <svg width={300} height={282} viewBox="0 0 300 282" style={{ position: "absolute", left: 0, top: 0 }}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={theme.purple} stopOpacity={0.62} />
          <stop offset="1" stopColor={theme.purple} stopOpacity={0} />
        </linearGradient>
      </defs>
      <rect width={300} height={282} fill={tint(theme.purple, 22)} />
      {[-34, -12, 12, 34].map((angle) => (
        <path key={angle} d="M 144 -40 H 156 L 196 330 H 104 Z" fill={`url(#${id})`} transform={`rotate(${angle} 150 -40)`} />
      ))}
      <g transform="translate(150 158) rotate(28)" strokeLinecap="round" strokeLinejoin="round" stroke={theme.ink} strokeWidth={4.5}>
        <path d="M -17 -14 L -10 86 H 10 L 17 -14 Z" fill={tint(theme.purple, 34)} />
        <circle cx={0} cy={-46} r={33} fill={tint(theme.purple, 60)} />
        <g fill="none" strokeWidth={2.6} opacity={0.75}>
          <path d="M -27 -62 Q 0 -50 27 -62 M -32 -46 Q 0 -32 32 -46 M -12 -76 Q -22 -46 -12 -18 M 12 -76 Q 22 -46 12 -18" />
        </g>
        <rect x={-21} y={-20} width={42} height={13} rx={5} fill={theme.ink} />
      </g>
      {SNOW.map(([x, y, r]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={theme.ink} opacity={0.55} />
      ))}
    </svg>
  );
};

const SNOW = [[34, 78, 3], [66, 196, 4], [92, 118, 2.5], [48, 252, 3], [226, 92, 3.5], [262, 158, 3], [238, 232, 4], [276, 60, 2.5], [196, 54, 2.5], [112, 246, 2.5]] as const;
