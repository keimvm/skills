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
      const diff = line.peakRms ? `${(20 * Math.log10(gain * effect.peakRms / line.peakRms)).toFixed(1)} dB` : "音声なし";
      notes.push(`${stamp}　${diff}　${line.text}`);
    }
  }
  if (!events.size) notes.push("効果音なし");
  return { notes: notes.join("\n") + "\n", warnings };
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

const THUMBNAIL_SMALLEST = 100; // 関連動画の欄（幅 168px 前後）まで縮んでも読める大きさ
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
export const findJumps = (pixels, { width, height, fps }) => {
  const size = width * height;
  const count = Math.floor(pixels.length / size);
  const [columns, rows] = [Math.floor(width / BLOCK), Math.floor(height / BLOCK)];
  const change = (n) => {
    const blocks = new Float32Array(columns * rows);
    if (n < 1 || n >= count) return blocks;
    for (let y = 0; y < rows * BLOCK; y++) {
      for (let x = 0; x < columns * BLOCK; x++) {
        const at = y * width + x;
        blocks[Math.floor(y / BLOCK) * columns + Math.floor(x / BLOCK)] += Math.abs(pixels[n * size + at] - pixels[(n - 1) * size + at]);
      }
    }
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
  return found;
};
