import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { amplify, peakRms, readWav, writeWav } from "../skills/explainer-video/assets/template/scripts/audio.mjs";
import { findJumps, reviewSounds, reviewText, reviewThumbnail, unusedCues } from "../skills/explainer-video/assets/template/scripts/review.mjs";
import { cueTime, draftRange, stillGroups, storyboardShots } from "../skills/explainer-video/assets/template/scripts/selection.mjs";
import { buildTimeline, clock, cueSeconds, GAP, LEAD, parseLine, parseScenes, pronunciation, spokenSegments, TAIL, timelineKey, timestamp, voiceNotes, wavSeconds, withReadings } from "../skills/explainer-video/assets/template/scripts/timing.mjs";
import { buildDescription, reviewListing } from "../skills/explainer-video/assets/template/scripts/youtube.mjs";
import { simulate } from "../skills/explainer-video/assets/template/src/components/traffic.ts";
import { soundLevel } from "../skills/explainer-video/assets/template/src/components/sound.ts";

const query = (phrases, length = 0.1) => ({
  prePhonemeLength: 0.1,
  speedScale: 1,
  accent_phrases: phrases.map(([moras, pause]) => ({
    moras: Array.from({ length: moras }, () => ({ consonant_length: null, vowel_length: length })),
    pause_mora: pause ? { consonant_length: null, vowel_length: pause } : null,
  })),
});
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test("台本を合図で分ける", () => {
  assert.deepEqual(parseLine("入口が[lb]これ"), [{ cue: null, text: "入口が" }, { cue: "lb", text: "これ" }]);
  assert.deepEqual(parseLine("[a]先頭"), [{ cue: "a", text: "先頭" }]);
  assert.deepEqual(parseLine("配列[0]"), [{ cue: null, text: "配列[0]" }]);
  assert.throws(() => parseLine("[a]"));
  assert.throws(() => parseLine("[a]入口と[a]出口"), /重複/);
  assert.throws(() => parseLine("入口[a]"), /直後/);
  assert.throws(() => parseLine("[a][b]入口"), /直後/);
});

test("音声合成前にシーンと合図の衝突、負の間を検出する", () => {
  const first = { id: "intro", stage: "map", title: "章", lines: ["[show]入口"] };
  const last = { id: "last", stage: "map", lines: ["[show]出口"] };
  assert.throws(() => parseScenes([first, last]), /show/);
  assert.throws(() => parseScenes([{ ...first, lines: ["[intro]説明"] }]), /intro/);
  assert.throws(() => parseScenes([{ ...first, lines: ["[end]説明"] }]), /end/);
  assert.throws(() => parseScenes([{ ...first, lines: ["説明", -1] }]), /秒数/);
  assert.throws(() => parseScenes([first, { ...first, stage: "other" }]), /id/);
  assert.equal(parseScenes([first, { ...last, stage: "other" }]).length, 2);
});

test("台本と音声・描画設定だけを時刻表の再生成の対象にする", () => {
  const script = { title: "題", scenes: [{ id: "a", lines: ["[go]出発"] }], voice: { style: 2 } };
  const key = timelineKey(script);
  assert.equal(timelineKey({ ...script, title: "別の題", youtube: { description: ["説明"] } }), key);
  for (const change of [{ scenes: [] }, { voice: { style: 3 } }, { readings: { 出発: "しゅっぱつ" } }, { sfx: false }, { captions: true }, { bgm: { file: "song.mp3" } }]) {
    assert.notEqual(timelineKey({ ...script, ...change }), key);
  }
});

test("読みは長い語を優先し、置き換えた結果には当てない", () => {
  assert.equal(withReadings("Web API と API", { API: "エーピーアイ", "Web API": "ウェブAPI" }), "ウェブAPI と エーピーアイ");
  assert.equal(withReadings("C++", { "C++": "シープラプラ" }), "シープラプラ");
  assert.equal(withReadings("1台、11台、２1台、10、1", { "1台": "いちだい", "1": "いち" }), "いちだい、11台、２1台、10、いち");
  assert.throws(() => spokenSegments(parseLine("Web [api]API"), { "Web API": "ウェブエーピーアイ" }), /途中/);
  assert.throws(() => withReadings("東京", { 東京: "" }), /空/);
});

test("音声確認用の原稿に読み、アクセント、文中の休止、合図と文間を残す", () => {
  const reading = pronunciation({ speedScale: 2, accent_phrases: [{ moras: [{ text: "ア" }, { text: "オ" }], accent: 1, pause_mora: { vowel_length: 0.4 } }] });
  assert.equal(reading, "ア＼オ（0.20秒）");
  const spoken = [[{ text: "青", reading, seconds: 1, cues: { blue: 0.1 } }, 0.5, { text: "赤", reading: "アカ", seconds: 2, cues: {} }]];
  const result = buildTimeline([{ title: "色", id: "color" }], spoken);
  const notes = voiceNotes(result, spoken);
  assert.match(notes, /0:00\.50　青　次まで 0\.85秒/);
  assert.match(notes, /\[blue\] 0:00\.60/);
  assert.match(notes, /0:02\.35　赤/);
  assert.equal(timestamp(59.999), "1:00.00");
  assert.equal(result.scenes[0].lines[0].text, "青");
});

test("合図の時刻は文中の間を含み、話速で縮む", () => {
  const full = query([[3, 0.4], [2, 0]]);
  near(cueSeconds(full, null, 1.1), 0.1);
  near(cueSeconds(full, query([[3, 0]]), 1.1), 0.8);
  near(cueSeconds({ ...full, speedScale: 2 }, query([[3, 0]]), 0.55), 0.4);
});

test("拍の長さがないエンジンでは拍数の割合で見積もる", () => {
  near(cueSeconds(query([[3, 0], [1, 0]], 0), query([[3, 0]], 0), 2), 1.5);
});

const line = (seconds, cues = {}) => ({ text: "文", file: "a.wav", seconds, cues });

test("同じ stage のシーンは 1 枚の図になり、合図の時刻もつながる", () => {
  const scripts = [
    { id: "a", stage: "map", title: "導入", numbered: false },
    { id: "b", stage: "map", title: "本題" },
    { id: "c" },
  ];
  const { duration, scenes, stages } = buildTimeline(scripts, [[line(2, { x: 1 })], [line(3, { y: 0.5 })], [line(1)]]);
  const first = LEAD + 2 + TAIL;
  assert.deepEqual(stages.map((stage) => stage.id), ["map", "c"]);
  near(stages[0].cues.x, LEAD + 1);
  near(stages[0].cues.b, first);
  near(stages[0].cues.y, first + LEAD + 0.5);
  near(stages[0].cues.end, stages[0].duration);
  assert.deepEqual(scenes.map((scene) => scene.number), [null, 1, 1]);
  assert.deepEqual(scenes.map((scene) => scene.opens), [true, true, false]);
  near(stages[1].from + stages[1].duration, duration);
});

test("数値を置くと、その秒数だけ間が空く", () => {
  const seconds = (items) => buildTimeline([{ id: "a", title: "章" }], [items]).duration;
  near(seconds([line(1), 0.6, line(1)]) - seconds([line(1), line(1)]), 0.6);
  near(seconds([line(1), 2]), LEAD + 1 + 2 + TAIL);
  near(seconds([line(1), line(1)]), LEAD + 2 + GAP + TAIL);
});

test("部分下書きは元の図の時刻とシーン境界を保ち、動画末尾で切る", () => {
  const scripts = [{ id: "a", stage: "map", title: "章" }, { id: "b", stage: "map" }, { id: "c" }];
  const timeline = buildTimeline(scripts, [[line(2, { point: 1 })], [line(3, { finish: 0.5 })], [line(1.01, { point: 0.5 })]]);
  const range = (...args) => draftRange(timeline, args, 30);
  assert.equal(range(), undefined);
  assert.deepEqual(range("--scene=b"), [96, 221]);
  assert.deepEqual(range("--scene=c"), [222, 288]);
  assert.deepEqual(range("--from=a.point", "--to=finish"), [45, 125]);
  assert.deepEqual(range("--cue=b.finish", "--seconds=1.5"), [126, 170]);
  assert.deepEqual(range("--cue=c.point"), [252, 288]);
  assert.equal(cueTime(timeline, "c.point"), 8.4);
  assert.throws(() => range("--cue=point"), /複数/);
  assert.throws(() => range("--scene=missing"), /ありません/);
  assert.throws(() => range("--from=c", "--to=b"), /空/);
  assert.throws(() => range("--from=a"), /指定/);
  assert.throws(() => range("--scene=b", "--cue=finish"), /指定/);
  for (const seconds of ["-1", "0", "NaN", "Infinity"]) assert.throws(() => range("--cue=b", `--seconds=${seconds}`), /正の秒数/);
});

test("同じコマや再登場する図にも、別々の静止画を割り当てる", () => {
  const stage = { id: "map", from: 0, duration: 2, cues: { start: 0, a: 0, x: 1.8, end: 2 } };
  const groups = stillGroups([stage, { ...stage, id: "detail" }, { ...stage, from: 4 }], "map");
  assert.deepEqual(groups.map((g) => g.id), ["map", "map.2"]);
  assert.deepEqual(groups[0].shots.map((s) => s.time), [0.9, 1.6, 1.6]);
  assert.deepEqual(groups[0].shots.map((s) => s.name), ["01-a", "02-x", "03-end"]);
  assert.throws(() => stillGroups([stage], "unknown"), /ありません/);
});

test("絵コンテは最後の一文と画面を並べ、指定された合図ではその台詞と順序を守る", () => {
  const scripts = [{ id: "a", stage: "map", title: "問い" }, { id: "b", stage: "map", title: "解答" }, { id: "c" }];
  const timeline = buildTimeline(scripts, [
    [{ ...line(1, { before: 0.25 }), text: "最初" }, { ...line(1), text: "最後" }, 1.6],
    [{ ...line(1, { after: 0.4 }), text: "答え" }],
    [line(1, { before: 0 })],
  ]);
  const all = storyboardShots(timeline);
  assert.deepEqual(all.map((s) => s.text), ["最後", "答え", "文"]);
  near(all[0].time, LEAD + 2 + GAP + 1.6 + TAIL - 0.4);
  const shots = storyboardShots(timeline, ["after", "a.before", "a.end"]);
  assert.deepEqual(shots.map((s) => s.text), ["答え", "最初", "答え"]);
  assert.ok(shots[0].time < timeline.scenes[2].from);
  assert.throws(() => storyboardShots(timeline, ["before"]), /複数/);
});

test("図の中で重複した合図と、使えない名前を断る", () => {
  const scripts = [{ id: "a", stage: "s", title: "1" }, { id: "b", stage: "s", title: "2" }];
  assert.throws(() => buildTimeline(scripts, [[line(1, { x: 0 })], [line(1, { x: 0 })]]), /\[x\]/);
  assert.throws(() => buildTimeline(scripts, [[line(1, { start: 0 })], [line(1)]]), /\[start\]/);
  assert.throws(() => buildTimeline(scripts, [[line(1, { end: 0 })], [line(1)]]), /\[end\]/);
  assert.throws(() => buildTimeline(scripts, [[line(1, { a: 0 })], [line(1)]]), /\[a\]/);
  assert.throws(() => buildTimeline([{ id: "a" }], [[line(1)]]), /title/);
});

test("未使用の合図は図ごとに調べ、暗黙の合図や検査対象外の図は数えない", () => {
  const t = buildTimeline([{ id: "a", title: "章" }, { id: "b" }], [[line(1, { x: 0 })], [line(1, { x: 0 })]]);
  const used = new Set(["0:x"]);
  assert.deepEqual(unusedCues(t, used, "a"), []);
  assert.equal(unusedCues(t, used).length, 1);
  assert.match(unusedCues(t, used)[0], /"b" の \[x\]/);
});

const skill = fileURLToPath(new URL("../skills/explainer-video/", import.meta.url));
const generator = path.join(skill, "scripts/new-video.mjs");
const generate = (t, ...args) => {
  const dir = mkdtempSync(path.join(tmpdir(), "explainer-video-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  execFileSync(process.execPath, [generator, dir, ...args]);
  execFileSync(process.execPath, ["scripts/voice.mjs", "--silent"], { cwd: dir });
  return { dir, timeline: JSON.parse(readFileSync(path.join(dir, "src/timeline.json"), "utf8")) };
};

test("通常の作成先にはチケットの台本・図・サムネイルを持ち込まない", (t) => {
  const { dir, timeline } = generate(t);
  assert.equal(timeline.stages[0].id, "main");
  assert.ok(existsSync(path.join(dir, "src/stages/Diagram.tsx")));
  assert.ok(!existsSync(path.join(dir, "src/stages/ticket")));
  assert.ok(existsSync(path.join(dir, ".gitignore")));
  assert.doesNotMatch(readFileSync(path.join(dir, "src/Thumbnail.tsx"), "utf8"), /ticket/i);
});

test("完成見本の指定を間違えても、既存のプロジェクトを上書きしない", (t) => {
  const { dir } = generate(t);
  const before = readFileSync(path.join(dir, "script.json"), "utf8");
  const run = (...args) => spawnSync(process.execPath, [generator, ...args], { encoding: "utf8" });
  const unknown = path.join(dir, "unknown");
  assert.notEqual(run(unknown, "--example=unknown").status, 0);
  assert.ok(!existsSync(unknown));
  const existing = run(dir, "--example=ticket");
  assert.notEqual(existing.status, 0);
  assert.match(existing.stderr, /空ではありません/);
  assert.equal(readFileSync(path.join(dir, "script.json"), "utf8"), before);
});

test("図の作例には単体で試せる台本と図があり、案内のリンクから開ける", () => {
  const folder = path.join(skill, "assets/examples");
  const guide = readFileSync(path.join(skill, "references/craft.md"), "utf8");
  const examples = readdirSync(folder).filter((name) => name.endsWith(".tsx"));
  assert.ok(examples.length > 0);
  for (const file of examples) {
    const source = readFileSync(path.join(folder, file), "utf8");
    const script = source.match(/^\/\/ 台本例　(.+)$/m)?.[1];
    assert.ok(script, file);
    assert.match(source, /export const Diagram\b/, file);
    assert.ok(guide.includes(`(../assets/examples/${file})`), file);
    const lines = script.split(/(?<=。)/).filter(Boolean);
    parseScenes([{ id: "demo", title: file, lines }]);
  }
});

test("見本の最後の応答は、台詞の長さが変わっても購入成功の合図で届く", async (t) => {
  const { dir, timeline } = generate(t, "--example=ticket");
  assert.ok(!existsSync(path.join(dir, "src/stages/Diagram.tsx")));
  const { waves, verdictsOf } = await import(pathToFileURL(path.join(dir, "src/stages/ticket/world.ts")));
  const { cues } = timeline.stages[0];
  for (const delta of [-0.4, 0, 0.5]) {
    const at = (key) => cues[key] + (key === "buy" ? delta : 0);
    const traffic = waves(at);
    const last = verdictsOf(at, traffic, 0).at(-1);
    assert.equal(last.kind, "ok");
    near(last.at, at("buy"));
    assert.ok(traffic.at(-1).requests[0].born > at("retry"));
  }
});

test("完成見本の利用者の結果は、その場面で届いた返事と各サーバーの処理能力に合う", async (t) => {
  const { dir, timeline } = generate(t, "--example=ticket");
  const { waves, verdictsOf, OUTBOUND, inboundSeconds } = await import(pathToFileURL(path.join(dir, "src/stages/ticket/world.ts")));
  const at = (key) => timeline.stages[0].cues[key];
  const traffic = waves(at);
  const users = Array.from({ length: 5 }, (_, i) => verdictsOf(at, traffic, i));
  for (const [cue, expected] of [["predict", 2], ["failure", 5], ["fix", 3], ["summary", 5]]) {
    const results = users.map((list) => list.findLast((item) => item.at < at(cue))?.kind);
    assert.equal(results.filter((kind) => kind === "ok").length, expected, cue);
    assert.equal(results.filter((kind) => kind === "bad").length, users.length - expected, cue);
  }
  for (const [source, list] of users.entries()) {
    const change = list.find((v) => v.at >= at("split") && v.at < at("failure"));
    if (!change) continue; // 既に成功していれば表示を保つ
    const first = traffic[1].requests.find((r) => r.source === source && r.hub >= at("split") && r.result === "ok");
    near(change.at, first.done + OUTBOUND + inboundSeconds(source));
  }
});

test("文字の重なり、はみ出し、小ささを知らせる", () => {
  const text = (name, left, top, size = 32) => ({ text: name, left, top, right: left + 200, bottom: top + size, size });
  assert.deepEqual(reviewText([text("甲", 400, 400), text("乙", 700, 400)]), []);
  assert.match(reviewText([text("甲", 400, 400), text("乙", 500, 410)])[0], /重なって/);
  assert.match(reviewText([text("甲", 1800, 400)])[0], /端/);
  assert.match(reviewText([text("甲", 400, 400, 18)])[0], /18px/);
});

test("サムネイルでは、小さい文字と、再生時間に隠れる文字を知らせる", () => {
  const text = (left, top, size) => ({ text: "甲", left, top, right: left + 400, bottom: top + size, size });
  assert.deepEqual(reviewThumbnail([text(80, 400, 190)]), []);
  assert.match(reviewThumbnail([text(80, 400, 60)])[0], /60px/);
  assert.match(reviewThumbnail([text(1400, 780, 190)])[0], /再生時間/);
});

const chapter = (title, from, opens = true) => ({ title, from, opens });
const published = { duration: 60, credit: "声の表記", bgm: null, silent: false, scenes: [chapter("導入", 0), chapter("本題", 15), chapter("本題", 30, false), chapter("まとめ", 45)] };

test("概要欄は、説明、目次、参考、権利表記、ハッシュタグの順に並ぶ", () => {
  const youtube = { description: ["問い", "", "答え"], sources: ["資料 https://example.com"], hashtags: ["甲", "乙"] };
  assert.equal(
    buildDescription(youtube, { ...published, bgm: { credit: "曲の表記" } }),
    "問い\n\n答え\n\n▼ 目次\n0:00 導入\n0:15 本題\n0:45 まとめ\n\n▼ 参考\n資料 https://example.com\n\n▼ 音声\n声の表記\n\n▼ BGM\n曲の表記\n\n#甲 #乙\n",
  );
  assert.equal(buildDescription(undefined, published), "▼ 目次\n0:00 導入\n0:15 本題\n0:45 まとめ\n\n▼ 音声\n声の表記\n");
  assert.equal(clock(65.9), "1:05");
});

test("投稿できないタイトルと、章として扱われない目次を知らせる", () => {
  const script = { title: "題", youtube: { description: ["説明"], hashtags: ["甲"] } };
  assert.deepEqual(reviewListing(script, published), []);
  assert.deepEqual(reviewListing({ ...script, title: "あ".repeat(100) }, published), []);
  assert.match(reviewListing({ ...script, title: "あ".repeat(101) }, published)[0], /101 文字/);
  assert.match(reviewListing({ ...script, title: "a < b" }, published)[0], /タイトルに/);
  assert.match(reviewListing({ title: "題" }, published)[0], /説明がない/);
  assert.match(reviewListing({ ...script, youtube: { description: ["説明"], hashtags: ["甲 乙"] } }, published)[0], /空白/);
  assert.match(reviewListing(script, { ...published, scenes: published.scenes.slice(0, 2) })[0], /2 つしかない/);
  assert.match(reviewListing(script, { ...published, duration: 50 })[0], /5\.0 秒/);
  assert.match(reviewListing(script, { ...published, silent: true })[0], /npm run voice/);
});

test("1 コマだけの急な変化を見つけ、なめらかな動きは見逃す", () => {
  const [width, height, count] = [96, 54, 20];
  const film = (valueAt) => {
    const pixels = Buffer.alloc(width * height * count, 20);
    for (let n = 0; n < count; n++) {
      for (let y = 12; y < 36; y++) pixels.fill(valueAt(n), (n * height + y) * width + 24, (n * height + y) * width + 60);
    }
    return findJumps(pixels, { width, height, fps: 10 });
  };
  const [jump] = film((n) => (n < 8 ? 20 : 220));
  near(jump.time, 0.8);
  assert.deepEqual(film((n) => 20 + n * 10), []);
});

test("音量を上げても、山は上限を超えない", () => {
  const rate = 48000;
  const wave = Float64Array.from({ length: rate }, (_, i) => Math.sin(i / 20) * (i > 24000 && i < 24400 ? 0.9 : 0.1));
  const { channels: [loud] } = amplify({ rate, channels: [wave] }, 3, 0.8);
  assert.ok(loud.every((x) => Math.abs(x) <= 0.8 + 1e-9));
  near(loud[12000], wave[12000] * 3); // 山から離れた所は、同じ量だけ上がる
});

test("効果音は声に重なるときだけ、最も強い 100ms の実効値で上限を決める", () => {
  near(peakRms({ rate: 100, channels: [[0, 0, ...Array(10).fill(-0.5), 0, 0]] }), 0.5);
  near(peakRms({ rate: 100, channels: [[0, 0], [0.2, 0.2]] }), 0.2);
  const lines = [{ from: 1, duration: 2, peakRms: 0.1 }, { from: 3.1, duration: 1, peakRms: 0.06 }];
  const effect = { duration: 0.5, peakRms: 0.5 };
  near(soundLevel(lines, 0.5, effect, 0.2), 0.2);
  near(soundLevel(lines, 0.6, effect, 0.2), 0.05);
  near(soundLevel(lines, 2.8, effect, 0.2), 0.03);
  near(soundLevel(lines, 1.5, effect, 0.01), 0.01);
  near(soundLevel([], 1, effect, 0.2), 0.2);
});

test("同じ効果音の再検査を除き、二重に置いた音と同じ文で続く音を知らせる", () => {
  const timeline = { scenes: [{ lines: [{ text: "説明", from: 2, duration: 2, peakRms: 0.1 }] }], effects: { tap: { duration: 0.2, peakRms: 0.25 } } };
  const tap = { time: 2.2, sound: "tap", cue: "press", gain: 0.1 };
  const report = reviewSounds(timeline, [[tap], [tap]]);
  assert.deepEqual(report.warnings, []);
  assert.match(report.notes, /0:02\.20　\[press\] tap　-12\.0 dB　説明/);
  assert.equal(reviewSounds(timeline, [[tap, tap]]).warnings.length, 2);
  assert.equal(reviewSounds(timeline, [[tap, { ...tap, time: 3 }]]).warnings.length, 1);
});

test("WAV を書いて読み戻す", () => {
  const { rate, channels } = readWav(writeWav({ rate: 48000, channels: [[0, 0.5, -0.5], [1, 0, -1]] }));
  assert.equal(rate, 48000);
  assert.deepEqual(channels.map((channel) => channel.length), [3, 3]);
  assert.ok(Math.abs(channels[0][1] - 0.5) < 1e-4 && Math.abs(channels[1][2] + 1) < 1e-4);
});

const plan = { sources: 5, inbound: () => 1, outbound: 0.8, capacity: 2, slots: 7, slotSeconds: 0.05, until: 60 };
const share = (requests, result, from) => {
  const late = requests.filter((request) => request.arrived > from);
  return late.filter((request) => request.result === result).length / late.length;
};

test("上限の 3 倍が届くと、およそ 3 分の 2 があふれる", () => {
  const requests = simulate({ ...plan, rate: [{ from: 0, perSecond: 6 }], route: () => 0 });
  assert.ok(Math.abs(share(requests, "full", 10) - 2 / 3) < 0.04);
  for (const request of requests) assert.ok(request.ahead <= plan.slots);
});

test("3 台に分ければあふれず、止まった 1 台の分だけ失敗する", () => {
  const spread = { ...plan, rate: [{ from: 0, perSecond: 6 }], route: (n) => n % 3 };
  assert.equal(share(simulate(spread), "ok", 0), 1);
  const broken = simulate({ ...spread, downAt: (server) => (server === 1 ? 20 : undefined) });
  assert.ok(Math.abs(share(broken, "down", 21) - 1 / 3) < 0.02);
  assert.equal(share(broken, "ok", 0) > 0.5, true);
});

test("WAV の長さを読む", () => {
  const wav = Buffer.alloc(44 + 48000);
  wav.write("RIFF", 0);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt32LE(48000, 28);
  wav.write("data", 36);
  wav.writeUInt32LE(48000, 40);
  assert.equal(wavSeconds(wav), 1);
  assert.throws(() => wavSeconds(Buffer.alloc(44)));
});
