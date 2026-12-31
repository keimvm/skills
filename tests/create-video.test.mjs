import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chapterWarnings, prepare, synchronize, estimate, fps, selectShots } from "../skills/create-video/assets/template/scripts/timeline.mjs";
import { finish, inspect, inspectTail, narrate, preflight, selectFrames, voiceRequest } from "../skills/create-video/assets/template/scripts/media.mjs";
import { listenFiles, subtitleComments } from "../skills/create-video/assets/template/scripts/listen.mjs";
import { storyboard } from "../skills/create-video/assets/template/scripts/storyboard.mjs";
import { changes, graphicPhases, stateAt } from "../skills/create-video/assets/template/src/motion.mjs";

const skill = fileURLToPath(new URL("../skills/create-video/", import.meta.url));
const example = () => JSON.parse(readFileSync(new URL("fixtures/create-video/meeting.json", import.meta.url)));

test("空の作成先で見本を検証でき、上書きと無音の本番出力を拒否する", t => {
  const cwd = mkdtempSync(path.join(tmpdir(), "create-video-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  function run(...args) {
    return spawnSync(process.execPath, args, { cwd, encoding: "utf8", env: { PATH: process.env.PATH } });
  }
  const create = () => run(path.join(skill, "scripts/new-video.mjs"), cwd, "--3d");
  const first = create();
  assert.equal(first.status, 0, first.stderr);
  assert.match(readFileSync(path.join(cwd, ".gitignore"), "utf8"), /\.cache/);
  assert.match(create().stderr, /空のフォルダ/);
  assert.equal(run("scripts/build.mjs", "check").status, 0);
  writeFileSync(path.join(cwd, "script.json"), JSON.stringify(example()));
  const check = run("scripts/build.mjs", "check");
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /6 場面/);
  assert.match(run("scripts/build.mjs", "render", "--silent").stderr, /npm run check/);
  for (const mode of ["render", "voice", "check"]) {
    assert.match(run("scripts/build.mjs", mode, "--compact").stderr, /npm run check/);
  }
  assert.match(run("scripts/build.mjs", "render", "--scenes=record").stderr, /npm run check/);
  assert.match(run("scripts/build.mjs", "render", "--around=record").stderr, /npm run check/);
  assert.match(run("scripts/build.mjs", "draft", "--around=record", "--scenes=record").stderr, /npm run check/);
  assert.match(run("scripts/build.mjs", "voice", "--around=").stderr, /存在しない場面/);
  assert.match(run("scripts/build.mjs", "voice", "--around=record").stdout, /3 場面/);
  assert.match(run("scripts/build.mjs", "draft", "--silent", "--cached-only").stderr, /npm run check/);
  assert.match(run("scripts/build.mjs", "voice", "--scenes=").stderr, /存在しない場面/);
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
    s => s.scenes[0].view = "../unknown",
    s => s.scenes[4].focus.x = 2,
    s => s.scenes[0].trimEnd = -1,
    s => s.scenes[0].leadIn = -0.1,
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
  const withContext = voiceRequest(original.body.text, "voice1", "その前。");
  assert.equal(withContext.path, original.path);
  assert.equal(withContext.body.previous_text, "その前。");
  assert.ok(!("next_text" in withContext.body));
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

test("図の切り替え途中でも移動中の文字に区切り線や次の語が重ならない", () => {
  assert.deepEqual(graphicPhases(0), { move: 0, line: 0, reveal: 0 });
  assert.deepEqual(graphicPhases(1), { move: 1, line: 1, reveal: 1 });
  for (let i = 0; i <= 100; i++) {
    const { move, line, reveal } = graphicPhases(i / 100);
    // 比較の最大幅は 696。中央線の両側に余白を残す。
    if (line > 0) assert.ok(move * 403 >= 696 / 2 + 24);
    if (reveal > 0) assert.ok(move * 403 + 403 >= 696 + 24);
  }
});

test("無音下書きは認証情報があっても送信せず、音声と映像の尺が一致する", async t => {
  const dir = mkdtempSync(path.join(tmpdir(), "create-video-silent-"));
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
  const dir = mkdtempSync(path.join(tmpdir(), "create-video-voice-"));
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
  const opts = { voice: "voice-test", track: "test.pcm", tails: "tails.pcm" };
  const first = await narrate(shots, { ...opts, key: "dummy-secret" });
  const original = readFileSync(opts.track);
  const [pcm] = readdirSync(".cache/pcm").map(name => ".cache/pcm/" + name);
  const encoded = readFileSync(pcm);
  // 壊れた復号結果は元の応答から再構成できる。再送や古いタイミングの流用はしない。
  const corrupt = Buffer.from(encoded);
  corrupt[100] ^= 1;
  writeFileSync(pcm, corrupt);
  assert.deepEqual(await narrate(shots, { ...opts, cachedOnly: true }), first);
  assert.deepEqual(readFileSync(opts.track), original);
  assert.deepEqual(readFileSync(pcm), encoded);
  assert.deepEqual(await narrate(shots, opts), first);
  assert.equal(statSync(opts.tails).size, 2.5 * 48000 * 2);
  assert.ok(readFileSync(opts.tails).subarray(-48000).every(b => b === 0));
  shots[0].scene.trimEnd = 0.2;
  const [cut] = await narrate(shots, opts);
  assert.equal(cut.frames, first[0].frames - 6);
  assert.equal(statSync(opts.track).size, cut.frames * 1600 * 2);
  const samples = readFileSync(opts.track);
  script.scenes[0].leadIn = 1.5;
  const [delayed] = await narrate(prepare(script), { ...opts, cachedOnly: true });
  const track = readFileSync(opts.track);
  const offset = 48000 * 2 * 1.5;
  assert.ok(track.subarray(0, offset).every(byte => byte === 0));
  assert.deepEqual(track.subarray(offset), samples);
  assert.equal(delayed.frames, cut.frames + fps * 1.5);
  assert.equal(delayed.marks.down, cut.marks.down + 1.5);
  assert.deepEqual(delayed.lines, cut.lines.map(l => ({ text: l.text, start: l.start + 1.5, end: l.end + 1.5 })));
  assert.equal(mock.mock.callCount(), 1);
  assert.doesNotMatch(readFileSync(voiceRequest(shots[0].text, opts.voice).path, "utf8"), /dummy-secret/);
  const source = voiceRequest(shots[0].text, opts.voice).path;
  const replacement = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i",
    "sine=frequency=860:duration=" + alignment.seconds, "-f", "mp3", "pipe:1"]);
  assert.equal(replacement.status, 0, String(replacement.stderr));
  writeFileSync(source, JSON.stringify({ alignment, audio_base64: replacement.stdout.toString("base64") }));
  await narrate(prepare(script), { ...opts, cachedOnly: true });
  assert.notDeepEqual(readFileSync(opts.track), track);
  assert.equal(readdirSync(".cache/pcm").length, 2);
  rmSync(source);
  await assert.rejects(narrate(shots, { ...opts, cachedOnly: true }), /音声キャッシュ/);
  assert.equal(mock.mock.callCount(), 1);
});

test("概要欄に章がある場合だけ冒頭、数、各章の秒数を検査する", () => {
  const chapters = [0, 10.1, 20.5].map(start => ({ start, title: String(start) }));
  assert.deepEqual(chapterWarnings([], 8), []);
  assert.deepEqual(chapterWarnings(chapters, 30), []);
  assert.equal(chapterWarnings(chapters.slice(1), 29.9).length, 3);
});

test("一時エラーだけ再試行し、認証エラーの詳細にキーを残さない", async t => {
  const dir = mkdtempSync(path.join(tmpdir(), "create-video-retry-"));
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

test("抜粋は台本順に元の場面を使い、音の位置と長さを検証する", () => {
  const script = example();
  const sound = { file: "test.flac", volume: 0.1, at: "down", offset: -0.35, from: 1, seconds: 2, fadeIn: 0.1, fadeOut: 1 };
  script.scenes[0].sounds = [sound];
  const shots = prepare(script);
  const subset = selectShots(shots, ["revision", "record"]);
  assert.deepEqual(subset.map(s => s.scene.id), ["record", "revision"]);
  assert.equal(subset[0], shots[1]);
  for (const ids of [[], ["missing"], ["record", "record"], ["record", "absent"]]) {
    assert.throws(() => selectShots(shots, ids), /存在しない場面/);
  }
  for (const edit of [{ seconds: 0 }, { from: -1 }, { offset: "0" }, { fadeIn: -1 }, { seconds: undefined }, { fadeOut: 2 }]) {
    script.scenes[0].sounds = [{ ...sound, ...edit }];
    assert.throws(() => prepare(script));
  }
});

test("転換点の試写は前後一場面を含み、重複を除いて台本順に並べる", () => {
  const shots = prepare(example());
  const around = (...indices) => selectShots(shots, indices.map(i => shots[i].scene.id), true);
  assert.deepEqual(around(0), shots.slice(0, 2));
  assert.deepEqual(around(shots.length - 1), shots.slice(-2));
  assert.deepEqual(around(3, 1), shots.slice(0, 5));
  assert.deepEqual(around(5, 0), [shots[0], shots[1], shots[4], shots[5]]);
  assert.throws(() => around(1, 1), /重複/);
  assert.throws(() => selectShots(shots, ["missing"], true), /存在しない場面/);
});

test("切り詰めで字幕や合図が消える場合は止め、語尾が欠ける可能性は試聴に回す", () => {
  const [shot] = prepare(example());
  const a = estimate(shot.text);
  assert.throws(() => synchronize(shot, a, a.seconds, a.seconds - 0.5), /trimEnd/);
  assert.equal(synchronize(shot, a, a.seconds, 0.1).checkTrim, undefined);
  const cut = synchronize(shot, a, a.seconds, 0.4);
  assert.equal(cut.checkTrim, true);
  assert.equal(cut.lines.at(-1).end, a.seconds - 0.4);
  shot.cues.set("last", a.characters.length - 1);
  assert.throws(() => synchronize(shot, a, a.seconds, 0.4), /trimEnd/);
});

test("語尾の検出は2秒間の音と間で判断し、短い断片も自動で消さない", () => {
  const pcm = Buffer.alloc(2 * 48000 * 2);
  const pulse = (a, b) => pcm.fill(5, a * 960, b * 960);
  assert.match(inspectTail(pcm).tailWarning, /無音/);
  pulse(20, 100);
  assert.equal(inspectTail(pcm).suggestedTrimEnd, 0.84);
  pulse(178, 185);
  assert.deepEqual(inspectTail(pcm), { tailWarning: "間の後に短い音", suggestedTrimEnd: 0.84 });
  assert.equal(pcm[180 * 960], 5);
  pulse(145, 188);
  assert.deepEqual(inspectTail(pcm), {});
  pulse(188, 200);
  assert.match(inspectTail(pcm).tailWarning, /末尾に音/);
});

function mediaFixture(t) {
  if (["ffmpeg", "ffprobe"].some(cmd => spawnSync(cmd, ["-version"]).status !== 0)) {
    t.skip("FFmpeg と ffprobe が必要です");
    return;
  }
  const old = process.cwd();
  const dir = mkdtempSync(path.join(tmpdir(), "create-video-mix-"));
  t.after(() => {
    process.chdir(old);
    rmSync(dir, { recursive: true, force: true });
  });
  process.chdir(dir);
  return (...args) => {
    const result = spawnSync("ffmpeg", ["-v", "error", "-y", ...args]);
    assert.equal(result.status, 0, String(result.stderr));
    return result.stdout;
  };
}

const listenData = html => JSON.parse(html.split('id="data">')[1].split("</script>")[0]);

test("字幕コメントは空欄を除き、同じ台詞でも番号、場面、時刻と読みを保って字幕順にまとめる", () => {
  const data = { title: "朝", captions: [
    { number: 1, scene: "first", start: 0.25, end: 2.3456, text: "十分です。", read: "じゅっぷんです。" },
    { number: 2, scene: "first", start: 2.3456, end: 4, text: "続き。" },
    { number: 3, scene: "last", start: 3601.1, end: 3603, text: "十分です。" },
  ] };
  const notes = { 3: "  一拍置く。\n声も小さく。 ", 2: "　\n", 1: "「じっぷん」に変更" };
  assert.equal(subtitleComments(data, notes), [
    "字幕コメント「朝」", "", "字幕 #1（00:00:00.250 〜 00:00:02.346） 場面 first",
    "字幕「十分です。」", "読み上げ文「じゅっぷんです。」", "→ 「じっぷん」に変更",
    "", "字幕 #3（01:00:01.100 〜 01:00:03.000） 場面 last", "字幕「十分です。」", "→ 一拍置く。", "声も小さく。", "",
  ].join("\n"));
  assert.equal(subtitleComments(data, { 1: " ", 4: "別ページ" }), "");
  assert.match(subtitleComments({ ...data, excerpt: true }, { 3: "ここ" }), /抜粋内の字幕番号・時刻/);
});

test("映像を指定する前に、同じ全編の台本から読み上げ文、字幕、音声、試聴ページを作る", async t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  const script = { title: "通しの試聴", readings: { 十分: "じゅっぷん" }, scenes: [
    { id: "intro", chapter: "朝", narration: "あと、\n[wait]十分です。", leadIn: .5, pause: .7 },
    { id: "end", lines: [{ text: "6時です。", read: "ろくじです。" }] },
  ] };
  const shots = prepare(script, { voiceOnly: true });
  assert.throws(() => prepare(script), /graphic/);
  assert.throws(() => prepare({ ...script, scenes: [{ id: "a", narration: "末尾[wait]" }] }, { voiceOnly: true }), /合図/);
  const voice = "fixture";
  const mock = t.mock.method(globalThis, "fetch", async (_, { body }) => {
    const alignment = estimate(JSON.parse(body).text);
    const tone = convert("-f", "lavfi", "-i", "sine=duration=" + alignment.seconds, "-f", "mp3", "-");
    return Response.json({ alignment, audio_base64: tone.toString("base64") });
  });
  const run = (...args) => spawnSync(process.execPath, args, {
    env: { PATH: process.env.PATH, ELEVENLABS_VOICE_ID: voice }, encoding: "utf8",
  });
  for (const flags of [[], ["--3d"]]) {
    const folder = flags.length ? "stage" : "canvas";
    const created = run(path.join(skill, "scripts/new-video.mjs"), folder, ...flags);
    assert.equal(created.status, 0, created.stderr);
    process.chdir(folder);
    mkdirSync(".cache/voice", { recursive: true });
    await narrate(shots, { voice, key: "dummy" });
    const save = () => writeFileSync("script.json", JSON.stringify(script));
    save();
    const build = (...args) => run("scripts/build.mjs", ...args);
    for (const mode of ["check", "draft", "render"]) assert.match(build(mode).stderr, /cuts|graphic/);
    const voiceOnly = () => build("voice", "--cached-only");
    const result = voiceOnly();
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync("out/preview"), false);
    const read = name => readFileSync("out/voice/" + name, "utf8");
    const audio = () => readFileSync("out/voice/narration.wav");
    const original = audio(), { scenes, duration } = JSON.parse(read("timeline.json"));
    assert.equal(convert("-i", "out/voice/narration.wav", "-f", "s16le", "-").length, Math.round(duration * 48000) * 2);
    assert.equal(scenes[0].marks.wait, scenes[0].lines[1].start);
    assert.ok(scenes[1].start > scenes[0].lines[1].end);
    assert.match(read("script.md"), /あと、じゅっぷんです。/);
    assert.match(read("script.md"), /ろくじです。/);
    assert.doesNotMatch(read("script.md"), /\[wait\]/);
    const srt = read("captions.srt").trim().split("\n\n");
    assert.deepEqual(srt.map(c => c.split("\n")[2]), ["あと、", "十分です。", "6時です。"]);
    const local = read("review.html"), chat = read("review-chat.html");
    const { key, ...data } = listenData(local);
    assert.ok(key);
    assert.deepEqual(listenData(chat), data);
    assert.deepEqual(data.captions.map(c => [c.number, c.scene, c.text, c.read]), [
      [1, "intro", "あと、", undefined], [2, "intro", "十分です。", "じゅっぷんです。"], [3, "end", "6時です。", "ろくじです。"],
    ]);
    assert.match(local, /src="narration.wav"/);
    assert.doesNotMatch(chat, /<video|feedback\.js|\[wait\]/);
    assert.deepEqual(Buffer.from(chat.split("data:audio/wav;base64,")[1].split('"')[0], "base64"), original);
    for (const page of [local, chat]) {
      assert.match(page, /じゅっぷんです。/);
      assert.deepEqual([...page.matchAll(/data-start="([^"]+)" data-end="([^"]+)"/g)].map(([, a, b]) => [+a, +b]),
        scenes.flatMap(s => s.lines.map(l => [s.start + l.start, s.start + l.end])));
    }
    // 読みを変えずに表記を直し、古い分割ページと混ざらないことを確認する。
    writeFileSync("out/voice/review-chat-001.html", "前の版");
    script.scenes[1].lines[0].text = "六時です。";
    save();
    assert.equal(voiceOnly().status, 0);
    assert.deepEqual(audio(), original);
    assert.notEqual(listenData(read("review.html")).key, key);
    for (const name of ["script.md", "captions.srt", "review.html", "review-chat.html"]) assert.match(read(name), /六時です。/);
    assert.equal(existsSync("out/voice/review-chat-001.html"), false);
    script.scenes[1].lines[0].text = "6時です。";
    process.chdir("..");
  }
  assert.equal(mock.mock.callCount(), 4);
});

test("長い試聴は音声だけを分割し、字幕番号と表示時刻を全編に、頭出しをページ内に合わせる", t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  convert("-f", "lavfi", "-i", "sine=duration=6:sample_rate=48000", "narration.wav");
  const unsafe = "</script><script>alert(1)</script>";
  const scenes = [0, 3].map((start, i) => ({ id: "part-" + i, start, duration: 3, lines: [{ start: .25, end: 2, text: unsafe, read: unsafe }] }));
  const snapshot = { title: unsafe, scenes, duration: 6, chapters: [{ start: 3, title: unsafe }] };
  const pages = Object.fromEntries(listenFiles(".", snapshot, 70000));
  assert.deepEqual(Object.keys(pages), ["review.html", "review-chat-001.html", "review-chat-002.html"]);
  for (const i of [1, 2]) {
    const page = pages["review-chat-00" + i + ".html"];
    assert.ok(Buffer.byteLength(page) + 1 <= 70000);
    assert.doesNotMatch(page, /<script>alert/);
    assert.doesNotThrow(() => new Function(page.split("<script>")[1].split("</script>")[0]));
    assert.deepEqual([...page.matchAll(/<time>(.*?)<\/time>/g)].map(m => m[1]), [i === 1 ? "#1　00:00" : "#2　00:03"]);
    assert.match(page, /data-start="0.25" data-end="2"/);
    const comments = subtitleComments(listenData(page), { 1: "前半", 2: "後半" });
    assert.ok(comments.includes(unsafe));
    assert.ok(comments.includes(i === 1 ? "字幕 #1（00:00:00.250 〜 00:00:02.000） 場面 part-0" :
      "字幕 #2（00:00:03.250 〜 00:00:05.000） 場面 part-1"));
    assert.ok(comments.endsWith(i === 1 ? "→ 前半\n" : "→ 後半\n"));
    const file = "part-" + i + ".m4a";
    writeFileSync(file, Buffer.from(page.split("data:audio/mp4;base64,")[1].split('"')[0], "base64"));
    const samples = convert("-i", file, "-f", "s16le", "-").length / 2;
    assert.ok(Math.abs(3 - samples / 48000) < .03);
  }
});

test("抜粋の音声合成に直前の文だけを渡し、キャッシュ限定で通信せず再構成できる", async t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  const run = (...args) => spawnSync(process.execPath, args, {
    encoding: "utf8", env: { PATH: process.env.PATH, ELEVENLABS_VOICE_ID: "fixture" },
  });
  assert.equal(run(path.join(skill, "scripts/new-video.mjs"), ".", "--3d").status, 0);
  writeFileSync("script.json", JSON.stringify(example()));
  mkdirSync(".cache/voice", { recursive: true });
  const shots = prepare(example());
  const selection = selectShots(shots, ["record"]);
  const alignment = estimate(selection[0].text);
  const tone = convert("-f", "lavfi", "-i", "sine=duration=" + alignment.seconds, "-f", "mp3", "-");
  const mock = t.mock.method(globalThis, "fetch", async (url, { body }) => {
    const request = JSON.parse(body);
    assert.equal(request.previous_text, shots[0].text);
    assert.ok(!("next_text" in request));
    return Response.json({ alignment, audio_base64: tone.toString("base64") });
  });
  await narrate(selection, { voice: "fixture", key: "test", context: shots, track: "test.pcm" });
  assert.equal(mock.mock.callCount(), 1);
  const render = id => run("scripts/build.mjs", "voice", "--cached-only", "--scenes=" + id);
  const cached = render("record");
  assert.equal(cached.status, 0, cached.stderr);
  assert.match(cached.stdout, /音声を再利用/);
  assert.equal(existsSync("out/voice"), false);
  assert.equal(existsSync("out/voice-excerpt/title.txt"), false);
  const script = readFileSync("out/voice-excerpt/script.md", "utf8");
  assert.match(script, /\*\*00:00\*\*\n\n誰も反対しなかった。/);
  assert.doesNotMatch(script, /record|\[type\]/);
  const output = "out/voice-excerpt/timeline.json";
  const timing = JSON.parse(readFileSync(output));
  assert.equal(timing.excerpt, true);
  assert.equal(timing.scenes[0].start, 0);
  assert.match(render("silence").stderr, /silence .*キャッシュ/);
  assert.deepEqual(JSON.parse(readFileSync(output)), timing);
});

test("VOICEVOX では話者を作品に固定し、声の速さや抑揚、休止を場面ごとに調整できる", () => {
  const voicevox = { speaker: 13, name: "青山龍星", speedScale: 1.1 };
  const script = { ...example(), voicevox };
  script.scenes[0].voicevox = { speedScale: 1.05, intonationScale: 1.2, pauseLengthScale: 0.85 };
  const [first, second] = prepare(script);
  assert.deepEqual(first.voicevox, { ...voicevox, ...script.scenes[0].voicevox });
  assert.deepEqual(second.voicevox, voicevox);
  for (const bad of [null, {}, { speaker: 13 }, { name: " " }, { ...voicevox, speaker: "13" },
    { ...voicevox, url: "https://example.org" }, { ...voicevox, speedScale: 0 }]) {
    assert.throws(() => prepare({ ...script, voicevox: bad }), /voicevox/);
  }
  for (const bad of [null, { speaker: 4 }, { name: "別の声" }, { intonationScale: 3 }, { pitchScale: NaN }]) {
    script.scenes[0].voicevox = bad;
    assert.throws(() => prepare(script), /voicevox/);
  }
  script.scenes[0].voicevox = { speedScale: 1 };
  assert.throws(() => prepare({ ...script, voicevox: undefined }), /voicevox/);
});

test("VOICEVOX は全文を一回だけ合成し、字幕の再分割では拍数だけを補い、オフラインで再利用する", async t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  mkdirSync(".cache/voice", { recursive: true });
  const oldPort = process.env.VOICEVOX_PORT;
  t.after(() => {
    if (oldPort === undefined) delete process.env.VOICEVOX_PORT;
    else process.env.VOICEVOX_PORT = oldPort;
  });
  process.env.VOICEVOX_PORT = "50123";
  const voicevox = { speaker: 13, name: "青山龍星", speedScale: 1.04, pauseLengthScale: 0.5 };
  const scene = { id: "test", lines: ["あい、", "う[step]え。"], pause: 1, leadIn: 0.4,
    graphic: { type: "compare", before: "左", after: "右", at: "step", label: "比較" } };
  const script = { ...example(), scenes: [scene], thumbnail: { scene: "test", lines: ["今日", "明日"] }, voicevox };
  const audio = convert("-f", "lavfi", "-i", "sine=duration=2", "-ar", "24000", "-f", "wav", "-");
  const trace = [];
  const request = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin, "http://127.0.0.1:50123");
    assert.equal(options.redirect, "error");
    assert.doesNotMatch(JSON.stringify({ url, options }), /dummy-secret/);
    const value = url.searchParams.get("text");
    trace.push([url.pathname, value]);
    if (url.pathname === "/speakers") {
      assert.equal(options.method, "GET");
      return Response.json([{ name: voicevox.name, styles: [{ id: 13 }] }]);
    }
    assert.equal(url.searchParams.get("speaker"), "13");
    if (url.pathname === "/audio_query") {
      const phrase = text => ({ moras: [...text].map(() => ({ vowel_length: 0.2, consonant_length: null })) });
      const [a, b] = value.replace("。", "").split("、");
      return Response.json({ kana: value === "あい、うえ。" ? "ア'イ、ウ'エ" : "ア", prePhonemeLength: 0.1, postPhonemeLength: 0.1, accent_phrases:
        [{ ...phrase(a), pause_mora: { vowel_length: 0.4 } }, ...(b ? [phrase(b)] : [])] });
    }
    assert.equal(url.pathname, "/synthesis");
    const q = JSON.parse(options.body);
    assert.equal(q.pauseLengthScale, 0.5);
    assert.equal(q.outputStereo, false);
    assert.equal(q.speedScale, voicevox.speedScale);
    return new Response(audio);
  });
  const run = cachedOnly => narrate(prepare(script), {
    voice: "unused", key: "dummy-secret", track: "test.pcm", cachedOnly,
  });
  await assert.rejects(run(true), /音声キャッシュ/);
  assert.equal(request.mock.callCount(), 0);
  const [first] = await run(false);
  assert.equal(first.kana, "ア'イ、ウ'エ");
  assert.deepEqual(trace, [["/speakers", null], ["/audio_query", "あい、うえ。"], ["/synthesis", null],
    ["/audio_query", "あい、"], ["/audio_query", "あい、う"]]);
  // 休止を半分にして全長1.2秒の発音情報を実音声2秒に合わせ、章扉の0.4秒を足す。
  assert.ok(Math.abs(first.lines[1].start - (0.4 + 2 * 0.7 / 1.2)) < 1e-6);
  assert.ok(Math.abs(first.marks.step - 1.9) < 1e-6);
  const samples = readFileSync("test.pcm");
  assert.ok(samples.subarray(0, 0.4 * 48000 * 2).every(n => !n));
  assert.deepEqual(await run(true), [first]);
  scene.lines = ["あ", "い、う[step]え。"];
  await assert.rejects(run(true), /新しい合図/);
  assert.equal(request.mock.callCount(), 5);
  const [changed] = await run(false);
  assert.equal(trace.length, 6);
  assert.deepEqual(trace.at(-1), ["/audio_query", "あ"]);
  assert.equal(changed.kana, first.kana);
  assert.equal(changed.marks.step, first.marks.step);
  assert.ok(changed.lines[1].start < first.lines[1].start);
  assert.deepEqual(await run(true), [changed]);
  assert.deepEqual(readFileSync("test.pcm"), samples);
  // 使わなくなった分割位置や合図が残っていても、元の字幕割りへ戻せる。
  scene.lines = ["あい、", "う[step]え。"];
  assert.deepEqual(await run(true), [first]);
  assert.equal(request.mock.callCount(), 6);
  scene.voicevox = { pitchScale: 0.01 };
  await assert.rejects(run(true), /音声キャッシュ/);
  await run(false);
  assert.equal(trace.filter(([p]) => p === "/synthesis").length, 2);
  script.voicevox = { ...voicevox, name: "存在しない声" };
  await assert.rejects(run(false), /話者名とスタイル番号/);
  assert.deepEqual(trace.at(-1), ["/speakers", null]);
  const count = trace.length;
  process.env.VOICEVOX_PORT = "50021@somewhere";
  await assert.rejects(run(false), /ポート番号/);
  await narrate(prepare(script), { silent: true, track: "silent.pcm" });
  assert.equal(trace.length, count);
  assert.ok(readFileSync("silent.pcm").every(b => !b));
});

function testMovie(convert) {
  convert("-f", "lavfi", "-i", "testsrc2=s=160x90:r=30:d=2", "-f", "lavfi", "-i", "sine=duration=2",
    "-c:v", "libx264", "-g", "15", "-colorspace", "bt709", "-c:a", "aac", "video.mp4");
}

test("MP4からの等倍検査は抜粋の合図を切り上げ、指定位置と前後の画素を正しく取り出す", t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  const cli = path.join(skill, "assets/template/scripts/inspect.mjs");
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });
  const folder = "out/excerpt";
  mkdirSync(folder, { recursive: true });
  const timing = { silent: false, duration: 2, scenes: [
    { id: "start", start: 0, marks: {} }, { id: "next", start: 0.5, marks: { cue: 0.211, last: 1.46 } },
  ] };
  testMovie(convert);
  writeFileSync(folder + "/video.mp4", readFileSync("video.mp4"));
  const save = () => writeFileSync(folder + "/timeline.json", JSON.stringify(timing));
  save();
  const result = run("--excerpt", "next.cue", "--offset=2", "--crop=21,11,67,43");
  assert.equal(result.status, 0, result.stderr);
  const prefix = folder + "/inspect/next.cue.2.21-11-67-43/";
  const pos = JSON.parse(readFileSync(prefix + "position.json"));
  assert.equal(pos.frame, 24);
  assert.deepEqual(pos.strip, [23, 24, 25]);
  assert.equal(pos.cueInAudio, 0.8);
  assert.ok(statSync(prefix + "sound.wav").size > 44);
  const pixels = (input, filter) => convert("-i", input, "-vf", filter, "-frames:v", "1", "-pix_fmt", "rgb24", "-f", "rawvideo", "-");
  for (const [i, frame] of pos.strip.entries()) {
    const expected = pixels("video.mp4", "select=eq(n\\," + frame + "),format=rgb24,crop=67:43:21:11");
    assert.equal(pixels(prefix + "strip.png", "crop=67:43:" + i * 69 + ":0").equals(expected), true, "frame " + frame);
    if (i === 1) assert.equal(pixels(prefix + "focus.png", "null").equals(expected), true);
  }
  assert.match(run("--excerpt", "next.none").stderr, /合図/);
  assert.match(run("--excerpt", "start", "--offset=-1").stderr, /動画の外/);
  assert.match(run("--excerpt", "start", "--crop=21,11,144,43").stderr, /画面の外/);
  assert.match(run("--excerpt", "--final", "start").stderr, /npm run inspect/);
  timing.silent = true;
  save();
  const ends = run("--excerpt", "start", "next.last");
  assert.equal(ends.status, 0, ends.stderr);
  assert.match(ends.stdout, /0, 1, 2/);
  assert.match(ends.stdout, /57, 58, 59/);
  assert.ok(!existsSync(folder + "/inspect/start/sound.wav"));
  timing.scenes = Array.from({ length: 10 }, (_, i) => ({
    id: "clip" + i, start: i / 5, duration: 0.2, lines: [{ end: 0.17 }],
  }));
  timing.scenes[0].lines[0].start = 0.1;
  save();
  const overview = run("--excerpt", "--overview");
  assert.equal(overview.status, 0, overview.stderr);
  const pages = JSON.parse(readFileSync(folder + "/inspect/overview/index.json"));
  assert.equal(pages["page-001.jpg"].length, 18);
  assert.deepEqual(pages["page-001.jpg"].slice(0, 3).map(c => c.frame), [3, 4, 5]);
  assert.deepEqual(pages["page-002.jpg"].slice(-3).map(c => c.frame), [55, 57, 59]);
  assert.match(run("--overview", "start").stderr, /npm run inspect/);
  timing.duration = 3;
  save();
  assert.match(run("--excerpt", "start").stderr, /フレーム数/);
});

test("全編の検査で尺とコマ数が同じでも途中の時刻や別版の字幕を見分ける", t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  mkdirSync("out");
  const cli = path.join(skill, "assets/template/scripts/inspect.mjs");
  const scan = () => spawnSync(process.execPath, [cli, "--final", "--overview"], { encoding: "utf8" });
  const timing = { duration: 2, silent: true, scenes: [
    { id: "talk", start: 0, duration: 2, lines: [{ text: "発言。", start: 0.0346, end: 1.5001 }] },
  ] };
  writeFileSync("out/timeline.json", JSON.stringify(timing));
  testMovie(convert);
  writeFileSync("out/video.mp4", readFileSync("video.mp4"));
  const subtitle = "\uFEFF1\r\n00:00:00,035 --> 00:00:01,500\r\n発言。\r\n";
  const read = s => {
    writeFileSync("out/captions.srt", s);
    const result = scan();
    assert.equal(result.status, 0, result.stderr);
    return readFileSync("out/inspect/overview/attention.md", "utf8");
  };
  assert.match(read(subtitle), /60 コマを照合。字幕ファイルと時刻表は一致/);
  assert.match(read(subtitle.replace("035", "036")), /1 番目.*talk/);
  assert.match(read(subtitle.replace("発言", "記録")), /1 番目.*talk/);
  assert.match(read(subtitle + "\r\n2"), /余分な字幕/);
  convert("-i", "video.mp4", "-an", "-vf", "settb=1/60,setpts=PTS+eq(N\\,20)",
    "-enc_time_base", "1/60", "-fps_mode", "passthrough", "-c:v", "libx264", "out/video.mp4");
  assert.match(scan().stderr, /表示時刻.*フレーム 20/);
});

test("全編の一覧に暗転、静止、途中と末尾の無音を記録し、無音試写では音を検査しない", t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  mkdirSync("out");
  convert("-f", "lavfi", "-i", "color=c=black:s=160x90:r=30:d=5",
    "-f", "lavfi", "-i", "sine=duration=1:sample_rate=48000", "-af", "adelay=1500:all=1,apad=whole_dur=5",
    "-c:v", "libx264", "-c:a", "aac", "out/video.mp4");
  const run = silent => {
    const scene = { id: "desk", start: 0, duration: 5, lines: [{ end: 4.75 }] };
    writeFileSync("out/timeline.json", JSON.stringify({ silent, duration: 5, scenes: [scene] }));
    const result = spawnSync(process.execPath, [path.join(skill, "assets/template/scripts/inspect.mjs"), "--overview", "--final"]);
    assert.equal(result.status, 0, result.stderr.toString());
    return readFileSync("out/inspect/overview/attention.md", "utf8");
  };
  const report = run(false);
  assert.match(report, /5\.00 秒間　暗転/);
  assert.match(report, /5\.00 秒間　ほぼ静止/);
  assert.equal(report.match(/秒間　無音/g)?.length, 2);
  assert.match(report, /無音　`desk --offset=75/);
  assert.doesNotMatch(run(true), /秒間　無音/);
});

test("確認画像を場面単位で抽出し、合図が重なるときも個別に残す", t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  const frames = Array.from({ length: 150 }, (_, i) => 2 * i);
  const gray = convert("-f", "lavfi", "-i", "testsrc2=s=16x16:r=30:d=10", "-vf", selectFrames(frames),
    "-fps_mode", "passthrough", "-pix_fmt", "gray", "-f", "rawvideo", "-");
  assert.equal(gray.length, 16 * 16 * frames.length);
  testMovie(convert);
  mkdirSync("storyboard");
  const render = (id, marks) => storyboard("video.mp4", ".", { id, marks, frames: 60 }, {});
  assert.equal(render("still", {}), 21);
  assert.equal(render("group", { a: 0.5, b: 0.5, close: 1.94 }), 59);
  const file = name => readFileSync("storyboard/" + name + ".jpg");
  assert.deepEqual(file("group.a"), file("group.b"));
  for (const id of ["still", "group", "group.a", "group.close"]) assert.ok(file(id).length > 1000);
  // 出力先を編集しても保存済みの画像は壊れず、同じ指定なら FFmpeg なしで復元する。
  const strip = () => readFileSync("storyboard/group.strip.jpeg");
  const originalStrip = strip();
  assert.ok(originalStrip.length > 100);
  writeFileSync("storyboard/group.strip.jpeg", "edited");
  const first = file("group.a"), originalPath = process.env.PATH;
  writeFileSync("storyboard/group.a.jpg", "edited");
  try {
    process.env.PATH = "";
    render("group", { a: 0.5, b: 0.5, close: 1.94 });
  } finally {
    process.env.PATH = originalPath;
  }
  assert.deepEqual(file("group.a"), first);
  assert.deepEqual(strip(), originalStrip);
  render("group", { a: 0.7, b: 0.5, close: 1.94 });
  assert.notDeepEqual(file("group.a"), first);
  assert.deepEqual(file("group.b"), first);
});

test("合図より早い音は動画の先頭で切り、フェード、尺、完成音声を検証できる", t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  mkdirSync("media");
  testMovie(convert);
  convert("-f", "lavfi", "-i", "sine=duration=3:sample_rate=48000", "media/tone.wav");
  convert("-i", "video.mp4", "-an", "-c:v", "copy", "scene.mp4");
  writeFileSync("cuts.txt", "file 'scene.mp4'\n");
  writeFileSync("voice.pcm", Buffer.alloc(48000 * 2 * 2));
  const clip = { at: "tap", file: "tone.wav", volume: 0.5, offset: -0.6, from: 0.5, seconds: 1.5, fadeIn: 0.1, fadeOut: 0.5 };
  const check = (change, ...flags) => preflight({ scenes: [{ sounds: [clip, { ...clip, ...change }] }] }, ...flags);
  check({ from: 1.5 }, false);
  assert.throws(() => check({ from: 1.7 }, false), /tone.wav.*3 秒/);
  assert.throws(() => check({ from: 3, seconds: undefined }, false), /長さ/);
  check({ file: "missing.wav" }, true);
  check({ file: "missing.wav" }, false, true);
  finish({ scenes: [{ sounds: [clip] }] }, [{ start: 0, marks: { tap: 0.1 } }], false, ".");
  assert.match(inspect("video.mp4", 160, 2, false), /LUFS .* dBTP/);
  assert.throws(() => inspect("video.mp4", 160, 2.1, false), /尺/);
  const mix = convert("-i", "mix.wav", "-ac", "1", "-f", "s16le", "-");
  const peak = tick => {
    let max = 0;
    for (let i = tick * 960; i < (tick + 1) * 960; i += 2) max = Math.max(max, Math.abs(mix.readInt16LE(i)));
    return max;
  };
  assert.ok(peak(0) > 1000 && peak(97) > 0 && peak(97) < peak(0) / 8);
  assert.equal(peak(105), 0);
});

test("画と章名だけを直したらミックスを再利用し、音源、合図、音量、破損は見分ける", t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  mkdirSync("media");
  testMovie(convert);
  convert("-i", "video.mp4", "-an", "-c:v", "copy", "scene.mp4");
  writeFileSync("cuts.txt", "file 'scene.mp4'\n");
  const tone = hz => convert("-f", "lavfi", "-i", "sine=duration=1:sample_rate=48000:frequency=" + hz, "media/tone.wav");
  tone(330);
  const voice = Buffer.alloc(48000 * 2 * 2);
  writeFileSync("voice.pcm", voice);
  const sound = { at: "tap", file: "tone.wav", volume: 0.5 };
  const scene = { sounds: [sound], chapter: "導入" };
  const timing = { start: 0, frames: 60, marks: { tap: 0.1 } };
  const mix = (changed, options = {}) => {
    rmSync("mix.wav", { force: true });
    finish({ scenes: [scene] }, [timing], false, ".", options);
    assert.equal(existsSync("mix.wav"), changed);
    return convert("-i", "video.mp4", "-map", "0:a:0", "-c:a", "copy", "-f", "adts", "-");
  };
  const original = mix(true);
  scene.chapter = "第１章";
  scene.graphic = { label: "差し替え" };
  assert.deepEqual(mix(false), original);
  const chapters = spawnSync("ffprobe", ["-v", "error", "-show_chapters", "-of", "json", "video.mp4"]);
  assert.equal(JSON.parse(chapters.stdout).chapters[0].tags.title, scene.chapter);
  mix(true, { compact: true });
  mix(true, { excerpt: true });
  assert.deepEqual(mix(false), original);
  tone(740);
  const replaced = mix(true);
  assert.notDeepEqual(replaced, original);
  timing.marks.tap += 0.2;
  assert.notDeepEqual(mix(true), replaced);
  sound.volume = 0.3;
  mix(true);
  voice.fill(12, 128, 12000);
  writeFileSync("voice.pcm", voice);
  const revised = mix(true);
  writeFileSync(".cache/audio/full-192k.m4a", "broken");
  assert.deepEqual(mix(true), revised);
  assert.deepEqual(mix(false), revised);
});

test("軽量版はMP4に章名と境界を記録し、抜粋には元の章を付けない", t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  testMovie(convert);
  convert("-i", "video.mp4", "-an", "-c:v", "copy", "scene.mp4");
  writeFileSync("cuts.txt", "file 'scene.mp4'\n");
  writeFileSync("voice.pcm", Buffer.alloc(48000 * 2 * 2));
  const names = ["序章　#1 ; = \\", "後半　たしかめる"];
  const script = { scenes: [{ chapter: names[0] }, {}, { chapter: names[1] }] };
  const timings = [{ start: 0, frames: 16 }, { start: 16 / fps, frames: 25 }, { start: 41 / fps, frames: 19 }];
  function chapters(excerpt) {
    finish(script, timings, true, ".", { compact: true, excerpt });
    assert.equal(inspect("video.mp4", 160, 2, true), "無音・推定時刻");
    const result = spawnSync("ffprobe", ["-v", "error", "-show_chapters", "-of", "json", "video.mp4"]);
    return JSON.parse(result.stdout).chapters.map(c => [c.tags.title, Number(c.start_time), Number(c.end_time)]);
  }
  assert.deepEqual(chapters(false), [[names[0], 0, 1.367], [names[1], 1.367, 2]]);
  assert.deepEqual(chapters(true), []);
});

test("全編の音と映像から指定区間を抜き出し、別版や逆順を拒否する", t => {
  const convert = mediaFixture(t);
  if (!convert) return;
  const dir = "out/preview";
  mkdirSync(dir, { recursive: true });
  testMovie(convert);
  writeFileSync(dir + "/video.mp4", readFileSync("video.mp4"));
  const scenes = ["a", "b", "c", "d"].map((id, i) => ({ id, start: i / 2, duration: .5 }));
  const save = duration => writeFileSync(dir + "/timeline.json", JSON.stringify({ duration, scenes }));
  save(2);
  const run = (...args) => spawnSync(process.execPath, [path.join(skill, "assets/template/scripts/inspect.mjs"), ...args], { encoding: "utf8" });
  const output = run("--clip=b,c");
  assert.equal(output.status, 0, output.stderr);
  const cut = dir + "/inspect/b--c.mp4";
  const frames = (src, trim) => convert("-v", "error", "-i", src, "-vf", trim, "-an", "-f", "rawvideo", "-");
  assert.ok(frames(cut, "null").equals(frames("video.mp4", "trim=start_frame=15:end_frame=45,setpts=PTS-STARTPTS")));
  assert.ok(convert("-i", cut, "-map", "0:a", "-f", "s16le", "-").length > 80000);
  assert.match(run("--clip=c,a").stderr, /最初と最後/);
  assert.match(run("--clip=a,e").stderr, /最初と最後/);
  assert.match(run("--clip=a,c", "--overview").stderr, /npm run inspect/);
  save(2.5);
  assert.match(run("--clip=b,c").stderr, /フレーム数/);
});

test("納品先は新規作成し、映像・試写ページ・付属物だけを照合して渡す", t => {
  const cwd = mkdtempSync(path.join(tmpdir(), "video-deliver-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const from = path.join(cwd, "out", "preview");
  mkdirSync(from, { recursive: true });
  const files = ["video.mp4", "script.md", "review.md", "review.html", "captions.srt", "title.txt", "description.txt", "thumbnail.png"];
  for (const name of [...files, ".env", "feedback.js", "review-chat.html", "review-chat-001.html", "upload.json", "private.txt"]) writeFileSync(path.join(from, name), name);
  const run = () => spawnSync(process.execPath, [path.join(skill, "assets/template/scripts/deliver.mjs"), "v1"], { cwd, encoding: "utf8" });
  assert.notEqual(run().status, 0);
  const dest = path.join(cwd, "v1");
  assert.ok(!existsSync(dest));
  writeFileSync(path.join(from, "timeline.json"), JSON.stringify({ duration: 2 }));
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(readdirSync(dest).sort(), [...files, "timeline.json", "SHA256SUMS.txt"].sort());
  const record = readFileSync(path.join(dest, "SHA256SUMS.txt"), "utf8");
  assert.equal(record.trim().split("\n").length, files.length + 1);
  assert.match(record, /^[\da-f]{64}  video\.mp4$/m);
  writeFileSync(path.join(from, "video.mp4"), "次の版");
  assert.notEqual(run().status, 0);
  assert.equal(readFileSync(path.join(dest, "video.mp4"), "utf8"), "video.mp4");
});
