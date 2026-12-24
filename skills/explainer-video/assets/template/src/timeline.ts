import data from "./timeline.json";

export type Line = { text: string; file: string | null; from: number; duration: number };
export type SceneTiming = {
  id: string;
  title: string;
  /** 章の番号。導入やまとめなど番号を付けない章は null。 */
  number: number | null;
  from: number;
  duration: number;
  lines: Line[];
  cues: Record<string, number>;
};
export type Timeline = {
  title: string;
  fps: number;
  duration: number;
  credit: string;
  silent: boolean;
  captions: boolean;
  bgm: { file: string; volume?: number; credit: string } | null;
  scenes: SceneTiming[];
};

// timeline.json は `npm run voice` が作る。手で直さない。
export const timeline = data as unknown as Timeline;
