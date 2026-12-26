import data from "./timeline.json";

// 時刻はすべて秒。timeline.json は `npm run voice` が作る。手で直さない。
export type Line = { text: string; file: string | null; from: number; duration: number; peakRms?: number };
export type Scene = {
  id: string;
  title: string;
  /** 章の番号。導入やまとめなど番号を付けない章は null。 */
  number: number | null;
  /** このシーンで章が始まるか。 */
  opens: boolean;
  from: number;
  duration: number;
  lines: Line[];
};
/** 1 枚の図。同じ stage のシーンが続く間、途切れずに育つ。cues は図の先頭からの時刻。 */
export type Stage = { id: string; from: number; duration: number; cues: Record<string, number> };
export type Timeline = {
  source: string;
  title: string;
  duration: number;
  credit: string;
  silent: boolean;
  captions: boolean;
  sfx: boolean;
  effects: Record<string, { duration: number; peakRms: number }>;
  bgm: { file: string; volume?: number; credit: string } | null;
  scenes: Scene[];
  stages: Stage[];
};

export const timeline = data as unknown as Timeline;
