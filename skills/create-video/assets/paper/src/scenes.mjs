// 作品の描画はここで差し替える。座標は 960×540、時間は秒。
import { begin, finish, rect, oval, label, ease, gold, cream, sans } from "./ink.mjs";
import { revealSeconds } from "./motion.mjs";

export function draw(canvas, s) {
  begin(canvas);
  if (s.view === "door") {
    label(s.chapter, 480, 260, 48);
  } else {
    const radius = s.view === "close" ? 130 : 55;
    const progress = s.beat === undefined ? s.progress : ease(s.beat / (s.cut.seconds ?? revealSeconds));
    rect(110, 240, 740, 2, cream);
    oval(200 + 560 * progress, 241, radius, radius, gold);
    if (s.credit) label(s.credit, 800, 37, 16, cream, sans, 285);
  }
  finish(canvas, s.rows);
}

export function thumbnail(canvas, state, lines) {
  begin(canvas);
  oval(760, 270, 138, 138, gold);
  lines.forEach((s, i) => label(s, 334, 270 + (i - (lines.length - 1) / 2) * 98, 76, cream, sans, 510));
}
