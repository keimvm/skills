import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chatLimit, feedbackText, frameMap, playlist, positions, readFeedback, refreshReview, reviewFiles } from "../skills/create-video/assets/template/scripts/review.mjs";
import { splitSpans } from "../skills/create-video/assets/template/scripts/review-media.mjs";

const example = { id: 1, scene: "stop", cue: "push", offset: 53, end: { scene: "again", cue: "back", offset: 11 },
  text: "ここを赤い丸に変える", area: [120, 140, 320, 380], reply: "区間内だけ赤にしました。" };
const scene = (id, frame, frames, marks = {}) => ({ id, start: frame / 30, duration: frames / 30, marks, lines: [] });
const scenes = [scene("ring", 0, 113), scene("stop", 113, 95, { push: 35 / 30 }), scene("again", 208, 68, { back: 20 / 30 })];
const snapshot = { scenes, title: "試作", duration: 276 / 30, chapters: [] };

test("場面をまたぐ範囲は両端の合図を独立に引き直し、抜粋外や順序の逆転を区別する", () => {
  const p = positions(scenes, 30);
  assert.deepEqual(p.range(example), { from: 201, to: 239, clipped: false });
  const text = feedbackText("試作", [example], [], p);
  assert.match(text, /stop.push から 53 コマ 〜 again.back から 11 コマ（00:06.70 〜 00:07.97）/);
  assert.match(text, /範囲（960×540）左上 120,140 右下 320,380/);
  const after = positions([scene("stop", 0, 120, { push: 1 }), scene("again", 120, 60, { back: .51 })], 30);
  assert.deepEqual(after.range(example), { from: 83, to: 147, clipped: false });
  assert.equal(after.range({ ...example, offset: 200 }).clipped, true);
  assert.match(positions(scenes.slice(0, 2), 30).range(example).error, /場面/);
  assert.match(p.range({ ...example, end: { ...example.end, cue: "gone" } }).error, /合図/);
  assert.match(p.range({ ...example, end: { scene: "ring", offset: 1 } }).error, /順序/);
});

test("修正箇所の連続再生は前後に余白を付け、近い区間を統合し、両端を動画内に収める", () => {
  const ranges = [{ from: 94, to: 96 }, { from: 31, to: 31 }, { error: "場面なし" }, { from: 3, to: 10 }];
  assert.deepEqual(playlist(ranges, 99, 10), [{ from: 0, to: 41 }, { from: 84, to: 99 }]);
  assert.deepEqual(playlist([], 99, 10), []);
});

function temp(t) {
  const cwd = mkdtempSync(join(tmpdir(), "review-"));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  return cwd;
}

test("end は合図とコマ数で、囲みは動画内の左上と右下で指定する", t => {
  const path = join(temp(t), "feedback.json");
  function read(changes) {
    writeFileSync(path, JSON.stringify([{ ...example, ...changes }]));
    return readFeedback(path);
  }
  assert.deepEqual(read({}), [example]);
  assert.ok(read({ end: { scene: "again", offset: 0 }, area: [0, 0, 960, 540] }));
  for (const end of [{ scene: "stop" }, { scene: "again", offset: .1 }, null, 2])
    assert.throws(() => read({ end }), /end/);
  for (const area of [[0, 0, 0, 5], [30, 30, 20, 90], [0, 0, 960, 541], [0, -1, 2, 8], [2, 3]])
    assert.throws(() => read({ area }), /area/);
  assert.throws(() => read({ pos: [0, 0] }), /併用/);
});

test("試写ページだけの更新は台本・FFmpeg 不要。チャット版には MP4 と未完了の指摘だけを埋め込む", t => {
  const cwd = temp(t), folder = join(cwd, "out", "excerpt");
  mkdirSync(folder, { recursive: true });
  const cli = fileURLToPath(new URL("../skills/create-video/assets/template/scripts/review.mjs", import.meta.url));
  const file = name => join(folder, name);
  const run = () => {
    const r = spawnSync(process.execPath, [cli, "--excerpt"], { cwd, encoding: "utf8", env: { PATH: "" } });
    assert.equal(r.status, 0, r.stderr);
  };
  writeFileSync(file("timeline.json"), JSON.stringify({ ...snapshot, excerpt: true }));
  const video = Buffer.from("MP4 の代用");
  writeFileSync(file("video.mp4"), video);
  const feedback = [{ ...example, text: "</script><script>alert(1)</script>" }, { ...example, id: 8, text: "前の指摘", done: true }];
  writeFileSync(join(cwd, "feedback.json"), JSON.stringify(feedback));
  run();
  const chat = readFileSync(file("review-chat.html"), "utf8");
  assert.ok(chat.includes("data:video/mp4;base64," + video.toString("base64")));
  assert.doesNotMatch(chat, /<script>alert|前の指摘|feedback\.js|thumbnail\.png|100vh/);
  const data = JSON.parse(chat.split('id="data">')[1].split("</script>")[0]);
  assert.deepEqual(data.recorded, feedback.slice(0, 1));
  assert.equal(data.next, 9);
  assert.equal(data.excerpt, true);
  assert.doesNotThrow(() => new Function(chat.split("<script>")[1].split("</script>")[0]));
  const local = readFileSync(file("review.html"), "utf8");
  assert.doesNotMatch(local, /alert\(1\)|前の指摘|data:video/);
  assert.match(local, /src="video.mp4"/);
  assert.match(readFileSync(file("feedback.js"), "utf8"), /前の指摘/);
  const final = Object.fromEntries(reviewFiles(folder, snapshot, feedback, false));
  assert.deepEqual(Object.keys(final), ["review.html"]);
  assert.doesNotMatch(final["review.html"], /feedback\.js|alert\(1\)|前の指摘/);
  assert.match(final["review.html"], /"next":9/);
  // 旧上限を超えても、HTML に収まれば FFmpeg なしでそのまま表示する。
  writeFileSync(file("video.mp4"), Buffer.alloc(3 * 1024 ** 2 + 1));
  writeFileSync(file("review-chat-002.html"), "古い分割版");
  writeFileSync(file("review-chat-private.html"), "手元の別ファイル");
  run();
  assert.ok(readFileSync(file("review-chat.html")).length > 4 * 1024 ** 2);
  assert.equal(existsSync(file("review-chat-002.html")), false);
  assert.ok(existsSync(file("review-chat-private.html")));
  assert.ok(existsSync(file("review.html")));
});

test("離れた修正をつないでも合図と本編時刻を保ち、同じ場面内の複数箇所を区別する", () => {
  const map = frameMap([{ from: 28, to: 37 }, { from: 97, to: 107 }, { from: 186, to: 254 }]);
  const place = positions(scenes, 30), cut = map.project(place);
  assert.equal(map.length, 90);
  assert.deepEqual(map.slices(0, 112), [{ from: 0, to: 9 }, { from: 10, to: 20 }]);
  for (let i = 0; i < map.length; i++) {
    const anchor = cut.at(i);
    assert.equal(cut.range(anchor).from, i);
    assert.equal(place.find(anchor).frame, map.source(i));
  }
  assert.equal(cut.clock(10, true), "00:03.23");
  assert.deepEqual(cut.range(example), { from: 36, to: 74, clipped: false });
  assert.equal(cut.clock(36, true), "00:06.70");
  assert.ok(cut.range({ scene: "ring", offset: 60 }).error);
  assert.deepEqual(cut.range({ ...example, end: { scene: "again", offset: 60 } }),
    { from: 36, to: 89, clipped: true });
});

test("分割では修正同士の間、章、場面、長い1場面の途中の順に優先し、コマを落とさない", () => {
  const full = [{ from: 0, to: 275 }], chapters = [{ start: 208 / 30 }];
  const split = at => [[{ from: 0, to: at - 1 }], [{ from: at, to: 275 }]];
  assert.deepEqual(splitSpans(full, chapters, scenes), split(208));
  assert.deepEqual(splitSpans(full, [], scenes), split(113));
  assert.deepEqual(splitSpans(full, [], []), split(138));
  const edits = [{ from: 5, to: 27 }, { from: 186, to: 254 }];
  assert.deepEqual(splitSpans(edits, chapters, scenes), edits.map(s => [s]));
});

const dataOf = html => JSON.parse(html.split('id="data">')[1].split("</script>")[0]);
const videoOf = html => Buffer.from(html.split("data:video/mp4;base64,")[1].split('"')[0], "base64");

test("チャットだけを実際に分割・再試写する。更新は元の映像と変換済みの区間を再利用", t => {
  if (["ffmpeg", "ffprobe"].some(bin => spawnSync(bin, ["-version"]).status !== 0))
    return t.skip("FFmpeg と ffprobe が必要です");
  const cwd = temp(t), folder = join(cwd, "out", "preview");
  mkdirSync(folder, { recursive: true });
  const file = name => join(folder, name);
  const cli = new URL("../skills/create-video/assets/template/scripts/review.mjs", import.meta.url);
  const run = (args = [], env = process.env) => execFileSync(process.execPath, [fileURLToPath(cli), ...args], { cwd, env });
  const timeline = { ...snapshot, silent: false, chapters: [{ start: 0, title: "前半" }, { start: 113 / 30, title: "後半" }] };
  writeFileSync(file("timeline.json"), JSON.stringify(timeline));
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=320x180:r=30",
    "-f", "lavfi", "-i", "anoisesrc=color=pink:sample_rate=48000:seed=1", "-t", String(timeline.duration),
    "-c:v", "libx264", "-crf", "18", "-c:a", "aac", "-b:a", "96k", file("video.mp4")]);
  const original = readFileSync(file("video.mp4"));
  const info = join(cwd, "feedback.json");
  const feedback = [example, { id: 2, scene: "ring", offset: 3, text: "冒頭", reply: "調整済み" },
    { id: 3, scene: "deleted", offset: 0, text: "不要", reply: "削除済み" }];
  writeFileSync(info, JSON.stringify(feedback));
  run();
  const read = () => readFileSync(file("review-chat.html"), "utf8");
  const first = read();
  assert.deepEqual(dataOf(first).spans, [{ from: 0, to: 18 }, { from: 186, to: 254 }]);
  assert.deepEqual(dataOf(first).recorded.map(f => f.id), [1, 2, 3]);
  assert.match(first, /修正箇所/);
  assert.equal(dataOf(readFileSync(file("review.html"), "utf8")).spans, undefined);
  assert.ok(videoOf(first).length < original.length);
  writeFileSync(file("check.mp4"), videoOf(first));
  const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", file("check.mp4")]));
  assert.equal(+probe.streams[0].nb_frames, 88);
  assert.ok(Math.abs(probe.streams[1].duration - 88 / 30) < .05);
  feedback[0].reply = "返答だけを更新";
  writeFileSync(info, JSON.stringify(feedback));
  run([], { PATH: "" });
  assert.match(read(), /返答だけを更新/);
  assert.deepEqual(videoOf(read()), videoOf(first));
  run(["--full"], { PATH: "" });
  assert.equal(dataOf(read()).spans, undefined);
  assert.deepEqual(videoOf(read()), original);

  // 実際の容量上限を一時的に小さくし、短い動画で軽量化と章分けを通す。
  assert.equal(chatLimit, 25 * 1024 ** 2);
  const limit = 205000;
  const old = process.cwd();
  try {
    process.chdir(cwd);
    refreshReview(folder, { full: true, limit });
  } finally { process.chdir(old); }
  assert.ok(!existsSync(file("review-chat.html")));
  const pages = [];
  const part = i => file("review-chat-" + String(i).padStart(3, "0") + ".html");
  for (let i = 1; existsSync(part(i)); i++) {
    const html = readFileSync(part(i), "utf8");
    assert.ok(Buffer.byteLength(html) <= limit);
    pages.push(dataOf(html));
  }
  assert.ok(pages.length >= 2);
  assert.ok(pages.some(p => p.spans[0].from === 113));
  assert.deepEqual(pages.flatMap(p => p.spans.flatMap(s => Array.from({ length: s.to - s.from + 1 }, (_, i) => s.from + i))),
    Array.from({ length: 276 }, (_, i) => i));
  assert.deepEqual(pages.map(p => p.next), pages.map((_, i) => i + 4));
  assert.ok(pages.every(p => p.stride === pages.length));
  assert.equal(pages.filter(p => p.recorded.some(f => f.id === 3)).length, 1);
  run();
  assert.ok(!existsSync(file("review-chat-001.html")));
  assert.deepEqual(readFileSync(file("video.mp4")), original);
});
