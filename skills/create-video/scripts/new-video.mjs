#!/usr/bin/env node
import { cp, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [target, option, ...extra] = process.argv.slice(2);
const canvas = option !== "--3d";
if (!target || target.startsWith("-") || ![undefined, "--3d"].includes(option) || extra.length) {
  throw new Error("使い方: node new-video.mjs <空の作成先> [--3d]");
}
const dest = path.resolve(target);
const assets = fileURLToPath(new URL("../assets/", import.meta.url));
const src = path.join(assets, "template");
if (dest === path.resolve(assets) || dest.startsWith(assets)) throw new Error("見本の外に作成してください");
await mkdir(dest, { recursive: true });
if ((await readdir(dest)).length) throw new Error("空のフォルダを指定してください");

// 声、時刻、合成、検査は共通。映像に使うファイルだけを切り替える。
const visuals = new Set(["script.json", "sets", "src", "scripts/scene.py", "scripts/picture.mjs", "scripts/visual.mjs"]);
await cp(src, dest, { recursive: true, force: false,
  filter: file => !canvas || !visuals.has(path.relative(src, file).split(path.sep).join("/")) });
if (canvas) {
  await cp(path.join(assets, "paper"), dest, { recursive: true, force: false });
  const file = path.join(dest, "package.json");
  const manifest = JSON.parse(await readFile(file, "utf8"));
  manifest.dependencies = { "@napi-rs/canvas": "1.2.1" };
  manifest.scripts.stills = "node scripts/stills.mjs";
  await writeFile(file, JSON.stringify(manifest, null, 2) + "\n");
}
await rename(path.join(dest, "gitignore"), path.join(dest, ".gitignore"));
await mkdir(path.join(dest, "media"));
console.log(dest);
