// VOICEVOX ENGINE のローカル API。声は場面全体で合成し、字幕で抑揚を切らない。
import assert from "node:assert/strict";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";

const controls = {
  speedScale: [0.5, 2], pitchScale: [-0.15, 0.15], intonationScale: [0, 2],
  pauseLengthScale: [0, 2], prePhonemeLength: [0, 1.5], postPhonemeLength: [0, 1.5],
};

export function voicevoxSettings(base, changes) {
  if (base === undefined && changes === undefined) return;
  const record = v => v && typeof v === "object" && !Array.isArray(v);
  assert(record(base) && (changes === undefined || record(changes)), "台本の voicevox 設定を確認");
  const { speaker, name, ...defaults } = base;
  assert(Number.isSafeInteger(speaker) && speaker >= 0 && typeof name === "string" && name.trim(), "voicevox に speaker と name が必要です");
  for (const object of [defaults, changes ?? {}]) {
    for (const [k, v] of Object.entries(object)) {
      assert(Object.hasOwn(controls, k) && Number.isFinite(v) && v >= controls[k][0] && v <= controls[k][1],
        "voicevox の設定を確認 " + k);
    }
  }
  return { speaker, name, ...defaults, ...changes };
}

async function engine(path, params, json) {
  const port = process.env.VOICEVOX_PORT ?? "50021";
  assert(/^\d{1,5}$/.test(port) && +port > 0 && +port <= 65535, "VOICEVOX_PORT はポート番号です");
  const url = new URL("http://127.0.0.1:" + port + "/" + path);
  if (params) url.search = new URLSearchParams(params);
  const res = await fetch(url, {
    method: params ? "POST" : "GET", redirect: "error", signal: AbortSignal.timeout(120000),
    headers: json ? { "content-type": "application/json" } : undefined, body: JSON.stringify(json),
  }).catch(cause => { throw new Error("VOICEVOX を起動し、ポート " + port + " を確認してください", { cause }); });
  if (!res.ok) throw new Error("VOICEVOX " + path + " HTTP " + res.status);
  return res;
}

function moraTimes(query) {
  let t = query.prePhonemeLength;
  const points = [];
  for (const phrase of query.accent_phrases) {
    for (const mora of phrase.moras) {
      points.push(t);
      t += (mora.consonant_length ?? 0) + mora.vowel_length;
    }
    if (phrase.pause_mora) t += phrase.pause_mora.vowel_length * (query.pauseLengthScale ?? 1);
  }
  assert(points.length && t > query.prePhonemeLength, "VOICEVOX の読みを確認してください");
  return { points, duration: t + query.postPhonemeLength };
}

// エンジンは漢字単位の時刻を返さない。必要な境界の手前までの拍数を調べ、
// 全文の拍と休止の長さを実際の WAV の尺に合わせる。境界間は検査用の補間値。
function alignmentFor(characters, { points, duration, anchors }, seconds, ordered) {
  const starts = [];
  for (const [i, index] of ordered.entries()) {
    const next = ordered[i + 1] ?? characters.length;
    const a = points[anchors[index]], b = i + 1 === ordered.length ? duration : points[anchors[next]];
    assert(Number.isFinite(a) && b >= a, "VOICEVOX の合図を語の切れ目に置き、必要なら read で読みを指定してください");
    for (let j = index; j < next; j++) starts.push((a + (b - a) * (j - index) / (next - index)) * seconds / duration);
  }
  return { characters, character_start_times_seconds: starts, character_end_times_seconds: [...starts.slice(1), seconds] };
}

export async function localSpeech(shot, path, cachedOnly, decode) {
  const { text, voicevox: { name, speaker, ...settings } } = shot;
  const characters = [...text];
  const query = async text => (await engine("audio_query", { text, speaker })).json();
  const cached = existsSync(path);
  let data;
  if (cached) data = JSON.parse(readFileSync(path));
  else {
    if (cachedOnly) throw new Error("VOICEVOX の音声キャッシュがありません");
    const speakers = await (await engine("speakers")).json();
    assert(speakers.some(s => s.name === name && s.styles.some(style => style.id === speaker)),
      "VOICEVOX の話者名とスタイル番号が一致しません");
    const full = { ...await query(text), ...settings, outputStereo: false };
    const timing = moraTimes(full);
    const res = await engine("synthesis", { speaker, enable_interrogative_upspeak: false }, full);
    data = { ...timing, kana: full.kana, anchors: { 0: 0 }, audio: Buffer.from(await res.arrayBuffer()).toString("base64") };
  }
  const samples = decode(Buffer.from(data.audio, "base64"));
  const seconds = samples.length / (48000 * 2);
  let changed = !cached;
  // 字幕を切り直しても既存の合成音声はそのまま使う。
  // 使わなくなった合図はキャッシュに残しても、現在の時刻の補間には使わない。
  const indices = new Set([...shot.captions.map(c => c.index), ...shot.cues.values()]);
  const ordered = [...indices].sort((a, b) => a - b);
  for (const index of ordered) {
    if (Object.hasOwn(data.anchors, index)) continue;
    if (cachedOnly) throw new Error("新しい合図の位置が未計算です。--cached-only を外して voice で時刻を更新してください");
    const prefix = await query(characters.slice(0, index).join(""));
    data.anchors[index] = prefix.accent_phrases.reduce((sum, p) => sum + p.moras.length, 0);
    changed = true;
  }
  const alignment = alignmentFor(characters, data, seconds, ordered);
  if (changed) {
    writeFileSync(path + ".tmp", JSON.stringify(data));
    renameSync(path + ".tmp", path);
  }
  return { samples, seconds, alignment, kana: data.kana };
}
