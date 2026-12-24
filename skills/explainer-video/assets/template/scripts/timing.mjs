// 台本の合図と音声の時刻を結びつける計算。

/** "これは[lb]入口です" を [{cue:null,text:"これは"},{cue:"lb",text:"入口です"}] に分ける。 */
export const parseLine = (raw) => {
  const parts = raw.split(/\[([a-z][a-z0-9-]*)\]/);
  const segments = parts[0] ? [{ cue: null, text: parts[0] }] : [];
  for (let i = 1; i < parts.length; i += 2) segments.push({ cue: parts[i], text: parts[i + 1] });
  if (!segments.some((segment) => segment.text)) throw new Error(`読み上げる文がありません: ${raw}`);
  return segments;
};

/** 読みの指定を長い語から順に一度だけ当てる。字幕の表記は変えない。 */
export const withReadings = (text, readings = {}) => {
  const words = Object.keys(readings).sort((a, b) => b.length - a.length);
  if (!words.length) return text;
  const pattern = new RegExp(words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "g");
  return text.replace(pattern, (word) => readings[word]);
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
