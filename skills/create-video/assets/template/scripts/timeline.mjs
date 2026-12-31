import assert from "node:assert/strict";
import { voicevoxSettings } from "./voicevox.mjs";
import { validateDuration, validateVisual } from "./visual.mjs";
import { captions as makeCaptions } from "./captions.mjs";

export const fps = 30;

export function cutTimes({ cuts, chapter, leadIn = 0 }, marks) {
  return cuts?.map(({ view, at }) => ({ view, start: at ? marks[at] : chapter ? leadIn : 0 }));
}

// 作画段階の一覧と、書き出した MP4 の一覧で同じ位置を見比べる。
export function sampleFrames({ lines, views, duration }) {
  const count = Math.round(duration * fps);
  const start = Math.ceil((lines[0].start ?? 0) * fps);
  const end = Math.min(count, Math.ceil(lines.at(-1).end * fps));
  const frames = new Set();
  function sample(a, b) {
    for (const i of [1, 3, 5]) if (a < b) frames.add(a + Math.floor(i * (b - a) / 6));
  }
  if (views?.length) {
    const cuts = views.map(v => Math.ceil(v.start * fps));
    sample(0, cuts[0]);
    for (const [i, cut] of cuts.entries()) sample(cut, cuts[i + 1] ?? Math.max(end, cut + 1));
  } else sample(start, end);
  if (count - end >= fps) sample(end, count);
  return [...frames];
}

// 字幕が出てから同じ文中の合図までに観客が何を読めるか。内容の先取りかは映像で判断する。
export function captionLeads(scenes) {
  const first = seconds => Math.ceil(seconds * fps - 1e-6);
  const rows = [];
  for (const scene of scenes) {
    for (const [name, at] of Object.entries(scene.marks ?? {})) {
      const line = scene.lines.find(l => l.start <= at && at < l.end);
      if (!line || first(line.start) >= first(at)) continue;
      rows.push({ target: scene.id + "." + name, at: scene.start + at, lead: at - line.start, text: line.text });
    }
  }
  return rows.sort((a, b) => a.at - b.at);
}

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
  if (clip.until !== undefined) {
    assert(seconds === undefined && string(clip.until), "音の終了は seconds か until の片方で指定");
  } else {
    assert(seconds === undefined ? !fadeOut : positive(seconds) && seconds >= fadeIn + fadeOut,
      "音の seconds は正の秒数で、フェードの合計以上。fadeOut には seconds か until が必要です");
  }
}

// 文字位置はコードポイント単位。字幕の表記と発音が違うときは read 側だけを数える。
export function prepare(script, { voiceOnly = false } = {}) {
  assert(string(script.title) && (script.description === undefined || typeof script.description === "string"), "title と description を確認");
  assert(script.sources === undefined || (Array.isArray(script.sources) && script.sources.every(string)), "sources は文字列の配列です");
  assert(script.captionHold === undefined || typeof script.captionHold === "boolean", "captionHold は真偽値です");
  if (script.bgm !== undefined) media(script.bgm, true);
  assert(Array.isArray(script.scenes) && script.scenes.length, "scenes が空です");
  const ids = new Set();
  const shots = script.scenes.map(raw => {
    const scene = raw.narration === undefined ? raw : { ...raw, lines: makeCaptions(raw, script.readings) };
    const { id, lines, leadIn = 0, pause = 0.25, sounds = [] } = scene;
    const check = (ok, msg) => assert(ok, id + " / " + msg);
    check(slug(id) && !ids.has(id), "id が不正または重複");
    ids.add(id);
    if (scene.chapter !== undefined) check(fits(scene.chapter, 60), "chapter を確認");
    check(Number.isFinite(leadIn) && leadIn >= 0, "leadIn を確認");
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
      return { text: display, index, ...(voiceOnly && display !== spoken && { read: spoken }) };
    });
    const at = name => check(cues.has(name), "合図がありません " + name);
    if (!voiceOnly) validateVisual(scene, { check, at, cues, slug, fits, positive });
    check(Array.isArray(sounds), "sounds は配列です");
    for (const sound of sounds) {
      media(sound);
      if (sound.at !== undefined) at(sound.at);
    }
    const voicevox = voicevoxSettings(script.voicevox, scene.voicevox);
    const captionHold = script.captionHold ?? (scene.narration !== undefined);
    return { scene, text, captions, cues, leadIn, pause, voicevox, captionHold, voiceOnly };
  });
  const byId = new Map(shots.map((s, i) => [s.scene.id, i]));
  for (const [i, shot] of shots.entries()) {
    for (const { until } of shot.scene.sounds ?? []) {
      if (until === undefined || until === "@end") continue;
      const [id, cue, extra] = until.split(".");
      const j = byId.get(id);
      assert(j >= i && extra === undefined && (cue === undefined || shots[j].cues.has(cue)),
        shot.scene.id + " / 音の終了位置を確認 " + until);
    }
  }
  const cover = script.thumbnail;
  if (!voiceOnly && cover !== undefined) assert(ids.has(cover?.scene) && Array.isArray(cover.lines) && [1, 2].includes(cover.lines.length) &&
    cover.lines.every(string), "thumbnail は既存の scene と1〜2行の lines を指定");
  return shots;
}

// 途中のカットだけ試すときも、合成時の文脈は元の台本の隣接場面から取る。
export function selectShots(shots, ids, around = false) {
  if (!ids) return shots;
  const selected = new Set(ids);
  const subset = shots.filter(s => selected.has(s.scene.id));
  assert(subset.length && subset.length === ids.length, "存在しない場面または重複した場面があります " + ids.join(","));
  if (!around) return subset;
  // 転換点を挟む前後の発話も残す。重なる区間は一度だけ、元の順で試写する。
  return shots.filter((_, i) => [i - 1, i, i + 1].some(j => selected.has(shots[j]?.scene.id)));
}

export function estimate(text) {
  const characters = [...text];
  const times = Array.from({ length: characters.length + 1 }, (_, i) => i / 6);
  return { characters, character_start_times_seconds: times.slice(0, -1),
    character_end_times_seconds: times.slice(1), seconds: times.at(-1) };
}

export function synchronize(shot, alignment, seconds, trimEnd = 0) {
  const { scene, text, captions, cues, leadIn = 0, pause } = shot;
  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } = alignment ?? {};
  const check = (ok, msg) => assert(ok, scene.id + " / " + msg);
  check(positive(seconds) && Array.isArray(characters) && characters.join("") === text &&
    characters.every(c => typeof c === "string" && [...c].length === 1) &&
    Array.isArray(starts) && Array.isArray(ends) && characters.length === starts.length && starts.length === ends.length,
    "原文と発話時刻が一致しません");
  check(starts.every((s, i) => Number.isFinite(s) && s >= 0 && (!i || s >= starts[i - 1]) &&
    s < seconds && Number.isFinite(ends[i]) && ends[i] >= s && ends[i] <= seconds + 0.1), "不正な発話時刻");
  seconds -= trimEnd;
  // 語尾のカットは元音声上で検証する。章扉などの余白は声・字幕・合図をまとめてずらす。
  check(starts[captions.at(-1).index] + 1 / fps <= seconds && [...cues.values()].every(index => starts[index] < seconds),
    "trimEnd で字幕または合図が失われます");
  const marks = Object.fromEntries([...cues].map(([key, index]) => [key, leadIn + starts[index]]));
  const lines = captions.map(({ text, read, index }, i) => {
    const start = starts[index];
    let end = i + 1 < captions.length ? starts[captions[i + 1].index] : seconds;
    check(end - start >= 1 / fps, "字幕が短すぎます " + text);
    // 最後の字幕は発話後の間で読み切れるようにする。声や合図を延ばさず、次の場面の前に消す。
    if (shot.captionHold && i + 1 === captions.length) {
      const readable = Math.max(1.08, [...text].length / 9);
      end += Math.min(pause * .89, Math.max(.095, readable - (seconds - start)));
    }
    return { text, ...(read && { read }), start: leadIn + start, end: leadIn + end };
  });
  const voiceEnd = leadIn + seconds;
  const frames = Math.ceil((leadIn + seconds + pause) * fps);
  if (!shot.voiceOnly) validateDuration(scene, marks, (frames - 1) / fps, check);
  // 語尾の時刻が無音の後にずれることもある。推定時刻だけで編集を禁止せず試聴対象にする。
  const last = characters.findLastIndex(c => /[\p{L}\p{N}]/u.test(c));
  const checkTrim = trimEnd > 0 && last >= 0 && seconds < ends[last];
  return { id: scene.id, frames, marks, lines, ...(shot.captionHold && { voiceEnd }), ...(checkTrim && { checkTrim }) };
}
