import { createContext, useContext, useId } from "react";
import { progress } from "../motion";
import { theme } from "../theme";
import { useCues } from "./cues";

/** 画面の中心に置く場所と倍率。zoom 1 で 1920x1080 がそのまま収まる。 */
export type Shot = { at: string; delay?: number; x: number; y: number; zoom: number; seconds?: number };

const ZoomContext = createContext(1);

/** 線の太さ。寄ったときに線だけが太く見えないよう、倍率に合わせて細くする。 */
export const useStroke = () => {
  const zoom = useContext(ZoomContext);
  return (width: number) => width / zoom ** 0.55;
};

/** いまの倍率。寄ったときだけ細かい所を見せるのに使う。 */
export const useZoom = () => useContext(ZoomContext);

/** shots の順に視点を移す。寄りと引きは 1 点を軸に進むので、途中で横に流れない。 */
export const Camera: React.FC<{ shots: Shot[]; grid?: boolean; children: React.ReactNode }> = ({ shots, grid = true, children }) => {
  const { t, at } = useCues();
  let { x, y, zoom } = shots[0]!;
  for (const shot of shots.slice(1)) {
    const p = progress(t - at(shot.at) - (shot.delay ?? 0), shot.seconds ?? 1.4, "move");
    if (p === 0) continue;
    const next = zoom * (shot.zoom / zoom) ** p;
    const ratio = shot.zoom / zoom;
    const q = Math.abs(ratio - 1) < 0.001 ? p : (1 - zoom / next) / (1 - 1 / ratio);
    x += (shot.x - x) * q;
    y += (shot.y - y) * q;
    zoom = next;
  }
  const left = 960 - x * zoom;
  const top = 540 - y * zoom;
  return (
    <ZoomContext.Provider value={zoom}>
      {grid ? <Grid left={left} top={top} zoom={zoom} /> : null}
      <div style={{ position: "absolute", width: 1920, height: 1080, transformOrigin: "0 0", transform: `translate(${left}px, ${top}px) scale(${zoom})` }}>
        {children}
      </div>
    </ZoomContext.Provider>
  );
};

const PITCH = 60;

/** 奥行きの手がかりになる点の格子。視点と一緒に動く。 */
const Grid: React.FC<{ left: number; top: number; zoom: number }> = ({ left, top, zoom }) => {
  const id = useId();
  const pitch = PITCH * zoom;
  return (
    <svg width={1920} height={1080} style={{ position: "absolute", inset: 0, overflow: "visible" }}>
      <defs>
        <pattern id={id} patternUnits="userSpaceOnUse" width={pitch} height={pitch} patternTransform={`translate(${left} ${top})`}>
          <circle cx={pitch / 2} cy={pitch / 2} r={1.7} fill={theme.grid} />
        </pattern>
      </defs>
      <rect x={-400} y={-300} width={2720} height={1680} fill={`url(#${id})`} />
    </svg>
  );
};
