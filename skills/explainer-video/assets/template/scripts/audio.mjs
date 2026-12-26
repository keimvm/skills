// WAV（16 ビット）の読み書きと、仕上げの音量調整。

/** WAV を、チャンネルごとの -1 から 1 の値に直す。 */
export const readWav = (buffer) => {
  if (buffer.toString("ascii", 0, 4) !== "RIFF" || buffer.toString("ascii", 8, 12) !== "WAVE") throw new Error("音声が WAV ではありません");
  let [count, rate] = [0, 0];
  for (let at = 12; at + 8 <= buffer.length; ) {
    const id = buffer.toString("latin1", at, at + 4);
    const size = buffer.readUInt32LE(at + 4);
    if (id === "fmt ") {
      if (buffer.readUInt16LE(at + 22) !== 16) throw new Error("16 ビットの WAV ではありません");
      [count, rate] = [buffer.readUInt16LE(at + 10), buffer.readUInt32LE(at + 12)];
    }
    if (id === "data") {
      if (!count || !rate || size < count * 2 || size > buffer.length - at - 8) throw new Error("WAV の形式か長さが不正です");
      const length = Math.floor(size / (2 * count));
      const channels = Array.from({ length: count }, () => new Float64Array(length));
      let offset = at + 8;
      for (let i = 0; i < length; i++) {
        for (let c = 0; c < count; c++, offset += 2) channels[c][i] = buffer.readInt16LE(offset) / 32768;
      }
      return { rate, channels };
    }
    at += 8 + size + (size % 2);
  }
  throw new Error("WAV に音声データがありません");
};

/** 最も強い 100 ミリ秒の実効値。前後の無音が長くても、短い効果音と声を同じ尺度で比べられる。 */
export const peakRms = ({ rate, channels }) => {
  const width = Math.min(channels[0].length, Math.max(1, Math.round(rate * 0.1)));
  let peak = 0;
  for (const samples of channels) {
    let sum = 0;
    for (let i = 0; i < samples.length; i++) {
      sum += samples[i] ** 2;
      if (i >= width) sum -= samples[i - width] ** 2;
      if (sum > peak) peak = sum;
    }
  }
  return Math.sqrt(peak / width);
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
    let peak = 0;
    for (let c = 0; c < channels.length; c++) peak = Math.max(peak, Math.abs(channels[c][i]) * gain);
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
    for (let c = 0; c < channels.length; c++) out[c][i] = channels[c][i] * gain * (sum / ahead);
  }
  return { rate, channels: out };
};
