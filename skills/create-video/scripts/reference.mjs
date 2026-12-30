#!/usr/bin/env node
// 公開ページにあるシーク用の画像だけを保存する。音声・動画配信 URL や認証情報は扱わない。
import assert from "node:assert/strict";
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

export function videoId(link) {
  const u = new URL(link);
  const host = u.hostname.replace(/^(?:www|m|music)\./, "");
  const [, kind, value] = u.pathname.split("/");
  const id = host === "youtu.be" ? kind : host === "youtube.com" || host === "youtube-nocookie.com"
    ? kind === "watch" ? u.searchParams.get("v") : ["shorts", "embed", "live"].includes(kind) ? value : null
    : null;
  assert(/^https?:$/.test(u.protocol) && /^[\w-]{11}$/.test(id), "YouTube の動画リンクを指定してください");
  return id;
}

function chapters(description, duration) {
  const out = [];
  for (const row of description.split("\n")) {
    const m = /^\s*(?:(\d+):)?(\d{1,2}):([0-5]\d)\s+(.+)/.exec(row);
    if (!m) continue;
    const start = (Number(m[1] ?? 0) * 60 + Number(m[2])) * 60 + Number(m[3]);
    const title = m[4].trim().replace(/^[-–—|｜]\s*/, "");
    if (title && start < duration && start > (out.at(-1)?.start ?? -1)) out.push({ start, title });
  }
  return out;
}

function storyboard(spec, duration) {
  if (typeof spec !== "string") return;
  const [base, ...levels] = spec.split("|");
  if (!URL.canParse(base)) return;
  return levels.map((raw, level) => {
    const [w, h, count, columns, rows, ms] = raw.split("#").slice(0, 6).map(Number);
    const [, , , , , , name, signature] = raw.split("#");
    const step = ms ? ms / 1000 : duration / count;
    return { base, level, w, h, count, columns, rows, step, name, signature };
  }).filter(s => [s.w, s.h, s.count, s.columns, s.rows].every(x => Number.isSafeInteger(x) && x > 0)
      && s.name && Number.isFinite(s.step) && s.step > 0 && Math.ceil(s.count / (s.rows * s.columns)) <= 100)
    .sort((a, b) => b.w - a.w)[0];
}

async function get(url) {
  const r = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(15000) });
  assert(r.ok, "HTTP " + r.status);
  return r;
}

export async function reference(link, dir) {
  const id = videoId(link);
  const url = "https://www.youtube.com/watch?v=" + id;
  await mkdir(dir, { recursive: true });
  assert(!(await readdir(dir)).length, "参考画像の保存先には空のフォルダを指定してください");
  let player;
  try {
    const html = await (await get(url)).text();
    const data = html.split("ytInitialPlayerResponse = ")[1]?.split(";</script>")[0];
    if (data) player = JSON.parse(data);
  } catch { /* ページの形式が違う場合は公開メタデータだけを取得する。 */ }
  const info = player?.videoDetails;
  if (info) assert.equal(info.videoId, id);
  const meta = info ?? await (await get("https://www.youtube.com/oembed?url=" + encodeURIComponent(url) + "&format=json")).json();
  const duration = Number(info?.lengthSeconds) || null;
  const result = { url, title: meta.title, author: meta.author ?? meta.author_name, duration,
    chapters: chapters(info?.shortDescription ?? "", duration), sheets: [] };
  async function image(src, name) {
    const u = new URL(src);
    if (!/^https:\/\/i\d*\.ytimg\.com$/.test(u.origin) || !u.pathname.includes("/" + id + "/")) return false;
    let data;
    try {
      const r = await get(u);
      if (!r.headers.get("content-type")?.startsWith("image/jpeg")) return false;
      data = Buffer.from(await r.arrayBuffer());
      if (data.length < 4 || data.readUInt16BE(0) !== 0xffd8) return false;
    } catch { return false; }
    await writeFile(join(dir, name), data);
    return true;
  }
  if (await image("https://i.ytimg.com/vi/" + id + "/hqdefault.jpg", "thumbnail.jpg")) result.thumbnail = "thumbnail.jpg";
  const board = storyboard(player?.storyboards?.playerStoryboardSpecRenderer?.spec, duration);
  if (board) {
    const { base, level, count, columns, rows, step, name, signature } = board;
    const size = columns * rows;
    for (let i = 0; i * size < count; i++) {
      const file = "page-" + String(i + 1).padStart(3, "0") + ".jpg";
      const src = new URL(base.replaceAll("$L", level).replaceAll("$N", name).replaceAll("$M", i));
      if (signature) src.searchParams.set("sigh", signature);
      if (await image(src, file)) {
        const n = Math.min(count - i * size, size);
        result.sheets.push({ file, columns, rows: Math.ceil(n / columns), firstSecond: i * size * step, step, count: n });
      }
    }
  }
  result.coverage = result.sheets.length ? "公開シーク画像（時刻は概算）。音声・連続映像は未取得。"
    : "公開情報のみ。本編の映像・音声は未確認。";
  await writeFile(join(dir, "reference.json"), JSON.stringify(result, null, 2) + "\n");
  return result;
}

if (import.meta.main) {
  const [link, dir, ...extra] = process.argv.slice(2);
  assert(link && dir && !extra.length, "使い方: node reference.mjs <YouTubeリンク> <空の保存先>");
  const result = await reference(link, dir);
  console.log(result.title, result.sheets.length + " 枚", join(dir, "reference.json"), result.coverage);
}
