// script.json の台本を読み上げ、音声と src/timeline.json を作る。
//   npm run voice              VOICEVOX 互換エンジンで音声を作る
//   npm run voice -- --silent  音声なしで長さだけ見積もる（図の下書き用）
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cueSeconds, parseLine, wavSeconds, withReadings } from "./timing.mjs";

const FPS = 30;
const LEAD = 0.5; // シーンの頭の間（秒）
const GAP = 0.3; // 文と文の間
const TAIL = 0.8; // シーンの終わりの間
const MAX_CAPTION = 64; // 字幕 2 行に収まる文字数の目安

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const silent = process.argv.includes("--silent");
const script = JSON.parse(await readFile(path.join(root, "script.json"), "utf8"));
const { engine, style, speed = 1, credit } = script.voice;
const voiceDir = path.join(root, "public/voice");

const post = async (endpoint, params, body) => {
  const url = `${engine}/${endpoint}?${new URLSearchParams(params)}`;
  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body && JSON.stringify(body),
    });
  } catch {
    throw new Error(`音声エンジン ${engine} につながりません。VOICEVOX を起動してください（図だけ先に作るなら --silent）`);
  }
  if (!response.ok) throw new Error(`${endpoint} が失敗しました (${response.status}): ${await response.text()}`);
  return response;
};
const query = async (text) => (await post("audio_query", { text, speaker: style })).json();

const speak = async (segments) => {
  const spoken = segments.map((segment) => ({ ...segment, text: withReadings(segment.text, script.readings) }));
  const text = spoken.map((segment) => segment.text).join("");
  if (silent) {
    const seconds = (text.length * 0.15) / speed;
    let before = 0;
    const cues = {};
    for (const segment of spoken) {
      if (segment.cue) cues[segment.cue] = (before / text.length) * seconds;
      before += segment.text.length;
    }
    return { file: null, seconds, cues };
  }

  const full = { ...(await query(text)), speedScale: speed };
  const name = `${createHash("sha256").update(JSON.stringify([engine, style, text, full])).digest("hex").slice(0, 16)}.wav`;
  const target = path.join(voiceDir, name);
  if (!existsSync(target)) {
    await writeFile(target, Buffer.from(await (await post("synthesis", { speaker: style }, full)).arrayBuffer()));
  }
  const seconds = wavSeconds(await readFile(target));

  // 合図の直前までの文を読ませ、その拍数から全文中の時刻を割り出す。
  const cues = {};
  let prefix = "";
  for (const segment of spoken) {
    if (segment.cue) cues[segment.cue] = cueSeconds(full, prefix ? await query(prefix) : null, seconds);
    prefix += segment.text;
  }
  return { file: `voice/${name}`, seconds, cues };
};

const frames = (seconds) => Math.round(seconds * FPS);
await mkdir(voiceDir, { recursive: true });

const scenes = [];
let from = 0;
let chapter = null; // title のないシーンは前の章の続き
let number = 0;
for (const scene of script.scenes) {
  if (scene.title) chapter = { title: scene.title, number: scene.numbered === false ? null : ++number };
  if (!chapter) throw new Error("最初のシーンには title が必要です");
  let cursor = frames(LEAD);
  const cues = { start: 0 };
  const lines = [];
  for (const raw of scene.lines) {
    const segments = parseLine(raw);
    const caption = segments.map((segment) => segment.text).join("");
    if (caption.length > MAX_CAPTION) console.warn(`字幕が長すぎます（${caption.length} 文字）: ${caption}`);
    const { file, seconds, cues: found } = await speak(segments);
    for (const [name, at] of Object.entries(found)) {
      if (name in cues || name === "end") throw new Error(`シーン "${scene.id}" で合図 [${name}] が重複しています`);
      cues[name] = cursor + frames(at);
    }
    lines.push({ text: caption, file, from: cursor, duration: Math.ceil(seconds * FPS) });
    cursor += Math.ceil(seconds * FPS) + frames(GAP);
  }
  const duration = cursor - frames(GAP) + frames(TAIL);
  cues.end = duration;
  scenes.push({ id: scene.id, ...chapter, from, duration, lines, cues });
  from += duration;
}

const timeline = { title: script.title, fps: FPS, duration: from, credit, silent, captions: script.captions ?? false, bgm: script.bgm ?? null, scenes };
await writeFile(path.join(root, "src/timeline.json"), `${JSON.stringify(timeline, null, 2)}\n`);

if (!silent) {
  const used = new Set(scenes.flatMap((scene) => scene.lines.map((line) => path.basename(line.file))));
  for (const name of await readdir(voiceDir)) {
    if (/^[0-9a-f]{16}\.wav$/.test(name) && !used.has(name)) await rm(path.join(voiceDir, name));
  }
}

const clock = (frame) => {
  const s = Math.floor(frame / FPS);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
const chapters = scenes.flatMap((scene, i) => (script.scenes[i].title ? [`${clock(scene.from)} ${scene.title}`] : []));
await mkdir(path.join(root, "out"), { recursive: true });
await writeFile(
  path.join(root, "out/description.txt"),
  [script.title, "", ...chapters, "", "音声", credit, ...(script.bgm ? ["", "BGM", script.bgm.credit] : [])].join("\n") + "\n",
);
const stamp = (frame) => new Date((frame / FPS) * 1000).toISOString().slice(11, 23).replace(".", ",");
const lines = scenes.flatMap((scene) => scene.lines.map((line) => ({ ...line, from: scene.from + line.from })));
await writeFile(
  path.join(root, "out/captions.srt"),
  lines.map((line, i) => `${i + 1}\n${stamp(line.from)} --> ${stamp(line.from + line.duration)}\n${line.text}\n`).join("\n"),
);
console.log(`${silent ? "音声なしの見積もり" : "音声つき"}: ${clock(from)}、${scenes.length} シーン`);
for (const line of chapters) console.log(`  ${line}`);
