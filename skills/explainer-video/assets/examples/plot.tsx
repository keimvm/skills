// 台本例　空っぽの水槽に[fill]毎分2リットルずつ水を入れます。3分後には、何リットルたまったでしょうか。答えは[mark]6リットルです。
import { useCues } from "../components/cues";
import { Label, Layer } from "../components/diagram";
import { Plot, plotter } from "../components/Plot";
import { theme } from "../theme";

const box = { x: 965, y: 550, w: 1260, h: 570 };
const x = { max: 5, ticks: [0, 1, 2, 3, 4, 5].map((n) => ({ at: n, label: String(n) })), label: "時間（分）" };
const y = { max: 10, ticks: [0, 2, 4, 6, 8, 10].map((n) => ({ at: n, label: String(n) })), label: "水の量（L）" };
const value = (minutes: number) => 2 * minutes;
const point = plotter(box, x, y);

export const Diagram: React.FC = () => {
  const { on } = useCues();
  const mark = on("mark");
  const p = point(3, value(3));
  return (
    <>
      <Plot box={box} x={x} y={y} show={on("start")} series={[{ value, color: theme.blue, draw: on("fill", { seconds: 2 }) }]} />
      <Layer opacity={mark}>
        <path d={`M ${p.x} ${point(3, 0).y} V ${p.y} H ${point(0, value(3)).x}`} stroke={theme.amber} strokeWidth={4} strokeDasharray="8 12" />
        <circle cx={p.x} cy={p.y} r={14} fill={theme.amber} />
      </Layer>
      <Label x={p.x - 115} y={p.y - 80} size={64} color={theme.amber} show={mark}>{value(3)} L</Label>
    </>
  );
};
