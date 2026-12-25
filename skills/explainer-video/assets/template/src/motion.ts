import { Easing } from "remotion";

// 動きの速さと加減速はここの名前だけを使う。
export const ease = {
  /** 現れる。すぐ動き出し、静かに止まる。 */
  enter: Easing.bezier(0.16, 1, 0.3, 1),
  /** 場所を移る、カメラが動く。ゆっくり出て、ゆっくり止まる。 */
  move: Easing.bezier(0.6, 0, 0.2, 1),
  /** 去る。 */
  exit: Easing.bezier(0.5, 0, 0.9, 0.5),
  linear: (x: number) => x,
};
export type Ease = keyof typeof ease;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const mix = (a: number, b: number, p: number) => a + (b - a) * p;

/** t が 0 から seconds まで進む間に 0 から 1 へ動く値。 */
export const progress = (t: number, seconds = 0.6, kind: Ease = "enter") => ease[kind](clamp01(t / seconds));

/** t = 0 で立ち上がり、seconds で消える 1 回だけの強調。 */
export const pulse = (t: number, seconds = 0.5) => (t < 0 || t > seconds ? 0 : (1 - t / seconds) ** 2 * clamp01(t / 0.05));

export { hash } from "./hash.ts";
