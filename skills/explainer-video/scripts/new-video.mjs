#!/usr/bin/env node
// 使い方: node new-video.mjs <作成先フォルダ> [--example=ticket]
import { cp, mkdir, readdir, rename } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const { values, positionals } = parseArgs({ options: { example: { type: "string" } }, allowPositionals: true });
const [target] = positionals;
if (positionals.length !== 1 || !target || (values.example !== undefined && values.example !== "ticket")) {
  console.error("使い方: node new-video.mjs <作成先フォルダ> [--example=ticket]");
  process.exit(1);
}
const assets = fileURLToPath(new URL("../assets/", import.meta.url));
const template = path.join(assets, "template");
const dest = path.resolve(target);
await mkdir(dest, { recursive: true });
if ((await readdir(dest)).length) {
  console.error(`${dest} は空ではありません。別のフォルダを指定してください`);
  process.exit(1);
}
// 台本・図・サムネイルだけを題材ごとに入れ替え、描画や音声の仕組みは共有する。
const separate = new Set(["script.json", path.join("src", "stages"), path.join("src", "Thumbnail.tsx")]);
await cp(template, dest, { recursive: true, filter: (file) => !values.example || !separate.has(path.relative(template, file)) });
if (values.example) await cp(path.join(assets, "examples", values.example), dest, { recursive: true });
await rename(path.join(dest, "gitignore"), path.join(dest, ".gitignore"));
console.log(`${dest} を作りました。続けて npm install を実行してください`);
