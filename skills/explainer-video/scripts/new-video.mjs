#!/usr/bin/env node
// 使い方: node new-video.mjs <作成先フォルダ>
import { cp, mkdir, readdir, rename } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const target = process.argv[2];
if (!target) {
  console.error("使い方: node new-video.mjs <作成先フォルダ>");
  process.exit(1);
}
const template = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../assets/template");
const dest = path.resolve(target);
await mkdir(dest, { recursive: true });
if ((await readdir(dest)).length) {
  console.error(`${dest} は空ではありません。別のフォルダを指定してください`);
  process.exit(1);
}
await cp(template, dest, { recursive: true });
await rename(path.join(dest, "gitignore"), path.join(dest, ".gitignore"));
console.log(`${dest} を作りました。続けて npm install を実行してください`);
