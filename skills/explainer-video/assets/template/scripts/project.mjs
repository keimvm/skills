// 台本だけで決まる検査・図の登録・確認用原稿。音声エンジンや npm install は不要。
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseScenes, spokenSegments, timestamp } from "./timing.mjs";

// 配列で書いた文の区切りはそのまま使う。段落なら句点・疑問符・感嘆符の後で切る。
const sentences = (text) => text.replace(/([。！？]+[」』）】”]*)/gu, "$1\n").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const record = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

export const parseScript = (script) => {
  const { voice, readings = {}, youtube = {}, scenes } = script;
  if (typeof script.title !== "string") throw new Error("title に動画のタイトルを書いてください");
  if (!Array.isArray(scenes) || !scenes.every(record)) throw new Error("scenes はシーンの配列にしてください");
  if (!Number.isInteger(voice?.style) || voice.style < 0 || !URL.canParse(voice.engine) || !/^https?:\/\//.test(voice.engine)) throw new Error("voice.engine に URL、voice.style に声の番号を指定してください");
  if (voice.speed !== undefined && !(Number.isFinite(voice.speed) && voice.speed > 0)) throw new Error("voice.speed は正の数にしてください");
  if (voice.credit !== undefined && typeof voice.credit !== "string") throw new Error("voice.credit に表記を文字列で指定してください");
  if (!record(readings)) throw new Error("readings は語と読みの組にしてください");
  if (!record(youtube)) throw new Error("youtube はオブジェクトにしてください");
  if (script.bgm != null) {
    const { file, volume, credit } = script.bgm;
    if (typeof file !== "string" || !file.trim() || path.isAbsolute(file) || file.split(/[\\/]/).includes("..")) throw new Error("bgm.file は public/ 内のファイルを指定してください");
    if (volume !== undefined && !(Number.isFinite(volume) && volume >= 0)) throw new Error("bgm.volume は 0 以上の数にしてください");
    if (credit !== undefined && typeof credit !== "string") throw new Error("bgm.credit に表記を文字列で指定してください");
  }
  for (const key of ["captions", "sfx"]) {
    if (script[key] !== undefined && typeof script[key] !== "boolean") throw new Error(`${key} は true か false にしてください`);
  }
  for (const key of ["description", "sources", "hashtags"]) {
    const list = youtube[key];
    if (list !== undefined && (!Array.isArray(list) || list.some((v) => typeof v !== "string"))) throw new Error(`youtube.${key} は文字列の配列にしてください`);
  }
  const normalized = scenes.map(({ lines, ...scene }) => {
    if (scene.title !== undefined && (typeof scene.title !== "string" || !scene.title.trim())) throw new Error(`シーン "${scene.id}" の title が空です。章の続きなら省いてください`);
    if (scene.numbered !== undefined && typeof scene.numbered !== "boolean") throw new Error(`シーン "${scene.id}" の numbered は true か false にしてください`);
    return { ...scene, lines: typeof lines === "string" ? sentences(lines) : lines };
  });
  // 最後の文の読み違いでも合成開始前に止める。
  return parseScenes(normalized).map((items) => items.map((segments) => typeof segments === "number" ? segments : ({
    text: segments.map((s) => s.text).join(""),
    spoken: spokenSegments(segments, readings),
  })));
};

export const thumbnailStarter = `import { Label } from "./components/diagram";

export const Thumbnail: React.FC = () => <Label x={960} y={540} size={160}>サムネイル作成中</Label>;
`;

const starter = (id, parent) => `import { Label } from "${parent}/components/diagram";
import { useCues } from "${parent}/components/cues";

export const Diagram: React.FC = () => {
  const { on } = useCues();
  return <Label x={960} y={540} size={68} show={on("start")}>図「${id}」を作成中</Label>;
};
`;

/** 同じ図が再登場しても登録は一度。描き始めた図は上書きしない。 */
export const prepareStages = async (root, scenes) => {
  const ids = [...new Set(scenes.map(({ id, stage }) => stage ?? id))];
  const imports = [];
  const entries = [];
  const pending = [];
  const names = new Set();
  const ensureStarter = async (relative, initial) => {
    const file = path.join(root, relative);
    if (!existsSync(file)) {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, initial, { flag: "wx" });
    }
    if ((await readFile(file, "utf8")).replaceAll("\r\n", "\n") === initial) pending.push(relative);
  };
  for (const [i, id] of ids.entries()) {
    const key = id.normalize().toLowerCase();
    if (names.has(key)) throw new Error(`ファイル名が重なる図があります: ${id}`);
    names.add(key);
    const main = id === "main";
    const name = main ? "Diagram" : `${id}/index`;
    await ensureStarter(`src/stages/${name}.tsx`, starter(id, main ? ".." : "../.."));
    imports.push(`import { Diagram as Stage${i} } from "./stages/${name}";`);
    entries.push(`  ["${id}"]: Stage${i},`);
  }
  const source = ["// 台本から自動生成。図は src/stages/ に描く。", ...imports, "", "export const stages: Record<string, React.FC> = {", ...entries, "};", ""];
  await writeFile(path.join(root, "src/stages.generated.ts"), source.join("\n"));
  await ensureStarter("src/Thumbnail.tsx", thumbnailStarter);
  return pending;
};

/** 合図を除いた台詞と、見積もり・合成後それぞれの尺。目安から外れても脚本は書き換えない。 */
export const manuscript = (title, timeline) => {
  const text = [title, `${timeline.silent ? "見積もり" : "音声つき"}　${timestamp(timeline.duration)}`];
  const warnings = [];
  for (const scene of timeline.scenes) {
    const seconds = scene.duration.toFixed(1);
    text.push("", `${timestamp(scene.from)}　${scene.title}（${seconds}秒）`);
    if (scene.duration < 20 || scene.duration > 40) warnings.push(`${scene.id} は ${seconds} 秒（目安 20〜40 秒）`);
    for (const line of scene.lines) {
      text.push(line.text);
      const n = [...line.text].length;
      if (n > 40) warnings.push(`${timestamp(line.from)}　${n} 文字（${n > 64 ? "字幕が 2 行を超える可能性" : "目安 40 文字"}）　${line.text}`);
    }
  }
  return { text: text.join("\n") + "\n", warnings };
};
