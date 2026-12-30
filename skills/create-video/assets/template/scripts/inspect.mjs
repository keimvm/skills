// 完成した MP4 を読む。台本や素材が変更されていても、最後の書き出しの時刻で確認する。
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { ffmpeg, selectFrames } from "./media.mjs";
import { captionLeads, fps, sampleFrames } from "./timeline.mjs";

const args = process.argv.slice(2);
const dir = args.includes("--final") ? "out" : args.includes("--excerpt") ? "out/excerpt" : "out/preview";
const crop = args.find(s => /^--crop=\d+,\d+,\d+,\d+$/.test(s));
const offset = args.find(s => /^--offset=-?\d+$/.test(s));
const overview = args.includes("--overview");
const clip = args.find(s => /^--clip=[a-z][a-z0-9-]*,[a-z][a-z0-9-]*$/.test(s));
const targets = args.filter(s => /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)?$/.test(s));
const options = Number(dir !== "out/preview") + Number(!!crop) + Number(!!offset);
assert((overview || clip ? !targets.length && !crop && !offset : targets.length) &&
  args.length === targets.length + Number(overview || !!clip) + options,
  "npm run inspect -- [--final | --excerpt] (--overview | --clip=最初のID,最後のID | scene[.cue] ... [--offset=フレーム数] [--crop=x,y,幅,高さ])");
const file = dir + "/video.mp4";
const timeline = JSON.parse(readFileSync(dir + "/timeline.json"));
const entries = "stream=width,height,nb_frames" + (overview ? ":packet=pts_time:chapter=start_time,end_time:chapter_tags=title" : "");
const probe = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0",
  "-show_entries", entries, "-of", "json", file], { maxBuffer: 32 * 1024 ** 2 }));
const { width, height, nb_frames } = probe.streams[0];
const count = Math.round(timeline.duration * fps);
assert(count >= 3 && Number(nb_frames) === count, "動画と時刻表のフレーム数を確認してください");

// 各場面は独立したキーフレームで始まる。編集済みの劇伴・音量と字幕をそのまま抜き出す。
if (clip) {
  const [from, to] = clip.slice(7).split(",");
  const get = id => timeline.scenes.find(s => s.id === id);
  const a = get(from), b = get(to);
  assert(a && b && b.start >= a.start, "抜粋の最初と最後の場面を確認してください");
  const frames = Math.round((b.start + b.duration - a.start) * fps);
  mkdirSync(dir + "/inspect", { recursive: true });
  const dest = dir + "/inspect/" + from + "--" + to + ".mp4";
  const temp = dest + ".tmp.mp4";
  try {
    ffmpeg(["-xerror", "-ss", String(a.start), "-i", file, "-t", String(frames / fps),
      "-map", "0:v:0", "-map", "0:a:0", "-map_chapters", "-1", "-map_metadata", "-1",
      "-c", "copy", "-frames:v", String(frames), "-movflags", "+faststart", temp]);
    const { streams } = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_streams", "-of", "json", temp]));
    assert(Number(streams[0].nb_frames) === frames && streams.every(s => Math.abs(+s.duration - frames / fps) < 0.08),
      "抜粋と時刻表の長さが一致しません");
    renameSync(temp, dest);
    console.log(dest, (frames / fps).toFixed(2) + " 秒");
  } finally { rmSync(temp, { force: true }); }
}

// 同じ尺の別版の字幕を取り違えても、総尺やフレーム数だけでは分からない。
function checkTiming() {
  // H.264 の格納順と表示順は異なる。全コマの表示時刻を見てから、番号で抽出する。
  const times = probe.packets.map(p => Number(p.pts_time)).sort((a, b) => a - b);
  assert.equal(times.length, count, "映像のパケット数を確認してください");
  const bad = times.findIndex((t, i) => !Number.isFinite(t) || Math.abs(t - i / fps) > 0.0001);
  assert(bad < 0, "映像の表示時刻がずれています。フレーム " + bad + " / " + times[bad] + " 秒");
  if (timeline.chapters) {
    const chapters = timeline.excerpt || timeline.chapters[0]?.start !== 0 ? [] : timeline.chapters;
    assert.equal(probe.chapters.length, chapters.length, "MP4 の章数を確認してください");
    for (const [i, ch] of chapters.entries()) {
      const actual = probe.chapters[i];
      const end = chapters[i + 1]?.start ?? timeline.duration;
      assert(actual.tags?.title === ch.title && Math.abs(+actual.start_time - ch.start) < .001 &&
        Math.abs(+actual.end_time - end) < .001, "MP4 の章名・章境を確認 " + ch.title);
    }
  }
  const path = dir + "/captions.srt";
  if (!existsSync(path)) return "captions.srt が見つかりません";
  const blocks = readFileSync(path, "utf8").replaceAll("\r\n", "\n").replace(/^\uFEFF/, "").trimEnd().split("\n\n");
  const millis = s => {
    const m = /^(\d{2,}):([0-5]\d):([0-5]\d),(\d{3})$/.exec(s);
    return m ? ((+m[1] * 60 + +m[2]) * 60 + +m[3]) * 1000 + +m[4] : NaN;
  };
  let i = 0;
  for (const scene of timeline.scenes) for (const line of scene.lines) {
    const [id, range = "", ...body] = (blocks[i++] ?? "").split("\n");
    const span = range.split(" --> ").map(millis);
    if (id !== String(i) || body.join("\n").trimEnd() !== line.text.trimEnd() || span.length !== 2 ||
        span[0] !== Math.round((scene.start + line.start) * 1000) || span[1] !== Math.round((scene.start + line.end) * 1000)) {
      return "captions.srt の " + i + " 番目が時刻表と異なります（" + scene.id + "）";
    }
  }
  if (blocks.length !== i) return "captions.srt に余分な字幕があります";
}

// 暗転や長い静止には演出上の意図もある。失敗扱いせず、実際の位置へ戻れるようにする。
function reportSignals(folder, raw, subtitleIssue) {
  const labels = { black: "暗転", freeze: "ほぼ静止", silence: "無音" };
  const starts = new Map(), events = [];
  function close(kind, end) {
    const start = starts.get(kind);
    if (start === undefined) return;
    starts.delete(kind);
    const scene = timeline.scenes.findLast(s => s.start <= start + 1e-6);
    const offset = Math.round((start - scene.start) * fps);
    events.push({ start, end, kind, id: scene.id, offset });
  }
  for (const [, kind, edge, value] of raw.matchAll(/lavfi\.(?:freezedetect\.)?(black|freeze|silence)_(start|end)=([\d.]+)/g)) {
    if (edge === "start") starts.set(kind, Number(value));
    else close(kind, Number(value));
  }
  for (const kind of starts.keys()) close(kind, timeline.duration);
  const rows = events.sort((a, b) => a.start - b.start).map(({ start, end, kind, id, offset }) =>
    "- " + start.toFixed(2) + " 秒から " + (end - start).toFixed(2) + " 秒間　" + labels[kind] +
    "　`" + id + " --offset=" + offset + "`");
  const note = "縮小した画面で暗転と4秒以上の静止を検出。" +
    (timeline.silent ? "無音試写のため音の検査は省略。" : "音は −67 dB 以下が1秒以上続く箇所。");
  if (subtitleIssue) rows.unshift("- " + subtitleIssue);
  const checked = "表示時刻 " + count + " コマを照合。" + (subtitleIssue ? "" : "字幕ファイルと時刻表は一致。");
  const leads = captionLeads(timeline.scenes);
  const report = ["# 見直す候補", "", checked, note, "", rows.join("\n") || "該当なし"];
  if (leads.length) {
    report.push("", "## 字幕が合図より先に出る箇所", "",
      "同じ字幕の途中で絵や音を変える場合も含みます。数字や答えが先に読めると困る所だけ、合図の直前を確認します。", "");
    for (const item of leads) {
      report.push("- " + item.at.toFixed(2) + " 秒の合図より " + item.lead.toFixed(2) +
        " 秒前から表示　`" + item.target + " --offset=-1`　" + item.text);
    }
  }
  writeFileSync(folder + "/attention.md", report.join("\n") + "\n");
  console.log(folder + "/attention.md", rows.length + " 箇所、字幕が先の合図 " + leads.length + " 箇所");
}

if (overview) {
  const subtitleIssue = checkTiming();
  // 画面を切り替える台本では、短い絵や章扉・エンドカードも一覧で確認する。
  const folder = dir + "/inspect/overview";
  mkdirSync(folder, { recursive: true });
  const cells = timeline.scenes.flatMap(scene => {
    const first = Math.round(scene.start * fps);
    return sampleFrames(scene).map(i => ({ id: scene.id, frame: first + i, seconds: (first + i) / fps }));
  });
  const filter = "[0:v]split[grid][scan];[scan]scale=160:90:flags=fast_bilinear,format=yuv420p," +
    "blackdetect=d=0:pic_th=0.997:pix_th=0.055,freezedetect=n=-52dB:d=4,metadata=mode=print:file=-,nullsink;" +
    (timeline.silent ? "" : "[0:a]silencedetect=n=-67dB:d=1,ametadata=mode=print:file=-,anullsink;") +
    "[grid]" + selectFrames(cells.map(c => c.frame)) + ",scale=448:252,tile=3x6:padding=4:color=0x151515[pages]";
  for (const path of readdirSync(folder)) {
    if (/^page-\d+\.jpg$/.test(path)) rmSync(folder + "/" + path);
  }
  const raw = ffmpeg(["-xerror", "-i", file, "-filter_complex", filter, "-map", "[pages]",
    "-fps_mode", "vfr", "-q:v", "2", folder + "/page-%03d.jpg"]);
  reportSignals(folder, raw.toString(), subtitleIssue);
  const pages = {};
  for (let i = 0; i < cells.length; i += 18) {
    const page = "page-" + String(i / 18 + 1).padStart(3, "0") + ".jpg";
    assert(existsSync(folder + "/" + page), "一覧の生成に失敗しました " + page);
    pages[page] = cells.slice(i, i + 18);
  }
  writeFileSync(folder + "/index.json", JSON.stringify(pages, null, 2) + "\n");
  console.log(folder, cells.length + " コマ", Object.keys(pages).length + " 枚");
}
const [x, y, w, h] = crop ? crop.slice(7).split(",").map(Number) : [0, 0, width, height];
assert(w > 0 && h > 0 && x + w <= width && y + h <= height, "切り出す範囲が画面の外です");
const shift = offset ? Number(offset.slice(9)) : 0;
const points = targets.map(target => {
  const [id, cue] = target.split(".");
  const scene = timeline.scenes.find(s => s.id === id);
  const at = cue ? scene?.marks[cue] : 0;
  assert(scene && Number.isFinite(at), "該当する場面または合図がありません " + target);
  const frame = Math.ceil((scene.start + at) * fps - 1e-6) + shift;
  assert(frame >= 0 && frame < count, "指定したコマは動画の外です " + target);
  return { target, frame };
});
for (const { target, frame } of points) {
  const folder = dir + "/inspect/" + target + (offset ? "." + shift : "") + (crop ? "." + [x, y, w, h].join("-") : "");
  mkdirSync(folder, { recursive: true });
  const first = Math.min(count - 3, Math.max(0, frame - 1));
  // 小数秒をマイクロ秒に丸めた際に目的のフレームを飛び越えないよう少し手前でシーク。
  const start = Math.max(0, (first - 0.1) / fps);
  const filter = "format=rgb24,crop=" + [w, h, x, y].join(":") + ",split[p][s];" +
    "[p]select=eq(n\\," + (frame - first) + ")[focus];" +
    "[s]scale=" + Math.min(w, 640) + ":-1,tile=3x1:padding=2[strip]";
  ffmpeg(["-ss", String(start), "-i", file, "-filter_complex", filter,
    "-map", "[focus]", "-frames:v", "1", folder + "/focus.png",
    "-map", "[strip]", "-frames:v", "1", folder + "/strip.png"]);
  const audioStart = Math.max(0, frame / fps - 2);
  if (!timeline.silent) ffmpeg(["-ss", String(audioStart), "-i", file, "-t", "4", "-vn", folder + "/sound.wav"]);
  else rmSync(folder + "/sound.wav", { force: true });
  const note = { target, frame, seconds: frame / fps, strip: [first, first + 1, first + 2],
    ...(timeline.silent ? {} : { cueInAudio: frame / fps - audioStart }) };
  writeFileSync(folder + "/position.json", JSON.stringify(note, null, 2) + "\n");
  console.log(folder, note.seconds.toFixed(3) + " 秒", "連続コマ " + note.strip.join(", "));
}
