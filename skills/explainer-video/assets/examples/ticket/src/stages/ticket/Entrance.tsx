import { BalancerArt } from "../../components/art";
import { useCues } from "../../components/cues";
import { Label, Spot } from "../../components/diagram";
import { clamp01, mix } from "../../motion";
import { theme } from "../../theme";
import { FAILS, fullSpeed, lb, SPARE, type Wave } from "./world";

/** 入口に立つもの。「？」の丸が、そのままロードバランサーの箱に変わる。 */
export const Entrance: React.FC<{ wave: Wave; row: (server: number) => number; spared: number; removed: number }> = ({ wave, row, spared, removed }) => {
  const { t, at, on } = useCues();
  const formed = on("lb", { seconds: 0.7, ease: "move" });
  const size = mix(120, lb.w, formed);
  /** 点が出ていくのと同時に、同じ矢印が灯る。ふだんの速さでは、ちらつかないよう控えめにする。 */
  const lit = (server: number) => {
    let level = 0;
    for (const request of wave.requests) {
      const age = t - request.hub;
      if (request.server !== server || age < 0 || age > 1.5) continue;
      const strength = wave.pace > 1 || request.hub < fullSpeed(at) ? 1 : 0.5;
      level = Math.max(level, strength * clamp01(age / 0.05) * Math.exp(-Math.max(0, age - 0.15) / 0.22));
    }
    return level;
  };
  return (
    <>
      <Spot box={{ ...lb, w: size, h: size }} show={on("who")}>
        <div style={{ position: "absolute", inset: 0, boxSizing: "border-box", borderRadius: mix(60, 30, formed), border: `3.5px dashed ${theme.amber}`, background: theme.bg, opacity: 1 - clamp01(formed * 2 - 1) }} />
        <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", color: theme.amber, fontSize: 64, fontWeight: 750, opacity: 1 - clamp01(formed * 3) }}>?</div>
        {formed > 0 ? (
          <div style={{ position: "absolute", inset: 0, opacity: clamp01(formed * 2) }}>
            <BalancerArt
              w={size}
              h={size}
              open={on("lb", { delay: 0.55, seconds: 0.7 })}
              arms={[0, 1, 2, 3]
                .filter((server) => server !== SPARE || spared > 0)
                .map((server) => ({ y: (row(server) - lb.y) / 308, off: server === FAILS ? removed : server === SPARE ? 1 - spared : 0, lit: lit(server) }))}
            />
          </div>
        ) : null}
      </Spot>
      <Label x={lb.x} y={lb.y + lb.h / 2 + 42} size={34} weight={700} color={theme.amber} show={on("lb", { delay: 0.7 })}>
        ロードバランサー
      </Label>
    </>
  );
};
