import type { Line } from "../timeline";

/** 声と重なるときだけ、最も強い 100ms の実効値を台詞より約 12dB 下に抑える。 */
export const soundLevel = (lines: Line[], at: number, effect: { duration: number; peakRms: number }, level: number) => {
  let voice = Infinity;
  for (const line of lines) {
    if (line.from >= at + effect.duration) break;
    if (line.from + line.duration > at && line.peakRms) voice = Math.min(voice, line.peakRms);
  }
  return Math.min(level, (voice * 0.25) / effect.peakRms);
};
