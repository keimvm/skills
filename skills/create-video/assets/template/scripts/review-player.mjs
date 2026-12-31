// HTML に関数ごと埋め込む。作品のコードや外部ライブラリは実行しない。
export function player({ title, project, scenes, fps, chat, excerpt, next = 1, stride = 1, spans, duration }, recorded) {
  const $ = selector => document.querySelector(selector);
  const memo = $("#memo"), original = positions(scenes, fps);
  const map = spans && frameMap(spans), place = map ? map.project(original) : original;
  const past = recorded.filter(item => !item.done && !(excerpt && place.range(item).error));
  const key = "create-video:" + project;
  const fixes = past.filter(item => item.reply).map(item => place.range(item)).filter(r => !r.error)
    .sort((a, b) => a.from - b.from);
  const start = chat && fixes.length ? Math.floor((fixes[0].from + fixes[0].to) / 2) : 0;
  const total = original.clock(Math.round(duration * fps), true);
  const view = transport({ $, scenes, fps, place, map, total, say, change: retarget, start });
  $("#all").hidden = !fixes.length;
  $("#all").textContent = "修正 " + fixes.length + " 件を再生";
  $("#all").onclick = () => view.all(fixes);
  let state;
  function say(text, undo) {
    $("#status").textContent = text;
    $("#copied").hidden = true;
    if (!undo) return;
    const b = document.createElement("button");
    b.textContent = "元に戻す";
    b.onclick = () => { undo(); say(""); };
    $("#status").append(" ", b);
  }
  // 同じ版を分割したページ同士で新しいコメントの番号が重ならないようにする。
  function allocate() {
    const id = state.next;
    state.next += stride;
    return id;
  }
  function load() {
    const base = { next, items: [], verdicts: {} };
    state = base;
    if (!chat) {
      try { state = { ...base, ...JSON.parse(localStorage.getItem(key)) }; }
      catch { $("#storage").hidden = false; }
    }
    state.next = Math.max(next, state.next);
    const known = new Map(recorded.map(entry => [entry.id, entry]));
    for (const id of known.keys()) state.next = Math.max(state.next, id + 1);
    // チャットとブラウザで同じ番号を使った場合、別のメモは残す。
    state.items = state.items.filter(item => {
      const entry = known.get(item.id);
      if (!entry) return true;
      const same = (a, b) => a?.scene === b?.scene && a?.cue === b?.cue && a?.offset === b?.offset;
      if (item.copied && item.text.trim() === entry.text.trim() && same(item, entry) && same(item.end, entry.end) &&
          String(item.area) === String(entry.area) && String(item.pos) === String(entry.pos)) return false;
      item.id = allocate();
      return true;
    });
  }
  const order = item => place.range(item).from ?? Infinity;
  const sorted = items => [...items].sort((a, b) => order(a) - order(b) || a.id - b.id);
  const ready = () => state.items.filter(item => item.text.trim());
  const verdict = entry => entry.reply && state.verdicts[entry.id]?.reply === entry.reply ? state.verdicts[entry.id] : undefined;
  const judged = () => past.filter(verdict).map(entry => ({ id: entry.id, ...verdict(entry) }));
  function save(persist = true) {
    if (!chat && persist) {
      try { localStorage.setItem(key, JSON.stringify(state)); }
      catch { $("#storage").hidden = false; }
    }
    const n = ready().length + judged().length;
    $("#writing").hidden = !state.draft;
    if (state.draft) {
      const range = place.range(state.draft);
      $("#writing").textContent = "入力中　" + (range.error ?? view.label(range)) +
        (state.draft.area ? " · 囲みあり" : state.draft.pos ? " · 位置指定あり" : "");
    }
    $("#add").disabled = !memo.value.trim();
    $("#copy").disabled = !n;
    $("#copy").textContent = n ? n + " 件をコピー" : "まとめてコピー";
    $("#count").textContent = "追加 " + state.items.length + " 件";
  }
  // 書き始めた場所を保つ。別の指摘の再生や頭出しでは動かさず、選び直した部分だけ変える。
  function retarget(part) {
    if (!state.draft) return;
    const { scene, cue, offset, end, area, pos } = view.anchor();
    Object.assign(state.draft, part === "time" ? { scene, cue, offset, end } : { area, pos });
    save();
  }
  function add() {
    view.pause();
    if (!memo.value.trim()) return;
    state.items.push({ id: allocate(), ...state.draft, text: memo.value.trim() });
    memo.value = "";
    delete state.draft;
    view.reset();
    say("");
    save();
    render();
  }
  function card(name, item) {
    const node = $(name).content.firstElementChild.cloneNode(true);
    const part = selector => node.querySelector(selector);
    const range = place.range(item);
    node.dataset.id = item.id;
    part("b").textContent = "#" + item.id;
    part("time").textContent = range.error ?? view.label(range);
    part(".jump").disabled = !!range.error;
    part(".where").textContent = range.error ? "" :
      [range.clipped && "尺に合わせて調整", item.area ? "囲み" : item.pos && "位置", original.find(item).caption].filter(Boolean).join(" · ");
    part(".jump").onclick = () => view.jump(item, name === "#record");
    return { node, part, range };
  }
  function render() {
    $("#mine").replaceChildren(...sorted(state.items).map(item => {
      const { node, part, range } = card("#card", item);
      function edit() {
        if (item.copied) {
          item.id = allocate();
          delete item.copied;
          node.dataset.id = item.id;
          part("b").textContent = "#" + item.id;
        }
        save();
      }
      const field = part("textarea");
      field.value = item.text;
      field.oninput = () => { item.text = field.value; say(""); edit(); };
      part(".spot").disabled = !!range.error;
      part(".spot").textContent = item.pos || item.area ? "指し直す" : "位置を指す";
      part(".spot").onclick = () => view.pointTo(item, region => {
        delete item.pos;
        delete item.area;
        Object.assign(item, region);
        edit();
        render();
      });
      part(".remove").onclick = () => {
        state.items = state.items.filter(other => other !== item);
        save();
        render();
        say("#" + item.id + " を削除しました。", () => { state.items.push(item); save(); render(); });
      };
      return node;
    }));
    $("#past").replaceChildren(...sorted(past).map(entry => {
      const { node, part } = card("#record", entry);
      const field = part("textarea"), choice = verdict(entry);
      part(".text").textContent = entry.text;
      part(".reply").textContent = entry.reply || "対応の記録はまだありません";
      part(".judge").hidden = !entry.reply;
      for (const button of node.querySelectorAll(".judge button")) {
        const ok = button.value === "ok", on = choice?.ok === ok;
        button.setAttribute("aria-pressed", on);
        button.onclick = () => {
          if (on) delete state.verdicts[entry.id];
          else state.verdicts[entry.id] = { reply: entry.reply, ok, text: choice?.text ?? "" };
          say("");
          save();
          render();
          const next = $("#past [data-id='" + entry.id + "']");
          if (!on && !ok) { view.pause(); next.querySelector("textarea").focus(); }
          else next.querySelector("[value=" + button.value + "]").focus();
        };
      }
      field.hidden = choice?.ok !== false;
      field.value = choice?.text ?? "";
      field.oninput = () => { choice.text = field.value; say(""); save(); };
      return node;
    }));
    $("#earlier").hidden = !past.length;
    view.markers([...state.items, ...past]);
  }
  memo.onfocus = () => view.pause();
  memo.oninput = () => {
    view.pause();
    state.draft = memo.value ? { ...(state.draft ?? view.anchor()), text: memo.value } : undefined;
    save();
  };
  $("#add").onclick = add;
  document.addEventListener("keydown", event => {
    if (event.isComposing) return;
    const writing = event.target.closest("input,select,textarea");
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && writing?.matches("textarea:not([readonly])")) {
      event.preventDefault();
      if (writing === memo) add();
      writing.blur();
      view.play();
    } else if (event.code === "KeyC" && !writing && !event.repeat && !event.metaKey && !event.ctrlKey && !event.altKey) {
      event.preventDefault();
      view.pause();
      memo.focus();
    }
  });
  $("#copy").onclick = async () => {
    const items = sorted(ready()), verdicts = judged(), out = $("#copied");
    out.value = feedbackText(title, items, verdicts, original);
    try {
      await navigator.clipboard.writeText(out.value);
      say(items.length + verdicts.length + " 件をコピーしました。チャットに貼り付けてください。");
    } catch {
      say("下の内容をコピーして、チャットに貼り付けてください。");
      out.hidden = false;
      out.focus();
      out.select();
    }
    for (const item of items) item.copied = true;
    save();
  };
  if (!chat) addEventListener("storage", event => {
    if (event.key !== key) return;
    const pending = state.draft;
    load();
    state.draft = pending;
    render();
    save(false);
  });
  load();
  if (state.draft) {
    state.items.push({ id: allocate(), ...state.draft });
    delete state.draft;
  }
  save();
  render();
}
