// 書き出し済みの版を固定する。制作フォルダ、音声キャッシュ、投稿記録はコピーしない。
import assert from "node:assert/strict";
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileHash } from "./media.mjs";

const [target, mode, ...extra] = process.argv.slice(2);
assert(target && !target.startsWith("-") && [undefined, "--final", "--excerpt"].includes(mode) && !extra.length,
  "npm run deliver -- <新しい保存先> [--final | --excerpt]");
const from = mode === "--final" ? "out" : mode === "--excerpt" ? "out/excerpt" : "out/preview";
const dest = resolve(target);
const timeline = JSON.parse(readFileSync(join(from, "timeline.json")));
const names = ["video.mp4", "review.html", "script.md", "captions.srt", "timeline.json", "review.md"];
if (!timeline.excerpt) names.push("title.txt", "description.txt", "thumbnail.png");
if (mode === "--final" && existsSync("out/upload.json")) names.push("upload.json");
const hashes = names.map(name => fileHash(join(from, name)));
mkdirSync(dest);
try {
  for (const [i, name] of names.entries()) {
    const dst = join(dest, name);
    copyFileSync(join(from, name), dst, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
    assert.equal(fileHash(dst), hashes[i], "コピー中に内容が変わりました " + name);
  }
  writeFileSync(join(dest, "SHA256SUMS.txt"), names.map((name, i) => hashes[i] + "  " + name + "\n").join(""));
  const size = statSync(join(dest, "video.mp4")).size;
  console.log(join(dest, "video.mp4"), timeline.duration.toFixed(2) + " 秒", (size / 1e6).toFixed(2) + " MB");
} catch (error) {
  rmSync(dest, { recursive: true, force: true });
  throw error;
}
