import { revealSeconds } from "../src/motion.mjs";

export function actionSeconds(scene, name) {
  return scene.cuts.find(c => c.cue === name)?.seconds ?? revealSeconds;
}

export function validateVisual(scene, { check, at, cues, slug, positive }) {
  const { cuts } = scene;
  check(Array.isArray(cuts) && cuts.length && !["set", "graphic", "engine"].some(k => k in scene),
    "Canvas の画面は cuts で指定してください");
  for (const line of scene.lines) {
    if (line.wrap === undefined) continue;
    const n = [...line.text].length;
    check(Number.isInteger(line.wrap) && line.wrap > 0 && line.wrap < n && Math.max(line.wrap, n - line.wrap) <= 27,
      "wrap は字幕を各27字以下の2行に分ける文字数");
  }
  let last = -1;
  for (const [i, cut] of cuts.entries()) {
    check(slug(cut?.view) && cut.view !== "door", "cuts の view を確認 " + cut?.view);
    if (!i) check(cut.at === undefined, "先頭の絵には at を付けません");
    else {
      at(cut.at);
      check(cues.get(cut.at) > Math.max(0, last), "絵と動作の合図を発話順に置いてください");
      last = cues.get(cut.at);
    }
    check(cut.seconds === undefined || (cut.cue !== undefined && positive(cut.seconds)), "seconds には cue と正の秒数を指定");
    if (cut.cue !== undefined) {
      at(cut.cue);
      check(cues.get(cut.cue) >= last, "動作の合図が絵の前にあります");
      last = cues.get(cut.cue);
    }
  }
}

export function validateDuration(scene, marks, endTime, check) {
  for (const [i, cut] of scene.cuts.entries()) {
    const start = i ? marks[cut.at] : scene.leadIn ?? 0;
    const end = i + 1 === scene.cuts.length ? endTime : marks[scene.cuts[i + 1].at];
    check(start < end, cut.view + " の表示時間を確認");
    if (cut.cue) check(start <= marks[cut.cue] && marks[cut.cue] + actionSeconds(scene, cut.cue) <= end,
      cut.view + " の動作が収まりません。次の絵か pause を調整してください");
  }
}
