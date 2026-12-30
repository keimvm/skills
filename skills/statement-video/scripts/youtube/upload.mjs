// API に送る公開範囲を利用者の設定や作品の JSON から引き継がない。
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { join, resolve } from "node:path";
import { validChannel } from "./auth.mjs";
import { pixels } from "./thumbnail.mjs";

const api = "https://www.googleapis.com/youtube/v3/";
const media = "https://www.googleapis.com/upload/youtube/v3/";
const chunkSize = 16 * 1024 * 1024;
const temporary = new Set([408, 429, 500, 502, 503, 504]);
const idPattern = /^[A-Za-z0-9_-]{11}$/;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const openInput = path => open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);

function movieInfo(path) {
  let info;
  try {
    info = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-protocol_whitelist", "file", "-f", "mov",
      "-show_entries", "format=duration:stream=codec_type,width,height,avg_frame_rate,codec_name,channels", "-of", "json", path],
    { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "ignore"] }));
  } catch { throw Error("動画を検査できません。MP4 と ffprobe の導入を確認してください。"); }
  const duration = Number(info.format?.duration);
  const video = info.streams?.find(item => item.codec_type === "video");
  const audio = info.streams?.find(item => item.codec_type === "audio");
  if (!video?.width || !video.height || !audio ||
      !(duration > 0 && duration <= 12 * 3600)) throw Error("音声付きの12時間以内の動画を指定してください。");
  const [n, d] = (video.avg_frame_rate ?? "").split("/").map(Number);
  return { duration, width: video.width, height: video.height, frameRate: d && n > 0 ? n / d : undefined,
    codec: video.codec_name, audioCodec: audio.codec_name, channels: audio.channels };
}

export async function prepare(folder) {
  const dir = resolve(folder);
  async function get(name, max, optional = false) {
    const path = join(dir, name);
    let handle;
    try {
      handle = await openInput(path);
      const info = await handle.stat();
      if (!info.isFile() || info.size > max || !info.size) throw Error(name + " の容量または形式を確認してください。");
      return await handle.readFile();
    } catch (e) {
      if (optional && e.code === "ENOENT") return null;
      throw e;
    } finally { await handle?.close(); }
  }
  const utf8 = data => new TextDecoder("utf-8", { fatal: true }).decode(data).trim();
  const title = utf8(await get("title.txt", 1024));
  const description = utf8(await get("description.txt", 24000));
  if (!title || [...title].length > 100 || /[<>\r\n]/.test(title)) throw Error("タイトルは1行、100字以内で < > を除いてください。");
  if (Buffer.byteLength(description) > 5000 || /[<>]/.test(description)) throw Error("概要欄は UTF-8 で5,000バイト以内、< > を除いてください。");
  const options = await get("upload.json", 1024, true);
  let flags;
  try { flags = options ? JSON.parse(utf8(options)) : {}; } catch { throw Error("upload.json の形式を確認してください。"); }
  if (!flags || Array.isArray(flags) || typeof flags !== "object" || Object.keys(flags).some(k =>
    !["containsSyntheticMedia", "selfDeclaredMadeForKids", "attachCaptions"].includes(k) || typeof flags[k] !== "boolean")) {
    throw Error("upload.json に許可していない項目があります。公開範囲や投稿先の変更はできません。");
  }
  const { attachCaptions = false, ...properties } = flags;
  const metadata = { snippet: { title, description, defaultLanguage: "ja" },
    status: { ...properties, privacyStatus: "private" } };
  const thumbnail = await get("thumbnail.png", 50 * 1024 * 1024, true);
  if (thumbnail && thumbnail.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw Error("サムネイルが PNG ではありません。");
  // 送信する前にデコードを確かめる。比較用の画素はメモリだけに保持する。
  const thumbnailPixels = thumbnail && pixels(thumbnail);
  const captions = attachCaptions ? await get("captions.srt", 20 * 1024 * 1024) : null;
  if (captions && !/^1\r?\n\d\d:\d\d:\d\d,\d{3} --> \d\d:\d\d:\d\d,\d{3}/.test(utf8(captions))) throw Error("時刻付きの日本語 SRT を確認してください。");
  const path = join(dir, "video.mp4");
  const file = await openInput(path);
  try {
    const source = await file.stat();
    const { size, mtimeMs, ctimeMs } = source;
    if (!source.isFile() || size < 12 || size > 256 * 1024 ** 3) throw Error("動画のサイズを確認してください。");
    const movie = movieInfo(path);
    const hash = createHash("sha256");
    let bytes = 0;
    for await (const part of file.createReadStream({ autoClose: false, highWaterMark: 4 * 1024 * 1024 })) {
      if (!bytes && part.toString("ascii", 4, 8) !== "ftyp") throw Error("動画が MP4 ではありません。");
      hash.update(part);
      bytes += part.length;
    }
    async function unchanged() {
      const current = await file.stat();
      if (bytes !== size || current.size !== size || current.mtimeMs !== mtimeMs || current.ctimeMs !== ctimeMs) {
        throw Error("検査中に動画が変更されました。送信を停止します。");
      }
    }
    await unchanged();
    return {
      dir, size, movie, sha: hash.digest("hex"), thumbnail, thumbnailPixels, captions, metadata,
      revision: digest(JSON.stringify([metadata, thumbnail && digest(thumbnail), captions && digest(captions)])),
      async read(at, length) {
        await unchanged();
        const buffer = Buffer.alloc(length);
        let done = 0;
        while (done < length) {
          const { bytesRead } = await file.read(buffer, done, length - done, at + done);
          if (!bytesRead) throw Error("動画を最後まで読めませんでした。");
          done += bytesRead;
        }
        await unchanged();
        return buffer;
      },
      close: () => file.close(),
    };
  } catch (e) { await file.close(); throw e; }
}

async function request(fetcher, url, access, options) {
  try {
    return await fetcher(url, { ...options, redirect: "manual", signal: AbortSignal.timeout(options?.method ? 180000 : 30000),
      headers: { ...options?.headers, Authorization: "Bearer " + access } });
  } catch {
    throw Object.assign(Error("YouTube への接続が中断されました。"), { retryable: true });
  }
}

async function result(res, action) {
  let data;
  try { data = await res.json(); } catch {}
  if (!res.ok || !data) {
    const reason = data?.error?.errors?.[0]?.reason;
    const safe = /^[a-zA-Z]{1,64}$/.test(reason ?? "") ? " " + reason : "";
    throw Object.assign(Error(action + "に失敗しました。HTTP " + res.status + safe),
      { status: res.status, retryable: temporary.has(res.status) });
  }
  return data;
}

export async function readYouTube(path, access, fetcher, action) {
  return result(await request(fetcher, api + path, access), action);
}

export async function verifyChannel(channel, access, fetcher = fetch) {
  validChannel(channel);
  if (!access) throw Error("Google の認可が必要です。");
  const fields = "nextPageToken,pageInfo(totalResults),items(id,snippet(title),status(longUploadsStatus))";
  const path = "channels?part=id,snippet,status&mine=true&maxResults=2&fields=" + fields;
  const data = await readYouTube(path, access, fetcher, "チャンネルの確認");
  if (!Array.isArray(data.items) || data.items.length !== 1 || data.nextPageToken ||
      (data.pageInfo?.totalResults !== undefined && data.pageInfo.totalResults !== 1)) {
    throw Error("認証先を1チャンネルに特定できないため停止しました。");
  }
  const item = data.items[0];
  if (item?.id !== channel) throw Error("固定したチャンネル ID と認証先が異なるため停止しました。");
  return { id: channel, title: item.snippet?.title ?? "", longUploadsStatus: item.status?.longUploadsStatus };
}

function validSession(value) {
  let url;
  try { url = new URL(value); } catch {}
  if (!url || !["https://www.googleapis.com", "https://youtube.googleapis.com"].includes(url.origin) ||
      url.username || url.password || url.hash || url.pathname !== "/upload/youtube/v3/videos" ||
      !url.searchParams.get("upload_id")) throw Error("再開先が正しい Google の動画アップロード URL ではありません。");
  return url.href;
}

export function checkVideo(video, id, channel) {
  if (!idPattern.test(id) || video?.id !== id) throw Error("取得した動画の ID を照合できません。Studio で確認してください。");
  if (video.snippet?.channelId !== channel) throw Error("動画の所属チャンネルを照合できません。Studio で確認してください。");
  if (video.status?.privacyStatus !== "private") throw Error("非公開であることを確認できません。Studio で公開範囲を確認してください。");
  if (video.status.publishAt != null) throw Error("動画に公開予約があります。Studio で設定を確認してください。");
  if (["failed","rejected","deleted"].includes(video.status.uploadStatus)) throw Error("YouTube の処理に失敗しました。Studio でご確認ください。");
  return video;
}

export function studio(id) {
  if (typeof id !== "string" || !idPattern.test(id)) throw Error("動画 ID が不正です。");
  return "https://studio.youtube.com/video/" + id + "/edit";
}

export const captionName = captions => "日本語（" + digest(captions).slice(0, 10) + "）";

export function checkRecord(state, channel, bundle) {
  if (state.channel !== channel || state.sha !== bundle.sha || state.size !== bundle.size || state.revision !== bundle.revision) {
    throw Error("登録記録と投稿先・動画・付属物が一致しません。二重登録を避けるため停止します。");
  }
  if (state.id !== undefined) studio(state.id);
  if (state.syntheticMediaEcho !== undefined && state.syntheticMediaEcho !== bundle.metadata.status.containsSyntheticMedia) {
    throw Error("AI の使用について登録時の応答が指定と異なります。Studio で確認してください。");
  }
}

// 固定先を照合したトークンだけを使う。再認証時にも必ず同じ確認を行う。
export async function upload({ channel, bundle, refresh, journal, fetcher = fetch, wait = sleep, progress = () => {} }) {
  validChannel(channel);
  let access;
  async function connect() {
    const token = await refresh();
    const info = await verifyChannel(channel, token, fetcher);
    if (bundle.movie.duration > 900 && info.longUploadsStatus !== "allowed") {
      throw Error("15分を超える動画の利用資格を確認できません。https://www.youtube.com/verify でご確認ください。");
    }
    access = token;
  }
  const { size, sha, metadata, thumbnail, captions, revision } = bundle;
  if (metadata.status?.privacyStatus !== "private" || "publishAt" in metadata.status) throw Error("非公開専用です。");
  const identity = { channel, sha, revision, size };
  let state = journal.load();
  if (state) checkRecord(state, channel, bundle);
  if (state?.done) return { id: state.id, url: studio(state.id), duplicate: true };
  await connect();
  if (!state) {
    const res = await request(fetcher, media + "videos?uploadType=resumable&part=snippet,status&notifySubscribers=false", access, {
      method: "POST", headers: { "Content-Type": "application/json; charset=utf-8",
        "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": String(size) },
      body: JSON.stringify({ snippet: metadata.snippet, status: { ...metadata.status, privacyStatus: "private" } }),
    });
    if (!res.ok) await result(res, "非公開登録の開始");
    state = { ...identity, session: validSession(res.headers.get("location")) };
    journal.save(state);
    await send(false);
  } else if (!state.id) {
    await send(true);
  }
  async function send(probe) {
    let start = 0, attempts = 0, renewals = 0;
    const url = validSession(state.session);
    while (start < size) {
      const count = Math.min(chunkSize, size - start);
      const body = probe ? Buffer.alloc(0) : await bundle.read(start, count);
      const range = probe ? "bytes */" + size : "bytes " + start + "-" + (start + count - 1) + "/" + size;
      const res = await request(fetcher, url, access, { method: "PUT",
        headers: { "Content-Type": "video/mp4", "Content-Range": range, "Content-Length": String(body.length) }, body
      }).catch(() => null);
      if (res?.status === 401 && ++renewals <= 2) {
        await connect();
        probe = true;
        continue;
      }
      if (res?.ok) {
        const video = await result(res, "動画の登録");
        if (!idPattern.test(video.id)) throw Error("動画 ID が不明です。Studio で確認してください。");
        state = { ...identity, id: video.id };
        // videos.list では AI の申告値が返らない。登録時の応答があれば控える。
        if (metadata.status.containsSyntheticMedia !== undefined && typeof video.status?.containsSyntheticMedia === "boolean") {
          state.syntheticMediaEcho = video.status.containsSyntheticMedia;
        }
        journal.save(state);
        checkVideo(video, state.id, channel);
        checkRecord(state, channel, bundle);
        progress(size, size);
        return;
      }
      if (res && [404,410].includes(res.status)) throw Error("再開用セッションが失効しました。二重登録を避けるため Studio で確認してください。");
      if (res && res.status !== 308 && !temporary.has(res.status)) await result(res, "動画の送信");
      const after = Number(res?.headers.get("retry-after") || 0);
      if (res?.status === 308) {
        const range = res.headers.get("range");
        if (range !== null && !/^bytes=0-\d+$/.test(range)) throw Error("再開位置が不正です。");
        const next = range === null ? 0 : Number(range.slice(8)) + 1;
        if (!Number.isSafeInteger(next) || next < start || next >= size || (!probe && next > start + count)) {
          throw Error("再開位置を確定できません。再送せず停止しました。");
        }
        if (next > start) { attempts = 0; progress(next, size); }
        else if (!probe) attempts++;
        start = next;
        probe = false;
      } else { attempts++; probe = true; }
      if (attempts > 5 || !Number.isFinite(after) || after > 300) throw Error("中断しました。同じコマンドで再開できます。");
      if (after > 0 || attempts) await wait(Math.max(1000 * after, attempts ? 1000 * 2 ** (attempts - 1) : 0));
    }
  }
  async function verify() {
    const suffix = "videos?part=snippet,status&id=" + encodeURIComponent(state.id);
    for (const delay of [0, 2000, 4000, 8000]) {
      if (delay) await wait(delay);
      const data = await readYouTube(suffix, access, fetcher, "非公開の再確認");
      if (Array.isArray(data.items) && data.items.length === 0) continue;
      if (data.items?.length === 1) return checkVideo(data.items[0], state.id, channel);
      break;
    }
    throw Error("動画の状態がまだ確認できません。同じコマンドで再確認できます。");
  }
  await verify();
  if (thumbnail && !state.thumbnail) {
    const res = await request(fetcher, media + "thumbnails/set?uploadType=media&videoId=" + state.id, access,
      { method: "POST", body: thumbnail, headers: { "Content-Type": "image/png" } });
    await result(res, "サムネイルの登録");
    state.thumbnail = true;
    journal.save(state);
  }
  if (captions && !state.captions) {
    await verify();
    const key = captionName(captions);
    const tracks = await readYouTube("captions?part=snippet&videoId=" + state.id, access, fetcher, "字幕一覧の取得");
    if (!Array.isArray(tracks.items)) throw Error("字幕一覧を確認できません。");
    if (!tracks.items.some(t => t.snippet?.name === key && t.snippet?.language === "ja")) {
      const boundary = "statement-video-" + sha.slice(0, 32);
      const info = { snippet: { videoId: state.id, name: key, language: "ja" } };
      const body = Buffer.concat([Buffer.from("--" + boundary + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" +
        JSON.stringify(info) + "\r\n--" + boundary + "\r\nContent-Type: application/octet-stream\r\n\r\n"),
        captions, Buffer.from("\r\n--" + boundary + "--\r\n")]);
      await result(await request(fetcher, media + "captions?part=snippet&uploadType=multipart", access,
        { method: "POST", headers: { "Content-Type": "multipart/related; boundary=" + boundary }, body }), "日本語字幕の登録");
    }
    state.captions = true;
    journal.save(state);
  }
  await verify();
  state.done = true;
  journal.save(state);
  return { id: state.id, url: studio(state.id), duplicate: false };
}
