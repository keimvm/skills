// 書き出した画面から、目で見落としやすい問題を探す計算。
import { inStage } from "./selection.mjs";
import { timestamp } from "./timing.mjs";

const SAFE = { left: 48, top: 36, right: 1872, bottom: 1050 };
const SMALLEST = 24; // スマホで見ても読める、1080p での文字の大きさ

/** 同じ図を何コマ調べても、同じ効果音は 1 回だけ数える。二重に配置した音は残す。 */
export const reviewSounds = (timeline, frames) => {
  const events = new Map();
  for (const sounds of frames) {
    for (const [key, copies] of Map.groupBy(sounds, (s) => JSON.stringify(s))) events.set(key, copies);
  }
  const lines = timeline.scenes.flatMap((scene) => scene.lines);
  const notes = ["効果音と重なる台詞。音量差はそれぞれの最も強い 100 ミリ秒の実効値で比較。"];
  const warnings = [];
  const loudest = new Map();
  const heard = new Set();
  let until = 0;
  for (const { time, sound, cue, gain } of [...events.values()].flat().sort((a, b) => a.time - b.time)) {
    const effect = timeline.effects[sound];
    const end = time + effect.duration;
    const stamp = `${timestamp(time)}　[${cue}] ${sound}`;
    if (time < until) warnings.push(`${stamp}　効果音どうしが重なります`);
    until = Math.max(until, end);
    const voices = lines.filter((line) => time < line.from + line.duration && end > line.from);
    if (!voices.length) notes.push(`${stamp}　台詞の間`);
    for (const line of voices) {
      if (heard.has(line)) warnings.push(`${stamp}　同じ台詞に複数の効果音があります`);
      heard.add(line);
      const db = line.peakRms ? 20 * Math.log10(gain * effect.peakRms / line.peakRms) : null;
      const diff = db === null ? "音声なし" : `${db.toFixed(1)} dB`;
      notes.push(`${stamp}　${diff}　${line.text}`);
      if (db !== null && (!loudest.has(sound) || db > loudest.get(sound).db)) {
        loudest.set(sound, { db, time, text: `${stamp}　${diff}　${line.text}` });
      }
    }
  }
  if (!events.size) notes.push("効果音なし");
  return { notes: notes.join("\n") + "\n", warnings, loudest: [...loudest.values()].sort((a, b) => a.time - b.time) };
};

/** 英字と読みを指定した語は初出の文、効果音は種類ごとに声との音量差が最も小さい箇所。 */
export const listeningNotes = (timeline, readings = {}, loudest = []) => {
  if (timeline.silent) return "音声なしの見積もり。試聴候補は音声合成後に作成します。";
  const notes = ["試聴候補（自動抽出・試聴の有無は別に記録）"];
  const seen = new Set();
  for (const { text, from } of timeline.scenes.flatMap((s) => s.lines)) {
    const english = text.match(/[A-Za-zＡ-Ｚａ-ｚ][A-Za-zＡ-Ｚａ-ｚ0-9０-９+#-]*/gu) ?? [];
    const terms = new Set([...Object.keys(readings).filter((term) => text.includes(term)), ...english]);
    const fresh = [...terms].filter((term) => !seen.has(term));
    if (fresh.length) notes.push(`${timestamp(from)}　${fresh.join("、")}　${text}`);
    for (const term of fresh) seen.add(term);
  }
  for (const item of loudest) notes.push(item.text);
  if (notes.length === 1) notes.push("該当なし");
  return notes.join("\n");
};

/** 図の開始・終了とシーンの id は暗黙の合図なので除く。条件付きの描画もあるため警告に留める。 */
export const unusedCues = (timeline, used, only) => {
  return timeline.stages.flatMap((stage) => {
    const { id, from, cues } = stage;
    if (only && only !== id) return [];
    const ids = new Set(timeline.scenes.filter((scene) => inStage(scene, stage)).map((s) => s.id));
    return Object.keys(cues)
      .filter((key) => key !== "start" && key !== "end" && !ids.has(key) && !used.has(`${from}:${key}`))
      .map((key) => `図 "${id}" の [${key}] は検査したコマで使われていません`);
  });
};

/** 文字のはみ出し、重なり、小ささを文にして返す。 */
export const reviewText = (items, smallest = SMALLEST) => {
  const problems = [];
  for (const [i, a] of items.entries()) {
    if (a.left < SAFE.left || a.right > SAFE.right || a.top < SAFE.top || a.bottom > SAFE.bottom) problems.push(`画面の端に近すぎる: 「${a.text}」`);
    if (a.size < smallest) problems.push(`文字が小さい（${a.size.toFixed(0)}px）: 「${a.text}」`);
    for (const b of items.slice(i + 1)) {
      const width = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const height = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (width > 4 && height > 6) problems.push(`文字が重なっている: 「${a.text}」と「${b.text}」`);
    }
  }
  return problems;
};

const THUMBNAIL_SMALLEST = 160;
const BADGE = { left: 1480, top: 800 }; // 右下は、YouTube が再生時間を重ねる

/** サムネイルの文字を調べる。動画よりずっと小さく表示されるので、大きさの基準が違う。 */
export const reviewThumbnail = (items) => [
  ...reviewText(items, THUMBNAIL_SMALLEST),
  ...items.filter((item) => item.right > BADGE.left && item.bottom > BADGE.top).map((item) => `再生時間の表示に隠れる: 「${item.text}」`),
];

const BLOCK = 6;

/**
 * 白黒の画面の列から、前後のコマは静かなのに 1 コマだけ大きく変わった場所を探す。
 * なめらかな動きは何コマも続けて変わるので、ここには出ない。
 */
export const inspectDraft = (pixels, { width, height, fps }) => {
  const size = width * height;
  const count = Math.floor(pixels.length / size);
  const [columns, rows] = [Math.floor(width / BLOCK), Math.floor(height / BLOCK)];
  const activity = new Float64Array(count);
  const blank = [];
  let empty = 0;
  const change = (n) => {
    const blocks = new Float32Array(columns * rows);
    if (n < 0 || n >= count) return blocks;
    let min = 255, max = 0;
    for (let y = 0; y < rows * BLOCK; y++) {
      for (let x = 0; x < columns * BLOCK; x++) {
        const at = y * width + x;
        const value = pixels[n * size + at];
        min = Math.min(min, value);
        max = Math.max(max, value);
        if (n) blocks[Math.floor(y / BLOCK) * columns + Math.floor(x / BLOCK)] += Math.abs(value - pixels[(n - 1) * size + at]);
      }
    }
    empty = max - min < 10 ? empty + 1 : 0;
    if (empty === fps) blank.push((n + 1 - fps) / fps);
    // 章見出しと字幕を避け、図の領域の変化量を比べる。
    for (let i = columns * 3; i < blocks.length - columns * 2; i++) activity[n] += blocks[i];
    return blocks.map((sum) => sum / (BLOCK * BLOCK));
  };
  const found = [];
  let [before, now] = [change(0), change(1)];
  for (let n = 1; n < count; n++) {
    const after = change(n + 1);
    const hits = [];
    for (let i = 0; i < now.length; i++) if (now[i] > 14 && before[i] < now[i] * 0.2 && after[i] < now[i] * 0.2) hits.push(i);
    if (hits.length >= 4) {
      const x = hits.reduce((sum, i) => sum + (i % columns), 0) / hits.length;
      const y = hits.reduce((sum, i) => sum + Math.floor(i / columns), 0) / hits.length;
      found.push({ time: n / fps, x: Math.round((x + 0.5) * BLOCK), y: Math.round((y + 0.5) * BLOCK), size: hits.length });
    }
    [before, now] = [now, after];
  }
  return { jumps: found, activity, blank };
};

export const findJumps = (pixels, options) => inspectDraft(pixels, options).jumps;

/** 実ファイルのコマ数・尺・音声を台本と出力設定に照らす。 */
export const checkStreams = (streams, { fps, scale, duration }) => {
  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");
  if (video?.codec_name !== "h264" || audio?.codec_name !== "aac" || Number(audio.sample_rate) !== 48000) {
    throw new Error("完成動画の映像か音声の形式が異なります（H.264、AAC 48 kHz）");
  }
  // MP4 の時刻の丸めで avg_frame_rate が 60.001 などになる。総コマ数と実際の尺で照合する。
  const count = Math.ceil(duration * fps);
  if (video.width !== 1920 * scale || video.height !== 1080 * scale ||
      Number(video.nb_frames) !== count || !(Math.abs(Number(video.duration) * fps - count) < 0.5)) {
    throw new Error(`完成動画の寸法かフレームレートが異なります: ${video.width}×${video.height}、${video.avg_frame_rate}`);
  }
  for (const stream of [video, audio]) {
    if (!(Math.abs(Number(stream.duration) - duration) < 0.1)) throw new Error(`${stream.codec_type} の尺が時刻表と異なります: ${stream.duration} 秒（予定 ${duration} 秒）`);
  }
  return `${video.width}×${video.height}、${fps}fps、${Number(video.duration).toFixed(2)} 秒、H.264、AAC ${Number(audio.sample_rate) / 1000} kHz`;
};
