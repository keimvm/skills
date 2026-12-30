import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { pipeline } from "node:stream/promises";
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
    "-c:v", "libx264", "-crf", crf, "-preset", width > 960 ? "fast" : "veryfast", "-g", "240", dest],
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

export async function picture(script, timings, width, folder, { excerpt = false, compact = false, silent = false } = {}) {
  const crf = compact ? "25" : "16";
  const read = file => readFileSync(file, "utf8");
  const version = hash(fps, fonts, read("package.json"), read("scripts/picture.mjs"),
    readdirSync("src", { recursive: true }).filter(f => f.endsWith(".mjs")).sort().map(f => [f, read("src/" + f)]));
  const canvas = page(width);
  const cuts = [];
  mkdirSync(folder + "/storyboard");
  for (const [i, scene] of script.scenes.entries()) {
    const props = propsFor(scene, timings[i]);
    if (!silent && !excerpt && script.voicevox && i === script.scenes.length - 1) props.credit = "VOICEVOX:" + script.voicevox.name;
    const key = hash(version, width, crf, props);
    const dest = ".cache/video/" + key + ".mp4";
    console.log((i + 1) + "/" + timings.length, scene.id, existsSync(dest) ? "再利用" : "描画");
    if (!existsSync(dest)) {
      await encode(canvas, props, crf, folder + "/cut.mp4");
      renameSync(folder + "/cut.mp4", dest);
    }
    cuts.push("file '../video/" + key + ".mp4'\nduration " + (props.frames / fps).toFixed(6));
    storyboard(dest, folder, timings[i], scene);
    if (!excerpt && scene.id === script.thumbnail.scene) {
      const frame = Math.ceil(timings[i].lines[0].start * fps);
      thumbnail(canvas, stateAt(props, frame, fps), script.thumbnail.lines);
      writeFileSync(folder + "/thumbnail.png", canvas.toBuffer("image/png"));
    }
  }
  writeFileSync(folder + "/cuts.txt", cuts.join("\n") + "\n");
}
