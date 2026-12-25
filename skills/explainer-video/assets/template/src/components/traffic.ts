import { hash } from "../hash.ts"; // node のテストからも読めるよう、拡張子を付ける

// 要求が届き、並び、処理されるまでを 1 件ずつ計算する。描画には関わらない。
// 行列の伸びやあふれは、ここで決めた到着と処理の速さから自然に生まれる。

export type Plan = {
  /** 到着の速さ（件/秒）。from の時刻から次の区間まで続く。0 で止まる。 */
  rate: { from: number; perSecond: number }[];
  until: number;
  sources: number;
  /** 送信元から分岐点まで、分岐点からサーバーまで、にかかる秒数。 */
  inbound: (source: number) => number;
  outbound: number;
  /** n 件目を、時刻 t にどのサーバーへ送るか。 */
  route: (n: number, t: number) => number;
  /** 1 台が 1 秒に処理できる件数。 */
  capacity: number;
  /** 行列に並べる件数。これを超えると、あふれる。 */
  slots: number;
  /** 行列の 1 件分を進む秒数。 */
  slotSeconds: number;
  /** サーバーが止まる時刻。止まらなければ省く。 */
  downAt?: (server: number) => number | undefined;
  seed?: number;
};

export type Request = {
  id: number;
  source: number;
  server: number;
  born: number;
  hub: number;
  arrived: number;
  /** 着いたときに前にいた件数。 */
  ahead: number;
  started: number;
  done: number;
  /** lost は、並んでいる間や処理中にサーバーが止まったもの。lostAt がその時刻。 */
  result: "ok" | "full" | "down" | "lost";
  lostAt: number;
};

export const simulate = (plan: Plan): Request[] => {
  const seed = plan.seed ?? 1;
  const requests: Request[] = [];
  const lines = new Map<number, Request[]>();
  const service = 0.97 / plan.capacity; // 上限ちょうどの到着で、行列が揺らぎで伸びないようにする
  let id = 0;
  for (const [i, phase] of plan.rate.entries()) {
    const end = plan.rate[i + 1]?.from ?? plan.until;
    if (phase.perSecond <= 0) continue;
    const gap = 1 / phase.perSecond;
    for (let n = 0; ; n++) {
      const hub = phase.from + (n + (hash(seed * 7919 + id) - 0.5) * 0.3) * gap;
      if (phase.from + n * gap >= end) break;
      const server = plan.route(n, hub);
      // 送信元は、1 巡するまで同じ相手を選ばない順で回す
      const round = Math.floor(id / plan.sources);
      const order = Array.from({ length: plan.sources }, (_, k) => k).sort((a, b) => hash(seed + round * 97 + a) - hash(seed + round * 97 + b));
      const source = order[id % plan.sources]!;
      const arrived = hub + plan.outbound;
      const request: Request = { id: id++, source, server, born: hub - plan.inbound(source), hub, arrived, ahead: 0, started: Infinity, done: Infinity, result: "ok", lostAt: Infinity };
      requests.push(request);

      const down = plan.downAt?.(server);
      if (down !== undefined && arrived >= down) {
        request.result = "down";
        request.lostAt = arrived;
        continue;
      }
      const line = lines.get(server) ?? [];
      lines.set(server, line);
      request.ahead = line.filter((other) => other.started > arrived).length;
      if (request.ahead >= plan.slots) {
        request.result = "full";
        request.lostAt = arrived;
        continue;
      }
      const settle = 2 * (plan.slots - request.ahead) * plan.slotSeconds;
      request.started = Math.max(arrived + settle, line.at(-1)?.done ?? 0);
      request.done = request.started + service;
      if (down !== undefined && request.done > down) {
        request.result = "lost";
        request.lostAt = down;
      }
      line.push(request);
    }
  }
  return requests;
};

/** 時刻 t に、行列の先頭から何番目にいるか。前が進むと滑らかに詰まる。 */
export const placeInLine = (request: Request, line: Request[], t: number, shift = 0.22): number => {
  let index = 0;
  for (const other of line) {
    if (other === request) break;
    if (other.started === Infinity) continue;
    const p = Math.min(1, Math.max(0, (t - other.started) / shift));
    index += 1 - p * p * (3 - 2 * p);
  }
  return index;
};
