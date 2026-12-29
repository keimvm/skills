#!/usr/bin/env node
import { cp, mkdir, readdir, rename } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

if (process.argv.length !== 3 || !process.argv[2] || process.argv[2].startsWith("-")) {
  throw new Error("使い方: node new-video.mjs <空の作成先>");
}
const dest = path.resolve(process.argv[2]);
const src = fileURLToPath(new URL("../assets/template", import.meta.url));
if (dest === src || dest.startsWith(src + path.sep)) throw new Error("見本の外に作成してください");
await mkdir(dest, { recursive: true });
if ((await readdir(dest)).length) throw new Error("空のフォルダを指定してください");
await cp(src, dest, { recursive: true, force: false });
await rename(path.join(dest, "gitignore"), path.join(dest, ".gitignore"));
await mkdir(path.join(dest, "media"));
console.log(dest);
