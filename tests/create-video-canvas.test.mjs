import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { captionLeads, cutTimes, sampleFrames } from "../skills/create-video/assets/template/scripts/timeline.mjs";
import { feedbackText, positions, readFeedback, reviewPage } from "../skills/create-video/assets/template/scripts/review.mjs";

const skill = fileURLToPath(new URL("../skills/create-video/", import.meta.url));
function temp(t) {
  const cwd = mkdtempSync(path.join(tmpdir(), "paper-video-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}
const run = (cwd, ...args) => spawnSync(process.execPath, args,
  { cwd, env: { PATH: process.env.PATH }, encoding: "utf8" });

// 作成先での組み合わせを検査する。Canvas・ブラウザ・音声エンジンを使わずに動く範囲。
async function project(t) {
  const cwd = temp(t);
  const result = run(cwd, path.join(skill, "scripts/new-video.mjs"), cwd);
  assert.equal(result.status, 0, result.stderr);
  const read = name => JSON.parse(readFileSync(path.join(cwd, name), "utf8"));
  const load = name => import(pathToFileURL(path.join(cwd, name)));
  const { prepare, synchronize, estimate, fps } = await load("scripts/timeline.mjs");
  const { stateAt, propsFor } = await load("src/motion.mjs");
  const script = read("script.json");
  function sample(shot) {
    const a = estimate(shot.text);
    const timing = synchronize(shot, a, a.seconds);
    const props = propsFor(shot.scene, timing);
    const frame = n => stateAt(props, n, fps);
    const mark = key => Math.ceil(timing.marks[key] * fps);
    return { frame, mark, timing, props };
  }
  return { cwd, read, prepare, sample, script, fps, synchronize, estimate };
}

test("Canvas の作成先には使う依存と共通の制作手順だけを入れる", async t => {
  const { cwd, read, script } = await project(t);
  assert.deepEqual(Object.keys(read("package.json").dependencies), ["@napi-rs/canvas"]);
  assert.equal(script.voicevox.name, "青山龍星");
  for (const f of [".gitignore", "media", "src/scenes.mjs", "scripts/inspect.mjs", "scripts/voicevox.mjs",
    "scripts/stills.mjs", "scripts/deliver.mjs", "scripts/review.mjs"])
    assert.ok(existsSync(path.join(cwd, f)), f);
  for (const f of ["sets", "scripts/scene.py", "src/index.jsx"])
    assert.equal(existsSync(path.join(cwd, f)), false, f);
  const check = run(cwd, "scripts/build.mjs", "check");
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, new RegExp(script.scenes.length + " 場面"));
  const cli = path.join(skill, "scripts/new-video.mjs");
  assert.match(run(cwd, cli, ".").stderr, /空のフォルダ/);
  assert.match(run(cwd, cli, "unused", "--example=typo").stderr, /使い方/);
  assert.equal(existsSync(path.join(cwd, "unused")), false);
});

test("Canvas の全コマで、章扉、画面、動作、字幕が場面内の同じ時刻を参照する", async t => {
  const { script, prepare, sample, fps } = await project(t);
  script.scenes[0].leadIn = 1;
  script.scenes[0].chapter = "扉";
  for (const shot of prepare(script)) {
    const { timing, frame, mark } = sample(shot);
    const { chapter, leadIn = 0, cuts } = shot.scene;
    for (let i=0; i<timing.frames; i++) {
      const state = frame(i), seconds = i/fps;
      const caption = timing.lines.find(l => l.start <= seconds && seconds < l.end);
      assert.equal(state.rows.join(""), caption?.text ?? "");
      assert.ok(state.rows.length <= 2 && state.rows.every(row => [...row].length <= 27));
      assert.ok(state.progress >= 0 && state.progress < 1);
      if (chapter && leadIn > seconds) {
        assert.equal(state.view, "door");
        assert.equal(state.beat, undefined);
      } else {
        const active = cuts.filter(c => !c.at || mark(c.at) <= i).at(-1);
        assert.equal(state.view, active.view);
        assert.equal(state.beat, active.cue ? seconds - timing.marks[active.cue] : undefined);
      }
    }
  }
});

test("一息の途中で絵だけを切り替え、同じ絵のまま答えの字幕と動作を出せる", async t => {
  const { script, prepare, sample } = await project(t);
  const [scene] = script.scenes;
  delete scene.narration;
  scene.lines = [{ text: "待ち時間は平均、", read: "まち[cut]じかんはへいきん、", wrap: 5 },
    { text: "十分だった。", read: "[answer]じゅっぷんだった。" }];
  scene.cuts = [{ view: "store" }, { view: "two", at: "cut", cue: "answer" }];
  const { frame, mark, timing } = sample(prepare(script)[0]);
  const at = mark("cut"), say = mark("answer");
  assert.equal(frame(at-1).view, "store");
  assert.equal(frame(at).view, "two");
  assert.deepEqual(frame(at).rows, ["待ち時間は", "平均、"]);
  assert.deepEqual(frame(say-1).rows, frame(at-1).rows);
  assert.ok(frame(say-1).beat < 0 && frame(say).beat >= 0);
  assert.deepEqual(frame(say).rows, ["十分だった。"]);
  assert.equal(frame(say).view, frame(say-1).view);
  assert.deepEqual(captionLeads([{ ...timing, start:30 }]).map(x => x.target), ["intro.cut"]);
});

test("合図の手前で読める字幕を報告し、画と字幕の同時表示や同じコマ内のずれを除く", () => {
  const scene = { id:"vote", start:15, marks:{ late:3.5, start:0, sameFrame:0.029, answer:1.5 },
    lines:[{start:0.02, end:3, text:"一番は五番。"}, {start:3,end:4,text:"十点です。"}] };
  assert.deepEqual(captionLeads([scene]), [
    {target:"vote.answer", at:16.5, lead:1.48, text:"一番は五番。"},
    {target:"vote.late", at:18.5, lead:0.5, text:"十点です。"},
  ]);
  scene.lines.splice(0,1,{start:0.02,end:1.5,text:"一番は"},{start:1.5,end:3,text:"五番。"});
  assert.deepEqual(captionLeads([scene]).map(x=>x.target), ["vote.late"]);
});

test("逆順、不正な画面名、合図の漏れ、途中で切れる動作や不正な字幕の改行を見逃さない", async t => {
  const { script, prepare, sample } = await project(t);
  const [scene] = script.scenes;
  delete scene.narration;
  const line = { text:"順番を確認する。", read:"じゅん[one]ばんを[two]かくにん[three]する。" };
  scene.lines = [line];
  const a = { view:"store" }, b = { view:"two", at:"one", cue:"two" };
  const check = (cuts, pattern) => {
    scene.cuts = cuts;
    assert.throws(() => prepare(script), pattern);
  };
  check([{ view:"../paper" }], /view/);
  check([{ view:"door" }], /view/);
  check([b], /先頭/);
  check([a, { ...b, cue:"missing" }], /合図がありません/);
  check([a, { ...b, at:"two", cue:"one" }], /絵の前/);
  check([a, b, { ...a, at:"two" }], /発話順/);
  check([a, { ...b, cue:undefined, seconds:1 }], /cue/);
  check([{ ...a, cue:"one", seconds:0 }], /cue/);
  scene.cuts = [a, { ...b, view:"platform", cue:"three", seconds:1.25 }];
  assert.throws(() => sample(prepare(script)[0]), /動作が収まりません/);
  scene.cuts = [a, b];
  line.wrap = 16;
  assert.throws(() => prepare(script), /wrap/);
});

test("画面の比較では下端の字幕だけの変化を数えず、章境のカットを両章から除く", t => {
  if (["ffmpeg", "ffprobe"].some(bin => spawnSync(bin, ["-version"]).status !== 0))
    return t.skip("FFmpeg と ffprobe が必要");
  const cwd = temp(t);
  // 全20枚。1秒から下端に白、2秒から全体が白。章境を除くと各章に変化はない。
  const src = "color=black:s=320x180:r=5:d=4," +
    "drawbox=y=162:w=320:h=18:color=white:t=fill:enable='gte(t,1)'," +
    "drawbox=w=320:h=180:color=white:t=fill:enable='gte(t,2)'";
  const video = spawnSync("ffmpeg", ["-v","error","-f","lavfi","-i",src,"-f","ffmetadata","-i","pipe:0",
    "-map","0:v","-map_chapters","1","-c:v","ffv1","test.mkv"], {
    cwd, encoding:"utf8", input:";FFMETADATA1\n" + ["前半","後半"].map((s,i) =>
      "[CHAPTER]\nTIMEBASE=1/1\nSTART="+(i*2)+"\nEND="+(i*2+2)+"\ntitle="+s+"\n").join("") });
  assert.equal(video.status, 0, video.stderr);
  const cli = path.join(skill, "scripts/rhythm.mjs");
  const out = run(cwd, cli, "test.mkv");
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /全編 \| 94\.7% \| 5\.3% \| 00:00 付近から 1\.8 秒/);
  for (const label of ["00:00 前半","00:02 後半"])
    assert.ok(out.stdout.includes(label+" | 100.0% | 0.0% |"), out.stdout);
  assert.match(run(cwd, cli).stderr, /使い方/);
});

test("長文は表示と読みを保ったまま自動で分け、辞書、改行と動作の時刻を共有する", async t => {
  const { prepare, sample, fps } = await project(t);
  const paragraph = "東京で見かけた広告には、気になることが書いてあった。".repeat(4) + "🌱";
  const scene = { id: "travel", narration: paragraph + "\n[answer]東京都。", pause: 1, data: { sign: "行先" },
    readings: { 東京都: "みやこ" }, cuts: [{ view: "first" }, { view: "last", at: "answer", cue: "answer", seconds: .3 }] };
  const script = { title: "旅", readings: { 東京: "とうきょう", 東京都: "とうきょうと" }, scenes: [scene] };
  const [shot] = prepare(script);
  const prefix = paragraph.replaceAll("東京", "とうきょう");
  assert.equal(scene.lines, undefined);
  assert.equal(shot.text, prefix + "みやこ。");
  assert.equal(shot.captions.map(l => l.text).join(""), paragraph + "東京都。");
  assert.ok(shot.captions.length > 3);
  assert.ok(shot.captions.every(l => [...l.text].length <= 46 && !/^[、。]/.test(l.text) && !l.text.endsWith("東")));
  assert.equal(shot.cues.get("answer"), [...prefix].length);
  const { frame, mark, timing } = sample(shot);
  const at = mark("answer");
  assert.equal(frame(at - 1).view, "first");
  assert.equal(frame(at).view, "last");
  assert.deepEqual(frame(at).data, { sign: "行先" });
  assert.equal(frame(at).cut.cue, "answer");
  assert.equal(frame(at).rows.join(""), "東京都。");
  assert.equal(frame(at).since("answer"), frame(at).beat);
  assert.equal(frame(at).marks.answer, timing.lines.at(-1).start);
  assert.ok(timing.lines.at(-1).end > timing.voiceEnd);
  const hold = frame(Math.ceil(timing.voiceEnd * fps) + 1);
  assert.ok(hold.afterVoice > 0);
  assert.equal(hold.rows.join(""), "東京都。");
  assert.deepEqual(frame(timing.frames - 1).rows, []);
  scene.narration = scene.narration.replace("\n", "");
  assert.equal(prepare(script)[0].text, shot.text);
  for (const patch of [{ lines: ["二重です。"] }, { readings: { 東京: "" } }, { narration: "末尾[answer]\n次。" },
    { narration: "誤[!答]記。" }, { narration: "[answer]一[answer]二" }]) {
    assert.throws(() => prepare({ ...script, scenes: [{ ...scene, ...patch }] }));
  }
});

test("音の終点は他場面の合図や全編の末尾に追従し、飛び飛びの抜粋は飛ばした区間の前で切る", async t => {
  const { cwd, prepare, script } = await project(t);
  const { resolveSounds } = await import(pathToFileURL(path.join(cwd, "scripts/media.mjs")));
  const clip = { file: "room.wav", volume: .3, at: "shift", offset: -.25, until: "move.go", fadeOut: .25 };
  script.scenes[0].sounds = [clip, { file: "room.wav", volume: .15, until: "@end" }];
  script.scenes.splice(1, 0, { id: "middle", narration: "中間です。", cuts: [{ view: "hall" }] });
  const shots = prepare(script);
  const timings = [{ start: 0, frames: 90, marks: { shift: 1 } }, { start: 3, frames: 60 }, { start: 5, frames: 60, marks: { go: .5 } }];
  const source = new Map([[clip.file, 8]]);
  const sounds = () => resolveSounds(shots, timings, shots, source)[0].sounds;
  assert.deepEqual(sounds().map(s => s.seconds), [4.75, 7]);
  assert.equal(clip.seconds, undefined);
  timings[2].marks.go += .75;
  assert.equal(sounds()[0].seconds, 5.5);
  const excerpt = resolveSounds([shots[0], shots[2]], [timings[0], { ...timings[2], start: 3 }], shots, source);
  assert.deepEqual(excerpt[0].sounds.map(s => s.seconds), [2.25, 3]);
  clip.until = "middle";
  assert.equal(sounds()[0].seconds, 2.25);
  clip.from = 6;
  assert.throws(sounds, /音源が不足/);
  clip.from = 0;
  clip.fadeOut = 3;
  assert.throws(sounds, /フェード/);
  for (const invalid of ["missing", "move.unknown", "move.go.extra", "move.", ""]) {
    clip.until = invalid;
    assert.throws(() => prepare(script), /音の終了/);
  }
  Object.assign(clip, { until: "move", seconds: 1 });
  assert.throws(() => prepare(script), /seconds か until/);
});

test("手書きの字幕でも表示を延ばせる。語尾、合図、総尺は変わらない", async t => {
  const { prepare, sample } = await project(t);
  const script = { title: "試写", scenes: [{ id: "a", lines: ["[go]はい。"], pause: 1, cuts: [{ view: "test" }] }] };
  const before = sample(prepare(script)[0]).timing;
  script.captionHold = true;
  const after = sample(prepare(script)[0]).timing;
  assert.equal(after.frames, before.frames);
  assert.deepEqual(after.marks, before.marks);
  assert.equal(after.voiceEnd, before.lines[0].end);
  assert.equal(after.lines[0].end, 1.08);
  script.scenes[0].pause = .1;
  const short = sample(prepare(script)[0]).timing;
  assert.ok(short.lines[0].end < short.voiceEnd + .1);
  script.captionHold = "false";
  assert.throws(() => prepare(script), /captionHold/);
});

test("作画中の一覧と書き出し後の一覧は章扉、1コマの絵、余韻まで同じ位置を抜く", () => {
  const cuts = [{ view: "start" }, { at: "quick", view: "short" }, { at: "next", view: "end" }];
  const views = cutTimes({ chapter: "章扉", leadIn: 1, cuts }, { quick: 2, next: 2.01 });
  const samples = sampleFrames({ duration: 4, lines: [{ start: 1, end: 3 }], views });
  assert.deepEqual(samples, [5, 15, 25, 35, 45, 55, 60, 65, 75, 85, 95, 105, 115]);
});

test("試写ページは台本の記号を本文として扱い、抜粋では存在しないポスターを参照しない", () => {
  const unsafe = "</script><script>alert(1)</script>&";
  const options = { title: unsafe, project: "test", stamp: () => "00:02", chapters: [{ start: 2, title: unsafe }], credits: [unsafe],
    timeline: [{ id: "a", start: 2, duration: 1, marks: {}, lines: [{ start: .25, text: unsafe }] }] };
  const html = reviewPage(options);
  assert.doesNotMatch(html, /<script>alert|https?:\/\//);
  assert.ok(html.includes('data-time="2.25"') && html.includes('data-time="2"'));
  assert.equal((html.match(/&lt;script&gt;/g) ?? []).length, 5);
  assert.match(html, /poster="thumbnail.png"/);
  assert.doesNotThrow(() => new Function(html.split("<script>")[1].split("</script>")[0]));
  const data = JSON.parse(html.split('id="data">')[1].split("</script>")[0]);
  assert.deepEqual([data.title, data.scenes[0].lines[0].text], [unsafe, unsafe]);
  assert.doesNotMatch(reviewPage({ ...options, excerpt: true }), /thumbnail.png/);
});

test("コメントの位置は inspect と同じ数え方で、尺や場面が変わっても同じ所へ戻る", () => {
  const scene = (id, start, duration, marks = {}, more = {}) =>
    ({ id, start, duration, marks, lines: [{ text: id + "の台詞", start: .2, end: 1 }], ...more });
  const views = [{ view: "wide", start: 0 }, { view: "close", start: .51 }];
  const before = positions([scene("a", 0, 2), scene("b", 2, 2, { hit: .51, end: 1.2 }, { views })], 30);
  assert.deepEqual(before.at(10), { scene: "a", offset: 10 });
  assert.deepEqual(before.at(75), { scene: "b", offset: 15 });
  // 合図は切り上げたコマから始まる。画面名も、そのコマに映っているものを返す。
  assert.deepEqual(before.at(76), { scene: "b", cue: "hit", offset: 0 });
  assert.equal(before.find(before.at(75)).view, "wide");
  assert.equal(before.find(before.at(76)).view, "close");
  assert.equal(before.at(100).cue, "end");
  for (let i = 0; i < 120; i++) assert.equal(before.find(before.at(i)).frame, i);
  const after = positions([scene("a", 0, 3), scene("b", 3, 2, { hit: 1 })], 30);
  assert.equal(after.find({ scene: "b", cue: "hit", offset: 5 }).frame, 125);
  assert.equal(after.find({ scene: "b", cue: "hit", offset: 500 }).frame, 149);
  assert.equal(after.find({ scene: "b", cue: "end", offset: 5 }).lost, true);
  assert.equal(after.find({ scene: "b", cue: "end", offset: 5 }).frame, 90);
  assert.equal(after.find({ scene: "c", offset: 0 }), undefined);
  assert.equal(after.clock(125), "00:04.1");
  assert.equal(after.clock(30 * 3600), "01:00:00.0");
});

test("コピーする内容に、直す場所、台詞、画面上の位置、前回の判定を含める", () => {
  const place = positions([{ id: "a", start: 0, duration: 3, marks: { hit: 1 }, views: [{ view: "wide", start: 0 }],
    lines: [{ text: "止めました。", start: 0, end: 1.5 }] }], 30);
  const items = [{ id: 3, scene: "a", cue: "hit", offset: 6, pos: [620, 180], text: " 早い\n一拍置く " },
    { id: 4, scene: "a", cue: "hit", offset: 30, text: "間が長い" }, { id: 5, scene: "gone", offset: 2, text: "残す" }];
  assert.equal(feedbackText("題名", items, [{ id: 1, ok: true }, { id: 2, ok: false, text: "もう少し" }, { id: 6, ok: false }], place),
    ["試写コメント「題名」", "", "#3 a.hit から 6 コマ（00:01.2） 画面 wide 位置 620,180", "台詞「止めました。」", "→ 早い", "一拍置く", "",
      "#4 a.hit から 30 コマ（00:02.0） 画面 wide", "台詞「止めました。」の後", "→ 間が長い", "",
      "#5 gone から 2 コマ（この動画にない場面）", "→ 残す", "", "前回の対応", "#1 OK", "#2 まだ → もう少し", "#6 まだ", ""].join("\n"));
});

test("対応の記録は任意で、番号の重複、秒での指定、空の返答を拒否する", t => {
  const file = path.join(temp(t), "feedback.json");
  assert.deepEqual(readFeedback(file), []);
  const item = { id: 1, scene: "a", cue: "hit", offset: 6, pos: [620, 180], text: "早い", reply: "直しました。", done: true };
  const read = value => {
    writeFileSync(file, JSON.stringify(value));
    return readFeedback(file);
  };
  assert.deepEqual(read([item]), [item]);
  assert.throws(() => read({}), /配列/);
  assert.throws(() => read([item, item]), /#1 .*重複/);
  assert.throws(() => read([{ ...item, offset: .4 }]), /コマ数/);
  assert.throws(() => read([{ ...item, pos: [1] }]), /pos/);
  assert.throws(() => read([{ ...item, reply: "" }]), /reply/);
  assert.throws(() => read([{ ...item, done: "yes" }]), /done/);
});
