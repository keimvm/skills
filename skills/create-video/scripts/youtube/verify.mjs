// 検証から登録処理へは戻らない。待機中も YouTube に対しては GET のみ。
import { setTimeout as delay } from "node:timers/promises";
import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { join } from "node:path";
import { localDir, validChannel } from "./auth.mjs";
import { captionName, checkRecord, checkVideo, readYouTube, studio, verifyChannel } from "./upload.mjs";
import { checkThumbnail } from "./thumbnail.mjs";

const parts = "snippet,status,contentDetails,processingDetails,fileDetails,suggestions";
const fields = "items(id,snippet(channelId,title,description,defaultLanguage,thumbnails)," +
  "status(privacyStatus,publishAt,uploadStatus,selfDeclaredMadeForKids,madeForKids)," +
  "contentDetails(duration,definition,hasCustomThumbnail)," +
  "processingDetails(processingStatus,processingFailureReason,fileDetailsAvailability)," +
  "fileDetails(fileSize,videoStreams(widthPixels,heightPixels,frameRateFps,codec),audioStreams(channelCount,codec))," +
  "suggestions(processingErrors,processingWarnings))";

function durationSeconds(value) {
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(value ?? "");
  if (!match) return NaN;
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
}

function requireMatch(condition, label) {
  if (!condition) throw Error(label + "を照合できません。登録内容を Studio で確認してください。");
}

function checkDetails(video, bundle, report) {
  const { snippet, status, fileDetails: file, processingDetails: processing, contentDetails: content } = video;
  const { movie, metadata } = bundle;
  const expected = metadata.snippet;
  const normal = text => text?.replaceAll("\r\n", "\n").trim();
  report.titleMatched = snippet.title === expected.title;
  report.descriptionMatched = normal(snippet.description) === normal(expected.description);
  requireMatch(report.titleMatched, "タイトル");
  requireMatch(report.descriptionMatched, "概要欄");
  requireMatch(snippet.defaultLanguage === expected.defaultLanguage, "タイトルの言語");
  const kids = metadata.status.selfDeclaredMadeForKids;
  if (kids !== undefined) {
    requireMatch(status.selfDeclaredMadeForKids === kids && (status.madeForKids ?? kids) === kids, "子ども向けの設定");
    report.selfDeclaredMadeForKids = kids;
  }
  report.chapterCount = snippet.description.split("\n").filter(line => /^(?:\d+:)?\d{1,2}:\d{2}\s/.test(line)).length;
  report.uploadStatus = status.uploadStatus;
  report.processingStatus = processing?.processingStatus;
  report.fileDetailsAvailability = processing?.fileDetailsAvailability;
  report.warnings = video.suggestions?.processingWarnings ?? [];
  requireMatch(Array.isArray(report.warnings), "処理警告");
  if (video.suggestions?.processingErrors?.length || processing?.processingFailureReason ||
      !["processing", "succeeded"].includes(processing?.processingStatus) ||
      !["uploaded", "processed"].includes(status.uploadStatus)) {
    throw Error("YouTube の動画処理が失敗したか、状態を取得できません。Studio で確認してください。");
  }
  if (file?.fileSize != null) {
    report.receivedBytes = Number(file.fileSize);
    requireMatch(report.receivedBytes === bundle.size, "受領したファイルのサイズ");
  }
  if (status.uploadStatus !== "processed" || processing.processingStatus !== "succeeded") return "YouTube で動画を処理中";
  // 処理成功時にも元ファイルの情報は数十秒遅れて届くことがある。
  if (processing.fileDetailsAvailability === "inProgress") return "元ファイルの情報を取得中";
  requireMatch(processing.fileDetailsAvailability === "available" && report.receivedBytes === bundle.size, "元ファイル情報");
  const v = file.videoStreams?.[0], a = file.audioStreams?.[0];
  requireMatch(v?.widthPixels === movie.width && v?.heightPixels === movie.height, "元動画の解像度");
  requireMatch(Number.isFinite(v.frameRateFps) && Number.isFinite(movie.frameRate) &&
    Math.abs(v.frameRateFps - movie.frameRate) <= 0.01, "元動画のフレームレート");
  requireMatch(v.codec === movie.codec && !!v.codec, "映像コーデック");
  requireMatch(a?.channelCount === movie.channels && a?.codec === movie.audioCodec && !!a?.codec, "音声のチャンネル数とコーデック");
  report.originalVideo = { width: v.widthPixels, height: v.heightPixels, frameRate: v.frameRateFps, codec: v.codec };
  report.originalAudio = { channels: a.channelCount, codec: a.codec };
  // 配信時の尺は秒単位に丸められる。HD の表示だけでは 2160p の配信は確認できない。
  const seconds = durationSeconds(content?.duration);
  requireMatch(seconds > 0 && Math.abs(seconds - movie.duration) <= 1, "再生時間");
  report.durationSeconds = seconds;
  requireMatch(["sd", "hd"].includes(content.definition), "配信画質の区分");
  report.definition = content.definition;
  if (Math.min(movie.width, movie.height) >= 720 && content.definition !== "hd") return "HD 画質の反映待ち";
  return null;
}

async function checkCaptions(id, captions, access, fetcher) {
  const path = "captions?part=snippet&videoId=" + id;
  const data = await readYouTube(path, access, fetcher, "字幕の確認");
  const key = captionName(captions);
  const tracks = data.items?.filter(item => item.snippet?.videoId === id &&
    item.snippet.language === "ja" && item.snippet.name === key);
  if (!tracks?.length) return "日本語字幕の反映待ち";
  const track = tracks[0].snippet;
  requireMatch(tracks.length === 1 && !track.isDraft, "日本語字幕のトラック");
  if (track.status === "syncing") return "日本語字幕を処理中";
  requireMatch(track.status === "serving", "字幕の処理結果");
  return null;
}

// 再開用 URL やトークン、概要欄の全文は記録しない。中断時に古い成功判定を残さない。
export function saveReport(report, dir = localDir) {
  const folder = join(dir, "checks", validChannel(report.channel));
  if (!/^[a-f0-9]{64}$/.test(report.sha256)) throw Error("動画の識別情報が不正です。");
  mkdirSync(folder, { recursive: true, mode: 0o700 });
  const file = join(folder, report.sha256 + ".json");
  const tmp = file + "." + randomUUID();
  try {
    writeFileSync(tmp, JSON.stringify(report, null, 2) + "\n", { mode: 0o600, flag: "wx" });
    renameSync(tmp, file);
  } finally { rmSync(tmp, { force: true }); }
  return file;
}

export async function verifyRegistration({ channel, bundle, journal, refresh, fetcher = fetch,
  timeoutMs = 30 * 60_000, wait = delay, now = Date.now, onReport = () => {} }) {
  validChannel(channel);
  const deadline = now() + timeoutMs;
  const base = { channel, sha256: bundle.sha, revision: bundle.revision, expectedBytes: bundle.size,
    manualChecks: ["Studio の著作権チェック", "視聴画面で選べる最高画質"] };
  let attempt = 0, report;
  function record(result, message) {
    const snapshot = { ...base, ...report, result, message, attempt, checkedAt: new Date(now()).toISOString() };
    onReport(snapshot);
    return snapshot;
  }

  try {
    const state = journal.load();
    if (!state?.id) throw Error("この動画の登録済み ID が見つかりません。検証では投稿しません。");
    checkRecord(state, channel, bundle);
    base.studio = studio(state.id);
    base.id = state.id;
    if (state.done !== true || (bundle.thumbnail && state.thumbnail !== true) || (bundle.captions && state.captions !== true)) {
      throw Error("付属物を含む登録処理が未完了です。検証では送信を再開しません。");
    }
    if (bundle.metadata.status.selfDeclaredMadeForKids === undefined) base.manualChecks.push("子ども向けの設定");
    if (bundle.metadata.status.containsSyntheticMedia !== undefined) {
      base.syntheticMediaRequested = bundle.metadata.status.containsSyntheticMedia;
      base.syntheticMediaAtInsert = state.syntheticMediaEcho ?? null;
      if (base.syntheticMediaAtInsert === null) base.manualChecks.push("AI 使用の申告（登録時の応答記録なし）");
    } else base.manualChecks.push("AI 使用の申告");
    record("pending", "登録済みの動画を照合します。");
    const path = "videos?part=" + parts + "&id=" + state.id + "&fields=" + fields;
    let access, renewed = false, failures = 0, stale = 0, interval = 5000;
    for (;;) {
      attempt++;
      report = {};
      let pending;
      try {
        if (!access) {
          base.channelVerified = false;
          const token = await refresh();
          const account = await verifyChannel(channel, token, fetcher);
          base.channelName = account.title;
          base.channelVerified = true;
          access = token;
        }
        const data = await readYouTube(path, access, fetcher, "登録した動画の取得");
        requireMatch(Array.isArray(data.items) && data.items.length === 1, "登録した動画の ID");
        const video = checkVideo(data.items[0], state.id, channel);
        report.privacyStatus = video.status.privacyStatus;
        report.publishAt = null;
        pending = checkDetails(video, bundle, report);
        if (!pending && bundle.captions) {
          pending = await checkCaptions(state.id, bundle.captions, access, fetcher);
          report.captionsMatched = !pending;
        }
        if (!pending && bundle.thumbnail) {
          report.thumbnail = await checkThumbnail(video, bundle.thumbnailPixels, fetcher);
          if (!report.thumbnail?.matched) {
            // 登録直後に古い画像が返った場合も、同じ画像を自動で再送しない。
            if (++stale >= 4) throw Error("サムネイルが未反映か、手元の画像と異なります。");
            pending = "サムネイルの反映待ち";
          }
        }
        failures = 0;
      } catch (error) {
        if (error.status === 401 && !renewed) {
          renewed = true;
          access = null;
          continue;
        }
        if (!error.retryable || ++failures > 3) throw error;
        pending = "一時的な通信エラーのため再照合待ち";
      }
      if (!pending) return record("passed", "非公開登録の自動検証に成功しました。");
      const snapshot = record("pending", pending);
      const remaining = deadline - now();
      if (remaining <= 0) return snapshot;
      await wait(Math.min(interval, remaining));
      interval = Math.min(60_000, interval * 2);
    }
  } catch (error) {
    record("failed", error.message);
    throw error;
  }
}
