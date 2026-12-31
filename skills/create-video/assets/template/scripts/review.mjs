// 試写時の版に固定した時刻表を使う。下書きの台本や描画コードには依存しない。
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { hash } from "./media.mjs";
import { stripCount } from "./storyboard.mjs";
import { fps } from "./timeline.mjs";
import { chatParts } from "./review-media.mjs";
import { player } from "./review-player.mjs";
import { transport } from "./review-transport.mjs";

// 区間の両端を独立に「場面.合図 + コマ数」で引く。終端のコマも含める。
export function positions(scenes, fps) {
  const first = seconds => Math.ceil(seconds * fps - 1e-6);
  const index = new Map(scenes.map(s => [s.id, s]));
  const marks = scenes.map(s => ({ scene: s.id, frame: first(s.start),
    cues: Object.entries(s.marks ?? {}).map(([cue, at]) => ({ cue, frame: first(s.start + at) }))
      .sort((a, b) => a.frame - b.frame) }));
  function find({ scene: id, cue, offset }) {
    const scene = index.get(id);
    if (!scene) return;
    const start = first(scene.start), end = start + Math.round(scene.duration * fps) - 1;
    const lost = cue !== undefined && !Object.hasOwn(scene.marks ?? {}, cue);
    const wanted = lost ? start : first(scene.start + (cue ? scene.marks[cue] : 0)) + offset;
    const frame = Math.min(end, Math.max(0, wanted));
    const seconds = frame / fps - scene.start + 1e-6;
    const view = scene.views?.findLast(v => v.start <= seconds)?.view;
    const line = scene.lines.findLast(l => l.start <= seconds);
    return { frame, lost, clipped: wanted !== frame, view, caption: line?.text, after: !!line && line.end <= seconds };
  }
  return {
    clock(frame, precise = false) {
      const t = frame / fps;
      const ms = precise ? Math.round(t * 100) * 10 : Math.floor(t * 10 + 1e-6) * 100;
      return new Date(ms).toISOString().slice(t < 3600 ? 14 : 11, precise ? 22 : 21);
    },
    at(frame) {
      const scene = marks.findLast(s => s.frame <= frame) ?? marks[0];
      const mark = scene.cues.findLast(m => m.frame <= frame);
      return { scene: scene.scene, ...(mark && { cue: mark.cue }), offset: frame - (mark?.frame ?? scene.frame) };
    },
    find,
    range(item) {
      const a = find(item), b = item.end ? find(item.end) : a;
      if (!a || !b) return { error: "この版にない場面です" };
      if (a.lost || b.lost) return { error: "この版にない合図です" };
      if (a.frame > b.frame) return { error: "開始と終了の順序を確認してください" };
      return { from: a.frame, to: b.frame, clipped: a.clipped || b.clipped };
    }
  };
}

// 本編のコマと、抜き出した区間をつないだ動画のコマを相互に変換する。
export function frameMap(spans) {
  let length = 0;
  const sections = spans.map(({ from, to }) => {
    const start = length;
    length += to - from + 1;
    return { from, to, start, end: length - 1 };
  });
  const section = frame => sections.findLast(s => s.start <= frame);
  function source(frame) {
    const s = section(frame);
    return frame - s.start + s.from;
  }
  function slices(from, to) {
    return sections.filter(s => from <= s.to && to >= s.from).map(s => ({
      from: s.start + Math.max(0, from - s.from), to: s.start + Math.min(to, s.to) - s.from
    }));
  }
  function project(place) {
    return {
      at: frame => place.at(source(frame)),
      clock: (frame, precise) => place.clock(source(frame), precise),
      range(item) {
        const r = place.range(item);
        if (r.error) return r;
        const [part] = slices(r.from, r.to);
        if (!part) return { error: "この区間の外です" };
        return { ...part, clipped: r.clipped || source(part.from) !== r.from || source(part.to) !== r.to };
      }
    };
  }
  return { length, sections, section, source, slices, project };
}

// 離れた修正は間を飛ばし、重なる区間は一度だけ再生する。
export function playlist(ranges, last, padding) {
  const queue = [];
  for (const { from, to } of ranges.filter(r => !r.error).sort((a, b) => a.from - b.from)) {
    const start = Math.max(0, from - padding), end = Math.min(last, to + padding);
    const prev = queue.at(-1);
    if (prev && start <= prev.to + 1) prev.to = Math.max(prev.to, end);
    else queue.push({ from: start, to: end });
  }
  return queue;
}

export function feedbackText(title, items, verdicts, place) {
  const rows = ["試写コメント「" + title + "」"];
  for (const item of items) {
    const anchor = p => p.scene + (p.cue ? "." + p.cue : "") + " から " + p.offset + " コマ";
    const found = place.find(item), range = place.range(item);
    const when = item.end ? range.error ?? place.clock(range.from, true) + " 〜 " + place.clock(range.to, true) :
      !found ? "この動画にない場面" : found.lost ? "この動画にない合図" : place.clock(found.frame);
    rows.push("", ["#" + item.id, anchor(item) + (item.end ? " 〜 " + anchor(item.end) : "") + "（" + when + "）",
      found?.view && "画面 " + found.view, item.pos && "位置 " + item.pos.join(","),
      item.area && "範囲（960×540）左上 " + item.area.slice(0, 2).join(",") + " 右下 " + item.area.slice(2).join(",")
    ].filter(Boolean).join(" "));
    if (found?.caption && !found.lost) rows.push("台詞「" + found.caption + "」" + (found.after ? "の後" : ""));
    rows.push("→ " + item.text.trim());
  }
  if (verdicts.length) rows.push("", "前回の対応");
  for (const { id, ok, text } of verdicts) rows.push("#" + id + (ok ? " OK" : " まだ" + (text?.trim() ? " → " + text.trim() : "")));
  return rows.join("\n") + "\n";
}

export function readFeedback(file = "feedback.json") {
  if (!existsSync(file)) return [];
  const items = JSON.parse(readFileSync(file, "utf8"));
  assert(Array.isArray(items), "feedback.json はコメントの配列です");
  const ids = new Set(), text = s => typeof s === "string" && !!s.trim();
  const anchor = p => text(p?.scene) && (p.cue === undefined || text(p.cue)) && Number.isSafeInteger(p.offset);
  const coord = (a, n) => Array.isArray(a) && a.length === n &&
    a.every((v, i) => Number.isFinite(v) && v >= 0 && v <= (i % 2 ? 540 : 960));
  for (const item of items) {
    const { id, end, pos, area, text: body, reply, done } = item;
    const check = (ok, message) => assert(ok, "feedback.json #" + id + " / " + message);
    check(Number.isSafeInteger(id) && id > 0 && !ids.has(id), "id は重複しない正の整数です");
    ids.add(id);
    check(anchor(item) && (end === undefined || anchor(end)), "始点と end の scene、cue、offset（コマ数）を確認");
    check(pos === undefined || coord(pos, 2), "pos は 960×540 の [x, y] です");
    check(area === undefined || (!pos && coord(area, 4) && area[0] < area[2] && area[1] < area[3]),
      "area は 960×540 の [左, 上, 右, 下] です。pos とは併用できません");
    check(text(body) && (reply === undefined || text(reply)), "text と reply を確認");
    check(done === undefined || typeof done === "boolean", "done は真偽値です");
  }
  return items;
}

// 動画の長さにかかわらず12コマ。1場面の縮小画像は複数箇所から参照しても一度しか埋め込まない。
function filmstrip(folder, scenes, map) {
  const images = new Map(), tiles = [];
  for (let i = 0; i < 12; i++) {
    const t = map.source(Math.floor((i + .5) * map.length / 12)) / fps + 1e-6;
    const scene = scenes.findLast(s => s.start <= t);
    assert(/^[a-z][a-z0-9-]*$/.test(scene.id), "場面 ID を確認");
    if (!images.has(scene.id)) {
      const file = folder + "/storyboard/" + scene.id + ".strip.jpeg";
      // 以前に書き出した版には縮小画像がない。動画を再生成せず目盛りで表示する。
      if (!existsSync(file)) return "";
      images.set(scene.id, readFileSync(file, "base64"));
    }
    const count = stripCount(Math.round(scene.duration * fps));
    const index = Math.floor((t - scene.start) * count / scene.duration);
    const left = count > 1 ? index * 100 / (count - 1) : 0;
    tiles.push(`<i style="background-image:var(--s-${scene.id});background-size:${count * 100}% 100%;background-position:${left}% 0"></i>`);
  }
  const urls = [...images].map(([id, data]) => `--s-${id}:url(data:image/jpeg;base64,${data})`);
  return `<div id="strip" style="${urls.join(";")}">${tiles.join("")}</div>`;
}

// 上限は MP4 単体ではなく、Base64 化した動画と操作画面・台詞・縮小画像を含む HTML 全体。
export const chatLimit = 25 * 1024 ** 2;
export function* reviewFiles(folder, snapshot, feedback, draft = true, { full = false, limit = chatLimit } = {}) {
  const { scenes, duration, excerpt } = snapshot;
  const last = Math.round(duration * fps) - 1, whole = [{ from: 0, to: last }];
  const options = { ...snapshot, timeline: scenes, draft, next: feedback.reduce((n, f) => Math.max(n, f.id + 1), 1),
    project: hash(process.cwd()).slice(0, 12), strip: filmstrip(folder, scenes, frameMap(whole)) };
  yield ["review.html", reviewPage(options)];
  if (!draft) return;
  yield ["feedback.js", "window.FEEDBACK = " + JSON.stringify(feedback) + ";"];
  const place = positions(scenes, fps);
  const open = feedback.filter(f => !f.done).map(item => ({ item, range: place.range(item) }));
  const fixes = full || excerpt ? [] : playlist(open.filter(f => f.item.reply).map(f => f.range), last, Math.round(fps / 2));
  const spans = fixes.length ? fixes : whole;
  const focused = spans.length > 1 || spans[0].from > 0 || spans[0].to < last;
  function page(group, index, count, video) {
    const map = frameMap(group);
    // 削除された場面への返答も1ページ目で判定できる。
    const recorded = open.filter(({ range: r }) => r.error ? !excerpt && index === 0 : map.slices(r.from, r.to).length)
      .map(f => f.item);
    const anchors = new Set(recorded.flatMap(f => [f.scene, f.end?.scene]));
    const partial = map.length !== last + 1;
    const timeline = partial ? scenes.filter(s => anchors.has(s.id) ||
      map.slices(Math.round(s.start * fps), Math.round((s.start + s.duration) * fps) - 1).length) : scenes;
    return reviewPage({ ...options, timeline, video, recorded, next: options.next + index, stride: count,
      spans: partial ? group : undefined, strip: partial ? filmstrip(folder, timeline, map) : options.strip,
      label: [focused && "修正箇所", count > 1 && (index + 1) + " / " + count].filter(Boolean).join("　") });
  }
  // 仮の動画は1文字。分割後の通番と末尾の改行の分を確保し、収まる動画だけを1本ずつ読み込む。
  const fits = (group, bytes) => {
    const size = 4 * Math.ceil(bytes / 3);
    if (size >= limit) return false;
    const reserve = group === spans ? 0 : 64;
    return size + Buffer.byteLength(page(group, 0, 1, "x")) + reserve <= limit;
  };
  const parts = chatParts(folder + "/video.mp4", snapshot, spans, fits);
  for (const [i, part] of parts.entries()) {
    const name = parts.length === 1 ? "review-chat.html" : "review-chat-" + String(i + 1).padStart(3, "0") + ".html";
    const html = page(part.spans, i, parts.length, readFileSync(part.path, "base64"));
    assert(Buffer.byteLength(html) + 1 <= limit, "チャット用 HTML が容量を超えました");
    yield [name, html];
  }
}

export function publishChat(folder, names) {
  const chat = /^review-chat(?:-\d{3,})?\.html$/;
  for (const name of readdirSync(folder)) {
    if (chat.test(name) && !names.includes(name)) rmSync(folder + "/" + name);
  }
  for (const name of names.filter(n => chat.test(n))) console.log(folder + "/" + name);
}

const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const css = readFileSync(new URL("./review.css", import.meta.url), "utf8");
export function reviewPage({ title, project, timeline, chapters = [], credits = [], silent, excerpt, draft, video, recorded, next,
  strip, spans, stride, label, duration, stamp = seconds => new Date(Math.floor(seconds) * 1000).toISOString().slice(seconds < 3600 ? 14 : 11, 19) }) {
  const chat = !!video;
  const map = spans && frameMap(spans);
  function buttons(start, end, text) {
    const times = map ? map.slices(Math.ceil(start * fps - 1e-6), Math.ceil(end * fps - 1e-6) - 1)
      .map(part => [part.from / fps, map.source(part.from) / fps]) : [[start, start]];
    return times.map(([t, at]) => '<button data-time="' + t + '"><time>' + stamp(at) + '</time><span>' +
      escape(text) + '</span></button>').join("");
  }
  const lines = timeline.flatMap(s => s.lines.map(l => buttons(s.start + l.start, s.start + (l.end ?? s.duration), l.text)));
  const nav = chapters.map((c, i) => buttons(c.start, chapters[i + 1]?.start ?? duration, c.title));
  const scenes = timeline.map(({ id, start, duration, marks, views, lines }) => ({ id, start, duration, marks, views, lines }));
  const data = JSON.stringify({ title, project, fps, scenes, chat, excerpt, recorded, next, spans, stride, duration }).replaceAll("<", "\\u003c");
  const source = chat ? "data:video/mp4;base64," + video : "video.mp4";
  return `<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title>
<style>${css}${chat ? "" : ".local{--side-height:calc(100vh - 24px)}"}</style>
<body class="${chat ? "chat" : "local"}">${chat ? "" : "<h1>" + escape(title) + "</h1>"}
<svg hidden width="0" height="0"><defs>
<symbol id="triangle" viewBox="0 0 24 24"><path fill="currentColor" d="M6 3L21 12L6 21Z"/></symbol>
<symbol id="pause" viewBox="0 0 24 24"><path fill="currentColor" d="M5 4h5v16H5zM14 4h5v16h-5z"/></symbol>
</defs></svg>
<main><section id="screen">
<div id="stage" aria-label="クリックで再生・停止、ドラッグで囲む">
<video playsinline preload="auto" src="${source}"${chat || excerpt ? "" : ' poster="thumbnail.png"'}></video>
<div id="pins"></div><div id="outline"></div>
<small>${silent ? "無音　" : ""}${excerpt ? "抜粋　" : ""}${label ?? ""}</small><small id="hint">ドラッグで囲む</small>
<small id="aim" hidden>クリックで一点、ドラッグで囲み　Esc で取消</small>
</div>
<div id="transport" class="flex">
<button id="play" aria-label="再生"><svg><use href="#triangle"/></svg></button>
<button id="prev" aria-label="1コマ戻る" title="1コマ戻る">◀︎</button><button id="next" aria-label="1コマ進む" title="1コマ進む">▶︎</button>
<time><b id="now"></b><span id="total"></span></time>
<button id="first" class="push">最初から</button>
<button id="mute"${silent ? " hidden" : ""}>音声あり</button>
<select id="speed" aria-label="再生速度">${[0.5, 0.8, 1, 1.25, 1.5].map(v => '<option value="' + v + '"' + (v === 1 ? " selected" : "") + '>' + v + ' 倍</option>').join("")}</select>
</div>
<div id="track" role="slider" tabindex="0" aria-label="再生位置。ドラッグで区間選択、左右キーでコマ送り" aria-valuemin="0">
${strip ?? ""}
<div id="marks"></div><div id="range" hidden><i data-edge="from"></i><i data-edge="to"></i></div><div id="head"></div>
</div>
<div id="scenes" aria-label="場面ごとに区間を選択"></div>
<div class="flex" id="target"><time id="period"></time><button id="bound" hidden>ここから</button><button id="clear" hidden>区間解除</button>
<button id="part" hidden>区間再生</button><button id="unbox" hidden>囲み解除</button>
<small class="push">コマをドラッグして区間を選択</small></div>
</section>
<aside id="comments" aria-label="コメント">
<small id="writing" hidden></small>
<div id="composer" class="flex"><textarea id="memo" rows="1" aria-label="コメント" placeholder="気になることを書く…"></textarea>
<button id="add" disabled>＋ 追加</button></div>
<header class="flex"><strong id="count"></strong><button id="all" hidden></button><button id="copy" class="push" disabled>まとめてコピー</button></header>
<p id="storage"${chat ? "" : " hidden"}>自動保存されません。閉じる前にコピーしてください。</p>
<p id="status" role="status"></p><textarea id="copied" rows="6" readonly hidden aria-label="コピーする内容"></textarea>
<section id="earlier" hidden><h2>前回のコメント</h2><ol id="past"></ol></section>
<ol id="mine"></ol></aside>
<details id="script"${chat ? "" : " open"}><summary>台詞・チャプター</summary>
<nav>${nav.join("")}</nav>
<header class="flex"><input id="find" type="search" placeholder="台詞を検索" aria-label="台詞を検索">
<label><input id="follow" type="checkbox" checked> 再生位置を追う</label></header>
<div id="lines">${lines.join("")}</div></details></main>
${chat ? "" : '<footer><a href="video.mp4">動画</a>　<a href="script.md">台本</a>　<a href="captions.srt">字幕</a>　' + escape(credits.join("　")) + '</footer>'}
<template id="card"><li><button class="jump"><b></b><time></time><span class="where"></span></button>
<textarea rows="2" aria-label="コメントの編集"></textarea>
<div class="flex"><button class="spot"></button><button class="remove push">削除</button></div></li></template>
<template id="record"><li><button class="jump"><svg><use href="#triangle"/></svg><b></b><time></time><span class="where"></span></button>
<p class="text"></p><p class="reply"></p><div class="judge flex"><button value="ok">OK</button><button value="more">まだ</button></div>
<textarea rows="2" aria-label="まだ直したいこと" placeholder="まだ直したいこと"></textarea></li></template>
<script type="application/json" id="data">${data}</script>
${draft && !chat ? '<script src="feedback.js"></script>' : ""}
<script>${positions}
${frameMap}
${playlist}
${feedbackText}
${transport}
const data = JSON.parse(document.querySelector("#data").textContent);
(${player})(data, data.recorded ?? window.FEEDBACK ?? [])</script></body></html>`;
}

// 返答だけを更新するときは、前回の書き出しを使う。
if (import.meta.main) {
  const args = process.argv.slice(2);
  assert(!args.length || (args.length === 1 && ["--excerpt", "--full"].includes(args[0])),
    "npm run review [-- --excerpt | --full]");
  const folder = args.includes("--excerpt") ? "out/excerpt" : "out/preview";
  refreshReview(folder, { full: args.includes("--full") });
}

export function refreshReview(folder, options) {
  const snapshot = JSON.parse(readFileSync(folder + "/timeline.json"));
  snapshot.title ??= readFileSync(folder + "/script.md", "utf8").split("\n")[0].replace(/^# /, "");
  const names = [];
  try {
    for (const [name, content] of reviewFiles(folder, snapshot, readFeedback(), true, options)) {
      names.push(name);
      writeFileSync(folder + "/" + name + ".tmp", content);
    }
    for (const name of names) renameSync(folder + "/" + name + ".tmp", folder + "/" + name);
    publishChat(folder, names);
  } finally {
    for (const name of names) rmSync(folder + "/" + name + ".tmp", { force: true });
  }
}
