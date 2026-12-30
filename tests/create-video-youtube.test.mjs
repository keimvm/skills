import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, symlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { authorize, consent, desktopClient, pin, pinned, refresh, scopes, setup, validChannel, youtubeStorage } from "../skills/create-video/scripts/youtube/auth.mjs";
import { prepare, studio, upload, verifyChannel } from "../skills/create-video/scripts/youtube/upload.mjs";

const channel = "UC" + "a".repeat(22);
const other = "UC" + "b".repeat(22);
const id = "testVID-456";
const client = { client_id: "demo.apps.googleusercontent.com", client_secret: "dummy-demo-only" };
const cli = fileURLToPath(new URL("../skills/create-video/scripts/youtube.mjs", import.meta.url));
const temporary = t => {
  const dir = mkdtempSync(join(tmpdir(), "create-video-youtube-"));
  t.after(() => rmSync(dir, { force: true, recursive: true }));
  return dir;
};
const mockChannel = { id: channel, snippet: { title: "見本" }, status: { longUploadsStatus: "allowed" } };
const mockVideo = { id, snippet: { channelId: channel }, status: { privacyStatus: "private", uploadStatus: "uploaded" } };
const session = "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=demo";
const json = (data, status = 200) => Response.json(data, { status });
const location = url => new Response(null, { headers: { location: url } });
const incomplete = last => new Response(null, { status: 308, headers: last == null ? {} : { Range: "bytes=0-" + last } });
const signedIn = () => json({ items: [mockChannel], pageInfo: { totalResults: 1 } });
const registered = () => json({ items: [mockVideo] });

test("改名前から利用している投稿先では認証と登録記録の保存先を変えない", t => {
  const root = temporary(t);
  assert.deepEqual(youtubeStorage(root), { dir: join(root, "create-video", "youtube"), service: "create-video.youtube" });
  const dir = join(root, "statement-video", "youtube");
  pin(channel, dir);
  assert.deepEqual(youtubeStorage(root), { dir, service: "statement-video.youtube" });
  assert.equal(pinned(youtubeStorage(root).dir), channel);
});

test("投稿先は作品の外で固定し、二度目の別 ID やリンクを受け付けない", t => {
  const dir = temporary(t);
  assert.throws(() => pinned(dir), /未設定/);
  for (const value of [null, "", [channel], channel + "x", "@" + channel, "AA" + "x".repeat(22)]) {
    assert.throws(() => validChannel(value));
  }
  assert.equal(pin(channel, dir), channel);
  assert.equal(pin(channel, dir), channel);
  assert.throws(() => pin(other, dir), /固定済み/);
  assert.equal(pinned(dir), channel);
  const file = join(dir, "channel-id");
  assert.equal(statSync(file).mode & 0o077, 0);
  const linked = temporary(t);
  symlinkSync(file, join(linked, "channel-id"));
  assert.throws(() => pinned(linked), /リンク/);
});

test("デスクトップ用の認証情報だけを受け付け、エラーに秘密を出さない", () => {
  const source = JSON.stringify({ installed: { ...client, token_uri: "https://invalid.example" } });
  assert.deepEqual(desktopClient(source), client);
  for (const invalid of [client.client_secret, JSON.stringify({ web: client }), "{}"]) {
    assert.throws(() => desktopClient(invalid), e => !e.message.includes(client.client_secret));
  }
  let saved;
  const store = (key, method, data) => {
    assert.equal(key, channel);
    if (method === "write") saved = data;
    return saved;
  };
  setup(source, channel, store);
  saved.refresh_token = "existing";
  setup(source, channel, store);
  assert.equal(saved.refresh_token, "existing");
  assert.throws(() => setup(source.replace("demo.apps", "other.apps"), channel, store), /別のクライアント/);
});

async function callback(link, code = "test") {
  const url = new URL(link);
  assert.equal(url.origin, "https://accounts.google.com");
  const dest = new URL(url.searchParams.get("redirect_uri"));
  assert.equal(dest.hostname, "127.0.0.1");
  dest.searchParams.set("state", url.searchParams.get("state"));
  dest.searchParams.set("code", code);
  const response = await fetch(dest);
  assert.equal(response.status, 200);
  assert.doesNotMatch(await response.text(), /test-code/);
}

test("OAuth はループバック、PKCE、状態照合を使い、通常は閲覧と投稿だけを要求する", async () => {
  let params;
  const answer = await consent(client.client_id, async link => {
    params = new URL(link).searchParams;
    assert.equal(params.get("scope"), scopes.join(" "));
    assert.doesNotMatch(params.get("scope"), /force-ssl/);
    assert.equal(params.get("access_type"), "offline");
    assert.equal(params.get("code_challenge_method"), "S256");
    const wrong = new URL(params.get("redirect_uri"));
    wrong.search = "?state=incorrect&code=test-code";
    assert.equal((await fetch(wrong)).status, 400);
    await callback(link, "test-code");
  }, 3000);
  assert.equal(answer.code, "test-code");
  assert.equal(createHash("sha256").update(answer.code_verifier).digest("base64url"), params.get("code_challenge"));
  await assert.rejects(consent(client.client_id, () => {}, 20), /時間切れ/);
});

test("OAuth で許可不足や異なる認証先の更新トークンを保存しない。字幕は明示の認可が必要", async () => {
  let saved = client;
  const store = (key, method, data) => {
    if (method === "write") saved = structuredClone(data);
    return structuredClone(saved);
  };
  let scope = scopes.join(" ");
  const response = async (url, options) => {
    assert.equal(url, "https://oauth2.googleapis.com/token");
    assert.equal(options.redirect, "error");
    return json({ access_token: "test", refresh_token: "local-only", scope });
  };
  await assert.rejects(authorize(channel, () => ({ id: other }), callback, store, response), /異なる/);
  scope = scopes[0];
  await assert.rejects(authorize(channel, () => mockChannel, callback, store, response), /権限/);
  assert.deepEqual(saved, client);
  scope = scopes.join(" ");
  await authorize(channel, () => mockChannel, callback, store, response);
  assert.equal(saved.refresh_token, "local-only");
  assert.throws(() => refresh(channel, store, response, true), /--captions/);
  scope = "https://www.googleapis.com/auth/youtube.force-ssl";
  await authorize(channel, () => mockChannel, async link => {
    assert.equal(new URL(link).searchParams.get("scope"), scope);
    await callback(link);
  }, store, response, true);
  assert.equal(await refresh(channel, store, response, true)(), "test");
  await assert.rejects(refresh(channel, store, async () => json({ error: "invalid_grant" }, 400))(), /失効/);
});

test("チャンネルは mine=true の結果が固定先ちょうど1件であるときだけ通す", async () => {
  const ok = await verifyChannel(channel, "abc", async (url, options) => {
    assert.equal(new URL(url).searchParams.get("mine"), "true");
    assert.equal(options.headers.Authorization, "Bearer abc");
    assert.equal(options.redirect, "manual");
    return signedIn();
  });
  assert.deepEqual(ok, { id: channel, title: "見本", longUploadsStatus: "allowed" });
  for (const data of [{}, { items: [] }, { items: [null] }, { items: [{ id: other }] }, { items: [mockChannel, mockChannel] },
    { items: [mockChannel], nextPageToken: "y" }, { items: [mockChannel], pageInfo: { totalResults: 2 } }]) {
    await assert.rejects(verifyChannel(channel, "abc", async () => json(data)), /停止/);
  }
  await assert.rejects(verifyChannel(channel, "abc", async () => {
    throw Error("sensitive message");
  }), err => !err.message.includes("sensitive"));
});

function fixture(t) {
  const folder = temporary(t);
  const write = (name, data) => writeFileSync(join(folder, name), data);
  write("title.txt", "検査用\n");
  write("description.txt", "説明\n");
  write("captions.srt", "1\n00:00:00,000 --> 00:00:00,100\n字幕\n");
  return { folder, write };
}

test("許可していない投稿先、公開範囲、予約、長すぎる概要欄をファイル検査で止める", async t => {
  const { folder, write } = fixture(t);
  for (const data of [{ privacyStatus: "public" }, { publishAt: "tomorrow" }, { channelId: other },
    { status: {} }, { notifySubscribers: true }, { attachCaptions: "false" }, null, []]) {
    write("upload.json", JSON.stringify(data));
    await assert.rejects(prepare(folder), /許可していない/);
  }
  write("title.txt", "x".repeat(101));
  await assert.rejects(prepare(folder), /100字/);
  write("title.txt", "タイトル");
  write("description.txt", "字".repeat(1667));
  await assert.rejects(prepare(folder), /5,000バイト/);
});

const ffmpeg = ["ffmpeg", "ffprobe"].every(cmd => spawnSync(cmd, ["-version"]).status === 0);
test("plan は通信なしで実ファイルを検査し、既定では外付け字幕を送らない。途中での変更も検出", { skip: !ffmpeg }, async t => {
  const { folder, write } = fixture(t);
  const movie = join(folder, "video.mp4");
  const encode = spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=black:s=64x36:r=30",
    "-f", "lavfi", "-i", "anullsrc", "-t", "0.2", "-c:v", "mpeg4", "-c:a", "aac", movie]);
  assert.equal(encode.status, 0);
  const bundle = await prepare(folder);
  assert.equal(bundle.metadata.status.privacyStatus, "private");
  assert.equal(bundle.captions, null);
  assert.equal(bundle.movie.width, 64);
  assert.deepEqual(await bundle.read(3, 16), readFileSync(movie).subarray(3, 19));
  await bundle.close();
  write("upload.json", JSON.stringify({ containsSyntheticMedia: true, selfDeclaredMadeForKids: false, attachCaptions: true }));
  const command = (...args) => spawnSync(process.execPath, [cli, ...args], {
    env: { PATH: process.env.PATH, HOME: folder }, cwd: folder, encoding: "utf8"
  });
  assert.equal(command("pin", channel).status, 0);
  assert.notEqual(command("upload", folder, "--public").status, 0);
  assert.notEqual(command("upload", folder, other).status, 0);
  assert.notEqual(command("upload", folder, "--wait=0").status, 0);
  for (const flag of ["--public", "--force", "--wait=-1", "--wait=", "--wait=3601", "--wait=0.5"]) {
    assert.equal(command("verify", folder, flag).status, 1);
  }
  assert.match(command("--help").stdout, /verify .*--wait/);
  assert.equal(command().status, 0);
  const plan = command("plan", folder);
  assert.equal(plan.status, 0, plan.stderr);
  assert.match(plan.stdout, /"privacyStatus": "private"/);
  assert.match(plan.stdout, /"captions": true/);
  const batch = await prepare(folder);
  assert.notEqual(batch.revision, bundle.revision);
  assert.equal(batch.sha, bundle.sha);
  write("video.mp4", "changed");
  await assert.rejects(batch.read(0, 12), /変更/);
  await batch.close();
});

// 模擬サーバーへの順序と送信内容を記録。ここから先はソケットも使わない。
function scenario(overrides = {}) {
  const calls = [], responses = [];
  const bundle = {
    size: 8, sha: "a".repeat(64), revision: "b".repeat(64), movie: { duration: 1500 },
    metadata: { snippet: { title: "見本", description: "概要" }, status: { privacyStatus: "private" } },
    thumbnail: Buffer.from("thumb"),
    read: (offset, length) => Buffer.from("abcdefgh").subarray(offset, offset + length), ...overrides,
  };
  let log = null, auth = 0;
  const journal = { save: entry => { log = structuredClone(entry); }, load: () => structuredClone(log) };
  const fetcher = async (url, options) => {
    calls.push({ url: new URL(url), ...options, method: options.method ?? "GET" });
    const value = responses.shift();
    if (!value || value instanceof Error) throw value ?? Error("unexpected call");
    return value;
  };
  return {
    bundle, calls, journal,
    run: (...steps) => {
      responses.push(...steps);
      return upload({ bundle, channel, journal, fetcher, refresh: async () => "access" + ++auth, wait: async () => {} });
    },
  };
}

test("照合の失敗や長時間投稿の制限時は動画の登録も転送も始めない", async () => {
  for (const first of [json({ items: [{ id: other }] }), json({ items: [] }), json({}, 401),
    json({ items: [{ id: channel }] }), json({ items: [{ id: channel, status: { longUploadsStatus: "eligible" } }] })]) {
    const s = scenario();
    await assert.rejects(s.run(first));
    assert.deepEqual(s.calls.map(r => r.method), ["GET"]);
    assert.equal(s.journal.load(), null);
  }
  for (const status of [{}, { privacyStatus: "unlisted" }, { privacyStatus: "private", publishAt: "2029-01-01" }]) {
    const s = scenario({ metadata: { status } });
    await assert.rejects(s.run(signedIn()), /非公開専用/);
    assert.ok(s.calls.every(r => r.method === "GET"));
  }
});

test("投稿先を確認し private と通知なしを明示、投稿先・公開範囲の再確認後にサムネイルを送る", async () => {
  const s = scenario();
  const answer = await s.run(signedIn(), location(session), json(mockVideo, 201), registered(), json({ items: [] }), registered());
  assert.equal(answer.duplicate, false);
  assert.equal(answer.url, "https://studio.youtube.com/video/" + id + "/edit");
  assert.deepEqual(s.calls.map(r => r.method), ["GET", "POST", "PUT", "GET", "POST", "GET"]);
  const [first, create, put, check, thumb] = s.calls;
  assert.ok(first.url.pathname.endsWith("/channels"));
  assert.equal(create.url.searchParams.get("notifySubscribers"), "false");
  assert.equal(create.url.searchParams.get("uploadType"), "resumable");
  assert.equal(create.url.searchParams.get("part"), "snippet,status");
  assert.deepEqual(JSON.parse(create.body).status, { privacyStatus: "private" });
  assert.equal(create.headers["X-Upload-Content-Length"], "8");
  assert.equal(put.url.href, session);
  assert.equal(put.headers["Content-Range"], "bytes 0-7/8");
  assert.equal(put.body.toString(), "abcdefgh");
  assert.equal(check.url.searchParams.get("id"), id);
  assert.equal(thumb.url.searchParams.get("videoId"), id);
  assert.equal(thumb.body.toString(), "thumb");
  assert.ok(s.calls.every(r => r.redirect === "manual" && r.headers.Authorization === "Bearer access1"));
  assert.equal(s.journal.load().session, undefined);
  assert.equal(s.journal.load().done, true);
  assert.equal((await s.run()).duplicate, true);
  assert.equal(s.calls.length, 6);
  s.bundle.revision = "f".repeat(64);
  await assert.rejects(s.run(), /二重登録/);
});

test("再開先が Google の動画用 HTTPS URL に一致しなければトークンも動画も送らない", async () => {
  for (const address of ["http://www.googleapis.com/upload/youtube/v3/videos?upload_id=demo",
    session.replace("www.", "other."), session.replace(".com/", ".com.invalid/"),
    session.replace("/videos", "/other"), session.replace("www.", "foo@www."), session.split("?")[0]]) {
    const s = scenario();
    await assert.rejects(s.run(signedIn(), location(address)), /再開先/);
    assert.equal(s.calls.length, 2);
    assert.equal(s.journal.load(), null);
  }
  assert.throws(() => studio("../bad"));
});

test("16 MiB ごとの転送、通信断後の空 PUT と受領位置からの再開", async () => {
  const chunk = 16 * 1024 ** 2;
  const s = scenario({ size: chunk + 8, thumbnail: null, read: (start, n) => Buffer.alloc(n, start % 256) });
  await s.run(signedIn(), location(session), incomplete(chunk - 1), new Error("offline"),
    incomplete(chunk + 1), json(mockVideo), registered(), registered());
  const puts = s.calls.filter(req => req.method === "PUT");
  assert.deepEqual(puts.map(r => r.headers["Content-Range"]), [
    "bytes 0-16777215/16777224", "bytes 16777216-16777223/16777224", "bytes */16777224", "bytes 16777218-16777223/16777224"
  ]);
  assert.deepEqual(puts.map(r => r.body.length), [chunk, 8, 0, 6]);
  assert.ok(puts.every(r => r.url.href === session));
  assert.equal(s.calls.filter(r => r.method === "POST").length, 1);
});

test("再実行時は保存したセッションを問い合わせる。期限切れを勝手に新規登録しない", async () => {
  const s = scenario({ thumbnail: null });
  const failures = Array.from({ length: 6 }, () => json({}, 503));
  await assert.rejects(s.run(signedIn(), location(session), ...failures), /再開/);
  assert.equal(s.journal.load().session, session);
  await assert.rejects(s.run(signedIn(), json({}, 404)), /失効/);
  assert.equal(s.calls.at(-1).headers["Content-Range"], "bytes */8");
  assert.equal(s.calls.filter(r => r.method === "POST").length, 1);
  assert.equal(s.journal.load().session, session);
  await assert.rejects(s.run(signedIn(), incomplete(9)), /再開位置/);
});

test("4 GiB を超える本編の再開位置と総バイト数を32ビットに切り詰めない", async () => {
  const offset = 2 ** 32, reads = [];
  const s = scenario({ size: offset + 8, thumbnail: null, read: (at, length) => {
    reads.push([at, length]);
    return Buffer.alloc(length);
  } });
  const { sha, size, revision } = s.bundle;
  s.journal.save({ channel, sha, size, revision, session });
  await s.run(signedIn(), incomplete(offset - 1), json(mockVideo), registered(), registered());
  assert.deepEqual(reads, [[offset, 8]]);
  assert.deepEqual(s.calls.filter(c => c.method === "PUT").map(c => c.headers["Content-Range"]),
    ["bytes */4294967304", "bytes 4294967296-4294967303/4294967304"]);
  assert.ok(!s.calls.some(c => c.method === "POST"));
});

test("完了応答を失っても同じセッションで動画 ID を取得し、二重登録しない", async () => {
  const s = scenario({ thumbnail: null });
  await assert.rejects(s.run(signedIn(), location(session), json({}, 403)), /403/);
  const answer = await s.run(signedIn(), json(mockVideo), registered(), registered());
  assert.equal(answer.id, id);
  assert.equal(s.calls.filter(r => r.method === "POST").length, 1);
  assert.equal(s.calls.filter(r => r.method === "PUT" && r.body.length).length, 1);
});

test("401 では更新した認証先を再照合する。別チャンネルなら再送禁止", async () => {
  const mismatch = scenario();
  await assert.rejects(mismatch.run(signedIn(), location(session), json({}, 401), json({ items: [{ id: other }] })), /異なる/);
  assert.deepEqual(mismatch.calls.map(r => r.method), ["GET", "POST", "PUT", "GET"]);
  const s = scenario({ thumbnail: null });
  await s.run(signedIn(), location(session), json({}, 401), signedIn(), incomplete(3), json(mockVideo), registered(), registered());
  const puts = s.calls.filter(r => r.method === "PUT");
  assert.deepEqual(puts.map(r => r.headers.Authorization), ["Bearer access1", "Bearer access2", "Bearer access2"]);
  assert.deepEqual(puts.map(r => r.body.toString()), ["abcdefgh", "", "efgh"]);
});

test("動画の登録応答とその後の取得結果でチャンネル・非公開・予約なしを確認する", async () => {
  for (const video of [{ ...mockVideo, snippet: { channelId: other } }, { ...mockVideo, status: { privacyStatus: "public" } },
    { ...mockVideo, status: { privacyStatus: "private", publishAt: "2030-01-01" } },
    { ...mockVideo, status: { privacyStatus: "private", uploadStatus: "rejected" } }]) {
    const s = scenario();
    await assert.rejects(s.run(signedIn(), location(session), json(video)));
    assert.equal(s.journal.load().id, id);
    await assert.rejects(s.run(signedIn(), json({ items: [video] })));
    assert.equal(s.calls.filter(r => r.method === "POST").length, 1);
    assert.equal(s.journal.load().done, undefined);
  }
});

test("サムネイルで失敗しても本編は再送せず、字幕は指定した場合に限り時刻付きで登録する", async () => {
  const captions = Buffer.from("1\n00:00:00,000 --> 00:00:01,000\n日本語\n");
  const s = scenario({ captions });
  await assert.rejects(s.run(signedIn(), location(session), json(mockVideo), registered(), json({}, 403)), /サムネイル/);
  assert.equal(s.journal.load().id, id);
  await s.run(signedIn(), registered(), json({}), registered(), json({ items: [] }), json({ id: "text" }), registered());
  assert.equal(s.calls.filter(r => r.method === "PUT").length, 1);
  const post = s.calls.find(r => r.method === "POST" && r.url.pathname.endsWith("/captions"));
  assert.equal(post.url.searchParams.get("uploadType"), "multipart");
  const boundary = post.headers["Content-Type"].split("boundary=")[1];
  assert.ok(boundary.length <= 70);
  assert.match(post.body.toString(), /"language":"ja"/);
  assert.ok(post.body.includes(captions));
  assert.ok(s.journal.load().thumbnail && s.journal.load().captions && s.journal.load().done);
});
