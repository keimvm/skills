// 図の動きに合わせる短い効果音を計算で作る。素材を使わないので、権利表記は要らない。
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { peakRms, writeWav } from "./audio.mjs";

const RATE = 48000;
const TAU = Math.PI * 2;

/** 毎回同じ波形になる雑音。 */
const noise = () => {
  let seed = 20261;
  return () => ((seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x3fffffff) - 1;
};

/** 指定した高さの周りだけを通す（状態変数フィルター）。 */
const bandpass = (q) => {
  let [low, band] = [0, 0];
  return (x, frequency) => {
    const f = 2 * Math.sin((Math.PI * Math.min(frequency, 7000)) / RATE);
    low += f * band;
    band += f * (x - low - band / q);
    return band;
  };
};

const render = (seconds, voice) => {
  const count = Math.round(seconds * RATE);
  const samples = Float64Array.from({ length: count }, (_, i) => voice(i / RATE));
  const peak = samples.reduce((max, x) => Math.max(max, Math.abs(x)), 1e-9);
  // 端で波形が途切れると「プチッ」と鳴るので、最後の 8 ミリ秒で必ず 0 に戻す
  return samples.map((x, i) => (x / peak) * Math.min(1, (count - 1 - i) / (0.008 * RATE)));
};

/** 高さが変わっていく音。位相を積み重ねて、つなぎ目をなくす。 */
const tone = (frequencyAt) => {
  let phase = 0;
  return (t) => Math.sin((phase += (TAU * frequencyAt(t)) / RATE));
};
const rise = (t, attack) => Math.min(1, t / attack);

const sounds = {
  /** 押す */
  tap: () => {
    const [hiss, filter, body] = [noise(), bandpass(2), tone((t) => 900 + 900 * Math.exp(-t * 90))];
    return render(0.09, (t) => rise(t, 0.0015) * (filter(hiss(), 2600) * Math.exp(-t * 160) * 0.8 + body(t) * Math.exp(-t * 70) * 0.7));
  },
  /** 物が現れる */
  pop: () => {
    const body = tone((t) => 360 + 300 * (1 - Math.exp(-t * 45)));
    return render(0.16, (t) => rise(t, 0.004) * body(t) * Math.exp(-t * 32));
  },
  /** 視点が移る */
  swoosh: () => {
    const [hiss, filter] = [noise(), bandpass(1.1)];
    return render(0.9, (t) => filter(hiss(), 300 + 900 * Math.sin((Math.PI * t) / 0.9) ** 2) * Math.sin((Math.PI * t) / 0.9) ** 3);
  },
  /** 失敗、故障 */
  alert: () => {
    const notes = [[0, 311], [0.13, 233]].map(([from, frequency]) => [from, tone(() => frequency), tone(() => frequency * 2)]);
    return render(0.55, (t) => notes.reduce((sum, [from, a, b]) => (t < from ? sum : sum + rise(t - from, 0.006) * Math.exp(-(t - from) * 11) * (a(t) + 0.25 * b(t))), 0));
  },
  /** 成功 */
  chime: () => {
    const notes = [[0, 659.3], [0.11, 987.8]].map(([from, frequency]) => [from, tone(() => frequency), tone(() => frequency * 3)]);
    return render(0.9, (t) => notes.reduce((sum, [from, a, b]) => (t < from ? sum : sum + rise(t - from, 0.004) * (Math.exp(-(t - from) * 6) * a(t) + 0.12 * Math.exp(-(t - from) * 16) * b(t))), 0));
  },
};

export const writeSfx = async (dir) => {
  await mkdir(dir, { recursive: true });
  const effects = {};
  for (const [name, make] of Object.entries(sounds)) {
    const samples = make().map((x) => x * 0.8);
    const audio = { rate: RATE, channels: [samples] };
    await writeFile(path.join(dir, `${name}.wav`), writeWav(audio));
    effects[name] = { duration: samples.length / RATE, peakRms: peakRms(audio) };
  }
  return effects;
};
