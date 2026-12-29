import { accessSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { chapterWarnings, fps, prepare } from "./timeline.mjs";
import { finish, inspect, narrate, preflight } from "./media.mjs";

const [mode, flag, ...extra] = process.argv.slice(2);
if (!["check", "draft", "render"].includes(mode) || extra.length ||
    (flag !== undefined && !(mode === "draft" && flag === "--silent"))) {
  throw new Error("npm run check | npm run draft [-- --silent] | npm run render");
}
const silent = flag === "--silent";
const draft = mode === "draft";
const width = draft ? 960 : 3840;
const out = draft ? "out/preview" : "out";
const script = JSON.parse(readFileSync("script.json", "utf8"));
const shots = prepare(script);
for (const { scene } of shots) if (scene.set) accessSync("sets/" + scene.set + ".py");
console.log(shots.length + " 場面 / 読み上げ " + shots.reduce((n, s) => n + [...s.text].length, 0) + " 字");
if (mode === "check") process.exit(0);

const voice = process.env.ELEVENLABS_VOICE_ID;
const key = process.env.ELEVENLABS_API_KEY;
delete process.env.ELEVENLABS_API_KEY;
if (!silent && !voice) throw new Error("ELEVENLABS_VOICE_ID が必要です。無音下書きは npm run draft -- --silent");
const { picture } = await import("./picture.mjs");
preflight(script, silent);
for (const name of ["voice", "plates", "video"]) mkdirSync(".cache/" + name, { recursive: true });
const folder = mkdtempSync(".cache/job-");

function stamp(seconds, srt = false) {
  const ms = Math.round(seconds * 1000);
  const time = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
    .map(n => String(n).padStart(2, "0")).join(":");
  return srt ? time + "," + String(ms % 1000).padStart(3, "0") : time.replace(/^00:/, "");
}

function documents(timings, duration, levels) {
  const timeline = timings.map(({ frames, ...item }) => ({ ...item, duration: frames / fps }));
  const captions = [], chapters = [], body = ["# " + script.title];
  const warnings = [];
  for (const [i, t] of timeline.entries()) {
    const { chapter } = script.scenes[i];
    if (chapter) chapters.push({ start: t.start, title: chapter });
    body.push("", "## " + stamp(t.start) + " " + (chapter ?? t.id), "");
    for (const line of t.lines) {
      const { text, start, end } = line;
      captions.push([captions.length + 1, stamp(t.start + start, true) + " --> " + stamp(t.start + end, true), text].join("\n"));
      body.push(text);
      if (end - start < 1 || [...text].length > 10 * (end - start)) warnings.push("- " + stamp(t.start + start) + " " + t.id + "　" + text);
    }
  }
  const credits = [script.bgm, ...script.scenes.flatMap(s => s.sounds ?? [])].map(c => c?.credit).filter(Boolean);
  const review = ["# 書き出し検査", "", [width + "×" + width * 9 / 16, fps + " fps", duration.toFixed(2) + " 秒", levels].join(" / "),
    "", "## 字幕が短い箇所（1秒未満または毎秒10字超）", "", warnings.join("\n") || "該当なし"];
  const problems = chapterWarnings(chapters, duration);
  if (problems.length) review.push("", "## YouTube のチャプター", "", ...problems.map(p => "- " + p));
  const headings = chapters.map(ch => stamp(ch.start) + " " + ch.title);
  const desc = [script.description, headings.join("\n"), script.sources.length && ["参考資料", ...script.sources].join("\n"),
    credits.length && ["音源", ...new Set(credits)].join("\n")].filter(Boolean);
  const docs = { "timeline.json": JSON.stringify({ silent, duration, scenes: timeline }, null, 2),
    "captions.srt": captions.join("\n\n"), "script.md": body.join("\n"), "title.txt": script.title,
    "description.txt": desc.join("\n\n"), "review.md": review.join("\n") };
  for (const [file, text] of Object.entries(docs)) writeFileSync(folder + "/" + file, text.trimEnd() + "\n");
}

try {
  const timings = await narrate(shots, { voice, key, silent, track: folder + "/voice.pcm" });
  const duration = timings.reduce((sum, t) => sum + t.frames, 0) / fps;
  await picture(script, timings, width, folder);
  finish(script, timings, silent, folder);
  const levels = inspect(folder + "/video.mp4", width, duration, silent);
  documents(timings, duration, levels);
  mkdirSync(out, { recursive: true });
  for (const name of ["storyboard", "thumbnail.png", "captions.srt", "timeline.json", "title.txt",
    "description.txt", "script.md", "review.md", "video.mp4"]) {
    const dest = out + "/" + name;
    if (existsSync(dest)) renameSync(dest, folder + "/old-" + name);
    renameSync(folder + "/" + name, dest);
  }
  console.log(out + "/video.mp4", levels);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
