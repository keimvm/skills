// YouTube の投稿画面に貼る文章を、script.json と音声の時刻から作る。
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { clock } from "./timing.mjs";

// YouTube が決めている上限。確認した年月と出典は、スキルの references/youtube.md にある。
const TITLE_LIMIT = 100;
const DESCRIPTION_LIMIT = 5000;
const CHAPTERS = { least: 3, seconds: 10 };

const chaptersOf = ({ scenes, duration }) => {
  const opening = scenes.filter((scene) => scene.opens);
  return opening.map(({ title, from }, i) => ({ title, from, seconds: (opening[i + 1]?.from ?? duration) - from }));
};

export const chapterLines = (timeline) => chaptersOf(timeline).map(({ title, from }) => `${clock(from)} ${title}`);

/** 概要欄の全文。説明、目次、参考、権利表記、ハッシュタグの順に並べる。 */
export const buildDescription = ({ description = [], sources = [], hashtags = [] } = {}, timeline) => {
  const section = (heading, lines) => (lines.length ? [`▼ ${heading}`, ...lines].join("\n") : "");
  return `${[
    description.join("\n"),
    section("目次", chapterLines(timeline)),
    section("参考", sources),
    section("音声", [timeline.credit]),
    section("BGM", timeline.bgm ? [timeline.bgm.credit] : []),
    hashtags.map((tag) => `#${tag}`).join(" "),
  ]
    .filter(Boolean)
    .join("\n\n")}\n`;
};

/** そのままでは投稿できない所や、章が表示されなくなる所を文にして返す。 */
export const reviewListing = ({ title = "", youtube = {} }, timeline) => {
  const problems = [];
  const description = buildDescription(youtube, timeline);
  const chapters = chaptersOf(timeline);
  for (const [name, text, limit] of [["タイトル", title, TITLE_LIMIT], ["概要欄", description, DESCRIPTION_LIMIT]]) {
    const length = [...text].length;
    if (length > limit) problems.push(`${name}が長すぎる（${length} 文字。上限は ${limit} 文字）`);
    if (/[<>]/.test(text)) problems.push(`${name}に、YouTube で使えない < か > がある`);
  }
  if (!title.trim()) problems.push("タイトルがない（script.json の title）");
  if (!youtube.description?.length) problems.push("概要欄の説明がない（script.json の youtube.description）");
  if (chapters.length < CHAPTERS.least) problems.push(`章が ${chapters.length} つしかない。${CHAPTERS.least} つ以上ないと、YouTube は章として扱わない`);
  for (const chapter of chapters) {
    if (chapter.seconds < CHAPTERS.seconds) problems.push(`章「${chapter.title}」が ${chapter.seconds.toFixed(1)} 秒しかない。${CHAPTERS.seconds} 秒以上ないと、YouTube は章として扱わない`);
  }
  for (const tag of youtube.hashtags ?? []) if (/[\s#]/.test(tag)) problems.push(`ハッシュタグには空白と # を入れない: 「${tag}」`);
  if (timeline.silent) problems.push("音声なしの見積もりなので、章の時刻は npm run voice のあとで変わる");
  return problems;
};

/** 貼り付け用のファイルを out/ に書く。 */
export const writeListing = async (root, { title, youtube }, timeline) => {
  const out = path.join(root, "out");
  await mkdir(out, { recursive: true });
  await writeFile(path.join(out, "title.txt"), `${title}\n`);
  await writeFile(path.join(out, "description.txt"), buildDescription(youtube, timeline));
};
