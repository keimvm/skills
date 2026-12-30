// YouTube が再圧縮した画像と、色も含めて同じ大きさで比較する。
import { execFileSync } from "node:child_process";

const width = 512, height = 288, block = 32;
const maxBytes = 50 * 1024 * 1024;

export function pixels(bytes) {
  try {
    const rgb = execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-protocol_whitelist", "pipe",
      "-max_pixels", "64000000", "-f", "image2pipe", "-i", "pipe:0", "-frames:v", "1",
      "-vf", "scale=" + width + ":" + height + ":flags=area,format=rgb24", "-f", "rawvideo", "pipe:1"],
    { input: bytes, stdio: ["pipe", "pipe", "ignore"], timeout: 15000 });
    if (rgb.length === width * height * 3) return rgb;
  } catch {}
  throw Error("サムネイルを読み取れません。画像と FFmpeg の導入を確認してください。");
}

export function comparePixels(a, b) {
  if (a.length !== width * height * 3 || a.length !== b.length) throw Error("サムネイルの画素が不足しています。");
  // 画像全体だけでは見逃しやすい、見出しなど一部の入れ替わりも検出する。
  let total = 0, worst = 0;
  for (let y = 0; y < height; y += block) for (let x = 0; x < width; x += block) {
    let sum = 0;
    for (let row = y; row < y + block; row++) {
      const start = (row * width + x) * 3;
      for (let i = start; i < start + block * 3; i++) sum += (a[i] - b[i]) ** 2;
    }
    total += sum;
    worst = Math.max(worst, sum);
  }
  const rms = Math.sqrt(total / a.length);
  const peak = Math.sqrt(worst / (block * block * 3));
  return { matched: rms <= 12 && peak <= 32, rgbRMSE: +rms.toFixed(2), maxBlockRMSE: +peak.toFixed(2) };
}

// 非公開サムネイルの URL は一時的な署名を含む。認可ヘッダーを付けず、保存・表示もしない。
async function download(value, fetcher) {
  let url;
  try { url = new URL(value); } catch {}
  if (!url || url.protocol !== "https:" || !/^i\d*\.ytimg\.com$/.test(url.hostname) ||
      url.username || url.password || url.port) throw Error("サムネイルの取得先が想定外です。");
  let response;
  const chunks = [];
  let bytes = 0;
  try {
    response = await fetcher(url.href, { redirect: "error", credentials: "omit", signal: AbortSignal.timeout(15000) });
    if (!response.ok || !/^image\/(jpeg|webp|png)\b/i.test(response.headers.get("content-type") ?? "") ||
        Number(response.headers.get("content-length")) > maxBytes) {
      await response.body?.cancel();
      return null;
    }
    for await (const chunk of response.body) {
      bytes += chunk.length;
      if (bytes > maxBytes) return null;
      chunks.push(chunk);
    }
  } catch { return null; }
  return bytes ? Buffer.concat(chunks) : null;
}

export async function checkThumbnail(video, expected, fetcher) {
  if (video.contentDetails?.hasCustomThumbnail !== true) return null;
  // 4:3 の default/high には黒帯が付くので 16:9 の候補を選ぶ。
  for (const size of ["uhd", "maxres", "medium"]) {
    const candidate = video.snippet.thumbnails?.[size];
    if (!candidate?.url) continue;
    const bytes = await download(candidate.url, fetcher);
    if (bytes) return { size, ...comparePixels(expected, pixels(bytes)) };
  }
  return null;
}
