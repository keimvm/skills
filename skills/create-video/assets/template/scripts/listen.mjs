// 字幕番号は SRT と共通。ページを分けても表示時刻は通しの音声に合わせる。
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { ffmpeg, hash } from "./media.mjs";
import { chatLimit } from "./review.mjs";
import { splitSpans } from "./review-media.mjs";
import { fps } from "./timeline.mjs";

const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const stamp = t => new Date(Math.floor(t * 1000)).toISOString().slice(t < 3600 ? 14 : 11, 19);

// 入力順にかかわらず、確認した版の字幕順と時刻で返す。抜粋は場面 ID から元の台本へ戻れる。
export function subtitleComments({ title, excerpt, captions }, notes) {
  const time = t => new Date(Math.round(t * 1000)).toISOString().slice(11, 23);
  const result = [];
  for (const { number, scene, start, end, text, read } of captions) {
    const note = notes[number]?.trim();
    if (!note) continue;
    result.push("", "字幕 #" + number + "（" + time(start) + " 〜 " + time(end) + "）" + (scene ? " 場面 " + scene : ""),
      "字幕「" + text + "」");
    if (read) result.push("読み上げ文「" + read + "」");
    result.push("→ " + note);
  }
  if (!result.length) return "";
  result.unshift("字幕コメント「" + title + "」" + (excerpt ? "（抜粋内の字幕番号・時刻）" : ""));
  return result.join("\n") + "\n";
}

function listen(data) {
  const audio = document.querySelector("audio"), list = document.querySelector("main");
  const follow = document.querySelector("input"), error = document.querySelector("#error");
  const copy = document.querySelector("#copy"), out = document.querySelector("#copied");
  const status = document.querySelector("#status"), storage = document.querySelector("#storage");
  const notes = {};
  // チャットでは保存領域を使わない。ローカルでは同じ版の入力だけを復元する。
  let saved;
  if (data.key) {
    try { saved = JSON.parse(localStorage.getItem(data.key)); }
    catch { storage.hidden = false; }
  }
  function refresh() {
    const count = Object.keys(notes).length;
    document.querySelector("#count").textContent = "コメント " + count + " 件";
    copy.disabled = !count;
    status.textContent = out.value = "";
    out.hidden = true;
  }
  const rows = [...list.querySelectorAll("article")].map((row, i) => {
    const { number } = data.captions[i];
    const el = row.querySelector(".seek"), toggle = row.querySelector(".note"), field = row.querySelector("textarea");
    const start = Number(el.dataset.start), end = Number(el.dataset.end);
    el.onclick = () => {
      audio.currentTime = start;
      audio.play().catch(e => { if (e.name !== "AbortError") error.textContent = "音声を再生できませんでした。"; });
    };
    function label() {
      toggle.setAttribute("aria-expanded", String(!field.hidden));
      toggle.classList.toggle("filled", !!notes[number]);
      toggle.textContent = !field.hidden ? "閉じる" : notes[number] ? "記入済み" : "コメント";
    }
    if (typeof saved?.[number] === "string" && saved[number].trim()) {
      field.value = notes[number] = saved[number];
      label();
    }
    toggle.onclick = () => {
      field.hidden = !field.hidden;
      label();
      if (!field.hidden) {
        field.focus({ preventScroll: true });
        row.scrollIntoView({ block: "nearest" });
      }
    };
    field.onfocus = () => audio.pause();
    field.oninput = () => {
      audio.pause();
      if (field.value.trim()) notes[number] = field.value;
      else delete notes[number];
      label();
      refresh();
      if (data.key) {
        try { localStorage.setItem(data.key, JSON.stringify(notes)); }
        catch { storage.hidden = false; }
      }
    };
    field.onkeydown = e => {
      if (e.isComposing || e.key !== "Escape") return;
      toggle.click();
      toggle.focus();
    };
    return { el, start, end };
  });
  refresh();
  copy.onclick = async () => {
    const text = subtitleComments(data, notes);
    if (!text) return;
    // コピーの許可を待つ間に編集されたら、古い内容を表示しない。
    out.value = text;
    try {
      await navigator.clipboard.writeText(text);
      if (out.value !== text) return;
      out.hidden = true;
      status.textContent = "コピーしました。チャットに貼り付けてください。";
    } catch {
      if (out.value !== text) return;
      out.hidden = false;
      out.focus();
      out.select();
      status.textContent = "選択した内容をコピーして、チャットに貼り付けてください。";
    }
  };
  let active, animation;
  function scroll() {
    if (follow.checked && active) list.scrollTop = active.el.offsetTop - list.clientHeight / 3;
  }
  function update() {
    const t = audio.currentTime;
    if (active && active.start <= t && t < active.end && !audio.ended) return;
    active?.el.removeAttribute("aria-current");
    active = audio.ended ? undefined : rows.findLast(row => row.start <= t && t < row.end);
    if (!active) return;
    active.el.setAttribute("aria-current", "true");
    scroll();
  }
  function tick() {
    cancelAnimationFrame(animation);
    update();
    if (!audio.paused) animation = requestAnimationFrame(tick);
  }
  audio.onplay = audio.onpause = audio.onseeked = audio.onended = tick;
  audio.onerror = () => { error.textContent = "音声を読み込めませんでした。"; };
  follow.onchange = scroll;
}

function page({ title, scenes, chapters, credits = [], excerpt }, span, source, part = "") {
  const from = span.from / fps, to = (span.to + 1) / fps;
  const headings = new Map(chapters.map(c => [c.start, c.title]));
  const rows = [], captions = [];
  let number = 0;
  for (const scene of scenes) {
    if (headings.has(scene.start) && from <= scene.start && scene.start < to)
      rows.push("<h2>" + escape(headings.get(scene.start)) + "</h2>");
    for (const line of scene.lines) {
      number++;
      const start = scene.start + line.start, end = scene.start + line.end;
      if (end <= from || start >= to) continue;
      captions.push({ number, scene: scene.id, start, end, text: line.text, read: line.read });
      rows.push(`<article><button class="seek" data-start="${Math.max(0, start - from)}" data-end="${Math.min(end, to) - from}">
<time>#${number}　${stamp(start)}</time><span>${escape(line.text)}${line.read ? "<small>読み上げ文　" + escape(line.read) + "</small>" : ""}</span></button>
<button class="note" aria-label="字幕 ${number} のコメント" aria-expanded="false" aria-controls="note-${number}">コメント</button>
<textarea id="note-${number}" aria-label="字幕 ${number} へのコメント" rows="2" placeholder="読み方や間、言い回しなど…" hidden></textarea></article>`);
    }
  }
  const local = source === "narration.wav";
  const key = local ? "create-video:voice:" + hash(process.cwd(), title, excerpt, scenes) : undefined;
  const data = JSON.stringify({ title, excerpt, captions, key }).replaceAll("<", "\\u003c");
  return `<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} ｜ 台本の試聴</title>
<style>
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;color:var(--foreground,#24272b);font:15px/1.6 var(--font-sans,system-ui),sans-serif;overflow-wrap:anywhere}
.local{margin:24px auto;padding:0 16px;max-width:760px}h1{font-size:21px}
audio{display:block;width:100%}header,footer,#actions{display:flex;align-items:center;flex-wrap:wrap;gap:6px 12px;margin:12px 0;font-size:13px}
label,#copy{margin-left:auto}main{position:relative;max-height:390px;overflow:auto;overscroll-behavior:contain}
h2{margin:12px 0 4px;font-size:15px}
article{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:4px}
button,textarea{background:none;color:inherit;border:1px solid var(--border,#d0d5db);border-radius:var(--radius,6px);font:inherit}
button{cursor:pointer;padding:6px 10px;font-size:13px}
.seek{display:grid;grid-template-columns:8.2em minmax(0,1fr);align-items:baseline;text-align:left;padding:10px;
border:0;border-left:3px solid transparent;font:inherit;overflow-wrap:anywhere}
.note{min-width:5.8em}
button:hover,.note[aria-expanded=true]{background:var(--muted,#f3f4f7)}
.seek[aria-current],.filled{background:var(--accent,#e7f5f1);color:var(--accent-foreground,#16493e);border-color:currentColor}
:focus-visible{outline:2px solid currentColor;outline-offset:-2px}
time{font:13px var(--font-mono,monospace);white-space:nowrap}small{display:block}small,time{opacity:.8}
textarea{display:block;width:100%;padding:8px 10px;resize:vertical;min-height:60px}
article textarea{grid-column:1/-1;margin-bottom:8px}
#actions{border-top:1px solid var(--border,#d0d5db);padding-top:12px;margin-bottom:6px}
#copy{background:var(--foreground,#24272b);color:var(--background,#fff);border-color:transparent;font-weight:600}
#copy:disabled{opacity:.45;cursor:default}
#status,#error{font-size:13px}
@media(max-width:540px){main{max-height:470px}.seek,.note{grid-area:1/1/2/-1}.seek{grid-template-columns:1fr;gap:10px}
.seek time{padding-right:82px;line-height:22px}.note{align-self:start;justify-self:end;margin-top:3px}textarea{font-size:16px}}
</style>
<body${local ? ' class="local"' : ""}>${local ? "<h1>" + escape(title) + "</h1>" : ""}
<audio controls preload="metadata" src="${source}" aria-label="ナレーション"></audio>
<div id="error" role="alert"></div>
<header><span>${excerpt ? "抜粋　" : ""}${part}字幕を押すとそこから再生</span><label><input type="checkbox" checked> 再生位置を追う</label></header>
<main>${rows.join("\n")}</main>
<div id="actions"><strong id="count">コメント 0 件</strong><button id="copy" disabled>まとめてコピー</button></div>
<div id="status" role="status"></div>
<textarea id="copied" rows="5" aria-label="コピーする字幕コメント" readonly hidden></textarea>
<small id="storage"${local ? " hidden" : ""}>再読み込みの前に${part ? "ページごとに" : ""}コピーしてください。</small>
<footer>${local ? '<a href="script.md">台本</a><a href="captions.srt">字幕</a><a href="narration.wav">音声</a>' : ""}${escape(credits.join("　"))}</footer>
<script type="application/json" id="data">${data}</script>
<script>${subtitleComments}
(${listen})(JSON.parse(document.querySelector("#data").textContent))</script></body></html>`;
}

export function* listenFiles(folder, snapshot, limit = chatLimit) {
  const wav = folder + "/narration.wav";
  const whole = { from: 0, to: Math.round(snapshot.duration * fps) - 1 };
  yield ["review.html", page(snapshot, whole, "narration.wav")];
  // 短い作品は WAV を直接埋め込む。長編はチャット用だけを圧縮し、必要なら章や場面の境目で分ける。
  const parts = [], bitrate = 96000;
  function add(span) {
    const budget = limit - Buffer.byteLength(page(snapshot, span, "data:audio/mp4;base64,")) - 64;
    const fits = size => 4 * Math.ceil(size / 3) <= budget;
    if (span === whole && fits(statSync(wav).size)) return parts.push({ span, file: wav, type: "wav" });
    const seconds = (span.to - span.from + 1) / fps;
    if (fits(seconds * bitrate / 8)) {
      const file = folder + "/listen-" + parts.length + ".m4a";
      ffmpeg(["-ss", String(span.from / fps), "-i", wav, "-t", String(seconds),
        "-c:a", "aac", "-b:a", String(bitrate), "-movflags", "+faststart", file]);
      if (fits(statSync(file).size)) return parts.push({ span, file, type: "mp4" });
    }
    for (const [half] of splitSpans([span], snapshot.chapters, snapshot.scenes)) add(half);
  }
  add(whole);
  for (const [i, { span, file, type }] of parts.entries()) {
    const split = parts.length > 1;
    const name = "review-chat" + (split ? "-" + String(i + 1).padStart(3, "0") : "") + ".html";
    const source = "data:audio/" + type + ";base64," + readFileSync(file, "base64");
    const html = page(snapshot, span, source, split ? (i + 1) + " / " + parts.length + "　" : "");
    assert(Buffer.byteLength(html) + 1 <= limit, "試聴ページが容量を超えました");
    yield [name, html];
  }
}
