// 台本の確認、音声の作成と描画前の準備で同じ時刻表を使う。
import { existsSync, realpathSync } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { manuscript, parseScript, prepareStages } from "./project.mjs";
import { writeSfx } from "./sfx.mjs";
import { estimate, Offline, speakers, synthesizer, voiceCredit } from "./speech.mjs";
import { buildTimeline, clock, timelineKey, voiceNotes } from "./timing.mjs";
import { chapterLines, writeListing } from "./youtube.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = path.join(root, "out");
const voiceDir = path.join(root, "public/voice");
const timelineFile = path.join(root, "src/timeline.json");
const readScript = async () => JSON.parse(await readFile(path.join(root, "script.json"), "utf8"));

const narrate = async (script, parsed, silent) => {
  const credit = silent ? script.voice.credit ?? "" : await voiceCredit(script.voice);
  const speak = silent ? (parts) => estimate(parts, script.voice.speed) : synthesizer(script.voice, voiceDir);
  const spoken = [];
  for (const scene of parsed) {
    const lines = [];
    for (const item of scene) {
      lines.push(typeof item === "number" ? item : { text: item.text, ...(await speak(item.spoken)) });
    }
    spoken.push(lines);
  }
  const timeline = {
    ...buildTimeline(script.scenes, spoken), source: timelineKey(script), title: script.title, credit, silent,
    captions: script.captions ?? false, sfx: script.sfx ?? true, bgm: script.bgm ?? null,
  };
  return { timeline, spoken };
};

const saveVoice = async ({ timeline, spoken }) => {
  timeline.effects = await writeSfx(path.join(root, "public/sfx"));
  await writeFile(timelineFile, `${JSON.stringify(timeline, null, 2)}\n`);
  await writeFile(path.join(out, "voice.txt"), voiceNotes(timeline, spoken));
  console.log("out/voice.txt");
  if (!timeline.silent) {
    const used = new Set(timeline.scenes.flatMap((scene) => scene.lines.map((line) => path.basename(line.file))));
    for (const name of await readdir(voiceDir)) {
      if (/^[0-9a-f]{16}\.wav$/.test(name) && !used.has(name)) await rm(path.join(voiceDir, name));
    }
  }
};

const cachedTimeline = async (script) => {
  if (!existsSync(timelineFile)) return;
  const timeline = JSON.parse(await readFile(timelineFile, "utf8"));
  if (timeline.source !== timelineKey(script)) return;
  const files = timeline.scenes.flatMap((s) => s.lines.map((l) => l.file).filter(Boolean));
  for (const sound of Object.keys(timeline.effects)) files.push(`sfx/${sound}.wav`);
  if (files.every((file) => existsSync(path.join(root, "public", file)))) return timeline;
};

const stamp = (seconds) => new Date(seconds * 1000).toISOString().slice(11, 23).replace(".", ",");
const captions = (timeline) => timeline.scenes.flatMap((scene) => scene.lines)
  .map((line, i) => `${i + 1}\n${stamp(line.from)} --> ${stamp(line.from + line.duration)}\n${line.text}\n`).join("\n");

/** plan は確認用の原稿と図だけを作り、既存の音声・時刻表・投稿文を変更しない。 */
export const prepare = async (mode) => {
  const script = await readScript();
  const parsed = parseScript(script);
  const pending = await prepareStages(root, script.scenes);
  const warnings = pending.map((file) => `ひな形を描き替えてください: ${file}`);
  if (mode === "video" && pending.length) throw new Error(warnings.join("\n"));
  if (mode !== "plan" && script.bgm && !existsSync(path.join(root, "public", script.bgm.file))) {
    throw new Error(`BGM がありません: public/${script.bgm.file}`);
  }
  await mkdir(out, { recursive: true });
  const preview = mode === "preview";
  let timeline = (preview || mode === "video") ? await cachedTimeline(script) : undefined;
  if (!timeline) {
    if (mode !== "plan") await mkdir(voiceDir, { recursive: true });
    let result;
    try {
      result = await narrate(script, parsed, mode === "silent" || mode === "plan");
    } catch (error) {
      if (!preview || !(error instanceof Offline)) throw error;
      console.warn(error.message);
      result = await narrate(script, parsed, true);
    }
    timeline = result.timeline;
    if (mode !== "plan") await saveVoice(result);
  }
  if (mode === "video" && timeline.silent) throw new Error("音声なしの見積もりです。npm run voice で音声を作ってください");
  const info = manuscript(script.title, timeline);
  await writeFile(path.join(out, "script.txt"), info.text);
  for (const warning of warnings) console.warn(`  ! ${warning}`);
  if (!preview) for (const warning of info.warnings) console.warn(`  ! ${warning}`);
  console.log(`out/script.txt（${timeline.silent ? "音声なしの見積もり" : "音声つき"}、${clock(timeline.duration)}、${timeline.scenes.length} シーン）`);
  if (mode !== "plan") {
    await writeListing(root, script, timeline);
    await writeFile(path.join(out, "captions.srt"), captions(timeline));
  }
  return { script, timeline, warnings: [...warnings, ...info.warnings] };
};

if (existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: { speakers: { type: "boolean" }, plan: { type: "boolean" }, silent: { type: "boolean" } } });
  if (values.speakers) {
    for (const { id, speaker, style } of await speakers((await readScript()).voice.engine)) console.log(`${id}　${speaker}（${style}）`);
  } else {
    const { timeline } = await prepare(values.plan ? "plan" : values.silent ? "silent" : "voice");
    for (const line of chapterLines(timeline)) console.log(`  ${line}`);
  }
}
