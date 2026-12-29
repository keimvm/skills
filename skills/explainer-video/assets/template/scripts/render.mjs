// npm run storyboard [-- <合図> ...]   台詞と代表画面を並べた絵コンテを out/storyboard/ に出す
// npm run stills [-- <stage>]          合図ごとの静止画と一覧を out/stills/ に出し、文字の重なりなどを知らせる
// npm run motion -- <合図> [秒数]      合図からの連続したコマを 1 枚に並べる（out/motion/）。
//                                      --zoom=x,y,倍率 を付けると、その点の周りを拡大する
// npm run draft [-- --scene=名前]      全編か一部分を 30fps で書き出し、コマの飛びを調べる
// npm run review                       型、絵コンテ、静止画、下書き、動き、投稿用素材をまとめて確認する
// npm run youtube                      タイトル、概要欄、サムネイルと、一覧に並んだときの見え方を out/ に出す
// npm run render [-- --1080]           4K・60fps で out/video.mp4 に書き出し、音量をそろえる
import { bundle } from "@remotion/bundler";
import { openBrowser, renderFrames, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { mkdir, mkdtemp, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ffmpeg, inspectVideo, master } from "./ffmpeg.mjs";
import { inspectDraft, listeningNotes, reviewSounds, reviewText, reviewThumbnail, unusedCues } from "./review.mjs";
import { cueTime, draftRange, motionWindows, sampleTimes, stillGroups, storyboardShots } from "./selection.mjs";
import { clock as shortClock, timestamp as clock } from "./timing.mjs";
import { prepare } from "./voice.mjs";
import { reviewListing } from "./youtube.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [mode, ...args] = process.argv.slice(2);
const out = path.join(root, "out");
const { script, timeline, warnings: scriptWarnings } = await prepare(mode === "video" ? "video" : "preview");
const warnings = new Set(scriptWarnings);
const warn = (problem) => {
  warnings.add(problem);
  console.warn(`  ! ${problem}`);
};
if (mode === "review" || mode === "video") {
  const { checkSources } = await import("./check.mjs");
  for (const problem of checkSources(root)) warn(problem);
}
let soundReport;
const reportSounds = async (frames) => {
  soundReport = reviewSounds(timeline, frames);
  for (const problem of soundReport.warnings) warn(problem);
  await writeFile(path.join(out, "sound.txt"), soundReport.notes);
  console.log("out/sound.txt");
};
const report = async (file, lines) => {
  const notes = [
    script.title, ...lines, "", listeningNotes(timeline, script.readings, soundReport.loudest),
    "", "自動検査の注意点", ...(warnings.size ? warnings : ["なし"]),
  ];
  await writeFile(path.join(out, file), notes.join("\n") + "\n");
  console.log(`out/${file}`);
};
const DRAFT_FPS = 30;
const range = mode === "draft" ? draftRange(timeline, args, DRAFT_FPS) : undefined;
const browserExecutable = process.env.REMOTION_BROWSER ?? null;
await mkdir(out, { recursive: true });

const serveUrl = await bundle({ entryPoint: path.join(root, "src/index.ts"), publicDir: path.join(root, "public") });
const puppeteerInstance = await openBrowser("chrome", { browserExecutable });
const common = { serveUrl, puppeteerInstance, browserExecutable };
const compose = async (id, inputProps) => ({ inputProps, composition: await selectComposition({ ...common, id, inputProps }) });

const inspect = (receive) => ({ text }) => {
  if (text.startsWith("INSPECT ")) receive(JSON.parse(text.slice(8)));
};

const sheet = async (times, labels, columns, output, { zoom = null, narration = [] } = {}) => {
  const still = await compose("Sheet", { fps: 60, times, labels, columns, zoom, narration });
  await renderStill({ ...common, ...still, frame: 0, output, imageFormat: "jpeg", jpegQuality: 90 });
  console.log(path.relative(root, output));
};

const storyboard = async (keys) => {
  const dir = path.join(out, "storyboard");
  const shots = storyboardShots(timeline, keys);
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  for (let i = 0; i < shots.length; i += 6) {
    const part = shots.slice(i, i + 6);
    const output = path.join(dir, `${String(i / 6 + 1).padStart(2, "0")}.jpg`);
    await sheet(part.map((s) => s.time), part.map((s) => `${clock(s.time)}   ${s.label}`), 2, output, { narration: part.map((s) => s.text) });
  }
};

const stills = async (only) => {
  const dir = path.join(out, "stills");
  const groups = stillGroups(timeline.stages, only);
  if (!only) await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const main = await compose("Main", { fps: 60, inspect: 1 });
  const targets = groups.flatMap(({ id, shots }) => shots.map(({ name, time }) => ({ name: `${id}-${name}`, frame: Math.round(time * main.composition.fps) })));
  const byFrame = Map.groupBy(targets, (shot) => shot.frame);
  const reports = new Map();
  const effects = new Map();
  const used = new Set();
  // ブラウザのタブを使い回す。描画・検査の完了順は時刻順とは限らない。
  await renderFrames({
    ...common, ...main,
    frames: [...byFrame.keys()],
    outputDir: null, muted: true, imageFormat: "jpeg", jpegQuality: 90,
    onStart: () => {}, onFrameUpdate: () => {},
    onBrowserLog: inspect(({ frame, found, cues, sounds }) => {
      reports.set(frame, found);
      effects.set(frame, sounds);
      for (const key of cues) used.add(key);
    }),
    onFrameBuffer: async (buffer, frame) => {
      for (const { name } of byFrame.get(frame)) await writeFile(path.join(dir, `${name}.jpg`), buffer);
    },
  });
  for (const problem of unusedCues(timeline, used, only)) warn(problem);
  if (only) {
    for (const problem of reviewSounds(timeline, effects.values()).warnings) warn(problem);
  } else await reportSounds(effects.values());
  for (const { frame, name } of targets) {
    if (!reports.has(frame)) throw new Error(`${name} の文字を検査できませんでした`);
    for (const problem of reviewText(reports.get(frame))) warn(`${name} ${problem}`);
  }
  for (const { id, shots } of groups) {
    console.log(`out/stills/${id}-*.jpg (${shots.length} 枚)`);
    for (let i = 0; i < shots.length; i += 12) {
      const part = shots.slice(i, i + 12);
      const output = path.join(dir, `_${id}-${i / 12 + 1}.jpg`);
      await sheet(part.map((shot) => shot.time), part.map((shot) => `${shot.name} ${clock(shot.time)}`), 3, output);
    }
  }
};

const motionSheet = async (name, start, seconds, zoom = null) => {
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("motion の秒数は正の数にしてください");
  if (start >= timeline.duration || start + seconds <= 0) throw new Error("動画の範囲外です");
  const times = Array.from({ length: 24 }, (_, i) => Math.max(0, Math.min(timeline.duration, start + i * seconds / 24)));
  await mkdir(path.join(out, "motion"), { recursive: true });
  await sheet(times, times.map(clock), 4, path.join(out, "motion", `${name}${zoom ? "-zoom" : ""}.jpg`), { zoom });
};

const motion = async (...options) => {
  const [cue, seconds = 1.6] = options.filter((option) => !option.startsWith("--"));
  const [x, y, scale = 4] = options.find((option) => option.startsWith("--zoom="))?.slice(7).split(",").map(Number) ?? [];
  if (!cue) throw new Error("合図の名前か、動画の先頭からの秒数を指定してください");
  if (x !== undefined && (![x, y, scale].every(Number.isFinite) || scale <= 0)) throw new Error("拡大する位置と倍率を --zoom=x,y,倍率 で指定してください");
  const start = Number.isFinite(Number(cue)) ? Number(cue) : cueTime(timeline, cue) - 0.1;
  await motionSheet(cue, start, Number(seconds), x === undefined ? null : { x, y, scale });
};

const youtube = async () => {
  const thumbnail = await compose("Thumbnail", { inspect: true });
  const onBrowserLog = inspect(({ found }) => {
    for (const problem of reviewThumbnail(found)) warn(`サムネイル ${problem}`);
  });
  await renderStill({ ...common, ...thumbnail, output: path.join(out, "thumbnail.png"), scale: 2, onBrowserLog });
  const { size } = await stat(path.join(out, "thumbnail.png"));
  for (const problem of reviewListing(script, timeline, size)) warn(problem);
  const listing = await compose("Listing", { title: script.title, length: shortClock(timeline.duration) });
  await renderStill({ ...common, ...listing, output: path.join(out, "listing.png"), scale: 2 });
  for (const name of ["title.txt", "description.txt", "thumbnail.png", "listing.png"]) console.log(`out/${name}`);
};

const video = async ({ fps, scale, crf, output, frameRange, wav }) => {
  let shown = -1;
  const textWarnings = new Map();
  const effects = new Map();
  const every = scale < 1 ? Math.max(1, Math.round(fps / 10)) : fps;
  await renderMedia({
    ...common,
    ...(await compose("Main", { fps, inspect: every })),
    onBrowserLog: inspect(({ frame, found, sounds }) => {
      if (wav) effects.set(frame, sounds);
      for (const problem of reviewText(found)) textWarnings.set(problem, Math.min(frame, textWarnings.get(problem) ?? Infinity));
    }),
    codec: "h264",
    // 本番は音量を整えるまで非圧縮のまま渡し、最後に 1 度だけ AAC にする。
    ...(wav ? { sampleRate: 48000, separateAudioTo: wav, audioCodec: "pcm-16" } : {}),
    frameRange,
    isProduction: scale >= 1,
    crf,
    x264Preset: scale < 1 ? "veryfast" : "slow",
    pixelFormat: "yuv420p",
    colorSpace: "bt709",
    // 細い線と暗い面の境目がにじまないよう、可逆の画像で渡す
    imageFormat: scale < 1 ? "jpeg" : "png",
    scale,
    outputLocation: output,
    onProgress: ({ progress }) => {
      const step = Math.floor(progress * 10);
      if (step > shown) console.log(`${(shown = step) * 10}%`);
    },
  });
  if (wav) await reportSounds(effects.values());
  for (const [problem, frame] of [...textWarnings].sort((a, b) => a[1] - b[1])) warn(`${clock(frame / fps)} ${problem}`);
};

/** 下書きを小さな白黒の画面に直し、1 コマだけ急に変わった場所を探す。 */
const jumps = (input, offset) => {
  const [width, height, fps] = [192, 108, DRAFT_FPS];
  const { stdout } = ffmpeg("-v", "error", "-i", input, "-an", "-vf", `scale=${width}:${height}`, "-pix_fmt", "gray", "-c:v", "rawvideo", "-f", "image2pipe", "-");
  if (stdout.length < width * height) throw new Error("下書きを読めず、コマの飛びを調べられませんでした");
  const { jumps: found, activity, blank } = inspectDraft(stdout, { width, height, fps });
  for (const time of blank) warn(`${clock(time + offset)} から 1 秒以上ほぼ単色です`);
  console.log(found.length ? "1 コマで変わった場所（意図した切り替えでなければ直す）" : "コマの飛びは見つかりません");
  const places = Map.groupBy(found, ({ x, y }) => `x=${x * 10} y=${y * 10}`);
  for (const [place, hits] of places) warn(`急な変化 ${place} 広さ${Math.max(...hits.map((hit) => hit.size))} ${hits.length}回: ${hits.slice(0, 6).map((hit) => clock(hit.time + offset)).join(" ")}${hits.length > 6 ? " …" : ""}`);
  return activity;
};

const draft = async () => {
  const output = path.join(out, range ? "clip.mp4" : "draft.mp4");
  const offset = range ? range[0] / DRAFT_FPS : 0;
  if (range) console.log(`全編の ${clock(offset)} から ${clock((range[1] + 1) / DRAFT_FPS)} まで（警告の時刻は全編基準）`);
  await video({ fps: DRAFT_FPS, scale: 0.5, crf: 23, output, frameRange: range });
  console.log(path.relative(root, output));
  return jumps(output, offset);
};

try {
  if (mode === "storyboard") await storyboard(args);
  else if (mode === "stills") await stills(args[0]);
  else if (mode === "motion") await motion(...args);
  else if (mode === "youtube") await youtube();
  else if (mode === "draft") await draft();
  else if (mode === "review") {
    await storyboard([]);
    await stills();
    const windows = motionWindows(timeline, await draft(), DRAFT_FPS);
    await rm(path.join(out, "motion/auto"), { force: true, recursive: true });
    await mkdir(path.join(out, "motion/auto"), { recursive: true });
    for (const { name, start, seconds } of windows) await motionSheet(`auto/${name}`, start, seconds);
    await youtube();
    await report("review.txt", [
      timeline.silent ? "音声なしの見積もり" : "音声つき", "絵コンテ storyboard/　静止画 stills/　下書き draft.mp4",
      "サムネイル thumbnail.png　一覧 listing.png", "動きの大きい合図",
      ...windows.map(({ name, start }) => `${clock(start)}　motion/auto/${name}.jpg`),
    ]);
  } else if (mode === "video") {
    await youtube();
    const dir = await mkdtemp(path.join(out, ".render-"));
    try {
      const raw = path.join(dir, "raw.mp4");
      const wav = path.join(dir, "audio.wav");
      const output = path.join(dir, "video.mp4");
      const settings = { fps: 60, scale: args.includes("--1080") ? 1 : 2 };
      await video({ ...settings, crf: 16, output: raw, wav });
      const { loudness, peak } = await master(raw, wav, output);
      const format = inspectVideo(output, { ...settings, duration: timeline.duration });
      const samples = [];
      for (const [i, time] of sampleTimes(timeline).entries()) {
        const name = `sample-${i + 1}.png`;
        ffmpeg("-y", "-v", "error", "-ss", String(time), "-i", output, "-frames:v", "1", path.join(dir, name));
        await rename(path.join(dir, name), path.join(out, name));
        samples.push(`${clock(time)}　${name}`);
      }
      await rename(output, path.join(out, "video.mp4"));
      console.log("out/video.mp4");
      await report("delivery.txt", [
        `video.mp4　${format}　${loudness} LUFS　最大 ${peak} dBTP`,
        `captions.srt（日本語字幕${timeline.captions ? "、映像にも焼き込み済み" : ""}）`,
        "title.txt　description.txt　thumbnail.png", "", "完成動画から抽出", ...samples,
      ]);
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  } else throw new Error("storyboard、stills、motion、draft、review、youtube、video のどれかを指定してください");
} finally {
  await puppeteerInstance.close({ silent: true });
}
