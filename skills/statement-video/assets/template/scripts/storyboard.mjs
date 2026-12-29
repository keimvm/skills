import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { revealSeconds } from "../src/motion.mjs";
import { ffmpeg, hash, selectFrames } from "./media.mjs";
import { fps } from "./timeline.mjs";

const recipe = hash(readFileSync(new URL(import.meta.url), "utf8"));

// 場面内の全合図のサンプルを一度のデコードで取り出す。1枚の元コマを複数の合図で使える。
export function storyboard(file, folder, timing, scene) {
  const prefix = folder + "/storyboard/" + timing.id;
  const last = timing.frames - 1;
  let frame = Math.min(last, Math.round(0.7 * fps));
  const rows = [];
  for (const [name, at] of Object.entries(timing.marks)) {
    const seconds = scene.move?.at === name ? scene.move.seconds : revealSeconds;
    const before = Math.max(0, Math.floor(at * fps) - 1);
    const after = Math.min(last, Math.ceil((at + seconds) * fps) + 1);
    frame = Math.max(frame, after);
    if (after - before >= 2) rows.push({ path: prefix + "." + name + ".jpg",
      frames: [before, Math.floor((before + after) / 2), after] });
  }
  rows.push({ path: prefix + ".jpg", frames: [frame] });
  // 映像のキャッシュと同じ寿命。合図の位置や一覧の作り方が変われば取り直す。
  const { size, mtimeMs } = statSync(file);
  const cache = ".cache/storyboard/" + hash(recipe, file, size, mtimeMs,
    rows.map(r => [r.path.slice(prefix.length), r.frames]));
  const stored = row => cache + "/frame" + row.path.slice(prefix.length);
  if (rows.every(row => existsSync(stored(row)))) {
    for (const row of rows) copyFileSync(stored(row), row.path);
    return frame;
  }
  const selected = [...new Set(rows.flatMap(r => r.frames))].sort((a, b) => a - b);
  const filters = ["[0:v]" + selectFrames(selected) + ",split=" + rows.length + rows.map((_, i) => "[s" + i + "]").join("")];
  const outputs = [];
  for (const [i, { path, frames }] of rows.entries()) {
    const scale = frames.length === 1 ? "scale=960:540" : "scale=512:288,tile=3x1";
    filters.push("[s" + i + "]" + selectFrames(frames.map(f => selected.indexOf(f))) + "," + scale + "[o" + i + "]");
    outputs.push("-map", "[o" + i + "]", "-frames:v", "1", "-q:v", "2", path);
  }
  ffmpeg(["-i", file, "-filter_complex", filters.join(";"), ...outputs]);
  mkdirSync(cache, { recursive: true });
  for (const row of rows) {
    if (!existsSync(row.path)) throw new Error("確認画像がありません " + row.path);
    copyFileSync(row.path, stored(row));
  }
  return frame;
}
