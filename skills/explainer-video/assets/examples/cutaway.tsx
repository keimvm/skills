// 台本例　外からは同じ大きさに見える、二つの箱です。[cut]断面を見ると、右は[base]底が高く、深さは半分です。[fill]左に2リットル入るなら、右は1リットルです。
import { useCues } from "../components/cues";
import { Label, Layer } from "../components/diagram";
import { theme, tint } from "../theme";

// 幅と奥行きが等しい容器。底の座標、液面、表示する容量を同じ深さから決める。
const height = 480;
const top = 300;
export const Diagram: React.FC = () => {
  const { on } = useCues();
  const cut = on("cut", { seconds: 1, ease: "move" });
  const fill = on("fill", { seconds: 1.2, ease: "move" });
  return [height, height / 2].map((depth, i) => {
    const x = i ? 1340 : 580;
    const bottom = top + depth;
    return (
      <div key={i}>
        <Layer>
          <rect x={x - 250} y={top} width={500} height={height + 20} fill={tint(theme.amber, i * on("base") * 30, theme.raised)} />
          <rect x={x - 230} y={top} width={460} height={depth} fill={theme.bg} />
          <rect x={x - 230} y={bottom - depth * fill} width={460} height={depth * fill} fill={theme.blue} />
          <path d={`M ${x - 250} ${top} v ${height + 20} h 500 v -${height + 20}`} fill="none" stroke={theme.ink} strokeWidth={5} />
          <rect x={x - 247} y={top} width={494} height={height + 17} fill={theme.raised} opacity={1 - cut} />
        </Layer>
        {i ? <Label x={x} y={bottom + height / 4} color={theme.amber} size={42} show={on("base")}>上げ底</Label> : null}
        <Label x={x} y={906} size={62} show={on("fill", { delay: 1 })}>{(2 * depth) / height} L</Label>
      </div>
    );
  });
};
