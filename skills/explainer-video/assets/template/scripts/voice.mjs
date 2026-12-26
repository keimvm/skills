// script.json の台本を読み上げ、音声と src/timeline.json を作る。
//   npm run voice              VOICEVOX 互換エンジンで音声を作る
//   npm run voice -- --silent  音声なしで長さだけ見積もる（図の下書き用）
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { peakRms, readWav } from "./audio.mjs";
import { writeSfx } from "./sfx.mjs";
import { buildTimeline, clock, cueSeconds, parseScenes, pronunciation, spokenSegments, timelineKey, voiceNotes, wavSeconds } from "./timing.mjs";
import { chapterLines, writeListing } from "./youtube.mjs";

const MAX_CAPTION = 64; // 字幕 2 行に収まる文字数の目安

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const silent = process.argv.includes("--silent");
const script = JSON.parse(await readFile(path.join(root, "script.json"), "utf8"));
const { engine, style, speed = 1, credit } = script.voice;
if (!Number.isFinite(speed) || speed <= 0) throw new Error("voice.speed は正の数にしてください");
const parsed = parseScenes(script.scenes);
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
const queries = new Map();
const query = async (text) => {
  if (!queries.has(text)) queries.set(text, await (await post("audio_query", { text, speaker: style })).json());
  return queries.get(text);
};

const speak = async (segments) => {
  const spoken = spokenSegments(segments, script.readings);
  const text = spoken.map((segment) => segment.text).join("");
  if (silent) {
    const seconds = (text.length * 0.15) / speed;
    let before = 0;
    const cues = {};
    for (const segment of spoken) {
      if (segment.cue) cues[segment.cue] = (before / text.length) * seconds;
      before += segment.text.length;
    }
    return { file: null, seconds, cues, reading: text };
  }

  const full = { ...(await query(text)), speedScale: speed };
  const name = `${createHash("sha256").update(JSON.stringify([engine, style, text, full])).digest("hex").slice(0, 16)}.wav`;
  const target = path.join(voiceDir, name);
  if (!existsSync(target)) {
    await writeFile(target, Buffer.from(await (await post("synthesis", { speaker: style }, full)).arrayBuffer()));
  }
  const wav = await readFile(target);
  const seconds = wavSeconds(wav);

  // 合図の直前までの文を読ませ、その拍数から全文中の時刻を割り出す。
  const cues = {};
  let prefix = "";
  for (const segment of spoken) {
    if (segment.cue) cues[segment.cue] = cueSeconds(full, prefix ? await query(prefix) : null, seconds);
    prefix += segment.text;
  }
  return { file: `voice/${name}`, seconds, cues, reading: pronunciation(full), peakRms: peakRms(readWav(wav)) };
};

await mkdir(voiceDir, { recursive: true });
const effects = await writeSfx(path.join(root, "public/sfx"));

const spoken = [];
for (const scene of parsed) {
  const lines = [];
  for (const segments of scene) {
    if (typeof segments === "number") {
      lines.push(segments);
      continue;
    }
    const text = segments.map((segment) => segment.text).join("");
    if (text.length > MAX_CAPTION) console.warn(`字幕が長すぎます（${text.length} 文字）: ${text}`);
    lines.push({ text, ...(await speak(segments)) });
  }
  spoken.push(lines);
}

const { duration, scenes, stages } = buildTimeline(script.scenes, spoken);
const timeline = { source: timelineKey(script), title: script.title, duration, credit, silent, captions: script.captions ?? false, sfx: script.sfx ?? true, effects, bgm: script.bgm ?? null, scenes, stages };
await writeFile(path.join(root, "src/timeline.json"), `${JSON.stringify(timeline, null, 2)}\n`);

if (!silent) {
  const used = new Set(scenes.flatMap((scene) => scene.lines.map((line) => path.basename(line.file))));
  for (const name of await readdir(voiceDir)) {
    if (/^[0-9a-f]{16}\.wav$/.test(name) && !used.has(name)) await rm(path.join(voiceDir, name));
  }
}

await writeListing(root, script, timeline);
await writeFile(path.join(root, "out/voice.txt"), voiceNotes(timeline, spoken));
console.log("out/voice.txt");
const stamp = (seconds) => new Date(seconds * 1000).toISOString().slice(11, 23).replace(".", ",");
const lines = scenes.flatMap((scene) => scene.lines);
await writeFile(
  path.join(root, "out/captions.srt"),
  lines.map((line, i) => `${i + 1}\n${stamp(line.from)} --> ${stamp(line.from + line.duration)}\n${line.text}\n`).join("\n"),
);
console.log(`${silent ? "音声なしの見積もり" : "音声つき"}: ${clock(duration)}、${scenes.length} シーン`);
for (const line of chapterLines(timeline)) console.log(`  ${line}`);
