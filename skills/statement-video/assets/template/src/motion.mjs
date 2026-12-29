// 動画と描画するフレームの選定で同じ判定を使う。時間は場面内の秒数。
export const revealSeconds = 0.42;
export function stateAt({ lines, plate, graphic, marks, focus }, frame, fps) {
  const seconds = frame / fps;
  const cue = graphic ?? focus;
  const progress = cue ? Math.min(1, Math.max(0, (seconds - marks[cue.at]) / revealSeconds)) : 0;
  const index = plate ? Math.min(plate.count, 1 + Math.max(0, frame - Math.round(plate.at * fps))) : 0;
  const caption = lines.find(l => l.start <= seconds && seconds < l.end)?.text;
  return { caption, index, progress };
}

export function changes(props, count, fps) {
  const frames = [];
  let previous;
  for (let i = 0; i < count; i++) {
    const current = JSON.stringify(stateAt(props, i, fps));
    if (previous !== current) frames.push(i);
    previous = current;
  }
  return frames;
}
