// 試写ページの内容は書き出した版に固定する。映像と同じ場所に置き、通信せずに使う。
function player() {
  const $ = selector => document.querySelector(selector);
  const video = $("video"), memo = $("textarea"), list = $("#lines");
  const rows = [...list.querySelectorAll("button")];
  const clock = t => new Date(Math.floor(t) * 1000).toISOString().slice(t < 3600 ? 14 : 11, 19);
  let previous;
  function update() {
    const t = video.currentTime;
    $("output").textContent = clock(t);
    const row = rows.findLast(b => Number(b.dataset.time) <= t);
    if (previous === row) return;
    previous?.classList.remove("playing");
    previous = row;
    row?.classList.add("playing");
    if (row && $("#follow").checked && !$("#find").value) {
      list.scrollTop = row.offsetTop - list.clientHeight / 3;
    }
  }
  video.addEventListener("timeupdate", update);
  const initial = Number(location.hash.match(/^#t=(\d+(?:\.\d+)?)$/)?.[1]);
  if (initial > 0) video.currentTime = initial;
  document.addEventListener("click", event => {
    const button = event.target.closest("[data-time]");
    if (button) {
      video.currentTime = Number(button.dataset.time);
      video.play().catch(() => {});
    }
  });
  $("#find").oninput = e => {
    const q = e.target.value.trim();
    for (const row of rows) row.hidden = !row.lastElementChild.textContent.includes(q);
    list.scrollTop = 0;
    previous?.classList.remove("playing");
    previous = undefined;
    update();
  };
  $("#speed").onchange = e => { video.playbackRate = Number(e.target.value); };
  $("#note").onclick = () => {
    video.pause();
    memo.value += (memo.value ? "\n" : "") + clock(video.currentTime) + "　";
    memo.focus();
  };
  $("#save").onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([memo.value], { type: "text/plain;charset=utf-8" }));
    a.download = "notes.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  update();
}

const escape = s => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

export function reviewPage({ title, timeline, chapters, credits, stamp, silent, excerpt }) {
  const button = (t, text) => '<button data-time="' + t + '"><time>' + stamp(t) + '</time><span>' + escape(text) + '</span></button>';
  const lines = timeline.flatMap(s => s.lines.map(l => button(s.start + l.start, l.text)));
  return `<!doctype html>
<html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)}</title>
<style>
*{box-sizing:border-box}
body{background:#12131a;color:#f2efe7;margin:0 auto;padding:3vw;max-width:1600px;font:15px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
h1{font-size:clamp(19px,2.2vw,32px);margin:.3em 0 .8em}
main{display:grid;grid-template-columns:minmax(0,2.3fr) minmax(300px,1fr);gap:22px}
video{display:block;width:100%;aspect-ratio:16/9;background:black}
button,select,input,textarea{font:inherit;color:inherit;background:#20212a;padding:7px 10px;border:1px solid #444650;border-radius:4px}
a,time,output,small{color:#efc780}button,select{cursor:pointer}button:hover,.playing{background:#403434}
time,output{font-variant-numeric:tabular-nums}nav,header{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:12px 0}
nav:empty{display:none}nav button,#lines button{gap:11px;text-align:left}time{margin-right:10px}
#lines{position:relative;overflow:auto;height:min(56vh,44vw)}
#lines button{width:100%;border:0;border-bottom:1px solid #41424a;border-radius:0;padding:11px}
#find{width:100%}textarea{display:block;width:100%;resize:vertical}footer{margin-top:15px}
@media(max-width:860px){main{display:block}#lines{height:38vh}}
</style>
<body><small>${silent ? "無音　" : ""}${excerpt ? "抜粋　" : ""}${stamp(timeline.at(-1).start + timeline.at(-1).duration)}</small>
<h1>${escape(title)}</h1>
<main><div><video controls playsinline preload="metadata" src="video.mp4"${excerpt ? "" : ' poster="thumbnail.png"'}></video>
<header><output>00:00</output><select id="speed" aria-label="再生速度">${[0.8, 1, 1.25, 1.5].map(v => '<option value="' + v + '"' + (v === 1 ? " selected" : "") + '>' + v + ' 倍</option>').join("")}</select>
<button id="note">時刻をメモ</button><button id="save">メモを保存</button></header>
<textarea rows="3" aria-label="試写メモ" placeholder="メモは閉じる前に保存してください"></textarea>
<nav>${chapters.map(c => button(c.start, c.title)).join("")}</nav></div>
<aside><input id="find" type="search" placeholder="台詞を検索" aria-label="台詞を検索">
<label><input id="follow" type="checkbox" checked> 再生位置を追う</label>
<div id="lines">${lines.join("")}</div></aside></main>
<footer><a href="video.mp4">動画</a>　<a href="script.md">台本</a>　<a href="captions.srt">字幕</a>　${escape([...new Set(credits)].join("　"))}</footer>
<script>(${player.toString()})()</script></body></html>`;
}
