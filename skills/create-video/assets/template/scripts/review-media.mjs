// チャット用の変換だけを行う。試作の MP4 と時刻表はそのまま残す。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import { ffmpeg, fileHash, hash } from "./media.mjs";
import { fps } from "./timeline.mjs";

const frames = spans => spans.reduce((n, s) => n + s.to - s.from + 1, 0);
const seconds = n => String(n / fps);

// 合図の途中からでもデコード開始は直前のキーフレーム。音も同じサンプル数だけ切り出して結合する。
function cuts(file, spans, silent) {
  const inputs = [], filters = [], labels = [];
  for (const [i, { from, to }] of spans.entries()) {
    const count = to - from + 1;
    inputs.push("-ss", seconds(from), "-t", seconds(count + 1), "-i", file);
    filters.push("[" + i + ":v]trim=end_frame=" + count + ",setpts=PTS-STARTPTS[v" + i + "]");
    labels.push("[v" + i + "]");
    if (!silent) {
      filters.push("[" + i + ":a]aresample=48000,apad,atrim=end_sample=" + count * (48000 / fps) +
        ",asetpts=PTS-STARTPTS[a" + i + "]");
      labels.push("[a" + i + "]");
    }
  }
  filters.push(labels.join("") + "concat=n=" + spans.length + ":v=1:a=" + Number(!silent) + "[v]" + (silent ? "" : "[a]"));
  return [...inputs, "-filter_complex", filters.join(";"), "-map", "[v]", ...(silent ? [] : ["-map", "[a]"])];
}

function verify(file, count, silent) {
  const streams = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries",
    "stream=codec_type,duration,nb_frames", "-of", "json", file])).streams;
  const video = streams.find(s => s.codec_type === "video"), audio = streams.find(s => s.codec_type === "audio");
  assert.equal(Number(video?.nb_frames), count, "チャット用の映像と時刻表のコマ数が一致しません");
  assert(Math.abs(video.duration - count / fps) < .04 && (silent || Math.abs(audio?.duration - count / fps) < .08),
    "チャット用の映像・音声と時刻表の長さが一致しません");
}

// 大きな章の中では場面を優先。修正をまとめた版は離れた区間の間で切る。
export function splitSpans(spans, chapters, scenes) {
  if (spans.length > 1) {
    const mid = Math.floor(spans.length / 2);
    return [spans.slice(0, mid), spans.slice(mid)];
  }
  const [{ from, to }] = spans, middle = Math.ceil((from + to) / 2);
  assert(from < to, "1コマの試写ページが容量を超えました。台詞やコメントの長さを確認してください");
  const boundary = items => items.map(s => Math.round(s.start * fps)).filter(f => from < f && f <= to)
    .sort((a, b) => Math.abs(a - middle) - Math.abs(b - middle))[0];
  const at = boundary(chapters) ?? boundary(scenes) ?? middle;
  return [[{ from, to: at - 1 }], [{ from: at, to }]];
}

export function chatParts(file, { duration, silent, chapters = [], scenes }, spans, fits) {
  const total = Math.round(duration * fps);
  let digest;
  // 内容・区間・変換方法が同じなら、返答や判定を変えても FFmpeg は起動しない。
  function encode(args, count) {
    digest ??= fileHash(file);
    const key = hash(digest, args.map(a => a === file ? "video.mp4" : a), count);
    const path = ".cache/review/" + key + ".mp4";
    if (existsSync(path)) return path;
    mkdirSync(".cache/review", { recursive: true });
    const tmp = path + "." + process.pid + ".mp4";
    try {
      ffmpeg(["-xerror", ...args, "-map_chapters", "-1", "-map_metadata", "-1", "-movflags", "+faststart", tmp]);
      verify(tmp, count, silent);
      renameSync(tmp, path);
    } finally { rmSync(tmp, { force: true }); }
    return path;
  }
  const audio = silent ? ["-an"] : ["-c:a", "aac", "-ac", "1", "-ar", "32000", "-b:a", "64k"];
  const source = ["-i", file, "-map", "0:v:0", ...(silent ? [] : ["-map", "0:a:0"])];
  const video = ["-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", "-r", String(fps)];
  const parts = [];
  function accept(path, group) {
    if (!fits(group, statSync(path).size)) return false;
    parts.push({ path, spans: group });
    return true;
  }
  function plan(group, compact) {
    const count = frames(group);
    if (count === total) {
      if (accept(file, group)) return;
      // 音声だけを軽くして入る見込みがある場合は映像を再圧縮しない。
      if (fits(group, Math.max(0, statSync(file).size - duration * (silent ? 2000 : 5000))) &&
          accept(encode([...source, "-c:v", "copy", ...audio], total), group)) return;
      // 章・場面の先頭にキーフレームを置く。分割時はこの映像を再利用する。
      const keys = scenes.slice(1).map(s => s.start).join(",");
      compact = encode([...source, "-vf", "scale=w='min(iw,640)':h=-2", ...video, "-crf", "27", "-bf", "0",
        ...(keys ? ["-force_key_frames", keys] : []), ...audio], total);
      if (accept(compact, group)) return;
    } else if (compact && scenes.some(s => Math.round(s.start * fps) === group[0].from)) {
      const part = encode(["-ss", seconds(group[0].from), "-i", compact, "-t", seconds(count),
        "-c", "copy", "-frames:v", String(count)], count);
      if (accept(part, group)) return;
    } else if (group.length <= 16) {
      // 離れた区間ごとに入力を開くため、同時に使うデコーダーの数を抑える。
      const part = encode([...cuts(file, group, silent), ...video, "-crf", "24", ...audio], count);
      if (accept(part, group)) return;
    }
    for (const half of splitSpans(group, chapters, scenes)) plan(half, compact);
  }
  plan(spans);
  return parts;
}
