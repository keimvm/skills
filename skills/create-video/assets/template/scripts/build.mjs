import { accessSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { chapterWarnings, cutTimes, fps, prepare, selectShots } from "./timeline.mjs";
import { finish, inspect, narrate, preflight, resolveSounds, wav } from "./media.mjs";
import { listenFiles } from "./listen.mjs";
import { publishChat, readFeedback, reviewFiles } from "./review.mjs";

const [mode, ...flags] = process.argv.slice(2);
const voiceOnly = mode === "voice";
const draft = mode === "draft";
const silent = flags.includes("--silent");
const cached = flags.includes("--cached-only");
const selection = flags.find(s => /^--(scenes|around)=/.test(s));
if (!["check", "voice", "draft", "render"].includes(mode) ||
    flags.length !== Number(!!selection) + Number(silent) + Number(cached) ||
    (selection && !draft && !voiceOnly) || (silent && (!draft || cached)) || (cached && mode === "check")) {
  throw new Error("npm run check | npm run voice | npm run draft [-- --silent] | npm run render。" +
    "voice と draft は --scenes=id1,id2 または前後を含む --around=id1,id2、音声付きは --cached-only に対応");
}
const width = draft ? 960 : 3840;
const out = voiceOnly ? (selection ? "out/voice-excerpt" : "out/voice") :
  draft ? (selection ? "out/excerpt" : "out/preview") : "out";
const script = JSON.parse(readFileSync("script.json", "utf8"));
const context = prepare(script, { voiceOnly });
const feedback = voiceOnly ? [] : readFeedback();
script.thumbnail ??= { scene: context[0].scene.id, lines: [script.title] };
const ids = selection ? selection.slice(selection.indexOf("=") + 1).split(",") : undefined;
const shots = selectShots(context, ids, selection?.startsWith("--around="));
script.scenes = shots.map(shot => shot.scene);
if (!voiceOnly) for (const { scene } of shots) if (scene.set) accessSync("sets/" + scene.set + ".py");
console.log(shots.length + " 場面 / 読み上げ " + shots.reduce((n, s) => n + [...s.text].length, 0) + " 字");
if (mode === "check") process.exit(0);

const voice = process.env.ELEVENLABS_VOICE_ID;
const key = cached ? undefined : process.env.ELEVENLABS_API_KEY;
delete process.env.ELEVENLABS_API_KEY;
delete process.env.ELEVENLABS_VOICE_ID;
if (!silent && !script.voicevox && !voice) {
  throw new Error("台本の voicevox または ELEVENLABS_VOICE_ID が必要です。" + (voiceOnly ? "" : "無音下書きは npm run draft -- --silent"));
}
const lengths = preflight(script, silent, voiceOnly);
const picture = voiceOnly ? null : (await import("./picture.mjs")).picture;
for (const name of ["voice", "plates", "video"]) mkdirSync(".cache/" + name, { recursive: true });
const folder = mkdtempSync(".cache/job-");

function stamp(seconds, srt = false) {
  const ms = srt ? Math.round(seconds * 1000) : Math.floor(seconds) * 1000;
  const time = [Math.floor(ms / 3600000), Math.floor(ms / 60000) % 60, Math.floor(ms / 1000) % 60]
    .map(n => String(n).padStart(2, "0")).join(":");
  return srt ? time + "," + String(ms % 1000).padStart(3, "0") : time.replace(/^00:/, "");
}

function documents(timings, duration, levels) {
  const timeline = timings.map(({ frames, ...item }) => ({ ...item, duration: frames / fps }));
  const captions = [], chapters = [], body = ["# " + script.title];
  const warnings = [];
  for (const [i, t] of timeline.entries()) {
    const { chapter, cuts } = script.scenes[i];
    if (chapter) {
      chapters.push({ start: t.start, title: chapter });
      body.push("", "## " + stamp(t.start) + " " + chapter);
    }
    if (!voiceOnly && cuts) t.views = cutTimes(script.scenes[i], t.marks);
    const time = t.start + t.lines[0].start;
    body.push("", voiceOnly ? "**" + stamp(time) + "**" : "[" + stamp(time) + "](review.html#t=" + time.toFixed(3) + ")", "",
      t.lines.map(l => l.text).join(""));
    if (voiceOnly && t.lines.some(l => l.read)) body.push("", "> 読み上げ文　" + shots[i].text);
    for (const line of t.lines) {
      const { text, start, end } = line;
      captions.push([captions.length + 1, stamp(t.start + start, true) + " --> " + stamp(t.start + end, true), text].join("\n"));
      if (end - start < 1 || [...text].length > 10 * (end - start)) warnings.push("- " + stamp(t.start + start) + " " + t.id + "　" + text);
    }
  }
  const credits = voiceOnly ? [] : [script.bgm, ...script.scenes.flatMap(s => s.sounds ?? [])].map(c => c?.credit).filter(Boolean);
  if (script.voicevox && !silent) credits.unshift("VOICEVOX:" + script.voicevox.name);
  const format = voiceOnly ? "ナレーションのみ" : width + "×" + width * 9 / 16 + " / " + fps + " fps";
  const review = ["# 書き出し検査" + (selection ? "（抜粋・抜粋内の時刻）" : ""), "",
    [format + (draft ? "（軽量版）" : ""), duration.toFixed(2) + " 秒", levels].join(" / "),
    "", "## 字幕が短い箇所（1秒未満または毎秒10字超）", "", warnings.join("\n") || "該当なし"];
  const tails = timeline.flatMap((t, i) => {
    if (!t.tailWarning && !t.checkTrim && !(voiceOnly && t.suggestedTrimEnd)) return [];
    const position = stamp(t.start + Math.max(0, (t.voiceEnd ?? t.lines.at(-1).end) - 2));
    const clip = voiceOnly ? "（tails.wav " + (i * 2.5) + " 秒）" : "";
    const hint = t.suggestedTrimEnd ? "　追加で詰める候補 " + t.suggestedTrimEnd + " 秒" : "";
    const issue = [t.tailWarning, t.checkTrim && "最後の文字の推定時刻より早くカット"].filter(Boolean).join("、");
    return ["- " + position + " 付近 " + t.id + clip + "　" + (issue || "末尾の間") + hint];
  });
  if (tails.length) review.push("", "## 語尾の試聴候補（息や余韻も含む）", "", ...tails);
  const problems = selection ? [] : chapterWarnings(chapters, duration);
  if (problems.length) review.push("", "## YouTube のチャプター", "", ...problems.map(p => "- " + p));
  if (voiceOnly && script.voicevox) {
    review.push("", "## VOICEVOX の読み", "", "場面ごとに字幕と合成時の読みを並べます。アクセントや無声化の記号は省いています。");
    for (const t of timeline) {
      const reading = t.kana?.replaceAll(/[\/_']/g, "") || "（読みの記録なし）";
      review.push("", "**" + stamp(t.start + t.lines[0].start) + "　" + t.id + "**　" + t.lines.map(l => l.text).join(""), "", reading);
    }
  }
  const headings = chapters.map(ch => stamp(ch.start) + " " + ch.title);
  const desc = [script.description, headings.join("\n"), script.sources?.length && ["参考資料", ...script.sources].join("\n"),
    credits.length && ["音源", ...new Set(credits)].join("\n")].filter(Boolean);
  const snapshot = { title: script.title, credits: [...new Set(credits)], silent, duration, chapters,
    ...(selection && { excerpt: true }), scenes: timeline };
  const docs = { "timeline.json": JSON.stringify(snapshot, null, 2),
    "captions.srt": captions.join("\n\n"), "script.md": body.join("\n"), "review.md": review.join("\n") };
  if (!selection) Object.assign(docs, { "title.txt": script.title, "description.txt": desc.join("\n\n") });
  for (const [file, text] of Object.entries(docs)) writeFileSync(folder + "/" + file, text.trimEnd() + "\n");
  const names = Object.keys(docs);
  const pages = voiceOnly ? listenFiles(folder, snapshot) : reviewFiles(folder, snapshot, feedback, draft);
  for (const [file, content] of pages) {
    writeFileSync(folder + "/" + file, content + "\n");
    names.push(file);
  }
  return names;
}

try {
  const track = folder + "/voice.pcm";
  const tails = voiceOnly ? folder + "/tails.pcm" : undefined;
  const timings = await narrate(shots, { voice, key, cachedOnly: cached, silent, track, context, tails,
    onVoice: (id, hit) => console.log(id, hit ? "音声を再利用" : cached ? "音声なし" : "音声を合成") });
  const duration = timings.reduce((sum, t) => sum + t.frames, 0) / fps;
  const main = voiceOnly ? "narration.wav" : "video.mp4";
  const files = [];
  let levels;
  if (voiceOnly) {
    wav(track, folder + "/" + main);
    wav(tails, folder + "/tails.wav");
    files.push("tails.wav");
    levels = "48 kHz / モノラル・音量調整前";
  } else {
    const options = { excerpt: !!selection, compact: draft, silent };
    if (!silent) script.scenes = resolveSounds(shots, timings, context, lengths);
    await picture(script, timings, width, folder, options);
    finish(script, timings, silent, folder, options);
    levels = inspect(folder + "/" + main, width, duration, silent);
    // 同じ合図でも改稿後はコマが変わる。前の MP4 から取り出した検査画像を残さない。
    mkdirSync(folder + "/inspect");
    files.push("storyboard", "inspect");
    if (!selection) files.push("thumbnail.png");
  }
  files.push(...documents(timings, duration, levels), main);
  mkdirSync(out, { recursive: true });
  for (const name of files) {
    const dest = out + "/" + name;
    if (existsSync(dest)) renameSync(dest, folder + "/old-" + name);
    renameSync(folder + "/" + name, dest);
  }
  if (draft || voiceOnly) publishChat(out, files);
  console.log(out + "/" + main, duration.toFixed(2) + " 秒", levels);
} finally {
  rmSync(folder, { recursive: true, force: true });
}
