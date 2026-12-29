import { execFileSync } from "node:child_process";
import { existsSync, linkSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderFrames, renderStill, selectComposition } from "@remotion/renderer";
import { blender, ffmpeg, hash } from "./media.mjs";
import { fps } from "./timeline.mjs";
import { changes, revealSeconds } from "../src/motion.mjs";

const source = file => readFileSync(file, "utf8");

function plateFor(scene, timing, width, folder) {
  const job = { set: scene.set, view: scene.view, width, fps, cycles: width === 3840 && scene.engine === "cycles",
    count: scene.move ? Math.max(2, 1 + Math.round(scene.move.seconds * fps)) : 1 };
  const key = hash(job, source("scripts/scene.py"), source("sets/" + scene.set + ".py"));
  const dest = ".cache/plates/" + key;
  if (!existsSync(dest)) {
    const temp = path.resolve(folder, "frames");
    mkdirSync(temp);
    const file = path.resolve(folder, "blender.json");
    writeFileSync(file, JSON.stringify({ ...job, folder: temp }));
    execFileSync(blender, ["--background", "--factory-startup", "--disable-autoexec", "--python-exit-code", "1",
      "--python", "scripts/scene.py", "--", file], { stdio: ["ignore", "inherit", "inherit"] });
    for (let i = 1; i <= job.count; i++) {
      if (!existsSync(path.join(temp, String(i).padStart(4, "0") + ".png"))) throw new Error(scene.id + " / フレームが不足");
    }
    renameSync(temp, dest);
  }
  return { key, count: job.count, at: scene.move ? timing.marks[scene.move.at] : 0 };
}

// 同じ字幕と静止画が続く間は、先頭の1枚を再利用する。
async function drawCut(options, folder, dest) {
  const count = options.composition.durationInFrames;
  const frames = changes(options.inputProps, count, fps);
  const outputDir = path.resolve(folder, "images");
  mkdirSync(outputDir);
  await renderFrames({ ...options, outputDir, frames, imageFormat: "png", muted: true,
    concurrency: 3, onStart() {}, onFrameUpdate() {} });
  const files = readdirSync(outputDir).filter(s => s.endsWith(".png")).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  if (files.length !== frames.length) throw new Error("合成フレームが不足しています");
  if (files.length > 1) {
    const first = readFileSync(path.join(outputDir, files[0]));
    if (files.slice(1).every(file => first.equals(readFileSync(path.join(outputDir, file))))) {
      throw new Error("字幕や動きの合図があるのに画面が変化していません");
    }
  }
  let index = 0;
  for (let i = 0; i < count; i++) {
    if (i === frames[index + 1]) index++;
    linkSync(path.join(outputDir, files[index]), path.join(outputDir, i + ".png"));
  }
  const colors = "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p," +
    "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv";
  ffmpeg(["-framerate", String(fps), "-i", outputDir + "/%d.png", "-vf", colors, "-c:v", "libx264", "-crf", "16",
    "-preset", "veryfast", folder + "/cut.mp4"]);
  renameSync(folder + "/cut.mp4", dest);
  rmSync(outputDir, { recursive: true });
}

function storyboard(file, folder, timing, scene) {
  const prefix = folder + "/storyboard/" + timing.id;
  const last = timing.frames - 1;
  let frame = Math.min(last, Math.round(0.7 * fps));
  for (const [name, at] of Object.entries(timing.marks)) {
    const seconds = scene.move?.at === name ? scene.move.seconds : revealSeconds;
    const before = Math.max(0, Math.floor(at * fps) - 1);
    const after = Math.min(last, Math.ceil((at + seconds) * fps) + 1);
    const middle = Math.floor((before + after) / 2);
    frame = Math.max(frame, after);
    if (after - before < 2) continue;
    const select = "select='eq(n," + before + ")+eq(n," + middle + ")+eq(n," + after + ")'";
    ffmpeg(["-i", file, "-vf", select + ",scale=512:288,tile=3x1", "-frames:v", "1", "-q:v", "2",
      prefix + "." + name + ".jpg"]);
  }
  ffmpeg(["-ss", String(frame / fps), "-i", file, "-frames:v", "1", "-vf", "scale=960:540",
    "-q:v", "2", prefix + ".jpg"]);
  return frame;
}

export async function picture(script, timings, width, folder) {
  const props = script.scenes.map((scene, i) => {
    const { lines, marks } = timings[i];
    return { lines, marks, ...(scene.set ? { plate: plateFor(scene, timings[i], width, folder), focus: scene.focus } : { graphic: scene.graphic }) };
  });
  const version = hash(fps, source("package.json"), source("scripts/picture.mjs"),
    readdirSync("src", { recursive: true, withFileTypes: true }).filter(f => f.isFile())
      .map(f => [f.name, source(path.join(f.parentPath, f.name))]));
  const serveUrl = await bundle({ entryPoint: path.resolve("src/index.jsx"), publicDir: path.resolve(".cache/plates"),
    symlinkPublicDir: true, outDir: path.resolve(folder, "bundle") });
  const browserExecutable = process.env.REMOTION_BROWSER ?? null;
  const browser = await openBrowser("chrome", { browserExecutable });
  try {
    const shared = { serveUrl, browserExecutable, puppeteerInstance: browser };
    const base = await selectComposition({ ...shared, id: "Shot" });
    const cuts = [];
    mkdirSync(folder + "/storyboard");
    for (const [i, timing] of timings.entries()) {
      const inputProps = props[i];
      const composition = { ...base, props: inputProps, durationInFrames: timing.frames };
      const options = { ...shared, composition, inputProps, scale: width / base.width };
      const key = hash(version, width, timing.frames, inputProps);
      const dest = ".cache/video/" + key + ".mp4";
      console.log((i + 1) + "/" + timings.length, timing.id, existsSync(dest) ? "再利用" : "描画");
      if (!existsSync(dest)) await drawCut(options, folder, dest);
      cuts.push("file '../video/" + key + ".mp4'\nduration " + (timing.frames / fps).toFixed(6));
      const frame = storyboard(dest, folder, timing, script.scenes[i]);
      if (timing.id === script.thumbnail.scene) {
        const cover = { ...inputProps, cover: script.thumbnail.lines };
        await renderStill({ ...options, composition: { ...composition, props: cover }, inputProps: cover,
          frame, imageFormat: "png", output: folder + "/thumbnail.png" });
      }
    }
    writeFileSync(folder + "/cuts.txt", cuts.join("\n") + "\n");
  } finally {
    await browser.close({ silent: true });
    rmSync(serveUrl, { recursive: true, force: true });
  }
}
