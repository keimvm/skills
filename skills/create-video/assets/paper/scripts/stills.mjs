// 動画化せず、作画中のカットを同じ描画関数で確認する。音声サービスは呼ばない。
import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createCanvas } from "@napi-rs/canvas";
import { narrate } from "./media.mjs";
import { cutTimes, fps, prepare, sampleFrames, selectShots } from "./timeline.mjs";
import { page, sans } from "../src/ink.mjs";
import { propsFor, stateAt } from "../src/motion.mjs";
import { draw } from "../src/scenes.mjs";

const args = process.argv.slice(2);
const cached = args.includes("--cached-only");
const selection = args.find(s => s.startsWith("--scenes="));
assert(args.length === Number(cached) + Number(!!selection), "npm run stills -- [--cached-only] [--scenes=id1,id2]");
const script = JSON.parse(readFileSync("script.json", "utf8"));
const context = prepare(script);
const shots = selectShots(context, selection?.slice(9).split(","));
const timings = await narrate(shots, { context, voice: process.env.ELEVENLABS_VOICE_ID, silent: !cached, cachedOnly: true });
const cells = shots.flatMap(({ scene }, i) => {
  const timing = timings[i];
  const props = propsFor(scene, timing);
  if (cached && script.voicevox && scene === context.at(-1).scene) props.credit = "VOICEVOX:" + script.voicevox.name;
  const frames = sampleFrames({ ...timing, duration: timing.frames / fps, views: cutTimes(scene, timing.marks) });
  return frames.map(frame => ({ props, frame }));
});

const dir = "out/stills";
mkdirSync(dir, { recursive: true });
const stale = new Set(readdirSync(dir).filter(f => /^page-\d+\.jpg$/.test(f)));
const canvas = page(960);
for (let i = 0; i < cells.length; i += 18) {
  const batch = cells.slice(i, i + 18);
  const sheet = createCanvas(3 * 448, Math.ceil(batch.length / 3) * 276);
  const g = sheet.getContext("2d");
  g.fillStyle = "#10121c";
  g.fillRect(0, 0, sheet.width, sheet.height);
  g.fillStyle = "#fff";
  g.font = '13px "' + sans + '"';
  for (const [j, { props, frame }] of batch.entries()) {
    const s = stateAt(props, frame, fps);
    const x = (j % 3) * 448, y = Math.floor(j / 3) * 276;
    draw(canvas, s);
    g.drawImage(canvas, x, y, 448, 252);
    g.fillText(s.id + " / " + s.view + "  +" + s.seconds.toFixed(2) + "s", x + 6, y + 269, 435);
  }
  const name = "page-" + String(i / 18 + 1).padStart(3, "0") + ".jpg";
  writeFileSync(dir + "/" + name, sheet.toBuffer("image/jpeg", 92));
  stale.delete(name);
}
for (const name of stale) rmSync(dir + "/" + name);
console.log(dir, cells.length + " コマ", cached ? "合成済みの声" : "推定時刻");
