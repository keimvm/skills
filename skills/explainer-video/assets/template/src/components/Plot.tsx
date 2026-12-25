import { clamp01, progress } from "../motion";
import { theme } from "../theme";
import { useStroke } from "./camera";
import { Label, Layer } from "./diagram";
import type { Box, Point } from "./geometry";

type Tick = { at: number; label: string };
export type Axis = { max: number; ticks?: Tick[]; label?: string };

/** グラフの値を画面の位置に直す。線の上に印や札を置くときも同じ関数を使う。 */
export const plotter = (box: Box, x: Axis, y: Axis) => (vx: number, vy: number): Point => ({
  x: box.x - box.w / 2 + (vx / x.max) * box.w,
  y: box.y + box.h / 2 - (vy / y.max) * box.h,
});

/** 折れ線グラフ。線は左から伸びる。draw は 0 から 1 で、どこまで描いたか。 */
export const Plot: React.FC<{ box: Box; x: Axis; y: Axis; show?: number; series: { value: (x: number) => number; color: string; draw?: number }[] }> = ({ box, x, y, show = 1, series }) => {
  const stroke = useStroke();
  const at = plotter(box, x, y);
  const [left, top, right, bottom] = [box.x - box.w / 2, box.y - box.h / 2, box.x + box.w / 2, box.y + box.h / 2];
  const text = progress(show - 0.4, 0.6);
  return (
    <>
      <Layer opacity={clamp01(show * 3)}>
        {y.ticks?.map((tick) => <path key={tick.at} d={`M ${left} ${at(0, tick.at).y} H ${left + box.w * show}`} stroke={theme.raised} strokeWidth={stroke(2)} />)}
        <path d={`M ${left} ${bottom - box.h * show} V ${bottom} H ${left + box.w * show}`} stroke={theme.line} strokeWidth={stroke(3.2)} />
        {series.map(({ value, color, draw = 1 }, i) => {
          if (draw <= 0) return null;
          const points = Array.from({ length: 121 }, (_, k) => (k / 120) * x.max * draw).map((vx) => at(vx, value(vx)));
          const head = points.at(-1)!;
          return (
            <g key={i}>
              <path d={points.map((point, k) => `${k ? "L" : "M"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ")} stroke={color} strokeWidth={stroke(5)} />
              <circle cx={head.x} cy={head.y} r={9} fill={color} />
            </g>
          );
        })}
      </Layer>
      {x.ticks?.map((tick) => <Label key={tick.at} x={at(tick.at, 0).x} y={bottom + 34} size={28} weight={500} color={theme.muted} show={text}>{tick.label}</Label>)}
      {y.ticks?.map((tick) => <Label key={tick.at} x={left - 18} y={at(0, tick.at).y} align="right" size={28} weight={500} color={theme.muted} show={text}>{tick.label}</Label>)}
      {x.label ? <Label x={right} y={bottom + 82} align="right" size={30} color={theme.muted} show={text}>{x.label}</Label> : null}
      {y.label ? <Label x={left} y={top - 40} align="left" size={30} color={theme.muted} show={text}>{y.label}</Label> : null}
    </>
  );
};
