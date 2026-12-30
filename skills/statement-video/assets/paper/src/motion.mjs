// 画面と字幕は同じ発話の時計で別々に切り替える。プレビューの検証にもそのまま使う。
export const revealSeconds = 0.42;
// 語りだけを検証するときも同じ対応表を使う。動作に合図が必要な絵は秒数も書く。
export const views = {
  door: "door", store: "shop", sign: "poster", correction: "poster", oven: "oven", clock: "watch",
  queue: "shop", bun: "pastry", croissant: "pastry", loaf: "pastry", three: "ledger", watch: "watch",
  platform: "shop", register: "register", two: "ledger", empty: "shop", all: "ledger",
  compare: "compare", lost: "compare", train: "train", coupon: "coupon", window: "train",
};
export const actions = { correction: revealSeconds, platform: 1.25, register: revealSeconds,
  two: revealSeconds, three: revealSeconds, all: revealSeconds };

// 長い字幕は読点を優先。指定したい場合は lines のオブジェクトに wrap を付ける。
function split(text, wrap) {
  const chars = [...text];
  if (!wrap && chars.length <= 25) return [text];
  const places = chars.map((_, i) => i).filter(i => i >= 1 && i <= 27 && chars.length - i <= 27);
  const cost = i => Math.abs(chars.length / 2 - i) + (/[。、！？]/.test(chars[i - 1]) ? 0 : 6) +
    (/[、。！？」』）]/.test(chars[i]) || /[「『（]/.test(chars[i - 1]) ? 20 : 0);
  const at = wrap ?? places.sort((a, b) => cost(a) - cost(b))[0];
  return [chars.slice(0, at).join(""), chars.slice(at).join("")];
}

export function propsFor(scene, timing) {
  return { id: scene.id, chapter: scene.chapter, leadIn: scene.leadIn ?? 0, cuts: scene.cuts,
    marks: timing.marks, frames: timing.frames,
    lines: timing.lines.map((line, i) => ({ ...line, rows: split(line.text, scene.lines[i].wrap) })) };
}

export function stateAt(props, frame, fps) {
  const { chapter, leadIn, cuts, lines, marks, frames } = props;
  const seconds = frame / fps;
  const door = !!chapter && seconds < leadIn;
  const index = cuts.findLastIndex(cut => !cut.at || seconds >= marks[cut.at]);
  const cut = cuts[index];
  const start = door ? 0 : index ? marks[cut.at] : chapter ? leadIn : 0;
  const end = door ? leadIn : index + 1 < cuts.length ? marks[cuts[index + 1].at] : frames / fps;
  const t = seconds - start;
  return {
    credit: props.credit, view: door ? "door" : cut.view, chapter, t, duration: end - start, progress: t / (end - start),
    beat: !door && cut.cue ? seconds - marks[cut.cue] : undefined,
    rows: lines.find(line => line.start <= seconds && seconds < line.end)?.rows ?? [],
    afterVoice: seconds - lines.at(-1).end,
  };
}
