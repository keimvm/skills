// 台本例　3つの数から、[keep]4以上だけを残します。次に、それぞれを[twice]2倍にします。
import { Code } from "../components/Code";
import { useCues } from "../components/cues";
import { Label, Layer } from "../components/diagram";
import { mix } from "../motion";
import { theme } from "../theme";

const input = [4, 2, 7];
const code = `[4, 2, 7]
  .filter(n => n >= 4)
  .map(n => n * 2)`;

export const Diagram: React.FC = () => {
  const { on } = useCues();
  const keep = on("keep");
  const close = on("keep", { delay: 0.4, seconds: 1, ease: "move" });
  const twice = on("twice");
  return (
    <>
      <Code x={184} y={382} w={790} size={44} focus={[{ lines: [2], show: keep * (1 - twice) }, { lines: [3], show: twice }]}>{code}</Code>
      {input.map((n, i) => {
        const x = mix(1130 + i * 210, 1235 + i * 105, close);
        return (
          <div key={n} style={{ opacity: n < 4 ? 1 - keep : 1 }}>
            <Layer><circle cx={x} cy={540} r={84} fill={theme.surface} stroke={theme.line} strokeWidth={4} /></Layer>
            <Label x={x} y={540} size={72} show={1 - twice}>{n}</Label>
            <Label x={x} y={540} size={72} color={theme.amber} show={on("twice", { delay: 0.25 })}>{2 * n}</Label>
          </div>
        );
      })}
    </>
  );
};
