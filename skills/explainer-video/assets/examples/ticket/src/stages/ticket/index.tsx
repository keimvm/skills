import { Fragment, useMemo } from "react";
import { Camera, useZoom } from "../../components/camera";
import { useCues } from "../../components/cues";
import { Phone } from "../../components/devices";
import { Halo, Label, Layer, Tag, Wire } from "../../components/diagram";
import { along } from "../../components/geometry";
import { Sfx } from "../../components/Sfx";
import { clamp01, mix, progress, pulse } from "../../motion";
import { theme } from "../../theme";
import { Entrance } from "./Entrance";
import { Requests } from "./Requests";
import { Queues, Servers } from "./Servers";
import { TicketScreen, type Screen } from "./TicketScreen";
import { doorway, FAILS, fullSpeed, homewardFromHub, inbound, inboundSeconds, LANE, lb, LOAD, me, others, OUTBOUND, outbound, rowOf, serverBox, SPARE, verdictsOf, waves, type Verdict } from "./world";

const CLOSE = { x: me.x + 138, y: me.y, zoom: 2.9 }; // 主役のスマホに寄り、右に文字を置く
const PAIR = { x: 827, y: 540, zoom: 1.36 }; // スマホからサーバーまで
const WIDE = { x: 960, y: 540, zoom: 1 };
const ROUTE = { x: 1055, y: 540, zoom: 1.42 }; // 入口と 3 台の送り先
const ROAD = { width: 21, color: theme.road };

export const Diagram: React.FC = () => {
  const { t, at, on } = useCues();
  const traffic = useMemo(() => waves(at), []); // 合図は動画の中で変わらない
  const verdicts = useMemo(() => [me, ...others].map((_, source) => verdictsOf(at, traffic, source)), []);
  const wave = traffic.findLast((item) => t >= item.from)!;
  const previous = traffic[traffic.indexOf(wave) - 1];
  const presses = [at("press"), at("limit") + 1.6, at("retry")];

  const added = on("add", { seconds: 0.9, ease: "move" });
  const spared = on("spare", { seconds: 0.9, ease: "move" });
  const split = on("lb", { seconds: 0.7, ease: "move" });
  const dip = on("crowd", { seconds: 0.8, ease: "move" });
  const row = (server: number) => rowOf(server, added, spared);
  const calm = 1 - on("summary", { seconds: 0.5 }); // まとめでは、数値の表示を引っ込める
  const focus = on("close", { delay: -0.5, seconds: 0.7, ease: "move" }); // 最後は、主役の 1 件だけを追う
  const alone = on("buy", { seconds: 0.9, ease: "move" });

  // 止まっているか。いったん直して 1 台足し、もう一度止める。
  const down = Math.max(on("down", { seconds: 0.2 }) - on("fix", { delay: 0.4, seconds: 0.5 }), on("again", { seconds: 0.2 }));
  const removed = Math.max(on("remove") - on("fix", { delay: 0.4, seconds: 0.5 }), on("again", { delay: 0.3 }));
  const checking = on("check", { delay: -0.3 }) * (1 - on("remove", { delay: 0.2 }));
  // 寄る前に画面から外れる数字を消し、引き終えてから戻す。
  const detail = (start: string, end: string) => on(start, { delay: -0.5, seconds: 0.4 }) * (1 - on(end, { delay: 0.9, seconds: 0.4 }));
  const wide = 1 - Math.max(detail("pause", "split"), detail("check", "remove"));
  const predict = on("predict") * (1 - on("bias", { delay: -0.6 }));
  const bias = on("bias") * (1 - on("who", { delay: -0.5 }));
  const fit = on("fit") * (1 - on("failure", { delay: -0.5 }));

  /** 利用者の画面。届いた結果が、下からせり上がって入れ替わる。 */
  const screen = (source: number): Pick<Screen, "error" | "done"> => {
    const list = verdicts[source]!;
    const index = list.findLastIndex((verdict) => t >= verdict.at);
    const p = index < 0 ? 0 : progress(t - list[index]!.at, 0.6);
    const level = (kind: Verdict["kind"]) => (list[index]?.kind === kind ? p : list[index - 1]?.kind === kind ? 1 - p : 0);
    return { error: level("bad"), done: level("ok") };
  };
  const sent = (time: number) => progress(t - time - 0.25, 0.3);
  const waiting = sent(presses[0]!) * (1 - on("limit")) + sent(presses[1]!) * (1 - on("sale")) + on("crowd") * (1 - focus) + sent(presses[2]!);
  const shake = on("error") * Math.sin((t - at("error")) * 42) * Math.exp(-(t - at("error")) * 7) * 7;
  const crowdTag = on("crowd", { delay: 0.5 }) * calm * (1 - on("pause", { seconds: 0.3 }) * (1 - progress(t - fullSpeed(at), 0.4))) * (1 - on("fix", { seconds: 0.3 }) * (1 - on("spare", { delay: 1.4, seconds: 0.4 })));
  const flow = { rowOf: row, split, dip, crowded: added, t, opacity: 1 - 0.8 * Math.max(checking, predict, 0.6 * bias, 0.6 * fit) };

  return (
    <>
      <Camera
        shots={[
          { at: "start", ...CLOSE, zoom: 2.75 },
          { at: "start", ...CLOSE, seconds: 9 },
          { at: "limit", ...PAIR, seconds: 1.5 },
          { at: "capacity", delay: -0.5, x: 1010, y: 540, zoom: 1.12, seconds: 1.3 },
          { at: "sale", ...WIDE, seconds: 1.1 },
          { at: "pause", ...ROUTE, seconds: 1.1 },
          { at: "split", ...WIDE, seconds: 1.1 },
          { at: "check", ...ROUTE, seconds: 1 },
          { at: "remove", ...WIDE, seconds: 1.1 },
          { at: "summary", x: 772, y: 746, zoom: 0.8, seconds: 1.4 },
          { at: "close", delay: -0.5, ...PAIR, seconds: 1.4 },
          { at: "buy", ...CLOSE, seconds: 1.5 },
        ]}
      >
        <Layer opacity={1 - alone}>
          {[me, ...others].map((_, i) => {
            const draw = i === 0 ? progress(t - presses[1]! - 0.2, 0.5, "exit") : on("sale", { delay: 0.65 + i * 0.1, seconds: 0.8, ease: "move" });
            return (
              <g key={i} opacity={i ? 1 - focus : 1}>
                <Wire track={inbound(i)} draw={draw} {...ROAD} />
                <Wire track={inbound(i)} draw={draw} side={LANE} {...ROAD} />
              </g>
            );
          })}
          {[0, 1, 2, 3].map((server) => {
            const draw = server === 0 ? progress(t - presses[1]! - 0.68, 0.5) : on(server === SPARE ? "spare" : "lb", { delay: server === SPARE ? 0.7 : 0.9, seconds: 0.9, ease: "move" });
            const off = server === FAILS ? removed : 0;
            const there = [outbound(row(server), split), doorway(row(server))];
            return (
              <Fragment key={server}>
                <g opacity={1 - off}>
                  <Wire track={there} draw={draw} {...ROAD} />
                  <Wire track={homewardFromHub(row(server), split, dip)} draw={draw} {...ROAD} />
                </g>
                <g opacity={off}>
                  <Wire track={there} off={1} color={calm > 0.5 ? theme.red : theme.line} />
                </g>
              </Fragment>
            );
          })}
        </Layer>

        <div style={{ opacity: 1 - alone }}>
          <Queues wave={wave} row={row} removed={removed} calm={calm} />
          {previous && t < previous.until + 0.4 ? <Requests wave={previous} {...flow} /> : null}
          <Requests wave={wave} {...flow} />
          <Probe />
          <Servers wave={wave} row={row} removed={removed} calm={calm} down={down} labels={wide * (1 - predict)} />
          <Entrance wave={wave} row={row} spared={spared} removed={removed} />

          <Halo box={lb} age={t - at("sum1") - 1} />
          <Halo box={serverBox(row(SPARE))} age={t - at("sum2") - 1.4} radius={12} />
          <Halo box={lb} age={t - at("role")} />

          <Tag x={lb.x} y={mix(462, 386, added)} color={theme.blue} show={crowdTag * wide}>{LOAD}件/秒</Tag>
          <Label x={1066} y={row(0) + 154} align="left" size={34} weight={700} color={theme.red} show={on("drop") * (1 - on("add", { seconds: 0.3 }))}>
            エラー
          </Label>
          <Legend show={on("crowd", { delay: 0.6 }) * calm * wide} />
        </div>

        <Travelers />
        {others.map((box, i) => (
          <Phone key={i} box={box} show={on("sale", { delay: 0.25 + i * 0.1, seconds: 0.7 }) * (1 - focus)}>
            <TicketScreen t={t + i * 0.3} far={1} waiting={on("crowd")} {...screen(i + 1)} />
          </Phone>
        ))}
        <Phone box={{ ...me, x: me.x + shake }}>
          <Near>
            {(far) => (
              <TicketScreen
                t={t}
                far={far}
                open={progress(t - at("press") + 0.6, 0.3)}
                press={Math.max(...presses.map((time) => pulse(t - time, 0.5)))}
                waiting={clamp01(waiting)}
                {...screen(0)}
              />
            )}
          </Near>
        </Phone>
        <Touch t={t} times={presses} />
      </Camera>

      <Sounds />
      <Label x={854} y={231} size={58} weight={750} show={predict}>3台で足りる？</Label>
      <Label x={960} y={954} size={48} weight={750} show={bias}>1台に集中　<span style={{ color: theme.red }}>{LOAD}</span> ／ 0 ／ 0</Label>
      <Label x={960} y={954} size={48} weight={750} show={fit}>3台に分散　<span style={{ color: theme.green }}>{Array(3).fill(LOAD / 3).join(" ／ ")}</span></Label>
      <Clock t={t} open={at("press") - 0.6} show={(1 - on("limit", { seconds: 0.3 })) * on("start", { delay: 0.3 }) * (1 - on("question", { delay: -0.3, seconds: 0.4 }))} />
      <Tag x={960} y={236} size={36} color={theme.muted} show={progress(t - presses[1]! + 0.3) * (1 - on("sale", { delay: -0.1, seconds: 0.3 }))}>すいている時</Tag>
      <Tag x={960} y={236} size={36} show={on("sale", { delay: 0.2 }) * (1 - on("queue", { delay: 0.4, seconds: 0.3 }))}>発売の瞬間</Tag>
      <Label x={1290} y={540} size={88} weight={800} show={on("question", { delay: 0.1, seconds: 0.8 }) * (1 - on("limit", { seconds: 0.3 }))}>
        なぜ、つながらない？
      </Label>
      <Reason y={832} show={on("sum1", { seconds: 0.8 }) * (1 - focus)} why="足りないから、" then="分ける。" />
      <Reason y={926} show={on("sum2", { seconds: 0.8 }) * (1 - focus)} why="止まるときに備えて、" then="余らせる。" />
      <Label x={1290} y={540} size={88} weight={800} show={on("buy", { delay: 0.9, seconds: 0.8 })}>
        だから、<span style={{ color: theme.amber }}>つながる</span>。
      </Label>
    </>
  );
};

/** 寄っているときは 0、遠景では 1。 */
const Near: React.FC<{ children: (far: number) => React.ReactNode }> = ({ children }) => children(1 - clamp01((useZoom() - 1.5) / 0.7));

/** まとめの 1 行。理由と手だてを、読点の位置でそろえる。 */
const Reason: React.FC<{ y: number; show: number; why: string; then: string }> = ({ y, show, why, then }) => (
  <>
    <Label x={1076} y={y} align="right" size={62} weight={750} show={show}>{why}</Label>
    <Label x={1084} y={y} align="left" size={62} weight={800} color={theme.amber} show={show}>{then}</Label>
  </>
);

/** 点の色と、1 点が表す数。 */
const Legend: React.FC<{ show: number }> = ({ show }) => (
  <>
    <Layer opacity={show}>
      <circle cx={118} cy={954} r={8.5} fill={theme.blue} />
      <circle cx={118} cy={1000} r={8.5} fill={theme.green} />
    </Layer>
    <Label x={140} y={954} align="left" size={28} weight={550} color={theme.muted} show={show}>リクエスト50件</Label>
    <Label x={140} y={1000} align="left" size={28} weight={550} color={theme.muted} show={show}>返事</Label>
  </>
);

/** 最初の 1 往復で、点に名前を付ける。 */
const Travelers: React.FC = () => {
  const { t, at, on } = useCues();
  const there = inboundSeconds(0);
  const go = along(inbound(0), (t - at("request")) / there);
  const back = along(inbound(0), 1 - (t - at("reply") - OUTBOUND) / there);
  return (
    <>
      <Label x={Math.max(go.x, 452) + 268 * clamp01((t - at("request") - there) / OUTBOUND)} y={me.y - 48} size={32} weight={650} color={theme.blue} show={on("request", { delay: 0.2 }) * (1 - on("reply", { delay: -0.4, seconds: 0.3 }))}>
        リクエスト
      </Label>
      <Label x={t < at("reply") + OUTBOUND ? mix(1190, lb.x, clamp01((t - at("reply")) / OUTBOUND)) : Math.max(back.x, 420)} y={me.y + 66} size={32} weight={650} color={theme.green} show={on("reply", { delay: 0.1 }) * (1 - on("reply", { delay: OUTBOUND + there, seconds: 0.3 }))}>
        返事
      </Label>
    </>
  );
};

/** 発売時刻までの時計。open で 10:00:00 になる。 */
const Clock: React.FC<{ t: number; open: number; show: number }> = ({ t, open, show }) => {
  const seconds = 36000 + Math.floor(t - open + 0.001);
  const text = [seconds / 3600, (seconds / 60) % 60, seconds % 60].map((n) => String(Math.floor(n)).padStart(2, "0")).join(":");
  return (
    <>
      <Label x={1290} y={420} size={40} weight={600} color={theme.muted} show={show}>発売開始 10:00</Label>
      <Label x={1290} y={550} size={156} weight={700} color={t >= open ? theme.amber : theme.ink} show={show} pop={0.4 * pulse(t - open, 0.6)}>{text}</Label>
    </>
  );
};

/** 生きているかを確かめる呼びかけ。サーバーの縁まで届くが、返事がないまま消える。 */
const Probe: React.FC = () => {
  const { t, at, on } = useCues();
  const age = t - at("check");
  const y = rowOf(FAILS, 1, 0);
  const point = along([outbound(y, 1), doorway(y)], progress(age, 0.8, "move"));
  const fade = on("check", { delay: -0.1, seconds: 0.2 }) * (1 - on("check", { delay: 1.3, seconds: 0.4 }));
  return (
    <>
      <Layer opacity={fade}>
        <circle cx={point.x} cy={point.y} r={13} stroke={theme.amber} strokeWidth={4.5} />
        <circle cx={point.x} cy={point.y} r={13 + 20 * clamp01((age - 0.8) / 0.5)} stroke={theme.amber} strokeWidth={3} opacity={1 - clamp01((age - 0.8) / 0.5)} />
      </Layer>
      <Label x={980} y={y - 42} size={30} weight={700} color={theme.amber} show={fade}>確認</Label>
      <Label x={1150} y={y - 48} size={30} weight={700} color={theme.red} show={on("check", { delay: 1.35 }) * (1 - on("over", { delay: -0.5, seconds: 0.4 }))}>返事なし</Label>
    </>
  );
};

/** 購入ボタンに触れる指先。 */
const Touch: React.FC<{ t: number; times: number[] }> = ({ t, times }) => (
  <Layer>
    {times.map((time) => {
      const age = t - time;
      if (age < -0.45 || age > 0.6) return null;
      const near = clamp01((age + 0.45) / 0.4);
      const ripple = clamp01(age / 0.6);
      return (
        <g key={time} transform={`translate(${me.x + 16} ${me.y + 97})`}>
          <circle r={mix(16, 9.5, near)} fill={theme.ink} opacity={0.5 * near * (1 - clamp01((age - 0.1) / 0.3))} />
          {age > 0 ? <circle r={mix(9.5, 26, ripple)} stroke={theme.ink} strokeWidth={1.6} opacity={0.7 * (1 - ripple)} /> : null}
        </g>
      );
    })}
  </Layer>
);

const Sounds: React.FC = () => (
  <>
    <Sfx sound="tap" at="press" />
    <Sfx sound="alert" at="error" />
    <Sfx sound="tap" at="limit" delay={1.6} volume={0.7} />
    <Sfx sound="pop" at="sale" delay={0.3} />
    <Sfx sound="alert" at="drop" volume={0.7} />
    <Sfx sound="pop" at="add" delay={0.5} />
    <Sfx sound="pop" at="lb" delay={0.3} />
    <Sfx sound="chime" at="fit" volume={0.7} />
    <Sfx sound="alert" at="down" />
    <Sfx sound="pop" at="spare" delay={0.6} />
    <Sfx sound="alert" at="again" volume={0.7} />
    <Sfx sound="tap" at="retry" />
    <Sfx sound="chime" at="buy" />
  </>
);
