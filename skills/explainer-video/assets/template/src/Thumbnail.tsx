import { AbsoluteFill } from "remotion";
import { Label, Layer } from "./components/diagram";
import { canvas, theme } from "./theme";

export const Thumbnail: React.FC = () => (
  <AbsoluteFill lang="ja" style={canvas}>
    <Layer>
      <path d="M 1230 0 H 1920 V 1080 H 1000 Z" fill={theme.raised} />
      {[1, 2, 6].map((n, i) => (
        <rect key={n} x={1170 + 215 * i} y={900 - 120 * n} width={150} height={120 * n} fill={theme.blue} rx={12} />
      ))}
      <path d="M 1110 540 H 1820" stroke={theme.amber} strokeWidth={22} strokeDasharray="30 36" />
    </Layer>
    <Label x={100} y={402} align="left" size={190} weight={850}>みんな</Label>
    <Label x={100} y={644} align="left" size={190} weight={850} color={theme.amber}>3分待ち？</Label>
  </AbsoluteFill>
);
