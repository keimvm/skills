import { ServerArt } from "../../components/art";
import { useCues } from "../../components/cues";
import { Label, Meter, place, Spot } from "../../components/diagram";
import { clamp01, mix, progress, pulse } from "../../motion";
import { theme } from "../../theme";
import { FAILS, LIMIT, LOAD, METER, serverBox, SLOTS, SPARE, tubeBox, type Wave } from "./world";

type Props = { wave: Wave; row: (server: number) => number; removed: number; calm: number };
const servers = [0, 1, 2, 3];

/** 行列の枠。点より後ろに描く。 */
export const Queues: React.FC<Props> = ({ wave, row, removed, calm }) => {
  const { t, on } = useCues();
  const queued = (server: number) => wave.requests.filter((r) => r.server === server && t >= r.arrived && t < Math.min(r.started, r.lostAt)).length;
  return servers.map((server) => {
    const show = server === 0 ? on("crowd", { delay: 0.1 }) : on(server === SPARE ? "spare" : "add", { delay: 0.55 + server * 0.1 });
    const full = calm > 0.5 && queued(server) >= SLOTS - 1;
    return <div key={server} style={{ ...place(tubeBox(row(server))), boxSizing: "border-box", borderRadius: 22, background: theme.bg, border: `2.5px solid ${full ? theme.red : theme.line}`, opacity: show * (server === FAILS ? 1 - 0.6 * removed : 1) }} />;
  });
};

/** サーバーと、届いた量の表示。 */
export const Servers: React.FC<Props & { down: number; labels: number }> = ({ wave, row, removed, calm, down, labels }) => {
  const { t, at, on } = useCues();
  /** 点が着き始めてから、その数が読まれるまでの間に動く値。 */
  const reach = (from: number, to: number) => progress(t - from, to - from, "move");

  const load = (server: number) => {
    if (t < at("split")) return server === 0 ? LOAD * reach(at("crowd") + 2.2, at("queue") + 0.9) * (1 - on("pause", { delay: 0.2, seconds: 0.6, ease: "move" })) : 0;
    if (t < at("spare")) {
      const shared = server === SPARE ? 0 : (LOAD / 3) * reach(at("split") + 0.9 + server * 0.55, at("share") + 0.1);
      const pair = mix(shared, LOAD / 2, reach(at("remove") + 0.8, at("over") + 0.1)) * (1 - on("fix", { delay: 0.2, seconds: 0.6, ease: "move" }));
      return server === FAILS ? shared * (1 - on("down", { seconds: 0.3 })) : pair;
    }
    const four = (LOAD / 4) * reach(at("spare") + 2.6, at("ease") + 0.1);
    return server === FAILS ? four * (1 - on("again", { seconds: 0.3 })) : mix(four, LOAD / 3, reach(at("again") + 0.8, at("safe") + 0.3));
  };
  // 流れを止めている間は、数字も休ませる
  const resting = Math.max(on("pause", { delay: 0.1, seconds: 0.3 }) * (1 - on("split", { delay: 0.8, seconds: 0.3 })), on("fix", { delay: 0.1, seconds: 0.3 }) * (1 - on("spare", { delay: 2.4, seconds: 0.3 })));
  const recovered = on("fix", { delay: 0.5, seconds: 0.4 }) * (1 - on("spare", { delay: 1.1, seconds: 0.3 }));

  /** 処理中の要求が灯すディスク。要求ごとに別の組が、ゆっくり灯って消える。 */
  const busy = (server: number) => {
    const lit = [0, 0, 0];
    for (const [n, r] of wave.requests.filter((item) => item.server === server && item.started < Infinity).entries()) {
      const level = Math.min(clamp01((t - r.started - 0.15) / 0.2), 1 - clamp01((t - Math.min(r.done, r.lostAt)) / 0.35));
      lit[n % 3] = Math.max(lit[n % 3]!, level);
    }
    return lit;
  };

  return (
    <>
      {servers.map((server) => {
        const cue = server === 0 ? "server" : server === SPARE ? "spare" : "add";
        const show = on(cue, { delay: server === 0 ? -0.2 : server === SPARE ? 0.55 : 0.35 + server * 0.12, seconds: 0.9 });
        const y = row(server);
        const box = serverBox(y);
        const broken = server === FAILS ? down : 0;
        const age = t - (t >= at("again") ? at("again") : at("down"));
        const jolt = server === FAILS && age > 0 ? Math.sin(age * 55) * Math.exp(-age * 9) * 9 : 0;
        const value = load(server);
        const named = server === 0 ? on("capacity", { delay: -0.2, seconds: 0.8, ease: "move" }) : 1; // 名前は、最初はサーバーの上に出る
        const metered = (server === 0 ? on("capacity") : show) * calm;
        const counted = (server === 0 ? on("crowd", { delay: 1.8 }) : show) * calm * (1 - resting);
        return (
          <div key={server}>
            <Spot box={{ ...box, x: box.x + jolt }} show={show}>
              <ServerArt w={box.w} h={box.h} draw={show} active={busy(server)} down={broken} alarm={calm > 0.5 ? theme.red : theme.line} />
            </Spot>
            <div style={{ opacity: labels }}>
              <Label x={mix(1280, METER.x, named)} y={y + mix(-100, -16, named)} align="left" size={30} weight={600} color={theme.muted} show={(server === 0 ? on("server") : show) * calm}>
                {server === 0 && on("add") < 0.5 ? "サーバー" : `サーバー${server + 1}`}
              </Label>
              <Label x={METER.x + METER.w} y={y - 20} align="right" size={46} weight={700} color={value > LIMIT + 1 ? theme.red : theme.ink} show={counted * (1 - clamp01(broken * 2))} pop={Math.max(...["share", "over", "ease", "safe"].map((name) => (server === FAILS && name !== "share" && name !== "ease" ? 0 : pulse(t - at(name) - 0.1, 0.7))))}>
                {Math.round(value)}
                <span style={{ fontSize: 26, fontWeight: 600 }}> 件/秒</span>
              </Label>
              {server === FAILS ? (
                <>
                  <Label x={METER.x + METER.w} y={y - 20} align="right" size={36} weight={700} color={theme.red} show={clamp01(broken * 2 - 1) * calm}>停止</Label>
                  <Label x={METER.x + METER.w} y={y - 20} align="right" size={36} weight={700} color={theme.green} show={recovered}>復旧</Label>
                </>
              ) : null}
              <Meter x={METER.x} y={y + 28} w={METER.w} value={value} limit={LIMIT} max={LOAD} show={metered} flash={server === SPARE ? 0 : pulse(t - at("fit") - 0.1 - server * 0.24, 1.1)} />
            </div>
          </div>
        );
      })}
      <Label x={METER.x + METER.w} y={row(0) - 62} align="right" size={26} weight={550} color={theme.muted} show={on("crowd", { delay: 1.8 }) * calm * (1 - resting) * labels}>
        届いた量
      </Label>
      <Label x={METER.x + METER.w / 3} y={row(0) + 72} size={28} color={on("add") > 0.5 ? theme.muted : theme.ink} show={on("capacity", { delay: 0.2 }) * calm * labels}>
        上限 100件/秒
      </Label>
      <Label x={1150} y={row(0) - 50} size={28} weight={550} color={theme.muted} show={Math.max(on("queue") * (1 - on("pause", { seconds: 0.3 })), on("jam") * (1 - on("fix", { seconds: 0.3 })))}>
        待ち行列
      </Label>
      <Label x={1150} y={row(SPARE) - 52} size={34} weight={700} color={theme.amber} show={on("spare", { delay: 0.9 }) * (1 - on("close", { delay: -0.5, seconds: 0.4 }))}>
        追加の1台
      </Label>
    </>
  );
};
