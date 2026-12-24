import assert from "node:assert/strict";
import test from "node:test";
import { cueSeconds, parseLine, wavSeconds, withReadings } from "../skills/explainer-video/assets/template/scripts/timing.mjs";

const query = (phrases, length = 0.1) => ({
  prePhonemeLength: 0.1,
  speedScale: 1,
  accent_phrases: phrases.map(([moras, pause]) => ({
    moras: Array.from({ length: moras }, () => ({ consonant_length: null, vowel_length: length })),
    pause_mora: pause ? { consonant_length: null, vowel_length: pause } : null,
  })),
});
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test("台本を合図で分ける", () => {
  assert.deepEqual(parseLine("入口が[lb]これ"), [{ cue: null, text: "入口が" }, { cue: "lb", text: "これ" }]);
  assert.deepEqual(parseLine("[a]先頭"), [{ cue: "a", text: "先頭" }]);
  assert.deepEqual(parseLine("配列[0]"), [{ cue: null, text: "配列[0]" }]);
  assert.throws(() => parseLine("[a]"));
});

test("読みは長い語を優先し、置き換えた結果には当てない", () => {
  assert.equal(withReadings("Web API と API", { API: "エーピーアイ", "Web API": "ウェブAPI" }), "ウェブAPI と エーピーアイ");
  assert.equal(withReadings("C++", { "C++": "シープラプラ" }), "シープラプラ");
});

test("合図の時刻は文中の間を含み、話速で縮む", () => {
  const full = query([[3, 0.4], [2, 0]]);
  near(cueSeconds(full, null, 1.1), 0.1);
  near(cueSeconds(full, query([[3, 0]]), 1.1), 0.8);
  near(cueSeconds({ ...full, speedScale: 2 }, query([[3, 0]]), 0.55), 0.4);
});

test("拍の長さがないエンジンでは拍数の割合で見積もる", () => {
  near(cueSeconds(query([[3, 0], [1, 0]], 0), query([[3, 0]], 0), 2), 1.5);
});

test("WAV の長さを読む", () => {
  const wav = Buffer.alloc(44 + 48000);
  wav.write("RIFF", 0);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt32LE(48000, 28);
  wav.write("data", 36);
  wav.writeUInt32LE(48000, 40);
  assert.equal(wavSeconds(wav), 1);
  assert.throws(() => wavSeconds(Buffer.alloc(44)));
});
