import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { peakRms, readWav } from "./audio.mjs";
import { cueSeconds, pronunciation, wavSeconds } from "./timing.mjs";

export class Offline extends Error {}

const request = async (engine, endpoint, params, body) => {
  const url = new URL(endpoint, engine.replace(/\/?$/, "/"));
  if (params) url.search = new URLSearchParams(params);
  let response;
  try {
    response = await fetch(url, {
      method: params ? "POST" : "GET",
      headers: body ? { "content-type": "application/json" } : undefined,
      body: body && JSON.stringify(body),
    });
  } catch (cause) {
    throw new Offline(`音声エンジン ${engine} につながりません。VOICEVOX を起動してください`, { cause });
  }
  if (!response.ok) throw new Error(`${endpoint} が失敗しました (${response.status}): ${await response.text()}`);
  return response;
};

export const speakers = async (engine) => {
  const list = await (await request(engine, "speakers")).json();
  return list.flatMap(({ name, styles }) => styles.map((style) => ({ id: style.id, speaker: name, style: style.name })));
};

export const voiceCredit = async ({ engine, style, credit }) => {
  if (credit?.trim()) return credit.trim();
  const manifest = await (await request(engine, "engine_manifest")).json();
  if (manifest.brand_name !== "VOICEVOX") throw new Error("VOICEVOX 以外の声は、規約に従って voice.credit を指定してください");
  const selected = (await speakers(engine)).find((s) => s.id === style);
  if (!selected) throw new Error(`声の番号 ${style} がありません。npm run speakers で確かめてください`);
  return `VOICEVOX:${selected.speaker}`;
};

export const estimate = (spoken, speed = 1) => {
  const cues = {};
  let text = "";
  const seconds = () => [...text].length * 0.15 / speed;
  for (const segment of spoken) {
    if (segment.cue) cues[segment.cue] = seconds();
    text += segment.text;
  }
  return { file: null, seconds: seconds(), cues, reading: text };
};

export const synthesizer = ({ engine, style, speed = 1 }, voiceDir) => {
  const queries = new Map();
  const query = async (text) => {
    if (!queries.has(text)) queries.set(text, await (await request(engine, "audio_query", { text, speaker: style })).json());
    return queries.get(text);
  };
  return async (spoken) => {
    const text = spoken.map((s) => s.text).join("");
    const full = { ...(await query(text)), speedScale: speed };
    const name = `${createHash("sha256").update(JSON.stringify([engine, style, text, full])).digest("hex").slice(0, 16)}.wav`;
    const target = path.join(voiceDir, name);
    const cached = existsSync(target);
    const wav = cached ? await readFile(target) : Buffer.from(await (await request(engine, "synthesis", { speaker: style }, full)).arrayBuffer());
    const seconds = wavSeconds(wav);
    const level = peakRms(readWav(wav));
    if (!Number.isFinite(seconds) || seconds <= 0 || !level) throw new Error(`音声の長さか音量が不正です: ${text}`);
    if (!cached) await writeFile(target, wav);

    // 合図の直前までの拍数から、全文中の時刻を割り出す。
    const cues = {};
    let prefix = "";
    for (const segment of spoken) {
      if (segment.cue) cues[segment.cue] = cueSeconds(full, prefix ? await query(prefix) : null, seconds);
      prefix += segment.text;
    }
    return { file: `voice/${name}`, seconds, cues, reading: pronunciation(full), peakRms: level };
  };
};
