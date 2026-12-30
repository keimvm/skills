#!/usr/bin/env node
// 全画面の変化と、字幕を送っただけの箇所を区別する。得点化や自動の合否判定はしない。
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { statSync } from "node:fs";
import { basename, resolve } from "node:path";

const hz = 5, pixels = 160 * 72;
const time = s => [Math.floor(s / 60), Math.floor(s % 60)].map(n => String(n).padStart(2, "0")).join(":");
const percent = (n, count) => (100 * n / count).toFixed(1) + "%";

async function changes(file) {
  // 長尺でも保持するのは直前の縮小画像と各区間の変化量だけ。
  const proc = spawn("ffmpeg", ["-nostdin", "-v", "error", "-xerror", "-i", file, "-map", "0:v:0", "-an",
    "-vf", "fps=" + hz + ",scale=160:90:flags=area,format=gray,crop=160:72:0:0", "-f", "rawvideo", "pipe:1"],
    { stdio: ["ignore", "pipe", "inherit"] });
  const done = once(proc, "close");
  const deltas = [];
  let previous, pending = Buffer.alloc(0);
  for await (const bytes of proc.stdout) {
    const block = pending.length ? Buffer.concat([pending, bytes]) : bytes;
    let i = 0;
    for (; i + pixels <= block.length; i += pixels) {
      const next = block.subarray(i, i + pixels);
      if (previous) {
        let changed = 0;
        for (let j = 0; j < pixels; j++) if (Math.abs(next[j] - previous[j]) >= 12) changed++;
        deltas.push(changed / pixels);
      }
      previous = next;
    }
    pending = block.subarray(i);
  }
  if ((await done)[0] !== 0 || pending.length || !deltas.length) throw new Error("映像を読み取れません " + file);
  return deltas;
}

function summarize(deltas, title, start = 0, end = Infinity) {
  const from = Math.round(start * hz), to = Math.round(end * hz);
  const part = deltas.slice(from, to - 1);
  if (!part.length) return;
  const fraction = f => percent(part.filter(f).length, part.length);
  // 各章の最長箇所を一つ出す。前章からの切り替わりは数えない。
  let span = 0, longest = 0, position;
  for (const [i, area] of part.entries()) {
    span = area < 0.01 ? span + 1 : 0;
    if (span > longest) {
      longest = span;
      position = (from + i + 1 - span) / hz;
    }
  }
  const hold = longest ? time(position) + " 付近から " + (longest / hz).toFixed(1) + " 秒" : "なし";
  const label = title.replaceAll(/[\r\n|]/g, " ");
  console.log("| " + [label, fraction(x => x < 0.01), fraction(x => x >= 0.05), hold].join(" | ") + " |");
}

const files = process.argv.slice(2);
if (!files.length) throw new Error("使い方: node rhythm.mjs 試作.mp4 [参考映像.mp4 ...]");
console.log("# 画面の変化を見直す位置\n\n160×90 に縮小し、下部20%を除いた画面を0.2秒ごとに比較。" +
  "明るさが256段階で12以上変わった画素の面積別に、区間数の割合を表示します。\n" +
  "カット、明滅、カメラ移動も含みます。両列の間の範囲は省略。読み取りや余韻のために絵を保つ箇所もあります。");
for (const name of files) {
  const file = resolve(name);
  if (!statSync(file).isFile()) throw new Error("手元の動画ファイルを指定してください " + name);
  const { chapters } = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_chapters", "-of", "json", file]));
  const data = await changes(file);
  console.log("\n## " + basename(file) + "\n\n| 範囲 | 変化が1%未満 | 変化が5%以上 | 1%未満が最も長く続く所 |\n|---|---:|---:|---|");
  summarize(data, "全編");
  for (const ch of chapters ?? []) {
    summarize(data, time(+ch.start_time) + " " + (ch.tags?.title ?? ""), +ch.start_time, +ch.end_time);
  }
}
