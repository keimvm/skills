// npm run stills [-- <scene-id>]  合図ごとの静止画を out/stills/ に書き出す
// npm run render                  動画を out/video.mp4 に書き出し、音量を YouTube 向けにそろえる
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [mode, only] = process.argv.slice(2);
const out = path.join(root, "out");
const timeline = JSON.parse(await readFile(path.join(root, "src/timeline.json"), "utf8"));
const browserExecutable = process.env.REMOTION_BROWSER ?? null;
await mkdir(out, { recursive: true });

const serveUrl = await bundle({ entryPoint: path.join(root, "src/index.ts"), publicDir: path.join(root, "public") });
const composition = await selectComposition({ serveUrl, id: "Main", browserExecutable });

if (mode === "stills") {
  const dir = path.join(out, "stills");
  const targets = timeline.scenes.filter((scene) => !only || scene.id === only);
  if (!targets.length) throw new Error(`シーン "${only}" がありません`);
  if (!only) await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  for (const scene of targets) {
    const settle = Math.round(timeline.fps * 0.7);
    const shots = Object.entries(scene.cues)
      .filter(([name]) => name !== "start")
      .sort((a, b) => a[1] - b[1]);
    for (const [i, [name, at]] of shots.entries()) {
      const frame = scene.from + Math.min(at + settle, scene.duration - 1);
      const file = `${scene.id}-${String(i + 1).padStart(2, "0")}-${name}.jpg`;
      await renderStill({ serveUrl, composition, frame, output: path.join(dir, file), imageFormat: "jpeg", scale: 0.5, browserExecutable });
      console.log(`out/stills/${file}`);
    }
  }
} else if (mode === "video") {
  const raw = path.join(out, "raw.mp4");
  let shown = -1;
  await renderMedia({
    serveUrl,
    composition,
    codec: "h264",
    crf: 18,
    pixelFormat: "yuv420p",
    colorSpace: "bt709",
    outputLocation: raw,
    browserExecutable,
    onProgress: ({ progress }) => {
      const step = Math.floor(progress * 10);
      if (step > shown) console.log(`${(shown = step) * 10}%`);
    },
  });
  const final = path.join(out, timeline.silent ? "silent-preview.mp4" : "video.mp4");
  const audio = timeline.silent ? ["-c:a", "copy"] : ["-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "192k"];
  execFileSync("npx", ["remotion", "ffmpeg", "-y", "-i", raw, "-c:v", "copy", ...audio, "-movflags", "+faststart", final], {
    cwd: root,
    stdio: ["ignore", "ignore", "inherit"],
  });
  await rm(raw);
  console.log(path.relative(root, final));
} else {
  throw new Error("stills か video を指定してください");
}
