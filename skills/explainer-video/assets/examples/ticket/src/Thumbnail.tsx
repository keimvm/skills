import { AbsoluteFill } from "remotion";
import { Phone } from "./components/devices";
import { Label, Layer } from "./components/diagram";
import { TicketScreen } from "./stages/ticket/TicketScreen";
import { canvas, theme } from "./theme";

/** 動画の部品を、線の太さごと拡大して置く。children は (0, 0) を中心に描く。 */
const Enlarge: React.FC<{ x: number; y: number; scale: number; rotate?: number; children: React.ReactNode }> = ({ x, y, scale, rotate = 0, children }) => (
  <div style={{ position: "absolute", left: x, top: y, transform: `rotate(${rotate}deg) scale(${scale})` }}>{children}</div>
);

/** YouTube の一覧に出る 1 枚。10 分の 1 ほどの幅に縮んでも伝わるよう、短い言葉と大きな絵 1 つに絞る。 */
export const Thumbnail: React.FC = () => (
  <AbsoluteFill lang="ja" style={canvas}>
    <Layer>
      <path d="M 1690 0 H 1920 V 1080 H 1430 Z" fill={theme.red} />
    </Layer>
    <Enlarge x={1606} y={486} scale={2.95} rotate={7}>
      <Phone box={{ x: 0, y: 0, w: 150, h: 309 }}>
        <TicketScreen error={1} far={1} />
      </Phone>
    </Enlarge>
    <Label x={76} y={400} align="left" size={190} weight={850}>なぜ、</Label>
    <Label x={76} y={650} align="left" size={190} weight={850} color={theme.amber}>つながらない？</Label>
  </AbsoluteFill>
);
