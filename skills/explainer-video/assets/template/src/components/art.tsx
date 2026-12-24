import { theme } from "../theme";

// 線で描く部品。draw は 0 から 1 で、線が描かれていく量。
type ArtProps = { w: number; h: number; color?: string; draw?: number };

const Lines: React.FC<ArtProps & { viewBox: string; children: React.ReactNode }> = ({ w, h, color = theme.ink, draw = 1, viewBox, children }) => (
  <svg
    width={w}
    height={h}
    viewBox={viewBox}
    fill="none"
    stroke={color}
    strokeWidth={2.4}
    strokeLinecap="round"
    strokeLinejoin="round"
    strokeDasharray="1 1"
    strokeDashoffset={1 - draw}
    style={{ display: "block", overflow: "visible" }}
  >
    {children}
  </svg>
);

export const ServerArt: React.FC<ArtProps> = (props) => (
  <Lines {...props} viewBox="0 0 100 120">
    <rect x={2} y={2} width={96} height={116} rx={8} pathLength={1} fill={theme.surface} />
    {[14, 50, 86].map((y) => (
      <g key={y}>
        <path d={`M 14 ${y + 20} H 86`} pathLength={1} />
        <path d={`M 48 ${y + 8} H 82`} pathLength={1} />
        <circle cx={22} cy={y + 8} r={4} fill={props.color ?? theme.green} stroke="none" opacity={props.draw ?? 1} />
      </g>
    ))}
  </Lines>
);

export const PhoneArt: React.FC<ArtProps> = (props) => (
  <Lines {...props} viewBox="0 0 64 120">
    <rect x={2} y={2} width={60} height={116} rx={12} pathLength={1} fill={theme.surface} />
    <path d="M 25 12 H 39" pathLength={1} />
    <path d="M 14 40 H 50 M 14 56 H 50 M 14 72 H 36" pathLength={1} opacity={0.5} />
  </Lines>
);

export const RouterArt: React.FC<ArtProps> = (props) => (
  <Lines {...props} viewBox="0 0 120 120">
    <circle cx={60} cy={60} r={56} pathLength={1} fill={theme.surface} />
    <path d="M 24 60 H 54" pathLength={1} />
    <path d="M 54 60 L 92 34 M 78 33 L 92 34 L 87 47" pathLength={1} />
    <path d="M 54 60 H 98 M 87 52 L 98 60 L 87 68" pathLength={1} />
    <path d="M 54 60 L 92 86 M 78 87 L 92 86 L 87 73" pathLength={1} />
  </Lines>
);
