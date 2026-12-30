import { revealSeconds } from "../src/motion.mjs";

export function actionSeconds(scene, name) {
  return scene.move?.at === name ? scene.move.seconds : revealSeconds;
}

export function validateVisual(scene, { check, at, slug, fits, positive }) {
  const { set, view, move, focus, graphic, engine } = scene;
  check(scene.cuts === undefined, "cuts には --example=paper を使います");
  if (set !== undefined) {
    check(slug(set) && slug(view) && graphic === undefined, "set と view または graphic を選択");
    if (set === "meeting") check(["wide", "side", "overhead"].includes(view), "meeting の view を確認");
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
    check(!move && !view && !engine && !focus && ["minutes", "compare"].includes(graphic?.type), "graphic.type を確認");
    const limit = graphic.type === "compare" ? 8 : 12;
    check(fits(graphic.label, 24) && fits(graphic.before, limit) && fits(graphic.after, limit), "図の見出しは24字、本文は各" + limit + "字以内");
    at(graphic.at);
  }
}

export function validateDuration(scene, marks, endTime, check) {
  for (const action of [scene.move, scene.focus, scene.graphic].filter(Boolean)) {
    const end = marks[action.at] + (action === scene.move ? action.seconds : revealSeconds);
    check(end <= endTime, "動作が収まりません。pause を延ばしてください");
  }
}
