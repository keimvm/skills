import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, renameSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { localSpeech } from "./voicevox.mjs";
import { estimate, fps, synchronize } from "./timeline.mjs";

export const hash = (...parts) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
export const blender = process.env.BLENDER_BIN || "blender";
const sampleRate = 48000;
const pcm = ["-ar", String(sampleRate), "-ac", "1", "-f", "s16le"];
const format = "mp3_44100_128";
const model = "eleven_v4";

export function ffmpeg(args, input) {
  return execFileSync("ffmpeg", ["-nostdin", "-loglevel", "error", "-y", ...args], { input, maxBuffer: 128 * 1024 ** 2 });
}

// eq(n,…) を直列に足すと長い作品で FFmpeg の式の深さ制限を超える。
export function selectFrames(numbers) {
  function sum(start, end) {
    if (end - start === 1) return "eq(n," + numbers[start] + ")";
    const mid = Math.floor((start + end) / 2);
    return "(" + sum(start, mid) + "+" + sum(mid, end) + ")";
  }
  if (!numbers.length) throw new Error("抽出するコマがありません");
  return "select='" + sum(0, numbers.length) + "'";
}

function probe(file) {
  return JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", file])).streams;
}

export function preflight(script, silent, voiceOnly = false) {
  for (const cmd of ["ffmpeg", "ffprobe"]) execFileSync(cmd, ["-version"]);
  if (voiceOnly) return;
  if (script.scenes.some(s => s.set)) execFileSync(blender, ["--version"], { stdio: "ignore" });
  if (silent) return;
  // FFmpeg は音源の末尾を越えた切り出しでも成功する。声や映像を作る前に確認する。
  const lengths = new Map();
  for (const clip of [script.bgm, ...script.scenes.flatMap(s => s.sounds ?? [])].filter(Boolean)) {
    const { file, from = 0, seconds, fadeIn = 0 } = clip;
    if (!lengths.has(file)) {
      const audio = probe("media/" + file).find(s => s.codec_type === "audio");
      if (!audio) throw new Error("音源を確認してください " + file);
      lengths.set(file, Number(audio.duration));
    }
    const length = lengths.get(file);
    if (clip !== script.bgm && Number.isFinite(length) &&
        (from >= length || from + (seconds ?? fadeIn) > length + 0.08)) {
      throw new Error(file + " / 音源の長さ " + length + " 秒を越えています。from、seconds、fadeIn を確認してください");
    }
  }
  return lengths;
}

// 語りを修正したときに、後の場面の合図まで曲の長さを合わせ直す。
// 飛び飛びの試写では、選ばなかった場面へ入る手前でその曲を切る。
export function resolveSounds(shots, timings, context, lengths) {
  const indices = new Map(shots.map((s, i) => [s.scene.id, i]));
  const positions = shots.map(s => context.indexOf(s));
  return shots.map(({ scene }, i) => {
    if (!scene.sounds?.some(c => c.until)) return scene;
    const sounds = scene.sounds.map(clip => {
      if (!clip.until) return clip;
      const [id, cue] = clip.until.split(".");
      const target = indices.get(id);
      let last = i;
      while (last + 1 < shots.length && last < (target ?? Infinity) && positions[last + 1] === positions[last] + 1) last++;
      const end = last === target ? timings[last].start + (cue ? timings[last].marks[cue] : 0)
        : timings[last].start + timings[last].frames / fps;
      const start = timings[i].start + (clip.at ? timings[i].marks[clip.at] : 0) + (clip.offset ?? 0);
      const seconds = end - start;
      if (!(seconds > 0) || seconds < (clip.fadeIn ?? 0) + (clip.fadeOut ?? 0))
        throw new Error(scene.id + " / " + clip.file + " の開始・終了・フェードを確認");
      if ((clip.from ?? 0) + seconds > lengths.get(clip.file) + 0.08)
        throw new Error(scene.id + " / " + clip.until + " までの音源が不足 " + clip.file);
      return { ...clip, seconds };
    });
    return { ...scene, sounds };
  });
}

export function voiceRequest(text, voice, previous) {
  const body = { text, model_id: model, language_code: "ja", voice_settings: { stability: 0.5 } };
  // 次の文の語頭が混ざる場合があるため、参考に渡すのは直前の文だけ。
  // 隣を編集しても採用済みの声を維持する。
  const path = ".cache/voice/" + hash(voice, format, body) + ".json";
  if (previous) body.previous_text = previous;
  return { path, body };
}

async function synthesize(voice, key, body) {
  const url = "https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(voice) +
    "/with-timestamps?output_format=" + format;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url, { method: "POST", headers: { "xi-api-key": key, "content-type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
    if (res.ok) return res.json();
    const error = await res.json().catch(() => null);
    if (attempt < 2 && (res.status === 429 || res.status >= 500)) {
      const seconds = Number(res.headers.get("retry-after")) || 2 ** attempt;
      if (seconds > 0 && seconds <= 60) {
        await delay(seconds * 1000);
        continue;
      }
    }
    const reason = error?.detail?.status ?? error?.detail?.message ?? error?.detail?.[0]?.msg ?? res.statusText;
    throw new Error("ElevenLabs HTTP " + res.status + " / " + String(reason).replaceAll(key, "***").slice(0, 200));
  }
}

let encoder;
function encoderVersion() {
  return encoder ??= execFileSync("ffmpeg", ["-version"], { encoding: "utf8" });
}

// 発話の原音だけをキーにする。間、字幕、合図、語尾の編集は毎回この後で適用する。
function decodeVoice(buffer) {
  const id = createHash("sha256").update(encoderVersion()).update(JSON.stringify(pcm)).update(buffer).digest("hex");
  const file = ".cache/pcm/" + id;
  if (existsSync(file)) {
    const bytes = readFileSync(file);
    const samples = bytes.subarray(32);
    if (samples.length && createHash("sha256").update(samples).digest().equals(bytes.subarray(0, 32))) return samples;
  }
  const samples = ffmpeg(["-i", "pipe:0", ...pcm, "pipe:1"], buffer);
  if (!samples.some(b => b)) throw new Error("音声が空です");
  mkdirSync(".cache/pcm", { recursive: true });
  const temp = file + "." + process.pid + ".tmp";
  writeFileSync(temp, Buffer.concat([createHash("sha256").update(samples).digest(), samples]));
  renameSync(temp, file);
  return samples;
}

async function speech({ path, body }, voice, key, cachedOnly) {
  if (!existsSync(path)) {
    if (cachedOnly) throw new Error("音声キャッシュがありません。--cached-only では合成しません");
    if (!key) throw new Error("未生成の音声には ELEVENLABS_API_KEY が必要です");
    const { audio_base64, alignment } = await synthesize(voice, key, body);
    if (!audio_base64 || !alignment) throw new Error("ElevenLabs の音声または原文の発話時刻がありません");
    writeFileSync(path + ".tmp", JSON.stringify({ audio_base64, alignment }));
    renameSync(path + ".tmp", path);
  }
  const data = JSON.parse(readFileSync(path));
  const samples = decodeVoice(Buffer.from(data.audio_base64, "base64"));
  return { samples, alignment: data.alignment, seconds: samples.length / 2 / sampleRate };
}

// 次の発話の断片など、文末の間を挟んで戻る短い音と、音が強いまま切れる箇所を拾う。
// 息や語尾と区別するため、自動削除はしない。
export function inspectTail(samples) {
  const window = sampleRate / 100 * 2;
  const from = Math.max(0, samples.length - 200 * window);
  let last = -1, start = -1, gap = 0;
  for (let i = from; i < samples.length; i += window) {
    const end = Math.min(i + window, samples.length);
    let peak = 0;
    for (let j = i; j < end; j += 2) peak = Math.max(peak, Math.abs(samples.readInt16LE(j)));
    if (peak < 180) continue;
    if (last < 0 || i - last > 3 * window) {
      start = i;
      gap = last < 0 ? 0 : i - last;
    }
    last = end;
  }
  if (last < 0) return { tailWarning: "末尾の無音が長い" };
  const isolated = gap >= 25 * window && last - start <= 22 * window;
  const result = {};
  if (isolated) result.tailWarning = "間の後に短い音";
  else if (last === samples.length) result.tailWarning = "末尾に音あり";
  const slack = (samples.length - (isolated ? start - gap : last)) / (sampleRate * 2);
  if (slack > 0.4 || isolated) result.suggestedTrimEnd = Number((slack - 0.16).toFixed(3));
  return result;
}

// 各カットの末尾をフレーム境界まで無音で埋める。長尺でもメモリには一場面だけ置く。
export async function narrate(shots, { silent, voice, key, cachedOnly, track, context = shots, onVoice, tails }) {
  if (track) writeFileSync(track, "");
  if (tails) writeFileSync(tails, "");
  let offset = 0;
  const timings = [];
  for (const shot of shots) {
    const i = context.indexOf(shot);
    const request = shot.voicevox
      ? { path: ".cache/voice/" + hash("voicevox-v1", shot.text, shot.voicevox) + ".json" }
      : voiceRequest(shot.text, voice, context[i - 1]?.text);
    let audio, timing;
    try {
      if (!silent) onVoice?.(shot.scene.id, existsSync(request.path));
      if (silent) audio = { alignment: estimate(shot.text) };
      else if (shot.voicevox) audio = await localSpeech(shot, request.path, cachedOnly, decodeVoice);
      else audio = await speech(request, voice, key, cachedOnly);
      // 編集は採用済み音声にだけ適用し、元の応答や仮の時刻は維持する。
      const trim = silent ? 0 : Math.round((shot.scene.trimEnd ?? 0) * sampleRate);
      timing = synchronize(shot, audio.alignment, audio.seconds ?? audio.alignment.seconds, trim / sampleRate);
      if (!silent) {
        if (audio.kana) timing.kana = audio.kana;
        audio.samples = audio.samples.subarray(0, audio.samples.length - 2 * trim);
        Object.assign(timing, inspectTail(audio.samples));
        if (tails) {
          // 各場面2秒と間0.5秒。短い場面も等間隔にする。
          const sample = Buffer.alloc(sampleRate * 5);
          audio.samples.subarray(-sampleRate * 4).copy(sample);
          appendFileSync(tails, sample);
        }
      }
    } catch (error) {
      if (silent) throw error;
      const { path } = request;
      throw new Error(shot.scene.id + " / " + (existsSync(path) ? path + " / " : "") + error.message, { cause: error });
    }
    if (track) {
      const padded = Buffer.alloc(timing.frames * (sampleRate / fps) * 2);
      audio.samples?.copy(padded, Math.round(shot.leadIn * sampleRate) * 2);
      appendFileSync(track, padded);
    }
    timings.push({ ...timing, start: offset / fps });
    offset += timing.frames;
  }
  return timings;
}

export function wav(track, file) {
  ffmpeg([...pcm, "-i", track, file]);
}

// 途中の章から始まる抜粋では、飛ばした場面まで同じ章に見えないよう章情報を付けない。
function writeChapters(scenes, timings, folder) {
  if (!scenes[0].chapter) return [];
  const chapters = scenes.flatMap(({ chapter }, i) =>
    chapter ? [{ title: chapter, ms: Math.round(timings[i].start * 1000) }] : []);
  const end = Math.round(timings.reduce((sum, t) => sum + t.frames, 0) * 1000 / fps);
  const file = folder + "/chapters.ffmeta";
  const metadata = chapters.map(({ ms }, i) => [
    "[CHAPTER]", "TIMEBASE=1/1000", "START=" + ms, "END=" + (chapters[i + 1]?.ms ?? end),
  ].join("\n"));
  writeFileSync(file, [";FFMETADATA1", ...metadata, ""].join("\n"));
  // 行末のバックスラッシュが次の章を巻き込まないよう、章名は引数で渡す。
  return ["-f", "ffmetadata", "-i", file, "-map_chapters", "2",
    ...chapters.flatMap(({ title }, i) => ["-metadata:c:" + i, "title=" + title])];
}

// 長編の PCM をメモリに丸ごと載せず、同じ名前で差し替えた効果音も見分ける。
export function fileHash(file) {
  const fd = openSync(file, "r");
  const digest = createHash("sha256"), buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    for (let n; (n = readSync(fd, buffer)) > 0;) digest.update(buffer.subarray(0, n));
    return digest.digest("hex");
  } finally {
    closeSync(fd);
  }
}

// 全編・抜粋、音声の有無、ビットレートごとに直近のミックスだけを保持。
// 章・映像の合成と完成音声の検査は毎回行う。
function soundtrack(script, timings, silent, folder, compact, excerpt) {
  const args = [...pcm, "-i", folder + "/voice.pcm"];
  const inputs = ["[voice]"];
  const filters = ["[0:a]pan=stereo|c0=c0|c1=c0[voice]"];
  function mix(clip, delay) {
    const n = inputs.length;
    if (delay === undefined) args.push("-stream_loop", "-1");
    else if (clip.from) args.push("-ss", String(clip.from));
    if (delay !== undefined && clip.seconds) args.push("-t", String(clip.seconds));
    args.push("-i", "media/" + clip.file);
    const label = "[clip" + n + "]";
    const chain = ["volume=" + clip.volume];
    if (delay !== undefined) {
      const start = delay + (clip.offset ?? 0);
      if (clip.fadeIn) chain.push("afade=t=in:d=" + clip.fadeIn);
      if (clip.fadeOut) chain.push("afade=t=out:st=" + (clip.seconds - clip.fadeOut) + ":d=" + clip.fadeOut);
      if (start < 0) chain.push("atrim=start=" + -start, "asetpts=PTS-STARTPTS");
      else chain.push("adelay=" + Math.round(start * 1000) + ":all=1");
    }
    filters.push("[" + n + ":a]" + chain.join(",") + label);
    inputs.push(label);
  }
  if (!silent) {
    if (script.bgm) mix(script.bgm);
    for (const [i, scene] of script.scenes.entries()) {
      for (const clip of scene.sounds ?? []) mix(clip, timings[i].start + (clip.at ? timings[i].marks[clip.at] : 0));
    }
  }
  const sum = inputs.length === 1 ? "" : "amix=inputs=" + inputs.length + ":duration=first:normalize=0,";
  filters.push(inputs.join("") + sum + "anull[mix]");
  const files = new Map();
  const sources = args.map((arg, i) => {
    if (args[i - 1] !== "-i") return arg;
    if (!files.has(arg)) files.set(arg, fileHash(arg));
    return files.get(arg);
  });
  const bitrate = compact ? "96k" : "192k";
  const id = hash(encoderVersion(), fileHash(new URL(import.meta.url)), sources, filters, silent, bitrate);
  const slot = ".cache/audio/" + (excerpt ? "excerpt-" : "full-") + (silent ? "silent-" : "") + bitrate;
  const audio = slot + ".m4a", record = slot + ".txt";
  if (existsSync(record) && existsSync(audio)) {
    const [key, digest] = readFileSync(record, "utf8").split(" ");
    if (key === id) {
      // 結合前に別の試写がキャッシュを更新しても、検証した音声を使う。
      const current = folder + "/cached.m4a";
      copyFileSync(audio, current);
      if (digest === fileHash(current)) {
        console.log("合成済みの音声を再利用");
        return current;
      }
    }
  }
  const premix = folder + "/mix.wav";
  ffmpeg([...args, "-filter_complex", filters.join(";"), "-map", "[mix]", "-c:a", "pcm_f32le", premix]);
  // 全編の測定値から一度だけゲインを決め、間に入るたびにBGMが大きくなるのを避ける。
  const gain = silent ? 0 : -14 - measure(premix, false).lufs;
  if (!Number.isFinite(gain)) throw new Error("ミックス音声を測定できません");
  const temp = folder + "/mix.m4a";
  ffmpeg(["-i", premix,
    "-af", silent ? "anull" : "volume=" + gain + "dB,aresample=192000,alimiter=limit=0.74:level=0:latency=1,aresample=48000",
    "-c:a", "aac", "-b:a", bitrate, "-ar", String(sampleRate), temp]);
  mkdirSync(".cache/audio", { recursive: true });
  writeFileSync(folder + "/mix.txt", id + " " + fileHash(temp));
  copyFileSync(temp, folder + "/store.m4a");
  renameSync(folder + "/store.m4a", audio);
  renameSync(folder + "/mix.txt", record);
  return temp;
}

export function finish(script, timings, silent, folder, { compact = false, excerpt = false } = {}) {
  const audio = soundtrack(script, timings, silent, folder, compact, excerpt);
  const chapters = excerpt ? [] : writeChapters(script.scenes, timings, folder);
  ffmpeg(["-f", "concat", "-safe", "0", "-i", folder + "/cuts.txt", "-i", audio, ...chapters,
    "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", "-movflags", "+faststart", folder + "/video.mp4"]);
}

// 測定のための再変換を避け、真のピークは AAC 化後に測る。
function measure(file, peak = true) {
  const result = spawnSync("ffmpeg", ["-nostdin", "-hide_banner", "-nostats", "-i", file, "-vn", "-af",
    "ebur128=framelog=verbose" + (peak ? ":peak=true" : ""), "-f", "null", "-"], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
  const summary = result.stderr.slice(result.stderr.lastIndexOf("Summary:"));
  return { lufs: Number(summary.match(/I:\s+(\S+) LUFS/)?.[1]), peak: Number(summary.match(/Peak:\s+(\S+) dBFS/)?.[1]) };
}

export function inspect(file, width, seconds, silent) {
  const streams = probe(file);
  const video = streams.find(s => s.codec_type === "video");
  const audio = streams.find(s => s.codec_type === "audio");
  if (video?.width !== width || video.height !== width * 9 / 16 || video.r_frame_rate !== fps + "/1" ||
      video.color_space !== "bt709" || Number(video.nb_frames) !== Math.round(seconds * fps) ||
      audio?.channels !== 2 || Number(audio.sample_rate) !== sampleRate ||
      ![video, audio].every(s => Math.abs(Number(s.duration) - seconds) < 0.08)) {
    throw new Error("映像、音声の形式か尺が予定と一致しません");
  }
  if (silent) return "無音・推定時刻";
  const { lufs, peak } = measure(file);
  if (!Number.isFinite(lufs) || !Number.isFinite(peak) || peak >= 0) {
    throw new Error("完成音声の無音またはピーク超過を検出しました");
  }
  return lufs + " LUFS / " + peak + " dBTP";
}
