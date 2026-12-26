import { useMemo } from "react";
import { Dot, Layer } from "../../components/diagram";
import { along, trackLength, type Point } from "../../components/geometry";
import { placeInLine, type Request } from "../../components/traffic";
import { clamp01, ease, mix, pulse } from "../../motion";
import { theme } from "../../theme";
import { ENTRANCE, homeward, inbound, inboundSeconds, LANE, OUTBOUND, outbound, slotX, type Wave } from "./world";

const TURN = 50; // 入りきらない点が、行列の手前でそれ始める距離（px）

type Props = {
  wave: Wave;
  t: number;
  rowOf: (server: number) => number;
  split: number;
  dip: number;
  /** 下の段に物があるか（0 か 1）。あるときは、あふれた点を短く落として消す。 */
  crowded: number;
  /** ほかのものに目を向けさせたいときに、点を薄くする。 */
  opacity: number;
};

/** 要求を 1 件ずつ描く。青が行き、緑が返事、赤が失敗。 */
export const Requests: React.FC<Props> = ({ wave, t, rowOf, split, dip, crowded, opacity }) => {
  const { pace, size } = wave;
  const out = OUTBOUND / pace;
  // 同じ場面では行列の並びは共通。曲線はコマごとに 1 台分ずつだけ作り、点とその軌跡で共有する。
  const lines = useMemo(() => {
    const result = new Map<number, Request[]>();
    for (const request of wave.requests) {
      if (request.result !== "ok" && request.result !== "lost") continue;
      if (!result.has(request.server)) result.set(request.server, []);
      result.get(request.server)!.push(request);
    }
    return result;
  }, [wave]);
  const roads = [0, 1, 2, 3].map((server) => ({
    there: outbound(rowOf(server), split), back: homeward(rowOf(server), split, dip),
  }));
  const waiting = (request: Request, time: number): Point => {
    const x = slotX(placeInLine(request, lines.get(request.server)!, time));
    const settle = ((x - ENTRANCE) * 2) / 420 / pace;
    const p = 1 - (1 - clamp01((time - request.arrived) / Math.max(settle, 0.05))) ** 2;
    const leave = ease.move(clamp01((time - request.started) / 0.3));
    return { x: mix(mix(ENTRANCE, x, p), 1300, leave), y: rowOf(request.server) };
  };
  const position = (request: Request, time: number): Point => {
    if (time < request.hub) return along(inbound(request.source), ((time - request.born) * pace) / inboundSeconds(request.source));
    if (time < request.arrived) return along(roads[request.server]!.there, (time - request.hub) / out);
    return waiting(request, time);
  };
  const home = (request: Request, time: number): Point => {
    const p = (time - request.done) / out;
    if (p < 1) return along(roads[request.server]!.back, p);
    return along(inbound(request.source), 1 - ((time - request.done - out) * pace) / inboundSeconds(request.source), LANE);
  };

  const dots: React.ReactNode[] = [];
  const add = (key: string, path: (time: number) => Point, since: number, color: string, alpha: number, radius: number) => {
    const trail = [1, 2, 3, 4].map((i) => path(Math.max(since, t - i * 0.028)));
    dots.push(<Dot key={key} at={path(t)} trail={trail} color={color} opacity={alpha} radius={radius * size} />);
  };
  const fade = opacity * (1 - clamp01((t - wave.until) / 0.35));
  for (const request of wave.requests) {
    if (t < request.born || t > request.lostAt + 0.9) continue;
    const grow = clamp01((t - request.born) / 0.18);
    if (request.result === "ok" && t >= request.done) {
      const end = request.done + out + inboundSeconds(request.source) / pace;
      if (t > end) continue;
      const near = clamp01((t - request.done) / 0.15) * clamp01((end - t) / 0.15);
      add(`${request.id}-home`, (time) => home(request, time), request.done, theme.green, near * fade, 7.5);
      continue;
    }
    const refused = request.result === "full" || request.result === "down";
    const turn = refused ? request.lostAt - (TURN / trackLength(roads[request.server]!.there)) * out : request.lostAt;
    if (t < turn) {
      if (t > request.started + 0.3) continue;
      add(`${request.id}`, (time) => position(request, time), request.born, theme.blue, grow * fade, 8.5 * grow);
      continue;
    }
    const age = t - turn;
    const seconds = refused ? mix(0.9, 0.42, crowded) : 0.6;
    if (age > seconds) continue;
    const from = position(request, turn);
    const path = (time: number): Point => {
      const past = time - turn;
      return refused && past > 0 ? { x: from.x + 30 * (1 - Math.exp(-past * 10)), y: from.y + 560 * past * past } : position(request, time);
    };
    const color = `color-mix(in srgb, ${theme.red} ${clamp01(age / 0.1) * 100}%, ${theme.blue})`;
    add(`${request.id}-lost`, refused ? path : () => from, turn - 0.2, color, (1 - ease.exit(age / seconds)) * fade, 8.5 + 3 * pulse(age, 0.3));
  }
  return <Layer>{dots}</Layer>;
};
