// 動画は切り貼りせず、元の時間軸のまま確認する範囲を決める。
import { parseArgs } from "node:util";

export const inStage = (scene, stage) => scene.from >= stage.from && scene.from < Math.round((stage.from + stage.duration) * 1000) / 1000;

/** 同名の合図が別の図にもあれば「シーンid.合図」で区別する。 */
const resolveCue = (timeline, key) => {
  const dot = key.indexOf(".");
  const name = key.slice(dot + 1);
  const scene = dot < 0 ? null : timeline.scenes.find((s) => s.id === key.slice(0, dot));
  if (scene === undefined) throw new Error(`シーン "${key.slice(0, dot)}" がありません`);
  const stages = timeline.stages.filter((stage) => Object.hasOwn(stage.cues, name) && (!scene || inStage(scene, stage)));
  if (!stages.length) throw new Error(`合図 [${key}] がありません`);
  if (stages.length > 1) throw new Error(`合図 [${key}] が複数の図にあります。シーンid.合図 で指定してください`);
  const stage = stages[0];
  return { stage, time: Math.round((stage.from + stage.cues[name]) * 1000) / 1000 };
};

export const cueTime = (timeline, key) => resolveCue(timeline, key).time;

// 台詞を読み終えた後の動きも待ち、次の図へのフェードが始まる前に撮る。
const settled = (item) => item.from + item.duration - 0.4;

/** 各シーンの最後の台詞、または選んだ合図での変化と、そのときの一文を並べる。 */
export const storyboardShots = (timeline, keys = []) => {
  if (!keys.length) return timeline.scenes.map((scene) => ({ time: settled(scene), label: scene.title, text: scene.lines.at(-1).text }));
  return keys.map((key) => {
    const { stage, time } = resolveCue(timeline, key);
    const scene = timeline.scenes.findLast((s) => inStage(s, stage) && s.from <= time);
    const line = scene.lines.findLast((l) => l.from <= time) ?? scene.lines[0];
    const until = line === scene.lines.at(-1) ? settled(scene) : line.from + line.duration + 0.2;
    return { time: Math.min(Math.max(time, line.from) + 1.5, until), label: `${scene.title}  [${key}]`, text: line.text };
  });
};

/** 始点を含み終点を含まない秒の区間を、Remotion の両端を含むコマ番号に直す。 */
export const draftRange = (timeline, args, fps) => {
  if (!args.length) return undefined;
  const options = Object.fromEntries(["scene", "from", "to", "cue", "seconds"].map((name) => [name, { type: "string" }]));
  const { values } = parseArgs({ args, options });
  const { scene, from, to, cue, seconds } = values;
  const count = Object.keys(values).length;
  let start, end;
  if (scene && count === 1) {
    const item = timeline.scenes.find((s) => s.id === scene);
    if (!item) throw new Error(`シーン "${scene}" がありません`);
    start = item.from;
    end = start + item.duration;
  } else if (from && to && count === 2) {
    start = cueTime(timeline, from);
    end = cueTime(timeline, to);
  } else if (cue && count === (seconds === undefined ? 1 : 2)) {
    const length = Number(seconds ?? 5);
    if (!Number.isFinite(length) || length <= 0) throw new Error("--seconds には正の秒数を指定してください");
    start = cueTime(timeline, cue);
    end = start + length;
  } else {
    throw new Error("--scene=シーンid、--from=合図 --to=合図、--cue=合図 [--seconds=5] のいずれかを指定してください");
  }
  const first = Math.round(start * fps);
  const limit = Math.round(end * 1000) >= Math.round(timeline.duration * 1000) ? Math.ceil(timeline.duration * fps) : Math.round(end * fps);
  if (start >= timeline.duration || first >= limit) throw new Error("下書きの区間が空です。合図の順序と長さを確認してください");
  return [first, limit - 1];
};

/** 同じコマに丸められる合図も、個別のファイル名と一覧の位置を保つ。 */
export const stillGroups = (stages, only) => {
  const occurrences = new Map();
  const groups = [];
  for (const stage of stages) {
    if (only && stage.id !== only) continue;
    const n = (occurrences.get(stage.id) ?? 0) + 1;
    occurrences.set(stage.id, n);
    const id = n === 1 ? stage.id : `${stage.id}.${n}`;
    const shots = Object.entries(stage.cues)
      .filter(([name]) => name !== "start")
      .sort((a, b) => a[1] - b[1])
      .map(([name, at], i) => ({
        name: `${String(i + 1).padStart(2, "0")}-${name}`,
        time: Math.max(stage.from, Math.min(stage.from + at + 0.9, settled(stage))),
      }));
    groups.push({ id, shots });
  }
  if (!groups.length) throw new Error(`図 "${only}" がありません`);
  return groups;
};

/** 各シーンの合図のうち、下書きで最も大きく図が動いた区間を選ぶ。 */
export const motionWindows = (timeline, activity, fps) => {
  const windows = [];
  for (const scene of timeline.scenes) {
    const stage = timeline.stages.find((s) => inStage(scene, s));
    const end = scene.from + scene.duration;
    let best = null;
    for (const [cue, at] of Object.entries(stage.cues)) {
      if (cue === "start" || cue === "end") continue;
      const time = Math.round((stage.from + at) * 1000) / 1000;
      if (time < scene.from || time >= Math.round(end * 1000) / 1000) continue;
      const start = Math.max(scene.from, time - 0.1);
      const seconds = Math.min(2, end - start);
      const frames = activity.subarray(Math.round(start * fps) + 1, Math.round((start + seconds) * fps));
      const score = frames.reduce((sum, change) => sum + change, 0);
      if (score > (best?.score ?? 0)) best = { name: `${scene.id}.${cue}`, start, seconds, score };
    }
    if (best) windows.push(best);
  }
  return windows;
};

/** 完成した動画から冒頭・中盤・終盤の絵を選ぶ。短い 1 シーンでも同じ時刻は重ねない。 */
export const sampleTimes = ({ scenes, duration }) => {
  const times = [0.15, 0.5, 0.85].map((fraction) => {
    const time = duration * fraction;
    const scene = scenes.findLast((s) => s.from <= time);
    return Math.min(time, settled(scene));
  });
  return [...new Set(times)];
};
