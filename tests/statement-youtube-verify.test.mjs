import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runRegistration } from "../skills/statement-video/scripts/youtube.mjs";
import { pin } from "../skills/statement-video/scripts/youtube/auth.mjs";
import { captionName, prepare } from "../skills/statement-video/scripts/youtube/upload.mjs";
import { verifyRegistration } from "../skills/statement-video/scripts/youtube/verify.mjs";
import { checkThumbnail, comparePixels, pixels } from "../skills/statement-video/scripts/youtube/thumbnail.mjs";

// 実際のチャンネル、キーチェーン、ネットワークは使わない。
const channel = "UC" + "a".repeat(22), other = "UC" + "b".repeat(22), id = "testVID-456";
const signedIn = (key = channel) => Response.json({ items: [{ id: key, snippet: { title: "見本" },
  status: { longUploadsStatus: "allowed" } }] });
const session = "https://www.googleapis.com/upload/youtube/v3/videos?upload_id=secret-session";
const image = "https://i9.ytimg.com/vi/test/preview.jpg?signature=secret-url";
const snippet = { title: "考察", description: "0:00 はじまり\n1:02 まとめ\n音声のクレジット", defaultLanguage: "ja" };
const registered = {
  id, snippet: { ...snippet, channelId: channel, thumbnails: { maxres: { url: image } } },
  status: { privacyStatus: "private", selfDeclaredMadeForKids: false, madeForKids: false, uploadStatus: "processed" },
  processingDetails: { processingStatus: "succeeded", fileDetailsAvailability: "available" },
  fileDetails: { fileSize: "8", videoStreams: [{ widthPixels: 3840, heightPixels: 2160, frameRateFps: 30, codec: "h264" }],
    audioStreams: [{ channelCount: 2, codec: "aac" }] },
  contentDetails: { duration: "PT25M25S", definition: "hd", hasCustomThumbnail: true },
};
function video(change) {
  const item = structuredClone(registered);
  change?.(item);
  return Response.json({ items: [item] });
}
const processing = () => video(v => {
  v.status.uploadStatus = "uploaded";
  v.processingDetails.processingStatus = "processing";
  delete v.fileDetails;
});

function fixture(overrides = {}) {
  const bundle = {
    size: 8, sha: "a".repeat(64), revision: "b".repeat(64),
    movie: { width: 3840, height: 2160, duration: 1524.83, frameRate: 30, codec: "h264", audioCodec: "aac", channels: 2 },
    metadata: { snippet, status: { privacyStatus: "private", selfDeclaredMadeForKids: false, containsSyntheticMedia: true } },
    read: () => Buffer.from("abcdefgh"), ...overrides,
  };
  let state = { id, channel, size: bundle.size, sha: bundle.sha, revision: bundle.revision,
    done: true, thumbnail: !!bundle.thumbnail, captions: !!bundle.captions };
  let tick = 0, tokens = 0;
  const calls = [], queue = [], waits = [], reports = [];
  const options = {
    bundle, channel, journal: { load: () => structuredClone(state), save: value => { state = structuredClone(value); } },
    refresh: () => "secret-token-" + ++tokens,
    now: () => tick,
    wait: async ms => { waits.push(ms); tick += ms; },
    fetcher: async (url, options) => {
      calls.push({ ...options, url: new URL(url), method: options.method ?? "GET" });
      const next = queue.shift();
      if (next instanceof Error || !next) throw next ?? Error("想定外のリクエスト");
      return next;
    },
    onReport: report => reports.push(report),
  };
  return { options, calls, queue, waits, reports, journal: options.journal,
    verify: (...responses) => { queue.push(...responses); return verifyRegistration(options); } };
}

function workdir(t) {
  const dir = mkdtempSync(join(tmpdir(), "yt-verify-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  pin(channel, dir);
  return dir;
}

test("登録済みの本編と付属物が一致しない場合は、認証も送信も始めない", async () => {
  for (const patch of [null, { id: undefined }, { id: "../bad" }, { channel: other }, { sha: "b".repeat(64) },
    { size: 9 }, { revision: "old" }, { done: false }, { thumbnail: false }, { captions: false }, { syntheticMediaEcho: false }]) {
    const f = fixture({ thumbnail: Buffer.from("png"), captions: Buffer.from("srt") });
    f.journal.save(patch && { ...f.journal.load(), ...patch });
    let refreshed = false;
    f.options.refresh = () => { refreshed = true; };
    await assert.rejects(f.verify());
    assert.equal(refreshed, false);
    assert.equal(f.calls.length, 0);
    assert.equal(f.reports.at(-1).result, "failed");
  }
});

test("動画処理、元ファイル情報、HD の反映をそれぞれ待つ。登録済み動画には GET だけを使う", async () => {
  const f = fixture();
  const result = await f.verify(signedIn(), processing(), video(v => {
    v.processingDetails.fileDetailsAvailability = "inProgress";
    delete v.fileDetails;
  }), video(v => { v.contentDetails.definition = "sd"; }), video(v => {
    v.snippet.description = snippet.description.replaceAll("\n", "\r\n");
    v.suggestions = { processingWarnings: ["hasEditlist"] };
  }));
  assert.deepEqual(f.reports.map(r => r.result), ["pending", "pending", "pending", "pending", "passed"]);
  assert.deepEqual(f.waits, [5000, 10000, 20000]);
  assert.ok(f.calls.every(c => c.method === "GET" && c.headers.Authorization === "Bearer secret-token-1"));
  const params = f.calls[1].url.searchParams;
  assert.equal(result.channelVerified, true);
  assert.equal(params.get("id"), id);
  assert.match(params.get("part"), /fileDetails/);
  assert.equal(result.chapterCount, 2);
  assert.equal(result.durationSeconds, 1525);
  assert.deepEqual(result.originalVideo, { width: 3840, height: 2160, frameRate: 30, codec: "h264" });
  assert.deepEqual(result.originalAudio, { channels: 2, codec: "aac" });
  assert.deepEqual(result.warnings, ["hasEditlist"]);
  assert.equal(result.syntheticMediaAtInsert, null);
  assert.match(result.manualChecks.join(" "), /著作権.*画質.*AI/);
  assert.doesNotMatch(JSON.stringify(result), /secret-|クレジット|ytimg/);
});

test("期限切れは処理中として返す。待機なしでも一度は照合する", async () => {
  for (const timeoutMs of [0, 6000]) {
    const f = fixture();
    f.options.timeoutMs = timeoutMs;
    const result = await f.verify(signedIn(), processing(), processing(), processing());
    assert.equal(result.result, "pending");
    assert.deepEqual(f.waits, timeoutMs ? [5000, 1000] : []);
    assert.equal(f.calls.length, timeoutMs ? 4 : 2);
    assert.ok(f.reports.every(r => r.result === "pending"));
  }
});

test("チャンネル・非公開・予約なしを待機のたびに再確認。エラーや不一致を成功扱いしない", async () => {
  for (const change of [
    v => v.id = "wrongVID123", v => v.snippet.channelId = other, v => v.status.privacyStatus = "public",
    v => v.status.privacyStatus = "unlisted", v => v.status.publishAt = "2030-01-01T00:00:00Z",
    v => v.status.uploadStatus = "rejected", v => v.status.uploadStatus = "failed",
    v => v.processingDetails.processingStatus = "terminated", v => v.processingDetails.processingStatus = "failed",
    v => v.suggestions = { processingErrors: ["videoFileCorrupt"] }, v => delete v.processingDetails,
    v => v.snippet.title = "別のタイトル", v => v.snippet.description = "音声クレジットなし",
    v => v.snippet.defaultLanguage = "en", v => v.status.selfDeclaredMadeForKids = true, v => v.status.madeForKids = true,
    v => delete v.fileDetails, v => v.fileDetails.fileSize = "500", v => v.fileDetails.videoStreams[0].widthPixels = 1920,
    v => v.fileDetails.videoStreams[0].heightPixels = 1080, v => v.fileDetails.videoStreams[0].frameRateFps = 24,
    v => v.fileDetails.videoStreams[0].codec = "vp9", v => v.fileDetails.audioStreams[0].channelCount = 1,
    v => v.fileDetails.audioStreams[0].codec = "mp3", v => v.contentDetails.duration = "PT24M10S",
    v => v.contentDetails.duration = "不明",
  ]) {
    const f = fixture();
    await assert.rejects(f.verify(signedIn(), processing(), video(change)), /確認|照合|失敗/, String(change));
    assert.equal(f.reports.at(-1).result, "failed");
    assert.deepEqual(f.waits, [5000]);
    assert.ok(f.calls.every(c => c.method === "GET"));
  }
});

test("一時障害では再試行し、401 後の新しいトークンでも固定先を照合する", async () => {
  const f = fixture();
  const result = await f.verify(signedIn(), Response.json({}, { status: 503 }), new Error("secret-url"),
    Response.json({}, { status: 401 }), signedIn(), video());
  assert.equal(result.result, "passed");
  assert.deepEqual(f.waits, [5000, 10000]);
  assert.equal(f.calls.at(-2).url.searchParams.get("mine"), "true");
  assert.equal(f.calls.at(-1).headers.Authorization, "Bearer secret-token-2");
  const bad = fixture();
  await assert.rejects(bad.verify(signedIn(), Response.json({}, { status: 401 }), signedIn(other)), /異な/);
  assert.equal(bad.calls.length, 3);
  assert.equal(bad.reports.at(-1).channelVerified, false);
  const down = fixture();
  await assert.rejects(down.verify(signedIn(), ...Array(4).fill(new Error("secret-url"))), /接続/);
  assert.equal(down.waits.length, 3);
  assert.doesNotMatch(JSON.stringify(down.reports), /secret-/);
});

test("本編の転送完了後は自動検証する。検証が失敗しても次回は再投稿せず、再検証で記録を更新する", async t => {
  const dir = workdir(t);
  const f = fixture(), logs = [];
  f.journal.save(null);
  const run = (cmd, ...responses) => {
    f.queue.push(...responses);
    return runRegistration(cmd, f.options, dir, (...args) => logs.push(args.join(" ")));
  };
  const file = join(dir, "checks", channel, f.options.bundle.sha + ".json");
  const read = () => JSON.parse(readFileSync(file, "utf8"));
  const start = new Response(null, { headers: { location: session } });
  const response = Response.json({ ...registered, status: { ...registered.status, containsSyntheticMedia: true } });
  await assert.rejects(run("upload", signedIn(), start, response, Response.json({ items: [] }),
    video(), video(), signedIn(), processing(), video(v => v.status.privacyStatus = "public")), /非公開/);
  assert.deepEqual(f.waits, [2000, 5000]);
  assert.ok(!existsSync(join(dir, "upload.lock")));
  assert.equal(f.journal.load().done, true);
  assert.equal(f.journal.load().syntheticMediaEcho, true);
  assert.equal(read().result, "failed");
  assert.doesNotMatch(logs.join("\n"), /成功/);
  f.options.timeoutMs = 0;
  assert.equal((await run("verify", signedIn(), processing())).result, "pending");
  assert.equal(read().result, "pending");
  assert.equal((await run("verify", signedIn(), video())).result, "passed");
  assert.equal((await run("upload", signedIn(), video())).result, "passed");
  assert.match(logs.join("\n"), /再送しません/);
  assert.deepEqual(f.calls.filter(c => c.method !== "GET").map(c => c.method), ["POST", "PUT"]);
  assert.equal(read().syntheticMediaAtInsert, true);
  assert.doesNotMatch(read().manualChecks.join(" "), /AI/);
  assert.equal(statSync(file).mode & 0o777, 0o600);
  assert.equal(statSync(join(dir, "checks", channel)).mode & 0o777, 0o700);
  assert.doesNotMatch(logs.join("\n") + JSON.stringify(read()), /secret-|クレジット|ytimg/);
  await assert.rejects(runRegistration("verify", { ...f.options, channel: other }, dir), /投稿先/);
});

test("再検証が最初の照会中に止まっても、前回の成功記録を最新結果として残さない", async t => {
  const dir = workdir(t);
  const f = fixture();
  const file = join(dir, "checks", channel, f.options.bundle.sha + ".json");
  const read = () => JSON.parse(readFileSync(file, "utf8")).result;
  const run = () => runRegistration("verify", f.options, dir, () => {});
  f.queue.push(signedIn(), video());
  await run();
  assert.equal(read(), "passed");
  f.options.refresh = () => {
    assert.equal(read(), "pending");
    throw Error("認可が失効");
  };
  await assert.rejects(run(), /失効/);
  assert.equal(read(), "failed");
});

test("登録時の AI 申告の応答が指定と違えば ID を残して付属物の送信と再登録を止める", async t => {
  const dir = workdir(t);
  const f = fixture({ thumbnail: Buffer.from("png") });
  f.journal.save(null);
  f.queue.push(signedIn(), new Response(null, { headers: { location: session } }),
    Response.json({ ...registered, status: { ...registered.status, containsSyntheticMedia: false } }));
  for (let n = 0; n < 2; n++) {
    await assert.rejects(runRegistration("upload", f.options, dir, () => {}), /AI/);
  }
  assert.equal(f.journal.load().id, id);
  assert.equal(f.journal.load().syntheticMediaEcho, false);
  assert.deepEqual(f.calls.map(c => c.method), ["GET", "POST", "PUT"]);
});

test("字幕を指定した場合のみ、日本語の該当トラックが配信中になるまで確認する", async () => {
  const captions = Buffer.from("字幕");
  const item = { videoId: id, language: "ja", name: captionName(captions), status: "serving", isDraft: false };
  const tracks = (...entries) => Response.json({ items: entries.map(snippet => ({ snippet })) });
  const f = fixture({ captions });
  const result = await f.verify(signedIn(), video(), tracks({ ...item, name: "別" }), video(),
    tracks({ ...item, status: "syncing" }), video(), tracks(item));
  assert.equal(result.captionsMatched, true);
  assert.ok(f.calls.every(c => c.method === "GET"));
  assert.equal(f.calls.at(-1).url.searchParams.get("videoId"), id);
  for (const response of [tracks({ ...item, status: "failed" }), tracks({ ...item, isDraft: true }), tracks(item, item)]) {
    await assert.rejects(fixture({ captions }).verify(signedIn(), video(), response), /字幕/);
  }
});

test("サムネイルの局所的な変更と、外部サイトへの誘導を検出する", async () => {
  const plain = Buffer.alloc(512 * 288 * 3, 90);
  assert.ok(comparePixels(plain, Buffer.alloc(plain.length, 95)).matched);
  const partlyChanged = Buffer.from(plain);
  for (let y = 0; y < 32; y++) partlyChanged.fill(180, y * 512 * 3, (y * 512 + 32) * 3);
  const diff = comparePixels(plain, partlyChanged);
  assert.ok(!diff.matched && diff.rgbRMSE < 12 && diff.maxBlockRMSE === 90);
  for (const url of ["http://i.ytimg.com/p", "https://i.ytimg.com.example.com/p", "https://a@i.ytimg.com/p",
    "https://i9.ytimg.com:8000/p", "file:///tmp/p"]) {
    const item = structuredClone(registered);
    item.snippet.thumbnails.maxres.url = url;
    let fetched = false;
    await assert.rejects(checkThumbnail(item, plain, () => { fetched = true; }), /取得先/);
    assert.equal(fetched, false);
  }
});

const ffmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
test("再圧縮された画像を照合する。古い画像が返ったときは待って再確認し、署名 URL には認証情報を渡さない",
  { skip: !ffmpeg }, async () => {
    const encode = (src, codec) => execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", src,
      "-frames:v", "1", "-c:v", codec, "-q:v", "2", "-f", "image2pipe", "-"]);
    const pattern = "testsrc2=size=1280x720:rate=1";
    const thumbnail = encode(pattern, "png");
    const jpeg = buffer => new Response(buffer, { headers: { "Content-Type": "image/jpeg" } });
    const different = encode("color=white:s=1280x720", "mjpeg");
    const args = { thumbnail, thumbnailPixels: pixels(thumbnail) };
    const f = fixture(args);
    const result = await f.verify(signedIn(), video(v => v.contentDetails.hasCustomThumbnail = false),
      video(), jpeg(different), video(), jpeg(encode(pattern, "mjpeg")));
    assert.deepEqual(f.waits, [5000, 10000]);
    assert.equal(result.thumbnail.matched, true);
    assert.equal(result.thumbnail.size, "maxres");
    const downloads = f.calls.filter(c => c.url.href === image);
    assert.equal(downloads.length, 2);
    assert.ok(downloads.every(c => !c.headers && c.credentials === "omit" && c.redirect === "error"));
    assert.doesNotMatch(JSON.stringify(f.reports), /secret-|ytimg/);
    const bad = fixture(args);
    await assert.rejects(bad.verify(signedIn(), ...Array.from({ length: 4 }, () => [video(), jpeg(different)]).flat()), /サムネイル/);
    assert.equal(bad.reports.at(-1).result, "failed");
    assert.ok(bad.calls.every(c => c.method === "GET"));
  });

test("音声付き MP4・サムネイル・字幕の準備から非公開登録、処理待ち、自動検証までを外部送信なしで通す",
  { skip: !ffmpeg || spawnSync("ffprobe", ["-version"]).status !== 0 }, async t => {
    const dir = workdir(t);
    const dest = name => join(dir, name);
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=black:s=320x180:r=30",
      "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "2", "-c:v", "mpeg4", "-c:a", "aac", dest("video.mp4")]);
    execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=512x288", "-frames:v", "1", dest("thumbnail.png")]);
    writeFileSync(dest("title.txt"), snippet.title);
    writeFileSync(dest("description.txt"), "見本の説明とクレジット\n");
    writeFileSync(dest("captions.srt"), "1\n00:00:00,000 --> 00:00:01,000\n日本語\n");
    writeFileSync(dest("upload.json"), JSON.stringify({ containsSyntheticMedia: false, selfDeclaredMadeForKids: false, attachCaptions: true }));
    const bundle = await prepare(dir);
    t.after(() => bundle.close());
    const f = fixture(bundle);
    f.journal.save(null);
    const inserted = { ...registered, snippet: { ...registered.snippet, ...bundle.metadata.snippet },
      status: { ...registered.status, uploadStatus: "uploaded", containsSyntheticMedia: false } };
    const ready = video(v => {
      Object.assign(v.snippet, bundle.metadata.snippet);
      v.fileDetails.fileSize = String(bundle.size);
      v.fileDetails.videoStreams = [{ widthPixels: 320, heightPixels: 180, frameRateFps: 30, codec: "mpeg4" }];
      v.contentDetails.duration = "PT2S";
      v.contentDetails.definition = "sd";
    });
    const track = { snippet: { videoId: id, name: captionName(bundle.captions), language: "ja", status: "serving", isDraft: false } };
    f.queue.push(signedIn(), new Response(null, { headers: { location: session } }), Response.json(inserted),
      video(), Response.json({ items: [{}] }), video(), Response.json({ items: [] }), Response.json({ id: "cc" }), video(),
      signedIn(), video(v => {
        Object.assign(v.snippet, bundle.metadata.snippet);
        v.status.uploadStatus = "uploaded";
        v.processingDetails.processingStatus = "processing";
        delete v.fileDetails;
      }), ready, Response.json({ items: [track] }), new Response(bundle.thumbnail, { headers: { "Content-Type": "image/png" } }));
    const result = await runRegistration("upload", f.options, dir, () => {});
    assert.equal(result.result, "passed");
    assert.equal(result.syntheticMediaAtInsert, false);
    assert.equal(result.captionsMatched, true);
    assert.equal(result.thumbnail.matched, true);
    assert.equal(result.receivedBytes, statSync(dest("video.mp4")).size);
    assert.equal(result.sha256, bundle.sha);
    assert.deepEqual(f.waits, [5000]);
    assert.equal(f.queue.length, 0);
    const sends = f.calls.filter(c => c.method !== "GET");
    assert.deepEqual(sends.map(c => c.method), ["POST", "PUT", "POST", "POST"]);
    assert.equal(JSON.parse(sends[0].body).status.privacyStatus, "private");
    assert.equal(sends[0].url.searchParams.get("notifySubscribers"), "false");
    assert.deepEqual(sends[1].body, readFileSync(dest("video.mp4")));
    assert.deepEqual(sends[2].body, bundle.thumbnail);
    assert.ok(sends[3].body.includes(bundle.captions));
  });
