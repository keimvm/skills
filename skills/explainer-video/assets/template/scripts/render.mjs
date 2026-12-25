// npm run stills [-- <stage>]          合図ごとの静止画と一覧を out/stills/ に出し、文字の重なりなどを知らせる
// npm run motion -- <合図> [秒数]      合図からの連続したコマを 1 枚に並べる（out/motion/）。
//                                      --zoom=x,y,倍率 を付けると、その点の周りを拡大する
// npm run draft                        半分の大きさ・30fps で下書きを書き出し、コマの飛びを調べる
// npm run youtube                      タイトル、概要欄、サムネイルと、一覧に並んだときの見え方を out/ に出す
// npm run render [-- --1080]           4K・60fps で out/video.mp4 に書き出し、音量をそろえる
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { amplify, readWav, writeWav } from "./audio.mjs";
import { findJumps, reviewText, reviewThumbnail } from "./review.mjs";
import { clock as shortClock } from "./timing.mjs";
import { reviewListing, writeListing } from "./youtube.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [mode, ...args] = process.argv.slice(2);
const out = path.join(root, "out");
const timeline = JSON.parse(await readFile(path.join(root, "src/timeline.json"), "utf8"));
const browserExecutable = process.env.REMOTION_BROWSER ?? null;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, "0")}`;
await mkdir(out, { recursive: true });

const serveUrl = await bundle({ entryPoint: path.join(root, "src/index.ts"), publicDir: path.join(root, "public") });
const puppeteerInstance = await openBrowser("chrome", { browserExecutable });
const common = { serveUrl, puppeteerInstance, browserExecutable };
const compose = async (id, inputProps) => ({ inputProps, composition: await selectComposition({ ...common, id, inputProps }) });

/** 画面が伝えてくる文字の位置を review で調べ、見つかった問題を表示する。 */
const inspect = (name, review) => ({ text }) => {
  if (!text.startsWith("INSPECT ")) return;
  for (const problem of review(JSON.parse(text.slice(8)))) console.warn(`  ! ${name} ${problem}`);
};

const sheet = async (times, labels, columns, output, zoom = null) => {
  const still = await compose("Sheet", { fps: 60, times, labels, columns, zoom });
  await renderStill({ ...common, ...still, frame: 0, output, imageFormat: "jpeg", jpegQuality: 90 });
  console.log(path.relative(root, output));
};

const stills = async (only) => {
  const dir = path.join(out, "stills");
  const targets = timeline.stages.filter((stage) => !only || stage.id === only);
  if (!targets.length) throw new Error(`図 "${only}" がありません`);
  if (!only) await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const main = await compose("Main", { fps: 60, inspect: true });
  for (const stage of targets) {
    const shots = Object.entries(stage.cues)
      .filter(([name]) => name !== "start")
      .sort((a, b) => a[1] - b[1])
      .map(([name, at], i) => ({ name: `${String(i + 1).padStart(2, "0")}-${name}`, time: stage.from + Math.min(at + 0.9, stage.duration - 0.4) }));
    for (const { name, time } of shots) {
      const output = path.join(dir, `${stage.id}-${name}.jpg`);
      const onBrowserLog = inspect(name, reviewText);
      await renderStill({ ...common, ...main, frame: Math.round(time * 60), output, imageFormat: "jpeg", jpegQuality: 90, onBrowserLog });
    }
    console.log(`out/stills/${stage.id}-*.jpg (${shots.length} 枚)`);
    for (let i = 0; i < shots.length; i += 12) {
      const part = shots.slice(i, i + 12);
      const output = path.join(dir, `_${stage.id}-${i / 12 + 1}.jpg`);
      await sheet(part.map((shot) => shot.time), part.map((shot) => `${shot.name} ${clock(shot.time)}`), 3, output);
    }
  }
};

const motion = async (...options) => {
  const [cue, seconds = 1.6] = options.filter((option) => !option.startsWith("--"));
  const [x, y, scale] = options.find((option) => option.startsWith("--zoom="))?.slice(7).split(",").map(Number) ?? [];
  const stage = timeline.stages.find((item) => cue in item.cues);
  const start = stage ? stage.from + stage.cues[cue] - 0.1 : Number(cue);
  if (cue === undefined || Number.isNaN(start)) throw new Error("合図の名前か、動画の先頭からの秒数を指定してください");
  await mkdir(path.join(out, "motion"), { recursive: true });
  const times = Array.from({ length: 24 }, (_, i) => Math.max(0, start + (i * Number(seconds)) / 24));
  await sheet(times, times.map(clock), 4, path.join(out, "motion", `${cue}${x === undefined ? "" : "-zoom"}.jpg`), x === undefined ? null : { x, y, scale: scale ?? 4 });
};

const youtube = async () => {
  const script = JSON.parse(await readFile(path.join(root, "script.json"), "utf8"));
  await writeListing(root, script, timeline);
  for (const problem of reviewListing(script, timeline)) console.warn(`  ! ${problem}`);
  const thumbnail = await compose("Thumbnail", { inspect: true });
  await renderStill({ ...common, ...thumbnail, output: path.join(out, "thumbnail.png"), scale: 2, onBrowserLog: inspect("サムネイル", reviewThumbnail) });
  const listing = await compose("Listing", { title: script.title, length: shortClock(timeline.duration) });
  await renderStill({ ...common, ...listing, output: path.join(out, "listing.png"), scale: 2 });
  for (const name of ["title.txt", "description.txt", "thumbnail.png", "listing.png"]) console.log(`out/${name}`);
};

const video = async ({ fps, scale, crf, output }) => {
  let shown = -1;
  await renderMedia({
    ...common,
    ...(await compose("Main", { fps, inspect: false })),
    codec: "h264",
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
};

const ffmpeg = (...params) => ["remotion", "ffmpeg", "-hide_banner", ...params];

const TARGET = -14; // YouTube が基準にしている音量（LUFS）
const CEILING = 10 ** (-2 / 20); // 圧縮で山が少し伸びる分を見込んだ上限

const loudness = (input) => {
  const { stderr } = spawnSync("npx", ffmpeg("-i", input, "-vn", "-af", "loudnorm=print_format=json", "-f", "null", "-"), { cwd: root, encoding: "utf8" });
  return JSON.parse(stderr.slice(stderr.lastIndexOf("{"), stderr.lastIndexOf("}") + 1));
};

/** 動画の音を取り出し、全体の音量を TARGET にそろえた WAV を作る。 */
const master = async (input) => {
  const file = path.join(out, "audio.wav");
  execFileSync("npx", ffmpeg("-y", "-v", "error", "-i", input, "-vn", "-ar", "48000", "-c:a", "pcm_s16le", file), { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
  const source = readWav(await readFile(file));
  const before = Number(loudness(file).input_i);
  let gain = TARGET - before;
  // 山を抑えた分だけ全体が少し下がるので、測り直して合わせる
  for (let i = 0; i < 2; i++) {
    await writeFile(file, writeWav(amplify(source, 10 ** (gain / 20), CEILING)));
    gain += TARGET - Number(loudness(file).input_i);
  }
  return { file, before };
};

/** 下書きを小さな白黒の画面に直し、1 コマだけ急に変わった場所を探す。 */
const jumps = (input) => {
  const [width, height, fps] = [192, 108, 30];
  const { stdout, status } = spawnSync("npx", ffmpeg("-v", "error", "-i", input, "-an", "-vf", `scale=${width}:${height}`, "-pix_fmt", "gray", "-c:v", "rawvideo", "-f", "image2pipe", "-"), {
    cwd: root,
    stdio: ["ignore", "pipe", "inherit"],
    maxBuffer: 2 ** 30,
  });
  if (status !== 0 || stdout.length < width * height) throw new Error("下書きを読めず、コマの飛びを調べられませんでした");
  const found = findJumps(stdout, { width, height, fps });
  console.log(found.length ? "1 コマで変わった場所（意図した切り替えでなければ直す）" : "コマの飛びは見つかりません");
  const places = Map.groupBy(found, ({ x, y }) => `x=${x * 10} y=${y * 10}`);
  for (const [place, hits] of places) console.log(`  ${place} 広さ${Math.max(...hits.map((hit) => hit.size))} ${hits.length}回: ${hits.slice(0, 6).map((hit) => clock(hit.time)).join(" ")}${hits.length > 6 ? " …" : ""}`);
};

try {
  if (mode === "stills") await stills(args[0]);
  else if (mode === "motion") await motion(...args);
  else if (mode === "youtube") await youtube();
  else if (mode === "draft") {
    const output = path.join(out, "draft.mp4");
    await video({ fps: 30, scale: 0.5, crf: 23, output });
    jumps(output);
    console.log("out/draft.mp4");
  } else if (mode === "video") {
    if (timeline.silent) throw new Error("音声がありません。npm run voice を実行してください（下書きは npm run draft）");
    const raw = path.join(out, "raw.mp4");
    await video({ fps: 60, scale: args.includes("--1080") ? 1 : 2, crf: 16, output: raw });
    const { file, before } = await master(raw);
    const params = ["-y", "-v", "error", "-i", raw, "-i", file, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart"];
    execFileSync("npx", ffmpeg(...params, path.join(out, "video.mp4")), { cwd: root, stdio: ["ignore", "ignore", "inherit"] });
    await rm(raw);
    await rm(file);
    const after = loudness(path.join(out, "video.mp4"));
    console.log(`音量 ${before} → ${after.input_i} LUFS、最大 ${after.input_tp} dBTP`);
    console.log("out/video.mp4");
  } else throw new Error("stills、motion、draft、youtube、video のどれかを指定してください");
} finally {
  await puppeteerInstance.close({ silent: true });
}
