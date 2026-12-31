// 操作は再生中の動画のコマ単位。表示とコメントだけを本編の時刻に戻す。
export function transport({ $, scenes, fps, place, map, total, say, change, start }) {
  const video = $("video"), stage = $("#stage"), track = $("#track"), band = $("#range");
  const end = scenes.at(-1), last = (map?.length ?? Math.round((end.start + end.duration) * fps)) - 1;
  const clamp = n => Math.max(0, Math.min(last, n));
  const now = () => clamp(Math.floor(video.currentTime * fps + 1e-5));
  const pct = n => (last ? n / last * 100 : 0) + "%";
  const time = f => place.clock(f, true);
  for (const { start } of map?.sections.slice(1) ?? []) {
    const cut = document.createElement("i");
    cut.className = "cut";
    cut.style.left = pct(start - .5);
    track.append(cut);
  }
  const label = ({ from, to }) => time(from) + (to === from ? "" : " – " + time(to));
  const lines = $("#lines"), rows = [...lines.querySelectorAll("button")];
  const starts = rows.map(row => Number(row.dataset.time));
  let selected, beginAt, region = {}, aiming, queue = [], animation, previous = -1, pins = [], drawn = -1;
  const bound = $("#bound");
  bound.hidden = last < 60 * fps;
  function endpoint(start, frame, notify) {
    const section = map?.section(start);
    if (!section || (section.start <= frame && frame <= section.end)) return frame;
    if (notify) say("省略した部分をまたぐので、つなぎ目で区切りました。");
    return Math.max(section.start, Math.min(frame, section.end));
  }
  const between = (a, b) => ({ from: Math.min(a, b), to: Math.max(a, b) });
  function anchor() {
    const frame = now(), start = beginAt ?? frame;
    const { from, to } = selected ?? between(start, endpoint(start, frame));
    return { ...place.at(from), ...(to !== from && { end: place.at(to) }), ...region };
  }

  function pin(item) {
    const el = document.createElement("i");
    if (item.area) {
      const [x, y, right, bottom] = item.area;
      el.className = "area";
      Object.assign(el.style, { left: x / 9.6 + "%", top: y / 5.4 + "%",
        width: (right - x) / 9.6 + "%", height: (bottom - y) / 5.4 + "%" });
    } else {
      const [x, y] = item.pos;
      el.className = "point";
      Object.assign(el.style, { left: x / 9.6 + "%", top: y / 5.4 + "%" });
    }
    el.textContent = item.id ?? "";
    return el;
  }
  function markers(items) {
    const marks = [], elements = [];
    pins = [];
    for (const item of items) {
      const { from, to, error } = place.range(item);
      if (error) continue;
      const mark = document.createElement("i");
      mark.style.left = pct(from);
      mark.style.width = pct(to - from);
      marks.push(mark);
      if (!item.area && !item.pos) continue;
      const el = pin(item), pad = item.end ? 0 : fps / 2;
      pins.push({ el, from: from - pad, to: to + pad });
      elements.push(el);
    }
    $("#marks").replaceChildren(...marks);
    $("#pins").replaceChildren(...elements);
    update();
  }
  function update() {
    const f = drawn = now(), clock = time(f);
    $("#now").textContent = clock;
    $("#head").style.left = pct(f);
    $("#period").textContent = beginAt != null ? time(beginAt) + " 〜" : selected ? label(selected) : clock;
    track.setAttribute("aria-valuenow", f);
    track.setAttribute("aria-valuetext", clock);
    for (const p of pins) {
      const hidden = f < p.from || f > p.to;
      if (hidden !== p.el.hidden) p.el.hidden = hidden;
    }
    // 通常の再生中は、台詞の切り替わり以外で一覧を探し直さない。
    const t = video.currentTime;
    if (t >= starts[previous] && (previous + 1 === starts.length || t < starts[previous + 1])) return;
    rows[previous]?.classList.remove("playing");
    previous = starts.findLastIndex(start => start <= t);
    const row = rows[previous];
    row?.classList.add("playing");
    if (row && $("#follow").checked && !$("#find").value) lines.scrollTop = row.offsetTop - lines.clientHeight / 3;
  }
  function refresh() {
    band.hidden = $("#part").hidden = !selected;
    $("#clear").hidden = !selected && beginAt == null;
    bound.textContent = beginAt == null ? "ここから" : "ここまで";
    bound.setAttribute("aria-pressed", String(beginAt != null));
    if (selected) {
      band.style.left = pct(selected.from);
      band.style.width = pct(selected.to - selected.from);
    }
    $("#unbox").hidden = !(region.area || region.pos);
    $("#outline").replaceChildren(...($("#unbox").hidden ? [] : [pin(region)]));
    $("#aim").hidden = !aiming;
    update();
  }

  // 停止時はコマ境界の丸めを避けるため中央に置く。
  function seek(frame) {
    video.currentTime = (clamp(frame) + .5) / fps;
    update();
  }
  function pause() {
    video.pause();
    cancelAnimationFrame(animation);
  }
  function stop() {
    queue = [];
    pause();
  }
  function select(from, to = from, at = from, box = {}) {
    stop();
    aiming = undefined;
    beginAt = undefined;
    selected = from === to ? null : between(from, to);
    region = box;
    seek(at);
    refresh();
  }
  function tick() {
    cancelAnimationFrame(animation);
    if (!video.paused && queue.length && video.currentTime * fps >= queue[0].to + 1) {
      const done = queue.shift();
      if (!queue.length) {
        stop();
        seek(done.to);
        return;
      }
      seek(queue[0].from);
    }
    if (drawn !== now()) update();
    if (!video.paused) animation = requestAnimationFrame(tick);
  }
  function play(parts = []) {
    queue = [...parts];
    if (queue.length) seek(queue[0].from);
    else if (now() === last) seek(0);
    resume();
  }
  function resume() {
    video.play().catch(error => {
      if (error.name !== "AbortError") say("再生できませんでした。試写ページの再作成を依頼してください。");
    });
  }
  function toggle() {
    if (!video.paused) return pause();
    if (queue.length) return resume();
    if (!selected) return play();
    const frame = now();
    play([{ from: frame >= selected.to ? selected.from : frame, to: selected.to }]);
  }
  function jump(item, replay = false) {
    const r = place.range(item);
    if (r.error) return say(r.error);
    select(r.from, r.to);
    if (replay) play(item.end ? [r] : playlist([r], last, fps));
    stage.scrollIntoView({ block: "nearest" });
  }
  function all(ranges) {
    const parts = playlist(ranges, last, Math.round(.5 * fps));
    if (!parts.length) return;
    select(parts[0].from);
    play(parts);
    stage.scrollIntoView({ block: "nearest" });
  }
  function pointTo(item, done) {
    jump(item);
    aiming = done;
    refresh();
  }
  function step(n) {
    stop();
    const f = clamp(now() + n);
    seek(selected ? Math.min(selected.to, Math.max(selected.from, f)) : f);
  }
  function status() {
    if (!video.paused && aiming) { aiming = undefined; refresh(); }
    const text = video.paused ? "再生" : "一時停止";
    $("#play").setAttribute("aria-label", text);
    $("#play").title = text;
    $("#play use").setAttribute("href", video.paused ? "#triangle" : "#pause");
    $("#hint").hidden = !video.paused;
    tick();
  }
  video.onended = () => {
    queue = [];
    update();
  };
  video.onplay = video.onpause = status;
  video.onseeked = update;
  video.ontimeupdate = tick;
  video.onerror = () => say("動画を読み込めませんでした。試写ページの再作成を依頼してください。");
  $("#total").textContent = " / " + total;
  track.setAttribute("aria-valuemax", last);
  $("#play").onclick = toggle;
  $("#first").onclick = () => { select(0); play(); };
  $("#prev").onclick = () => step(-1);
  $("#next").onclick = () => step(1);
  // 長い動画ではタイムラインの1ピクセルが数秒になる。再生中やコマ送りでも両端を打てる。
  bound.onclick = () => {
    if (beginAt == null) {
      queue = [];
      selected = aiming = undefined;
      beginAt = now();
      refresh();
    } else {
      const end = endpoint(beginAt, now(), true);
      select(beginAt, end, end, region);
    }
    change("time");
  };
  $("#clear").onclick = () => { select(now(), now(), now(), region); change("time"); };
  $("#part").onclick = () => { stop(); play([selected]); };
  $("#unbox").onclick = () => { region = {}; refresh(); change("region"); };
  $("#speed").onchange = e => { video.playbackRate = Number(e.target.value); };
  $("#mute").onclick = e => {
    video.muted = !video.muted;
    e.currentTarget.textContent = video.muted ? "消音中" : "音声あり";
  };
  $("#find").oninput = e => {
    for (const row of rows) row.hidden = !row.lastElementChild.textContent.includes(e.target.value.trim());
    lines.scrollTop = 0;
    rows[previous]?.classList.remove("playing");
    previous = -1;
    update();
  };
  for (const b of document.querySelectorAll("[data-time]")) b.onclick = () => {
    select(Math.ceil(Number(b.dataset.time) * fps - 1e-6));
    play();
  };
  for (const s of scenes) {
    const start = Math.round(s.start * fps), end = start + Math.round(s.duration * fps) - 1;
    for (const { from, to } of map?.slices(start, end) ?? [{ from: start, to: end }]) {
      const b = document.createElement("button");
      b.style.flex = String(to - from + 1);
      b.textContent = s.lines[0]?.text || s.id;
      b.title = label({ from, to }) + " " + b.textContent;
      b.onclick = () => { select(from, to); play([{ from, to }]); };
      $("#scenes").append(b);
    }
  }

  function drag(el, begin) {
    el.onpointerdown = e => {
      if (!e.isPrimary || e.button !== 0) return;
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const rect = el.getBoundingClientRect(), limit = t => Math.max(0, Math.min(1, t));
      const xy = p => [limit((p.clientX - rect.left) / rect.width), limit((p.clientY - rect.top) / rect.height)];
      const wasPlaying = !video.paused, before = { selected, beginAt, region, frame: now() };
      pause();
      const move = begin(e, xy(e), wasPlaying);
      let moved = false;
      function handle(p, done) {
        if (p.pointerId !== e.pointerId) return;
        moved ||= Math.hypot(p.clientX - e.clientX, p.clientY - e.clientY) > 3;
        move(xy(p), moved, done);
      }
      const off = () => { el.onpointermove = el.onpointerup = el.onpointercancel = null; };
      el.onpointermove = p => handle(p, false);
      el.onpointerup = p => { handle(p, true); off(); };
      el.onpointercancel = () => {
        off();
        selected = before.selected;
        beginAt = before.beginAt;
        region = before.region;
        seek(before.frame);
        refresh();
      };
    };
  }
  drag(track, (e, [x]) => {
    const edge = e.target.dataset.edge;
    const start = edge ? selected[edge === "from" ? "to" : "from"] : Math.round(x * last);
    const origin = edge ? selected[edge] : start;
    return ([u], moved, done) => {
      if (!done && !moved) return;
      if (edge && !moved) return;
      if (beginAt != null && !moved) { stop(); seek(start); return; }
      const f = moved ? endpoint(start, clamp(origin + Math.round((u - x) * last)), done) : start;
      select(start, f, done && !edge ? Math.min(f, start) : f, moved ? region : {});
      if (done && moved) change("time");
    };
  });
  drag(stage, (_, [x, y], wasPlaying) => {
    const a = Math.round(x * 960), b = Math.round(y * 540), before = region;
    return ([u, v], moved, done) => {
      const c = Math.round(u * 960), d = Math.round(v * 540);
      if (moved && c !== a && d !== b) {
        region = { area: [Math.min(a, c), Math.min(b, d), Math.max(a, c), Math.max(b, d)] };
      } else if (aiming) region = { pos: [a, b] };
      else {
        region = before;
        if (done && !wasPlaying && !moved) toggle();
      }
      if (done && aiming) {
        const complete = aiming;
        aiming = undefined;
        complete(region);
        region = {};
      } else if (done && moved) change("region");
      refresh();
    };
  });
  track.onkeydown = e => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End", " "].includes(e.key)) return;
    e.preventDefault();
    if (e.key === " ") toggle();
    else if (e.key.startsWith("Arrow")) step(e.key === "ArrowLeft" ? -1 : 1);
    else select(e.key === "Home" ? 0 : last);
  };
  document.addEventListener("keydown", e => {
    if (e.key === "Escape") { aiming = undefined; refresh(); }
  });
  const initial = Number(location.hash.match(/^#t=(\d+(?:\.\d+)?)$/)?.[1]);
  // ポスターは動画の読み込み中だけにする。開いた直後の囲みも先頭コマに対して付ける。
  function loaded() {
    if (initial > 0) seek(Math.round(initial * fps));
    else if (video.currentTime === 0 && (start || video.poster)) seek(start ?? 0);
    video.removeAttribute("poster");
  }
  if (video.readyState >= 1) loaded();
  else video.addEventListener("loadedmetadata", loaded, { once: true });
  refresh();
  return { pause, play, jump, all, pointTo, markers, label, anchor, reset: () => select(now()) };
}
