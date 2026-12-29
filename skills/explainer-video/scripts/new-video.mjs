#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { cp, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { thumbnailStarter } from "../assets/template/scripts/project.mjs";

const { values, positionals } = parseArgs({ options: { example: { type: "string" }, install: { type: "boolean" } }, allowPositionals: true });
const [target] = positionals;
const assets = fileURLToPath(new URL("../assets/", import.meta.url));
const template = path.join(assets, "template");
const examples = path.join(assets, "examples");
const diagrams = (await readdir(examples)).filter((f) => f.endsWith(".tsx")).map((f) => path.basename(f, ".tsx"));
const { example } = values;
const ticket = example === "ticket";
if (positionals.length !== 1 || !target || (example !== undefined && !ticket && !diagrams.includes(example))) {
  console.error(`使い方: node new-video.mjs <作成先フォルダ> [--install] [--example=ticket|${diagrams.join("|")}]`);
  process.exit(1);
}
const dest = path.resolve(target);
await mkdir(dest, { recursive: true });
if ((await readdir(dest)).length) {
  console.error(`${dest} は空ではありません。別のフォルダを指定してください`);
  process.exit(1);
}
// 台本・図・サムネイルだけを題材ごとに入れ替える。
const separate = new Set(["script.json", path.join("src", "stages"), path.join("src", "Thumbnail.tsx")]);
await cp(template, dest, { recursive: true, filter: (file) => !example || !separate.has(path.relative(template, file)) });
if (ticket) {
  await cp(path.join(examples, example), dest, { recursive: true });
} else if (example) {
  const source = await readFile(path.join(examples, `${example}.tsx`), "utf8");
  const lines = source.match(/^\/\/ 台本例　(.+)$/m)?.[1];
  if (!lines) throw new Error(`${example} に台本例がありません`);
  const { voice } = JSON.parse(await readFile(path.join(template, "script.json"), "utf8"));
  const title = `図の作例（${example}）`;
  const script = { title, voice, scenes: [{ id: "demo", stage: "main", title, numbered: false, lines }] };
  await writeFile(path.join(dest, "script.json"), JSON.stringify(script, null, 2) + "\n");
  await mkdir(path.join(dest, "src/stages"));
  await writeFile(path.join(dest, "src/stages/Diagram.tsx"), source);
  await writeFile(path.join(dest, "src/Thumbnail.tsx"), thumbnailStarter);
}
await rename(path.join(dest, "gitignore"), path.join(dest, ".gitignore"));
if (values.install) {
  execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["install"], { cwd: dest, stdio: "inherit", shell: process.platform === "win32" });
}
console.log(`${dest} を作りました。${values.install ? "" : "続けて npm install を実行してください"}`);
