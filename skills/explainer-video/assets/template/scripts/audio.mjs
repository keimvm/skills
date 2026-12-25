// WAV（16 ビット）の読み書きと、仕上げの音量調整。

/** WAV を、チャンネルごとの -1 から 1 の値に直す。 */
export const readWav = (buffer) => {
  let [count, rate] = [0, 0];
  for (let at = 12; at + 8 <= buffer.length; ) {
    const id = buffer.toString("latin1", at, at + 4);
    const size = buffer.readUInt32LE(at + 4);
    if (id === "fmt ") {
      if (buffer.readUInt16LE(at + 22) !== 16) throw new Error("16 ビットの WAV ではありません");
      [count, rate] = [buffer.readUInt16LE(at + 10), buffer.readUInt32LE(at + 12)];
    }
    if (id === "data") {
      const length = Math.floor(Math.min(size, buffer.length - at - 8) / (2 * count));
      const channels = Array.from({ length: count }, (_, c) => Float64Array.from({ length }, (_, i) => buffer.readInt16LE(at + 8 + (i * count + c) * 2) / 32768));
      return { rate, channels };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error("WAV に音声データがありません");
};

export const writeWav = ({ rate, channels }) => {
  const [count, length] = [channels.length, channels[0].length];
  const buffer = Buffer.alloc(44 + length * count * 2);
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(count, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * count * 2, 28);
  buffer.writeUInt16LE(count * 2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(length * count * 2, 40);
  for (let i = 0; i < length; i++) {
    for (let c = 0; c < count; c++) buffer.writeInt16LE(Math.round(Math.max(-1, Math.min(1, channels[c][i])) * 32767), 44 + (i * count + c) * 2);
  }
  return buffer;
};

/**
 * 全体を同じ量だけ上げ、ceiling を超える山だけを抑える。
 * 山の少し手前から下げ始めるので、音が割れたり、声の大きさが文ごとに揺れたりしない。
 */
export const amplify = ({ rate, channels }, gain, ceiling) => {
  const length = channels[0].length;
  const ahead = Math.round(rate * 0.005);
  const release = 1 - Math.exp(-1 / (rate * 0.08));
  const need = new Float64Array(length + ahead).fill(1);
  for (let i = 0; i < length; i++) {
    const peak = Math.max(...channels.map((channel) => Math.abs(channel[i]))) * gain;
    if (peak > ceiling) need[i] = ceiling / peak;
  }
  const out = channels.map(() => new Float64Array(length));
  const queue = []; // 先読みの範囲で最も小さい値を保つ列
  let head = 0;
  let next = 0;
  let held = 1;
  let sum = ahead;
  const recent = new Float64Array(ahead).fill(1);
  for (let i = 0; i < length; i++) {
    for (; next <= i + ahead && next < need.length; next++) {
      while (queue.length > head && need[queue.at(-1)] >= need[next]) queue.pop();
      queue.push(next);
    }
    while (queue[head] < i) head++;
    held = Math.min(need[queue[head]], held + (1 - held) * release);
    sum += held - recent[i % ahead];
    recent[i % ahead] = held;
    for (const [c, channel] of channels.entries()) out[c][i] = channel[i] * gain * (sum / ahead);
  }
  return { rate, channels: out };
};
