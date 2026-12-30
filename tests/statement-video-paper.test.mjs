import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { captionLeads } from "../skills/statement-video/assets/template/scripts/timeline.mjs";

const skill = fileURLToPath(new URL("../skills/statement-video/", import.meta.url));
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
  const result = run(cwd, path.join(skill, "scripts/new-video.mjs"), cwd, "--example=paper");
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
  return { cwd, read, prepare, sample, script, fps };
}

test("切り絵の作成先には使う依存と共通の制作手順だけを入れる", async t => {
  const { cwd, read, script } = await project(t);
  assert.deepEqual(Object.keys(read("package.json").dependencies), ["@napi-rs/canvas"]);
  assert.equal(script.voicevox.name, "青山龍星");
  for (const f of [".gitignore", "media", "src/scenes.mjs", "scripts/inspect.mjs", "scripts/voicevox.mjs"])
    assert.ok(existsSync(path.join(cwd, f)), f);
  for (const f of ["sets", "scripts/scene.py", "src/index.jsx"])
    assert.equal(existsSync(path.join(cwd, f)), false, f);
  const check = run(cwd, "scripts/build.mjs", "check");
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, new RegExp(script.scenes.length + " 場面"));
  const cli = path.join(skill, "scripts/new-video.mjs");
  assert.match(run(cwd, cli, ".", "--example=paper").stderr, /空のフォルダ/);
  assert.match(run(cwd, cli, "unused", "--example=typo").stderr, /使い方/);
  assert.equal(existsSync(path.join(cwd, "unused")), false);
});

test("切り絵の全コマで、章扉、画面、動作、字幕が場面内の同じ時刻を参照する", async t => {
  const { script, prepare, sample, fps } = await project(t);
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
  assert.deepEqual(captionLeads([{ ...timing, start:30 }]).map(x => x.target), ["shop.cut"]);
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

test("逆順、未知の絵、合図の漏れ、途中で切れる動作や不正な字幕の改行を見逃さない", async t => {
  const { script, prepare, sample } = await project(t);
  const [scene] = script.scenes;
  const line = { text:"順番を確認する。", read:"じゅん[one]ばんを[two]かくにん[three]する。" };
  scene.lines = [line];
  const a = { view:"store" }, b = { view:"two", at:"one", cue:"two" };
  const check = (cuts, pattern) => {
    scene.cuts = cuts;
    assert.throws(() => prepare(script), pattern);
  };
  check([{ view:"paper" }], /view/);
  check([{ view:"door" }], /view/);
  check([b], /先頭/);
  check([a, { ...b, cue:"missing" }], /合図がありません/);
  check([a, { ...b, at:"two", cue:"one" }], /絵の前/);
  check([a, b, { ...a, at:"two" }], /発話順/);
  check([a, { ...b, cue:undefined }], /cue/);
  check([{ ...a, cue:"one" }], /cue/);
  scene.cuts = [a, { ...b, view:"platform", cue:"three" }];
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
