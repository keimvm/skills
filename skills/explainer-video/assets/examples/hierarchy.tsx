// 台本例　写真フォルダを[open]年ごとに分けます。今回は[select]2025年の中を見てみましょう。
import { FileImage, Folder } from "lucide-react";
import { useCues } from "../components/cues";
import { Label, Layer, Spot, Wire } from "../components/diagram";
import { anchor, cable, type Box } from "../components/geometry";
import { theme, tint } from "../theme";

const root = { x: 960, y: 232, w: 136, h: 136 };
const folders = [480, 1440].map((x) => ({ ...root, x, y: 550 }));
const files = [1230, 1650].map((x) => ({ ...root, x, y: 860 }));
const link = (a: Box, b: Box) => cable(anchor(a, "bottom"), anchor(b, "top"), "y");

export const Diagram: React.FC = () => {
  const { on } = useCues();
  const select = on("select");
  return (
    <>
      <Spot box={root}><Folder size={root.w} strokeWidth={1.3} /></Spot>
      <Label x={root.x + 100} y={root.y} align="left" size={42}>写真</Label>
      {folders.map((box, i) => (
        <div key={i} style={{ opacity: i ? 1 : 1 - 0.7 * select }}>
          <Layer><Wire track={link(root, box)} draw={on("open")} /></Layer>
          <Spot box={box} show={on("open", { delay: 0.4 })}><Folder size={box.w} strokeWidth={1.3} color={tint(theme.amber, i * select * 100, theme.ink)} /></Spot>
          <Label x={box.x - 96} y={box.y} align="right" size={44} show={on("open", { delay: 0.5 })}>{2024 + i} 年</Label>
        </div>
      ))}
      {files.map((box, i) => (
        <div key={i}>
          <Layer><Wire track={link(folders[1]!, box)} draw={select} color={theme.amber} /></Layer>
          <Spot box={box} show={on("select", { delay: 0.45 + i * 0.12 })}><FileImage size={box.w} strokeWidth={1.2} /></Spot>
        </div>
      ))}
    </>
  );
};
