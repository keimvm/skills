import { clamp01, progress } from "../motion";
import { theme, tint } from "../theme";
import { useStroke } from "./camera";

// 線で描く物の絵。輪郭は太く、内側の線は細くする。
// draw は 0 から 1 で、輪郭が描かれ、続いて中身が現れる。
export type ArtProps = { w: number; h: number; color?: string; draw?: number };

const Drawing: React.FC<{ w: number; h: number; size: [number, number]; children: React.ReactNode }> = ({ w, h, size, children }) => (
  <svg width={w} height={h} viewBox={`0 0 ${size[0]} ${size[1]}`} fill="none" strokeLinecap="round" strokeLinejoin="round" style={{ display: "block", overflow: "visible" }}>
    {children}
  </svg>
);

/** 輪郭を描き、少し遅れて中身を出すための値。w は実際の幅、design は viewBox の幅。 */
const useDrawing = (w: number, design: number, draw: number) => {
  const stroke = useStroke();
  const unit = design / w;
  return {
    outer: { strokeWidth: stroke(3.6) * unit, pathLength: 1, strokeDasharray: "1 1", strokeDashoffset: 1 - draw, opacity: clamp01(draw * 8) },
    fine: stroke(2.2) * unit,
    inside: progress(draw - 0.45, 0.55),
  };
};

/**
 * ラックサーバー。active は処理中を示すディスク 3 組の明るさ（0 から 1）、down で停止、alarm はその色。
 * 1 段ごとに、左に状態ランプ、中央にディスクの扉、右に通気口がある。
 */
export const ServerArt: React.FC<ArtProps & { active?: number[]; down?: number; alarm?: string }> = ({ w, h, color = theme.ink, draw = 1, active = [], down = 0, alarm = theme.red }) => {
  const { outer, fine, inside } = useDrawing(w, 180, draw);
  const body = tint(alarm, down * 100, color);
  const lamp = tint(alarm, down * 100, theme.green);
  return (
    <Drawing w={w} h={h} size={[180, 132]}>
      {[0, 1, 2].map((row) => {
        const y = row * 46;
        return (
          <g key={row}>
            <rect x={0} y={y} width={180} height={40} rx={7} fill={theme.surface} stroke={body} {...outer} />
            <g opacity={inside * (1 - 0.55 * down)}>
              <circle cx={18} cy={y + 20} r={4.5} fill={lamp} />
              {[0, 1, 2].map((bay) => (
                <g key={bay}>
                  <rect x={36 + bay * 34} y={y + 10} width={28} height={20} rx={3} fill={theme.bg} stroke={theme.line} strokeWidth={fine} />
                  <rect x={36 + bay * 34} y={y + 10} width={28} height={20} rx={3} fill={theme.blue} opacity={(1 - down) * 0.75 * (active[(row * 2 + bay) % 3] ?? 0)} />
                  <path d={`M ${42 + bay * 34} ${y + 16} V ${y + 24}`} stroke={theme.muted} strokeWidth={fine} />
                </g>
              ))}
              {[0, 1, 2, 3].map((slit) => (
                <path key={slit} d={`M ${146 + slit * 7} ${y + 13} V ${y + 27}`} stroke={theme.line} strokeWidth={fine} />
              ))}
            </g>
          </g>
        );
      })}
    </Drawing>
  );
};

/** 振り分け役。open で中の矢印が現れる。arms は出口の高さ（-1 から 1）と、いま送っている明るさ。 */
export const BalancerArt: React.FC<ArtProps & { open?: number; arms: { y: number; lit: number; off?: number }[] }> = ({ w, h, color = theme.amber, draw = 1, open = 1, arms }) => {
  const { outer, fine, inside } = useDrawing(w, 190, draw);
  return (
    <Drawing w={w} h={h} size={[190, 190]}>
      <rect x={0} y={0} width={190} height={190} rx={30} fill={theme.surface} stroke={color} {...outer} />
      <g opacity={inside * open}>
        <path d="M 22 95 H 60" stroke={theme.muted} strokeWidth={fine * 1.5} />
        {arms.map((arm, i) => {
          const y = 95 + arm.y * 62;
          const line = `M 60 95 C 95 95 92 ${y} 128 ${y} H 160`;
          const head = `M 150 ${y - 9} L 161 ${y} L 150 ${y + 9}`;
          return (
            <g key={i} opacity={1 - 0.75 * (arm.off ?? 0)}>
              <path d={line} stroke={theme.line} strokeWidth={fine * 1.5} />
              <path d={head} stroke={theme.line} strokeWidth={fine * 1.5} />
              <g opacity={arm.lit}>
                <path d={line} stroke={color} strokeWidth={fine * 1.8} />
                <path d={head} stroke={color} strokeWidth={fine * 1.8} />
              </g>
            </g>
          );
        })}
        <circle cx={60} cy={95} r={9} fill={theme.surface} stroke={color} strokeWidth={fine * 1.5} />
      </g>
    </Drawing>
  );
};
