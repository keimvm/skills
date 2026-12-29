// プロジェクトに固定した Remotion CLI を直接起動する。実行のたびに npm で探し直さない。
import { spawnSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { amplify, readWav, writeWav } from "./audio.mjs";
import { checkStreams } from "./review.mjs";

const pkg = fileURLToPath(import.meta.resolve("@remotion/cli/package.json"));
const cli = path.resolve(path.dirname(pkg), JSON.parse(await readFile(pkg, "utf8")).bin.remotion);
const run = (tool, ...params) => {
  const result = spawnSync(process.execPath, [cli, tool, "-hide_banner", ...params], { maxBuffer: 2 ** 30 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${tool} が失敗しました: ${result.stderr}`);
  return result;
};
export const ffmpeg = (...params) => run("ffmpeg", ...params);

const TARGET = -14; // 全編の音量（LUFS）
const CEILING = 10 ** (-2 / 20); // 圧縮で山が少し伸びる分を見込んだ上限

const loudness = (input) => {
  const { stderr } = ffmpeg("-i", input, "-vn", "-af", "loudnorm=print_format=json", "-f", "null", "-");
  const log = stderr.toString();
  const stats = JSON.parse(log.slice(log.lastIndexOf("{"), log.lastIndexOf("}") + 1));
  if (!Number.isFinite(Number(stats.input_i))) throw new Error("音量を測れませんでした。音声が無音になっていないか確認してください");
  return stats;
};

/** 音量を整えた WAV を AAC にし、映像は再圧縮せずに合わせる。 */
export const master = async (raw, wav, output) => {
  const source = readWav(await readFile(wav));
  const before = Number(loudness(wav).input_i);
  let gain = TARGET - before;
  await writeFile(wav, writeWav(amplify(source, 10 ** (gain / 20), CEILING)));
  // 山を抑えた分だけ全体が下がった場合にだけ、元の波形から調整し直す。
  const difference = TARGET - Number(loudness(wav).input_i);
  if (Math.abs(difference) >= 0.05) {
    gain += difference;
    await writeFile(wav, writeWav(amplify(source, 10 ** (gain / 20), CEILING)));
  }
  ffmpeg("-y", "-v", "error", "-i", raw, "-i", wav, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", output);
  const after = loudness(output);
  console.log(`音量 ${before} → ${after.input_i} LUFS、最大 ${after.input_tp} dBTP`);
  return { loudness: Number(after.input_i), peak: Number(after.input_tp) };
};

/** エンコーダーの指定値だけで済ませず、音を合わせたあとの mp4 を検査する。 */
export const inspectVideo = (file, settings) => {
  const { stdout } = run("ffprobe", "-v", "error", "-show_streams", "-of", "json", file);
  const { streams } = JSON.parse(stdout);
  return checkStreams(streams, settings);
};
