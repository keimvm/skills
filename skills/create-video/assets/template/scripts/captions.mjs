// 台詞と字幕は同じ文字列から作る。読み替えの単語と直後の文字に付く合図は分割しない。
import assert from "node:assert/strict";

function boundary(left, right) {
  if (/^[、。！？…」』）】っゃゅょー]/u.test(right) || /[「『（【]$/u.test(left)) return 200;
  if (/[。！？」』]$/u.test(left)) return 0;
  if (/[、，]/u.test(left.at(-1))) return 2;
  if (/^[はがをにとでものへ]/u.test(right)) return 36;
  if (/[はがをにとでものへるたて]$/u.test(left)) return 6;
  return 18;
}

function split(tokens) {
  // 各位置までの最小コストを記録し、末尾に短い断片を残しにくくする。
  const best = [{ cost: 0 }];
  for (let i = 1; i <= tokens.length; i++) {
    let length = 0;
    for (let j = i - 1; j >= 0; j--) {
      length += tokens[j].size;
      if (length > 46) break;
      const cut = i === tokens.length ? 0 : boundary(tokens[i - 1].text, tokens[i].text);
      const cost = best[j].cost + 3 + ((length - 25) / 8) ** 2 + Math.max(0, 9 - length) + cut;
      if (!best[i] || cost < best[i].cost) best[i] = { cost, from: j };
    }
  }
  const lines = [];
  for (let i = tokens.length; i;) {
    const words = tokens.slice(best[i].from, i);
    lines.push({ text: words.map(w => w.text).join(""), read: words.map(w => w.read).join("") });
    i = best[i].from;
  }
  return lines.reverse();
}

export function captions(scene, readings = {}) {
  const { id, lines, narration } = scene;
  if (narration === undefined) return lines;
  assert(lines === undefined && typeof narration === "string" && narration.trim(), id + " / narration と lines のどちらかを指定");
  for (const table of [readings, scene.readings ?? {}]) {
    assert(table && typeof table === "object" && !Array.isArray(table), id + " / readings は表記と読みの対応表です");
  }
  const dict = Object.entries({ ...readings, ...scene.readings }).sort(([a], [b]) => b.length - a.length);
  for (const [text, read] of dict) {
    assert(text.trim() && [...text].length <= 46 && typeof read === "string" && read.trim() && !/[[\]\r\n]/.test(text + read),
      id + " / readings の表記と読みを確認");
  }
  return narration.split(/\r?\n/).flatMap(row => {
    const tokens = [];
    let cues = "";
    for (const piece of row.split(/(\[[a-z][a-z0-9-]*\])/)) {
      if (/^\[[a-z][a-z0-9-]*\]$/.test(piece)) { cues += piece; continue; }
      for (let p = 0; p < piece.length;) {
        const entry = dict.find(([word]) => piece.startsWith(word, p));
        const text = entry?.[0] ?? String.fromCodePoint(piece.codePointAt(p));
        tokens.push({ text, read: cues + (entry?.[1] ?? text), size: [...text].length });
        cues = "";
        p += text.length;
      }
    }
    assert(!cues, id + " / 合図は読み上げる語の直前に置く");
    return split(tokens);
  });
}
