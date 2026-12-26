// 台本例　この絵を[zoom]拡大してみましょう。小さな色のマスが見えます。[pixel]一つひとつが画素です。
import { Camera } from "../components/camera";
import { useCues } from "../components/cues";
import { Label, Layer } from "../components/diagram";
import { theme } from "../theme";

// 画面の中に描いた絵を、そのまま拡大する。注釈はカメラの外側に置く。
const motif = ["00011000", "00111100", "01111110", "11111111", "00011000", "00011000", "00011000", "00011000"];
const cell = 78;
const x = 960 - 4 * cell;
const y = 575 - 4 * cell;

export const Diagram: React.FC = () => {
  const { on } = useCues();
  return (
    <>
      <Camera shots={[{ at: "start", x: 960, y: 540, zoom: 1 }, { at: "zoom", x: x + 3.5 * cell, y: y + 3.5 * cell, zoom: 3.1 }]}>
        <Layer>
          {motif.map((row, i) => [...row].map((bit, j) => (
            <rect key={i * 8 + j} x={x + j * cell} y={y + i * cell} width={cell - 2} height={cell - 2} fill={bit === "1" ? theme.cyan : theme.raised} />
          )))}
          <rect x={x + 3 * cell} y={y + 3 * cell} width={cell - 2} height={cell - 2} fill={theme.amber} opacity={on("pixel")} />
        </Layer>
      </Camera>
      <Label x={960} y={540} size={54} color={theme.bg} show={on("pixel", { delay: 0.3 })}>1 画素</Label>
    </>
  );
};
