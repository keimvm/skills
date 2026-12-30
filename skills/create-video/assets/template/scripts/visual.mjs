import { revealSeconds } from "../src/motion.mjs";

export function actionSeconds(scene, name) {
  return scene.move?.at === name ? scene.move.seconds : revealSeconds;
}

export function validateVisual(scene, { check, at, slug, fits, positive }) {
  const { set, view, move, focus, graphic, engine } = scene;
  check(scene.cuts === undefined, "cuts は Canvas 用です");
  if (set !== undefined) {
    check(slug(set) && slug(view) && graphic === undefined, "set と view または graphic を選択");
    check([undefined, "eevee", "cycles"].includes(engine), "engine を確認");
    if (move !== undefined) {
      at(move.at);
      check(positive(move.seconds), "move.seconds を確認");
    }
    if (focus !== undefined) {
      at(focus.at);
      check([focus.x, focus.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1), "focus の座標を確認");
    }
  } else {
    check(!move && !view && !engine && !focus && graphic?.type === "compare", "graphic.type を確認");
    check(fits(graphic.label, 24) && fits(graphic.before, 8) && fits(graphic.after, 8), "比較図の見出しは24字、本文は各8字以内");
    at(graphic.at);
  }
}

export function validateDuration(scene, marks, endTime, check) {
  for (const action of [scene.move, scene.focus, scene.graphic].filter(Boolean)) {
    const end = marks[action.at] + (action === scene.move ? action.seconds : revealSeconds);
    check(end <= endTime, "動作が収まりません。pause を延ばしてください");
  }
}
