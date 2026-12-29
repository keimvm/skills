import assert from "node:assert/strict";
import { revealSeconds } from "../src/motion.mjs";

export const fps = 30;
// 公開する概要欄の秒単位の表記で判定する。
export function chapterWarnings(chapters, duration) {
  if (!chapters.length) return [];
  const warnings = [];
  if (chapters[0].start !== 0) warnings.push("最初の章が 00:00 から始まっていません");
  if (chapters.length < 3) warnings.push("章が3つ未満です");
  for (const [i, chapter] of chapters.entries()) {
    const end = chapters[i + 1]?.start ?? duration;
    if (Math.floor(end) - Math.floor(chapter.start) < 10) warnings.push("10秒未満の章「" + chapter.title + "」");
  }
  return warnings;
}

const string = s => typeof s === "string" && !!s.trim();
const slug = s => string(s) && /^[a-z][a-z0-9-]*$/.test(s);
const fits = (s, n) => string(s) && !/[\r\n]/.test(s) && [...s].length <= n;
const positive = n => Number.isFinite(n) && n > 0;

function media(clip, loop = false) {
  assert(string(clip.file) && /^[^/\\:\0]+\.(mp3|wav|flac|m4a)$/i.test(clip.file), "media/ 直下の音源を指定してください");
  assert(positive(clip.volume) && clip.volume <= 1, "volume は 0 より大きく 1 以下");
  if (clip.credit !== undefined) assert(string(clip.credit), "credit を確認してください");
  if (loop) return;
  const { offset = 0, from = 0, seconds, fadeIn = 0, fadeOut = 0 } = clip;
  assert(Number.isFinite(offset) && [from, fadeIn, fadeOut].every(n => Number.isFinite(n) && n >= 0),
    "音の offset は秒数。from とフェードは 0 以上");
  assert(seconds === undefined ? !fadeOut : positive(seconds) && seconds >= fadeIn + fadeOut,
    "音の seconds は正の秒数で、フェードの合計以上。fadeOut には seconds が必要です");
}

// 文字位置はコードポイント単位。字幕の表記と発音が違うときは read 側だけを数える。
export function prepare(script) {
  assert(string(script.title) && string(script.description), "title と description が必要です");
  assert(Array.isArray(script.sources) && script.sources.every(string), "sources は文字列の配列です");
  if (script.bgm !== undefined) media(script.bgm, true);
  assert(Array.isArray(script.scenes) && script.scenes.length, "scenes が空です");
  const ids = new Set();
  const shots = script.scenes.map(scene => {
    const { id, lines, set, view, move, focus, graphic, engine, pause = 0.25, sounds = [] } = scene;
    const check = (ok, msg) => assert(ok, id + " / " + msg);
    check(slug(id) && !ids.has(id), "id が不正または重複");
    ids.add(id);
    if (scene.chapter !== undefined) check(fits(scene.chapter, 60), "chapter を確認");
    check(Number.isFinite(pause) && pause >= 0, "pause を確認");
    if (scene.trimEnd !== undefined) check(Number.isFinite(scene.trimEnd) && scene.trimEnd >= 0, "trimEnd を確認");
    check(Array.isArray(lines) && lines.length, "lines が空です");
    let text = "";
    const cues = new Map();
    const captions = lines.map(line => {
      const display = typeof line === "string" ? line.replace(/\[[a-z][a-z0-9-]*\]/g, "") : line.text;
      const read = typeof line === "string" ? line : line.read;
      check(fits(display, 46) && !/[[\]]/.test(display) && string(read), "字幕は合図を除き1〜46字。読み分けには text と read を指定");
      const index = [...text].length;
      const spoken = read.replace(/\[([a-z][a-z0-9-]*)\]/g, (_, name, pos) => {
        check(!cues.has(name), "合図が重複 " + name);
        const before = read.slice(0, pos).replace(/\[[a-z][a-z0-9-]*\]/g, "");
        cues.set(name, index + [...before].length);
        return "";
      });
      check(string(spoken) && !/[[\]\r\n]/.test(spoken) && !read.endsWith("]"), "合図は読み上げる語の直前に置く");
      text += spoken;
      return { text: display, index };
    });
    const at = name => check(cues.has(name), "合図がありません " + name);
    if (set !== undefined) {
      check(slug(set) && slug(view) && graphic === undefined, "set と view または graphic を選択");
      if (set === "meeting") check(["wide", "side", "overhead"].includes(view), "meeting の view を確認");
      check([undefined, "eevee", "cycles"].includes(engine), "engine を確認");
      if (move !== undefined) {
        at(move.at);
        check(positive(move.seconds), "move.seconds を確認");
      }
      if (focus !== undefined) {
        at(focus.at);
        check([focus.x, focus.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1), "focus の座標を確認");
      }
    } else {
      check(!move && !view && !engine && !focus && ["minutes", "compare"].includes(graphic?.type), "graphic.type を確認");
      const limit = graphic.type === "compare" ? 8 : 12;
      check(fits(graphic.label, 24) && fits(graphic.before, limit) && fits(graphic.after, limit), "図の見出しは24字、本文は各" + limit + "字以内");
      at(graphic.at);
    }
    check(Array.isArray(sounds), "sounds は配列です");
    for (const sound of sounds) {
      media(sound);
      at(sound.at);
    }
    return { scene, text, captions, cues, pause };
  });
  const cover = script.thumbnail;
  assert(ids.has(cover?.scene) && Array.isArray(cover.lines) && cover.lines.length === 2 &&
    cover.lines.every(s => fits(s, 10)), "thumbnail は既存の scene と各10字以内の2行を指定");
  return shots;
}

// 途中のカットだけ試すときも、合成時の文脈は元の台本の隣接場面から取る。
export function selectShots(shots, ids) {
  if (!ids) return shots;
  const selected = new Set(ids);
  const subset = shots.filter(s => selected.has(s.scene.id));
  assert(subset.length && subset.length === ids.length, "存在しない場面または重複した場面があります " + ids.join(","));
  return subset;
}

export function estimate(text) {
  const characters = [...text];
  const times = Array.from({ length: characters.length + 1 }, (_, i) => i / 6);
  return { characters, character_start_times_seconds: times.slice(0, -1),
    character_end_times_seconds: times.slice(1), seconds: times.at(-1) };
}

export function synchronize(shot, alignment, seconds, trimEnd = 0) {
  const { scene, text, captions, cues, pause } = shot;
  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = alignment ?? {};
  const check = (ok, msg) => assert(ok, scene.id + " / " + msg);
  check(positive(seconds) && Array.isArray(characters) && characters.join("") === text &&
    characters.every(c => typeof c === "string" && [...c].length === 1) &&
    Array.isArray(starts) && Array.isArray(ends) && characters.length === starts.length && starts.length === ends.length,
    "原文と発話時刻が一致しません");
  check(starts.every((s, i) => Number.isFinite(s) && s >= 0 && (!i || s >= starts[i - 1]) &&
    s < seconds && Number.isFinite(ends[i]) && ends[i] >= s && ends[i] <= seconds + 0.1), "不正な発話時刻");
  seconds -= trimEnd;
  const marks = Object.fromEntries([...cues].map(([key, index]) => [key, starts[index]]));
  check(starts[captions.at(-1).index] + 1 / fps <= seconds && Object.values(marks).every(t => t < seconds),
    "trimEnd で字幕または合図が失われます");
  const lines = captions.map(({ text, index }, i) => {
    const start = starts[index];
    const end = i + 1 < captions.length ? starts[captions[i + 1].index] : seconds;
    check(end - start >= 1 / fps, "字幕が短すぎます " + text);
    return { text, start, end };
  });
  const frames = Math.ceil((seconds + pause) * fps);
  for (const action of [scene.move, scene.focus, scene.graphic].filter(Boolean)) {
    const end = marks[action.at] + (action === scene.move ? action.seconds : revealSeconds);
    check(end <= (frames - 1) / fps, "動作が収まりません。pause を延ばしてください");
  }
  // 語尾の時刻が無音の後にずれることもある。推定時刻だけで編集を禁止せず試聴対象にする。
  const last = characters.findLastIndex(c => /[\p{L}\p{N}]/u.test(c));
  const checkTrim = trimEnd > 0 && last >= 0 && seconds < ends[last];
  return { id: scene.id, frames, marks, lines, ...(checkTrim && { checkTrim }) };
}
