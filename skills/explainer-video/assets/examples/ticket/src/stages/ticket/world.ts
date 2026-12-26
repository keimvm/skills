import { cable, mix, reverse, straight, trackLength, type Box, type Curve } from "../../components/geometry.ts";
import { simulate, type Request } from "../../components/traffic.ts";

// 図の配置と、流れる要求の計算。1 つの点は 50 件で、画面の 1 秒は実際の 1 秒。
const DOT = 50;
export const LIMIT = 100;
export const LOAD = 300;
const SPEED = 420; // 点が進む速さ（px/秒）
export const LANE = 17; // 帰りの点は、行きの点のすぐ下を通る
const PORT = 62; // ロードバランサーの出口の広がり

export const me: Box = { x: 290, y: 540, w: 132, h: 272 };
export const others: Box[] = [
  { x: 290, y: 268, w: 94, h: 194 },
  { x: 290, y: 812, w: 94, h: 194 },
  { x: 156, y: 384, w: 94, h: 194 },
  { x: 156, y: 696, w: 94, h: 194 },
];
const phones = [me, ...others];
export const lb: Box = { x: 800, y: 540, w: 190, h: 190 };
export const SLOTS = 7;
const PITCH = 24;
export const FAILS = 1; // 故障するサーバー
export const SPARE = 3;

/** サーバー i 番の行。台数が変わると、行の間隔ごと滑らかに詰まる。 */
export const rowOf = (i: number, added: number, spared: number) => {
  const three = 540 + (i - 1) * 240;
  const four = 540 + (i - 1.5) * 205;
  if (i === SPARE) return four;
  return mix(i === 0 ? mix(540, three, added) : three, four, spared);
};
export const serverBox = (y: number): Box => ({ x: 1340, y, w: 180, h: 132 });
export const tubeBox = (y: number): Box => ({ x: 1150, y, w: SLOTS * PITCH + 16, h: 44 });
export const slotX = (index: number) => 1242 - 8 - (index + 0.5) * PITCH;
export const ENTRANCE = 1058;
export const DOOR = 1250; // サーバーの左の縁
export const METER = { x: 1468, w: 336 };

// 奥の列の道は、手前のスマホのすき間を通してから分岐点へ寄せる
const INBOUND: Curve[][] = phones.map((phone) => {
  const from = { x: phone.x + phone.w / 2 + 6, y: phone.x < me.x ? phone.y - LANE / 2 : phone.y };
  const gate = { x: me.x + me.w / 2 + 6, y: from.y };
  return phone.x < me.x ? [straight(from, gate), cable(gate, lb)] : [cable(from, lb)];
});
export const inbound = (source: number) => INBOUND[source]!;
export const inboundSeconds = (source: number) => trackLength(inbound(source)) / SPEED;
/** split は、分岐点が 1 点（0）か、ロードバランサーの出口（1）か。 */
export const portOf = (y: number, split: number) => ({ x: lb.x + (lb.w / 2) * split, y: lb.y + ((y - lb.y) / 308) * PORT * split });
/** 分岐点から行列の入り口まで。 */
export const outbound = (y: number, split: number): Curve => cable(portOf(y, split), { x: ENTRANCE, y });
/** 行列の入り口からサーバーまで。行列の枠が現れると、その下に隠れる。 */
export const doorway = (y: number): Curve => straight({ x: ENTRANCE, y }, { x: DOOR, y });
/** 応答の帰り道。dip が 1 のときは、行列の下をくぐって分岐点へ戻る。 */
export const homeward = (y: number, split: number, dip: number): Curve[] => {
  const port = portOf(y, split);
  const low = y + mix(LANE, 38, dip);
  return [straight({ x: DOOR, y: low }, { x: ENTRANCE, y: low }), cable({ x: ENTRANCE, y: low }, { x: port.x, y: port.y + LANE })];
};
/** 帰り道を分岐点の側から描くための、逆向きの線。 */
export const homewardFromHub = (y: number, split: number, dip: number) => reverse(homeward(y, split, dip));
export const OUTBOUND = 0.8;

type At = (name: string) => number;

/** pace は点の速さ、size は点の大きさ（どちらも倍率）。 */
export type Wave = { from: number; until: number; requests: Request[]; pace: number; size: number };

const SETTLE = 0.35;
const SERVICE = 0.3;
/** 1 件だけの往復。born で出て、done でサーバーから返事が出る。 */
const single = (born: number, pace: number, done?: number): Request => {
  const hub = born + inboundSeconds(0) / pace;
  const arrived = hub + OUTBOUND / pace;
  const started = arrived + SETTLE / pace;
  return { id: 0, source: 0, server: 0, born, hub, arrived, ahead: 0, started, done: done ?? started + SERVICE, result: "ok", lostAt: Infinity };
};

const SLOW = 0.55; // 振り分けの順番を見せる間は、1 点ずつ送る
/** ふだんの速さに戻る時刻。 */
export const fullSpeed = (at: At) => at("split") + 0.1 + SLOW * 3;

/** 最後の返事が [buy] と同時にスマホに届くように、合図の間隔から往復の速さを決める。 */
const purchase = (at: At): Wave => {
  const born = at("retry") + 0.12;
  const travel = at("buy") - born - SERVICE;
  if (travel <= 0) throw new Error("[retry] から [buy] までに往復を見せる間が必要です");
  const pace = (2 * (inboundSeconds(0) + OUTBOUND) + SETTLE) / travel;
  return { from: at("close") - 0.4, until: at("end") + 1, pace, size: 1.5, requests: [single(born, pace)] };
};

/** 台本の合図から、流れを作る。 */
export const waves = (at: At): Wave[] => {
  const common = { outbound: OUTBOUND, capacity: LIMIT / DOT, slots: SLOTS, slotSeconds: PITCH / SPEED, sources: phones.length, inbound: inboundSeconds };
  const rate = LOAD / DOT;
  const normal = { pace: 1, size: 1 };
  return [
    { from: 0, until: at("sale"), pace: 1, size: 1.5, requests: [single(at("request"), 1, at("reply"))] },
    {
      ...normal,
      from: at("sale"),
      until: at("fix") + 0.2,
      requests: simulate({
        ...common,
        rate: [
          { from: at("crowd") + 1.3, perSecond: rate },
          { from: at("pause") - 0.4, perSecond: 0 },
          { from: at("split") + 0.1, perSecond: 1 / SLOW },
          { from: fullSpeed(at), perSecond: rate },
        ],
        until: at("fix"),
        route: (n, t) => (t < at("split") ? 0 : t < at("remove") ? n % 3 : [0, 2][n % 2]!),
        downAt: (server) => (server === FAILS ? at("down") : undefined),
      }),
    },
    {
      ...normal,
      from: at("fix") + 0.2,
      until: at("close") - 0.4,
      requests: simulate({
        ...common,
        rate: [{ from: at("spare") + 1.8, perSecond: rate }],
        until: at("close"),
        route: (n, t) => (t < at("again") ? n % 4 : [0, 2, 3][n % 3]!),
        downAt: (server) => (server === FAILS ? at("again") : undefined),
      }),
    },
    purchase(at),
  ];
};

/** 利用者の画面に出す結果。 */
export type Verdict = { at: number; kind: "ok" | "bad" | "none" };

/**
 * 場面ごとに、利用者 1 人の結果は 1 回だけ決まる。買えた人が、同じ場面でまた失敗することはない。
 * 誰が買えるかは、実際に届く割合（1 台なら 3 分の 1、1 台止まれば 3 分の 2）に近い人数を選ぶ。
 * 画面が変わるのは、その結果を運ぶ点が届いたとき。
 */
const ACTS: { from: string; clears?: string; results: Verdict["kind"][] }[] = [
  { from: "sale", clears: "sale", results: ["bad", "ok", "bad", "bad", "ok"] },
  { from: "split", results: ["ok", "ok", "ok", "ok", "ok"] },
  { from: "failure", clears: "failure", results: ["ok", "bad", "ok", "ok", "bad"] },
  { from: "spare", clears: "fix", results: ["ok", "ok", "ok", "ok", "ok"] }, // 直して、流し直したあと
];

export const verdictsOf = (at: At, traffic: Wave[], source: number): Verdict[] => {
  const arrivals = traffic.flatMap(({ requests, pace, until }) =>
    requests
      .filter((request) => request.source === source)
      .map((request): Verdict & { hub: number } => ({
        hub: request.hub,
        at: request.result === "ok" ? request.done + (OUTBOUND + inboundSeconds(source)) / pace : request.lostAt + 0.5,
        kind: request.result === "ok" ? "ok" : "bad",
      }))
      .filter((verdict) => verdict.at < until),
  );
  const list: Verdict[] = [];
  const settle = (from: number, until: number, kind: Verdict["kind"]) => {
    // 前の場面で送られた遅い返事を、対策を加えた後の成功に数えない。
    const arrival = arrivals.filter((item) => item.kind === kind && item.hub >= from && item.at < until).sort((a, b) => a.at - b.at)[0];
    if (arrival && list.at(-1)?.kind !== kind) list.push({ at: arrival.at, kind });
  };
  if (source === 0) {
    list.push({ at: at("error"), kind: "bad" }, { at: at("limit") + 0.2, kind: "none" });
    settle(at("request"), at("sale"), "ok");
  }
  for (const [i, act] of ACTS.entries()) {
    if (act.clears) list.push({ at: at(act.clears) + 0.15, kind: "none" });
    settle(at(act.from), at(ACTS[i + 1]?.clears ?? ACTS[i + 1]?.from ?? "summary"), act.results[source]!);
  }
  if (source === 0) {
    list.push({ at: at("close") - 0.2, kind: "none" });
    settle(at("close"), at("end"), "ok");
  }
  return list;
};
