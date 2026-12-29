import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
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

function probe(file) {
  return JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", file])).streams;
}

export function preflight(script, silent) {
  for (const cmd of ["ffmpeg", "ffprobe"]) execFileSync(cmd, ["-version"]);
  if (script.scenes.some(s => s.set)) execFileSync(blender, ["--version"], { stdio: "ignore" });
  if (silent) return;
  const files = [script.bgm, ...script.scenes.flatMap(s => s.sounds ?? [])].filter(Boolean).map(s => s.file);
  for (const file of new Set(files)) {
    if (!probe("media/" + file).some(s => s.codec_type === "audio")) throw new Error("音源を確認してください " + file);
  }
}

export function voiceRequest(text, voice, previous, next) {
  const body = { text, model_id: model, language_code: "ja", voice_settings: { stability: 0.5 } };
  // 前後は新規合成の抑揚の参考。隣のカットを編集しても採用済みの声を維持する。
  const path = ".cache/voice/" + hash(voice, format, body) + ".json";
  if (previous) body.previous_text = previous;
  if (next) body.next_text = next;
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

async function speech({ path, body }, voice, key) {
  if (!existsSync(path)) {
    if (!key) throw new Error("未生成の音声には ELEVENLABS_API_KEY が必要です");
    const { audio_base64, alignment } = await synthesize(voice, key, body);
    if (!audio_base64 || !alignment) throw new Error("ElevenLabs の音声または原文の発話時刻がありません");
    writeFileSync(path + ".tmp", JSON.stringify({ audio_base64, alignment }));
    renameSync(path + ".tmp", path);
  }
  const data = JSON.parse(readFileSync(path));
  const samples = ffmpeg(["-i", "pipe:0", ...pcm, "pipe:1"], Buffer.from(data.audio_base64, "base64"));
  if (!samples.some(b => b)) throw new Error("音声が空です " + path);
  return { samples, alignment: data.alignment, seconds: samples.length / 2 / sampleRate };
}

// 各カットの末尾をフレーム境界まで無音で埋める。長尺でもメモリには一場面だけ置く。
export async function narrate(shots, { silent, voice, key, track }) {
  writeFileSync(track, "");
  let offset = 0;
  const timings = [];
  for (const [i, shot] of shots.entries()) {
    const request = voiceRequest(shot.text, voice, shots[i - 1]?.text, shots[i + 1]?.text);
    let audio, timing;
    try {
      audio = silent ? { alignment: estimate(shot.text) } : await speech(request, voice, key);
      timing = synchronize(shot, audio.alignment, audio.seconds ?? audio.alignment.seconds);
    } catch (error) {
      if (silent) throw error;
      const { path } = request;
      throw new Error(shot.scene.id + " / " + (existsSync(path) ? path + " / " : "") + error.message, { cause: error });
    }
    const padded = Buffer.alloc(timing.frames * (sampleRate / fps) * 2);
    audio.samples?.copy(padded);
    appendFileSync(track, padded);
    timings.push({ ...timing, start: offset / fps });
    offset += timing.frames;
  }
  return timings;
}

export function finish(script, timings, silent, folder) {
  const args = [...pcm, "-i", folder + "/voice.pcm"];
  const inputs = ["[voice]"];
  const filters = ["[0:a]pan=stereo|c0=c0|c1=c0[voice]"];
  function mix(clip, delay) {
    const n = inputs.length;
    if (delay === undefined) args.push("-stream_loop", "-1");
    args.push("-i", "media/" + clip.file);
    const label = "[clip" + n + "]";
    filters.push("[" + n + ":a]volume=" + clip.volume + ",adelay=" + Math.round((delay ?? 0) * 1000) + ":all=1" + label);
    inputs.push(label);
  }
  if (!silent) {
    if (script.bgm) mix(script.bgm);
    for (const [i, scene] of script.scenes.entries()) {
      for (const clip of scene.sounds ?? []) mix(clip, timings[i].start + timings[i].marks[clip.at]);
    }
  }
  const sum = inputs.length === 1 ? "" : "amix=inputs=" + inputs.length + ":duration=first:normalize=0,";
  filters.push(inputs.join("") + sum + "anull[mix]");
  const premix = folder + "/mix.wav";
  ffmpeg([...args, "-filter_complex", filters.join(";"), "-map", "[mix]", "-c:a", "pcm_f32le", premix]);
  // 全編の測定値から一度だけゲインを決め、間に入るたびにBGMが大きくなるのを避ける。
  const gain = silent ? 0 : -14 - measure(premix).lufs;
  if (!Number.isFinite(gain)) throw new Error("ミックス音声を測定できません");
  ffmpeg(["-f", "concat", "-safe", "0", "-i", folder + "/cuts.txt", "-i", premix,
    "-af", "volume=" + gain + "dB,aresample=192000,alimiter=limit=0.79:level=0:latency=1,aresample=48000",
    "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
    "-c:a", "aac", "-b:a", "192k", "-ar", String(sampleRate), "-movflags", "+faststart", folder + "/video.mp4"]);
}

function measure(file) {
  const result = spawnSync("ffmpeg", ["-nostdin", "-hide_banner", "-nostats", "-i", file, "-vn", "-af",
    "loudnorm=print_format=json", "-f", "null", "-"], { encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
  const levels = JSON.parse(result.stderr.slice(result.stderr.lastIndexOf("{"), result.stderr.lastIndexOf("}") + 1));
  return { lufs: Number(levels.input_i), peak: Number(levels.input_tp) };
}

export function inspect(file, width, seconds, silent) {
  const streams = probe(file);
  const video = streams.find(s => s.codec_type === "video");
  const audio = streams.find(s => s.codec_type === "audio");
  if (video?.width !== width || video.height !== width * 9 / 16 || video.r_frame_rate !== fps + "/1" ||
      video.color_space !== "bt709" || audio?.channels !== 2 ||
      ![video, audio].every(s => Math.abs(Number(s.duration) - seconds) < 0.08)) {
    throw new Error("映像、音声の形式か尺が予定と一致しません");
  }
  const { lufs, peak } = measure(file);
  if (!silent && (!Number.isFinite(lufs) || !Number.isFinite(peak) || peak >= 0)) {
    throw new Error("完成音声の無音またはピーク超過を検出しました");
  }
  return silent ? "無音・推定時刻" : lufs + " LUFS / " + peak + " dBTP";
}
