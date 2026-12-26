// 台本の合図と音声の時刻を結びつける計算。
import { createHash } from "node:crypto";

/** 投稿文と動画タイトルだけの変更では、音声を作り直さない。 */
export const timelineKey = ({ scenes, voice, readings, captions, sfx, bgm }) =>
  createHash("sha256").update(JSON.stringify({ scenes, voice, readings, captions, sfx, bgm })).digest("hex");

/** "これは[lb]入口です" を [{cue:null,text:"これは"},{cue:"lb",text:"入口です"}] に分ける。 */
export const parseLine = (raw) => {
  const parts = raw.split(/\[([a-z][a-z0-9-]*)\]/);
  const segments = parts[0] ? [{ cue: null, text: parts[0] }] : [];
  for (let i = 1; i < parts.length; i += 2) segments.push({ cue: parts[i], text: parts[i + 1] });
  if (!segments.some((segment) => segment.text.trim())) throw new Error(`読み上げる文がありません: ${raw}`);
  const names = new Set();
  for (const { cue, text } of segments) {
    if (!cue) continue;
    if (names.has(cue)) throw new Error(`合図 [${cue}] が重複しています: ${raw}`);
    if (!text.trim()) throw new Error(`合図 [${cue}] の直後に読む語がありません: ${raw}`);
    names.add(cue);
  }
  return segments;
};

/** 音声合成の前に、図ごとの名前と間の指定を確かめる。 */
export const parseScenes = (scenes) => {
  if (!scenes?.[0]?.title) throw new Error("最初のシーンには title が必要です");
  const ids = new Set();
  let previous, names;
  return scenes.map(({ id, stage = id, lines }) => {
    for (const key of [id, stage]) {
      if (typeof key !== "string" || !/^[\p{L}\p{N}_-]+$/u.test(key)) throw new Error(`シーンの id と stage には文字・数字・_・- を使ってください: ${key}`);
    }
    if (ids.has(id)) throw new Error(`シーンの id "${id}" が重複しています`);
    ids.add(id);
    if (previous !== stage) names = new Set(["start", "end"]);
    previous = stage;
    const add = (name) => {
      if (names.has(name)) throw new Error(`図 "${stage}" のシーン "${id}" で合図 [${name}] が重複しています（シーンの id と start、end も合図です）`);
      names.add(name);
    };
    add(id);
    if (!Array.isArray(lines) || !lines.some((line) => typeof line === "string")) throw new Error(`シーン "${id}" に読む文がありません`);
    return lines.map((line) => {
      if (typeof line === "number" && Number.isFinite(line) && line >= 0) return line;
      if (typeof line !== "string") throw new Error(`シーン "${id}" の lines には文か 0 以上の秒数を入れてください`);
      const segments = parseLine(line);
      for (const { cue } of segments) if (cue) add(cue);
      return segments;
    });
  });
};

/** 読みの指定を長い語から順に一度だけ当てる。字幕の表記は変えない。 */
export const withReadings = (text, readings = {}) => {
  const words = Object.keys(readings).sort((a, b) => b.length - a.length);
  if (!words.length) return text;
  const alternatives = words.map((word) => {
    if (!word.trim() || typeof readings[word] !== "string" || !readings[word].trim()) throw new Error(`readings の語と読みには空でない文字列を指定してください: ${word}`);
    const literal = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // 「1台」の読みを「11台」の途中に当てない。
    return (/^[0-9０-９]/.test(word) ? "(?<![0-9０-９])" : "") + literal + (/[0-9０-９]$/.test(word) ? "(?![0-9０-９])" : "");
  });
  const pattern = new RegExp(alternatives.join("|"), "g");
  return text.replace(pattern, (word) => readings[word]);
};

/** 読み替えの途中に合図があると、全文と合図までの発音がずれる。 */
export const spokenSegments = (segments, readings) => {
  const spoken = segments.map(({ cue, text }) => ({ cue, text: withReadings(text, readings) }));
  const join = (items) => items.map(({ text }) => text).join("");
  if (join(spoken) !== withReadings(join(segments), readings)) throw new Error(`readings で指定した語の途中に合図があります: ${join(segments)}`);
  return spoken;
};

const moraSeconds = (mora) => (mora.consonant_length ?? 0) + mora.vowel_length;
const countMoras = (query) => query.accent_phrases.reduce((sum, phrase) => sum + phrase.moras.length, 0);

/** prefix（合図より前の文）の拍数だけ進んだ時刻（秒）。拍の長さを返さないエンジンでは拍数の割合で見積もる。 */
export const cueSeconds = (full, prefix, seconds) => {
  const target = prefix ? countMoras(prefix) : 0;
  const total = countMoras(full);
  const timed = full.accent_phrases.some((phrase) => phrase.moras.some((mora) => moraSeconds(mora) > 0));
  if (!timed) return total ? (Math.min(target, total) / total) * seconds : 0;

  let at = full.prePhonemeLength;
  let count = 0;
  for (const phrase of full.accent_phrases) {
    for (const mora of phrase.moras) {
      if (count === target) return at / full.speedScale;
      at += moraSeconds(mora);
      count += 1;
    }
    if (phrase.pause_mora) at += moraSeconds(phrase.pause_mora) * (full.pauseLengthScale ?? 1);
  }
  return Math.min(at / full.speedScale, seconds);
};

/** WAV の長さ（秒）。 */
export const wavSeconds = (buffer) => {
  if (buffer.toString("latin1", 0, 4) !== "RIFF") throw new Error("音声が WAV ではありません");
  let byteRate = 0;
  for (let at = 12; at + 8 <= buffer.length; ) {
    const id = buffer.toString("latin1", at, at + 4);
    const size = buffer.readUInt32LE(at + 4);
    if (id === "fmt ") byteRate = buffer.readUInt32LE(at + 16);
    if (id === "data") return size / byteRate;
    at += 8 + size + (size % 2);
  }
  throw new Error("WAV に音声データがありません");
};

/** 秒を「1:05」の形にする。 */
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;

/** 秒の小数第 2 位まで表示する。分の切り替わりをまたぐ丸めにも対応する。 */
export const timestamp = (seconds) => {
  const ticks = Math.round(seconds * 100);
  return `${clock(ticks / 100)}.${String(ticks % 100).padStart(2, "0")}`;
};

/** エンジンが返した発音とアクセントの位置を、試聴用の台本に載せる。 */
export const pronunciation = (query) => {
  const phrases = query.accent_phrases;
  if (!phrases.length || phrases.some((p) => p.moras.some((m) => !m.text))) return query.kana || "（エンジンから読みの情報なし）";
  return phrases.map(({ moras, accent, pause_mora }) => {
    const kana = moras.map((mora, i) => mora.text + (i + 1 === accent ? "＼" : "")).join("");
    const pause = pause_mora ? moraSeconds(pause_mora) * (query.pauseLengthScale ?? 1) / query.speedScale : 0;
    return pause > 0 ? `${kana}（${pause.toFixed(2)}秒）` : kana;
  }).join(" ");
};

export const voiceNotes = (timeline, spoken) => {
  const notes = [timeline.silent ? "音声なしの見積もり。時刻と読みは音声合成後に確認してください。" : "＼ はアクセント核の直後。括弧内は文中の休止。文間は音声ファイル間の空き時間。"];
  const lines = timeline.scenes.flatMap((scene) => scene.lines);
  const voices = spoken.flat().filter((v) => typeof v !== "number");
  for (const [i, line] of lines.entries()) {
    const { reading, cues } = voices[i];
    const next = lines[i + 1];
    const gap = next ? `　次まで ${(next.from - line.from - line.duration).toFixed(2)}秒` : "";
    notes.push("", `${timestamp(line.from)}　${line.text}${gap}`, `  ${reading}`);
    const marks = Object.entries(cues).map(([cue, at]) => `[${cue}] ${timestamp(line.from + at)}`);
    if (marks.length) notes.push(`  ${marks.join("　")}`);
  }
  return notes.join("\n") + "\n";
};

export const LEAD = 0.5; // 最初の文までの間（秒）
export const GAP = 0.35; // 文と文の間
export const TAIL = 0.7; // 最後の文のあとの間

const ms = (seconds) => Math.round(seconds * 1000) / 1000;

/**
 * 読み上げた文から、動画の時刻表を作る。時刻はすべて秒。
 * spoken はシーンごとの配列で、要素は { text, file, seconds, cues } か、間の秒数。
 * 同じ stage が続くシーンは 1 枚の図にまとめ、合図も 1 つの時刻表に合わせる。
 */
export const buildTimeline = (sceneScripts, spoken) => {
  const scenes = [];
  const stages = [];
  let from = 0;
  let chapter = null; // title のないシーンは前の章の続き
  let number = 0;
  for (const [i, scene] of sceneScripts.entries()) {
    if (scene.title) chapter = { title: scene.title, number: scene.numbered === false ? null : ++number };
    if (!chapter) throw new Error("最初のシーンには title が必要です");

    let cursor = LEAD;
    let end = LEAD;
    const cues = {};
    const lines = [];
    for (const item of spoken[i]) {
      if (typeof item === "number") {
        cursor += item;
        end = Math.max(end, cursor - GAP);
        continue;
      }
      for (const [name, at] of Object.entries(item.cues)) {
        if (Object.hasOwn(cues, name)) throw new Error(`シーン "${scene.id}" で合図 [${name}] が重複しています`);
        cues[name] = ms(cursor + at);
      }
      lines.push({ text: item.text, file: item.file, from: ms(from + cursor), duration: ms(item.seconds), peakRms: item.peakRms });
      end = cursor + item.seconds;
      cursor = end + GAP;
    }
    const duration = ms(end + TAIL);
    scenes.push({ id: scene.id, opens: Boolean(scene.title), ...chapter, from: ms(from), duration, lines });

    const id = scene.stage ?? scene.id;
    let stage = stages.at(-1);
    if (stage?.id !== id) stages.push((stage = { id, from: ms(from), duration: 0, cues: { start: 0 } }));
    const offset = from - stage.from;
    for (const [name, at] of [[scene.id, 0], ...Object.entries(cues)]) {
      if (name === "end" || Object.hasOwn(stage.cues, name)) {
        throw new Error(`図 "${id}" で合図 [${name}] が重複しています（シーンの id と start、end も合図に使えません）`);
      }
      stage.cues[name] = ms(offset + at);
    }
    from += duration;
    stage.duration = ms(from - stage.from);
    stage.cues.end = stage.duration;
  }
  return { duration: ms(from), scenes, stages };
};
