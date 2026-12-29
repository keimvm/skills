import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chapterWarnings, prepare, synchronize, estimate, fps } from "../skills/statement-video/assets/template/scripts/timeline.mjs";
import { narrate, voiceRequest } from "../skills/statement-video/assets/template/scripts/media.mjs";
import { changes, stateAt } from "../skills/statement-video/assets/template/src/motion.mjs";

const skill = fileURLToPath(new URL("../skills/statement-video/", import.meta.url));
const example = () => JSON.parse(readFileSync(path.join(skill, "assets/template/script.json")));

test("空の作成先で見本を検証でき、上書きと無音の本番出力を拒否する", t => {
  const cwd = mkdtempSync(path.join(tmpdir(), "statement-video-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  function run(...args) {
    return spawnSync(process.execPath, args, { cwd, encoding: "utf8", env: { PATH: process.env.PATH } });
  }
  const create = () => run(path.join(skill, "scripts/new-video.mjs"), cwd);
  const first = create();
  assert.equal(first.status, 0, first.stderr);
  assert.match(readFileSync(path.join(cwd, ".gitignore"), "utf8"), /\.cache/);
  assert.match(create().stderr, /空のフォルダ/);
  const check = run("scripts/build.mjs", "check");
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /6 場面/);
  assert.match(run("scripts/build.mjs", "render", "--silent").stderr, /npm run check/);
  assert.match(run("scripts/build.mjs", "render").stderr, /ELEVENLABS_VOICE_ID/);
});

test("場面ごとに発話の文字位置を時刻へ変換し、字幕と読みを分ける", () => {
  const script = example();
  script.scenes[0].lines = ["あ🌟。", { text: "六人全員。", read: "[all]ろくにん[down]ぜんいん。" }];
  const shot = prepare(script)[0];
  const alignment = estimate(shot.text);
  assert.equal(shot.text, "あ🌟。ろくにんぜんいん。");
  alignment.character_start_times_seconds[7] = 1.25;
  const timing = synchronize(shot, alignment, alignment.seconds);
  assert.deepEqual(timing.marks, { all: 0.5, down: 1.25 });
  assert.equal(timing.lines[1].text, "六人全員。");
  assert.equal(timing.lines[0].end, timing.lines[1].start);
  assert.equal(timing.frames, Math.ceil((alignment.seconds + 0.7) * fps));
});

test("不正な台本は課金前の検証で止める", () => {
  for (const edit of [
    s => s.scenes[1].id = "silence",
    s => s.scenes[0].move.at = "missing",
    s => s.scenes[1].lines.push("[type]重複"),
    s => s.scenes[1].lines.push("末尾[cue]"),
    s => s.scenes[0].set = "../escape",
    s => s.bgm = { file: "../other.mp3", volume: 0.1 },
    s => s.scenes[0].view = "unknown",
    s => s.scenes[4].focus.x = 2,
    s => s.thumbnail.scene = "unknown",
  ]) {
    const script = example();
    edit(script);
    assert.throws(() => prepare(script));
  }
});

test("時刻の欠落、発話の不一致、動きの見切れを検出する", () => {
  const shot = prepare(example())[0];
  const a = estimate(shot.text);
  assert.throws(() => synchronize(shot, null, a.seconds), /一致/);
  assert.throws(() => synchronize(shot, estimate("別の声"), a.seconds), /一致/);
  assert.throws(() => synchronize(shot, a, 0.5), /不正/);
  shot.scene.move.seconds = 15;
  assert.throws(() => synchronize(shot, a, a.seconds), /収まりません/);
});

test("字幕の表記と合図だけの修正なら音声は再利用し、声か読みが変われば作り直す", () => {
  const script = example();
  const request = (voice = "voice1") => voiceRequest(prepare(script)[0].text, voice);
  const original = request();
  assert.doesNotMatch(original.body.text, /down/);
  script.scenes[0].lines[1] = { text: "6人が目を伏せた。", read: "[down]会議室の六人が、手元に目を落とす。" };
  assert.deepEqual(request(), original);
  assert.notEqual(request("voice2").path, original.path);
  const withContext = voiceRequest(original.body.text, "voice1", "その前。", "次の言葉。");
  assert.equal(withContext.path, original.path);
  assert.equal(withContext.body.previous_text, "その前。");
  assert.equal(withContext.body.next_text, "次の言葉。");
  script.scenes[0].lines[0] = "異論は？";
  assert.notEqual(request().path, original.path);
});

test("合図の前後は同じ絵を保持し、人物の動き、図の展開、字幕の切替は描画する", () => {
  const props = {
    lines: [{ text: "一", start: 0, end: 1 }, { text: "二", start: 1, end: 2.5 }],
    plate: { at: 0.2, count: 3 }, marks: { me: 1.2 }, focus: { at: "me" },
  };
  assert.equal(stateAt(props, 5, fps).index, 1);
  assert.equal(stateAt(props, 7, fps).index, 2);
  assert.equal(stateAt(props, 29, fps).index, 3);
  assert.equal(stateAt(props, 30, fps).caption, "二");
  assert.equal(stateAt(props, 35, fps).progress, 0);
  assert.equal(stateAt(props, 49, fps).progress, 1);
  const frames = changes(props, 90, fps);
  assert.deepEqual(frames.slice(0, 4), [0, 7, 8, 30]);
  assert.equal(frames.at(-1), 75);
  assert.ok(frames.length < 30);
  const chart = { lines: props.lines, marks: props.marks, graphic: { at: "me" } };
  assert.ok(stateAt(chart, 40, fps).progress > 0 && stateAt(chart, 40, fps).progress < 1);
});

test("無音下書きは認証情報があっても送信せず、音声と映像の尺が一致する", async t => {
  const dir = mkdtempSync(path.join(tmpdir(), "statement-silent-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const track = path.join(dir, "voice.pcm");
  t.mock.method(globalThis, "fetch", () => assert.fail("無音での通信"));
  const times = await narrate(prepare(example()), { silent: true, key: "dummy", voice: "test", track });
  let total = 0;
  for (const shot of times) {
    assert.equal(shot.start, total / fps);
    total += shot.frames;
  }
  assert.equal(statSync(track).size, total * 1600 * 2);
});

test("時刻付き音声を一度だけ取得し、再生成ではキーなしでキャッシュを読む", async t => {
  if (spawnSync("ffmpeg", ["-version"]).status !== 0) return t.skip("FFmpeg が必要です");
  const cwd = process.cwd();
  const dir = mkdtempSync(path.join(tmpdir(), "statement-voice-"));
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  process.chdir(dir);
  mkdirSync(".cache/voice", { recursive: true });
  const script = example();
  script.scenes = [script.scenes[0]];
  const shots = prepare(script);
  const alignment = estimate(shots[0].text);
  const tone = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "sine=duration=" + alignment.seconds,
    "-f", "mp3", "pipe:1"]);
  assert.equal(tone.status, 0, String(tone.stderr));
  const mock = t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.match(url, /\/voice-test\/with-timestamps\?/);
    assert.equal(init.headers["xi-api-key"], "dummy-secret");
    assert.deepEqual(JSON.parse(init.body), { text: shots[0].text, model_id: "eleven_v4", language_code: "ja", voice_settings: { stability: 0.5 } });
    return Response.json({ alignment, audio_base64: tone.stdout.toString("base64") });
  });
  const opts = { voice: "voice-test", track: "test.pcm" };
  const first = await narrate(shots, { ...opts, key: "dummy-secret" });
  assert.deepEqual(await narrate(shots, opts), first);
  assert.equal(mock.mock.callCount(), 1);
  assert.doesNotMatch(readFileSync(voiceRequest(shots[0].text, opts.voice).path, "utf8"), /dummy-secret/);
});

test("概要欄に章がある場合だけ冒頭、数、各章の秒数を検査する", () => {
  const chapters = [0, 10.1, 20.5].map(start => ({ start, title: String(start) }));
  assert.deepEqual(chapterWarnings([], 8), []);
  assert.deepEqual(chapterWarnings(chapters, 30), []);
  assert.equal(chapterWarnings(chapters.slice(1), 29.9).length, 3);
});

test("一時エラーだけ再試行し、認証エラーの詳細にキーを残さない", async t => {
  const dir = mkdtempSync(path.join(tmpdir(), "statement-retry-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  let calls = 0;
  t.mock.method(globalThis, "fetch", async () => {
    calls++;
    if (calls === 1) return Response.json({}, { status: 429, headers: { "retry-after": "0.001" } });
    return Response.json({ detail: { message: "invalid dummy-key" } }, { status: 401 });
  });
  await assert.rejects(narrate(prepare(example()), {
    voice: "error-test", key: "dummy-key", track: path.join(dir, "voice.pcm"),
  }), error => {
    assert.match(error.message, /silence .*HTTP 401 .*invalid/);
    assert.doesNotMatch(error.message, /dummy-key/);
    return true;
  });
  assert.equal(calls, 2);
});
