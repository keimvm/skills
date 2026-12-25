import assert from "node:assert/strict";
import test from "node:test";
import { amplify, readWav, writeWav } from "../skills/explainer-video/assets/template/scripts/audio.mjs";
import { findJumps, reviewText, reviewThumbnail } from "../skills/explainer-video/assets/template/scripts/review.mjs";
import { buildTimeline, clock, cueSeconds, GAP, LEAD, parseLine, TAIL, wavSeconds, withReadings } from "../skills/explainer-video/assets/template/scripts/timing.mjs";
import { buildDescription, reviewListing } from "../skills/explainer-video/assets/template/scripts/youtube.mjs";
import { simulate } from "../skills/explainer-video/assets/template/src/components/traffic.ts";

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
});

test("読みは長い語を優先し、置き換えた結果には当てない", () => {
  assert.equal(withReadings("Web API と API", { API: "エーピーアイ", "Web API": "ウェブAPI" }), "ウェブAPI と エーピーアイ");
  assert.equal(withReadings("C++", { "C++": "シープラプラ" }), "シープラプラ");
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

test("図の中で重複した合図と、使えない名前を断る", () => {
  const scripts = [{ id: "a", stage: "s", title: "1" }, { id: "b", stage: "s", title: "2" }];
  assert.throws(() => buildTimeline(scripts, [[line(1, { x: 0 })], [line(1, { x: 0 })]]), /\[x\]/);
  assert.throws(() => buildTimeline(scripts, [[line(1, { start: 0 })], [line(1)]]), /\[start\]/);
  assert.throws(() => buildTimeline(scripts, [[line(1, { end: 0 })], [line(1)]]), /\[end\]/);
  assert.throws(() => buildTimeline([{ id: "a" }], [[line(1)]]), /title/);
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
