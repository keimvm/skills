import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { reference, videoId } from "../skills/create-video/scripts/reference.mjs";

const id = "a-b_c567890";
const url = "https://www.youtube.com/watch?v=" + id;
function empty(t) {
  const dir = mkdtempSync(join(tmpdir(), "video-reference-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("共有リンク、時刻付きリンク、Shorts から動画 ID だけを取り出す", () => {
  for (const link of [url, "https://youtu.be/" + id + "?si=abc", "https://m.youtube.com/watch?t=36&v=" + id,
    "https://youtube.com/shorts/" + id, "https://youtube.com/live/" + id, "https://www.youtube-nocookie.com/embed/" + id])
    assert.equal(videoId(link), id);
  for (const link of ["https://example.org/watch?v=" + id, "https://youtube.com.invalid/watch?v=" + id,
    "file://youtu.be/" + id, "https://youtu.be/too-short", "https://youtube.com/playlist?list=" + id])
    assert.throws(() => videoId(link), /動画リンク/);
});

test("参考作の章、シーク画像のコマ数と時刻を残し、配信 URL や署名は残さない", async t => {
  const dir = empty(t);
  const player = {
    videoDetails: { videoId: id, title: "見本", author: "テスト", lengthSeconds: "49",
      shortDescription: "00:00 - 第一章\n00:18 第二章\n00:03 逆順\n00:50 範囲外" },
    storyboards: { playerStoryboardSpecRenderer: { spec: "https://i.ytimg.com/sb/" + id +
      "/storyboard3_L$L/$N.jpg?a=b|80#45#5#5#1#0#default#small|160#90#5#2#2#10000#M$M#secret" } },
    streamingData: { formats: [{ url: "https://example.invalid/stream" }] },
  };
  const seen = [];
  t.mock.method(globalThis, "fetch", async input => {
    const u = new URL(input);
    seen.push(u);
    if (u.href === url) return new Response("var ytInitialPlayerResponse = " + JSON.stringify(player) + ";</script>");
    return new Response(new Uint8Array([255, 216, 255, 217]), { headers: { "content-type": "image/jpeg" } });
  });
  const result = await reference("https://youtu.be/" + id + "?si=private", dir);
  assert.deepEqual(result.chapters, [{ start: 0, title: "第一章" }, { start: 18, title: "第二章" }]);
  assert.deepEqual(result.sheets.map(s => [s.firstSecond, s.step, s.count, s.columns, s.rows]), [[0, 10, 4, 2, 2], [40, 10, 1, 2, 1]]);
  assert.deepEqual(seen.map(u => u.pathname), ["/watch", "/vi/" + id + "/hqdefault.jpg",
    "/sb/" + id + "/storyboard3_L1/M0.jpg", "/sb/" + id + "/storyboard3_L1/M1.jpg"]);
  const record = readFileSync(join(dir, "reference.json"), "utf8");
  assert.deepEqual(JSON.parse(record), result);
  assert.doesNotMatch(record, /private|secret|stream/);
  assert.match(result.coverage, /音声・連続映像は未取得/);
  assert.deepEqual(readdirSync(dir).sort(), ["page-001.jpg", "page-002.jpg", "reference.json", "thumbnail.jpg"]);
  await assert.rejects(reference(url, dir), /空のフォルダ/);
  assert.equal(seen.length, 4);
});

test("ページを読めないときは公開情報だけを記録し、取得できなかった映像を区別する", async t => {
  const dir = empty(t);
  t.mock.method(globalThis, "fetch", async input => new URL(input).pathname === "/oembed"
    ? Response.json({ title: "題名", author_name: "作者" })
    : new Response("not available", { status: 403 }));
  const result = await reference(url, dir);
  assert.deepEqual([result.title, result.author, result.duration, result.sheets.length], ["題名", "作者", null, 0]);
  assert.match(result.coverage, /未確認/);
  assert.deepEqual(readdirSync(dir), ["reference.json"]);
});
