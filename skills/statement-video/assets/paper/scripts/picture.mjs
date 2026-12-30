import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { pipeline } from "node:stream/promises";
import { Worker, isMainThread, workerData } from "node:worker_threads";
import { hash } from "./media.mjs";
import { fps } from "./timeline.mjs";
import { storyboard } from "./storyboard.mjs";
import { propsFor, stateAt } from "../src/motion.mjs";
import { fonts, page } from "../src/ink.mjs";
import { draw, thumbnail } from "../src/scenes.mjs";

async function encode(canvas, props, crf, dest) {
  const { width, height } = canvas;
  const color = "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p," +
    "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv";
  const child = spawn("ffmpeg", ["-nostdin", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgba",
    "-s", width + "x" + height, "-framerate", String(fps), "-i", "pipe:0", "-vf", color, "-an",
    "-c:v", "libx264", "-crf", crf, "-preset", width > 960 ? "fast" : "veryfast",
    "-threads", width > 960 ? "5" : "2", "-g", "240", dest],
    { stdio: ["pipe", "ignore", "inherit"] });
  const ended = once(child, "close");
  // 同じキャンバスに次の絵を描く。FFmpeg が読み取るまでバッファの内容を変えない。
  async function* frames() {
    for (let i = 0; i < props.frames; i++) {
      draw(canvas, stateAt(props, i, fps));
      yield Buffer.from(canvas.data());
    }
  }
  try {
    await pipeline(frames(), child.stdin);
    const [code] = await ended;
    if (code !== 0) throw new Error("FFmpeg " + code);
  } catch (error) {
    child.kill();
    await ended.catch(() => {});
    throw new Error(props.id + " / " + error.message, { cause: error });
  }
}

// 各ワーカーは専用のキャンバスと一時ファイルを使い、成功したカットだけを残す。
async function renderBatch({ width, crf, folder, jobs }) {
  const canvas = page(width);
  for (const { scene, timing, props, dest, index } of jobs) {
    const temp = folder + "/cut-" + index + ".mp4";
    await encode(canvas, props, crf, temp);
    renameSync(temp, dest);
    storyboard(dest, folder, timing, scene);
    console.log(scene.id, "描画");
  }
}

if (!isMainThread && workerData?.paperBatch) await renderBatch(workerData.paperBatch);

async function renderCuts(pending, width, crf, folder) {
  const defaultJobs = Math.max(1, Math.min(width > 960 ? 2 : 6, Math.floor(availableParallelism() / (width > 960 ? 6 : 2))));
  const jobs = Number(process.env.FILM_JOBS ?? defaultJobs);
  if (!Number.isInteger(jobs) || jobs < 1 || jobs > 8) throw new Error("FILM_JOBS は 1〜8 の整数です");
  if (!pending.length) return;
  if (jobs === 1 || pending.length === 1) return renderBatch({ width, crf, folder, jobs: pending });
  // 長いカットを先に配る。結合の順序は常に元の台本で決める。
  const batches = Array.from({ length: Math.min(jobs, pending.length) }, () => ({ jobs: [], frames: 0 }));
  for (const job of pending.sort((a, b) => b.props.frames - a.props.frames)) {
    const batch = batches.reduce((a, b) => a.frames <= b.frames ? a : b);
    batch.jobs.push(job);
    batch.frames += job.props.frames;
  }
  const results = await Promise.allSettled(batches.map(async batch => {
    const paperBatch = { width, crf, folder, jobs: batch.jobs };
    const worker = new Worker(new URL(import.meta.url), { workerData: { paperBatch } });
    const [code] = await once(worker, "exit");
    if (code !== 0) throw new Error("描画ワーカーの終了コード " + code);
  }));
  // 他のカットが書き込み中のまま、呼び出し側で一時フォルダを消さない。
  const failed = results.find(r => r.status === "rejected");
  if (failed) throw failed.reason;
}

export async function picture(script, timings, width, folder, { excerpt = false, compact = false, silent = false } = {}) {
  const crf = compact ? "25" : "16";
  const read = file => readFileSync(file, "utf8");
  const version = hash(fps, fonts, read("package.json"), read("scripts/picture.mjs"),
    readdirSync("src", { recursive: true }).filter(f => f.endsWith(".mjs")).sort().map(f => [f, read("src/" + f)]));
  const cuts = [], pending = [];
  mkdirSync(folder + "/storyboard");
  for (const [i, scene] of script.scenes.entries()) {
    const props = propsFor(scene, timings[i]);
    if (!silent && !excerpt && script.voicevox && i === script.scenes.length - 1) props.credit = "VOICEVOX:" + script.voicevox.name;
    const key = hash(version, width, crf, props);
    const dest = ".cache/video/" + key + ".mp4";
    if (existsSync(dest)) storyboard(dest, folder, timings[i], scene);
    else pending.push({ scene, timing: timings[i], props, dest, index: i });
    cuts.push("file '../video/" + key + ".mp4'\nduration " + (props.frames / fps).toFixed(6));
    if (!excerpt && scene.id === script.thumbnail.scene) {
      const canvas = page(width);
      const frame = Math.ceil(timings[i].lines[0].start * fps);
      thumbnail(canvas, stateAt(props, frame, fps), script.thumbnail.lines);
      writeFileSync(folder + "/thumbnail.png", canvas.toBuffer("image/png"));
    }
  }
  console.log("新規カット", pending.length, "再利用", timings.length - pending.length);
  await renderCuts(pending, width, crf, folder);
  writeFileSync(folder + "/cuts.txt", cuts.join("\n") + "\n");
}
