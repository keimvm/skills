#!/usr/bin/env node
// 初回設定、読み取り、非公開登録を分ける。引数なしでは何も送らない。
import { readFileSync, mkdirSync, rmdirSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { pin, pinned, localDir, setup, authorize, refresh, credentials, registration } from "./youtube/auth.mjs";
import { prepare, upload, verifyChannel } from "./youtube/upload.mjs";
import { saveReport, verifyRegistration } from "./youtube/verify.mjs";

const usage = [
  "statement-video / YouTube 非公開登録（macOS）",
  "  pin <UCで始まるチャンネルID>    投稿先を一度だけ固定",
  "  setup <デスクトップ用JSONのパス> キーチェーンに保存。標準入力は -",
  "  auth [--captions] [--link]       Google の同意画面でチャンネルを照合。--link はブラウザ起動を省略",
  "  check                            チャンネルを読み取り、固定先と照合",
  "  plan <フォルダ>                   ファイルを検査。通信なし",
  "  upload <フォルダ>                 非公開で登録し、処理結果と登録内容を自動検証",
  "  verify <フォルダ> [--wait=秒]     登録済みの動画を再検証。既定は1800秒、0は待機なし",
  "  forget                           このMacのクライアント情報と更新トークンを消去",
  "非公開は upload で、公開・限定公開は https://studio.youtube.com/ で本人が選択します。",
].join("\n");

function show(info) {
  console.log("照合成功", JSON.stringify(info.title), info.id);
  console.log("15分を超える動画の投稿資格", info.longUploadsStatus ?? "未確認");
}

function signIn(link) {
  console.log("ブラウザで投稿先を選択してください。認可後、チャンネル ID を照合します。");
  try {
    execFileSync("/usr/bin/open", [link], { stdio: "ignore" });
  } catch { throw Error("既定のブラウザを開けません。ログインした Mac の端末で実行してください。"); }
}

async function publishPrivate(options, dir, log) {
  const lock = join(dir, "upload.lock");
  try { mkdirSync(lock, { mode: 0o700 }); }
  catch (error) {
    if (error.code === "EEXIST") throw Error("登録処理が進行中か、前回のロックが残っています。二重実行を避けるため停止します。");
    throw error;
  }
  const release = () => rmdirSync(lock);
  process.once("exit", release);
  // 転送中の Ctrl+C で次回の再開を妨げないようにする。
  const stop = () => process.exit(130);
  const signals = ["SIGINT", "SIGTERM", "SIGHUP"];
  for (const signal of signals) process.once(signal, stop);
  let last = -1;
  try {
    const answer = await upload({
      ...options,
      progress: (n, size) => {
        const pct = Math.floor(100 * n / size);
        if (pct !== last) log("転送", pct + "%");
        last = pct;
      },
    });
    log(answer.duplicate ? "登録済みのため再送しません。" : "転送が完了しました。", answer.url);
  } finally {
    for (const signal of signals) process.off(signal, stop);
    process.off("exit", release);
    release();
  }
}

// 転送記録を確定し、ロックを解放してから検証する。再検証では送信処理に入らない。
export async function runRegistration(command, options, dir = localDir, log = console.log) {
  if (!["upload", "verify"].includes(command)) throw Error(usage);
  if (pinned(dir) !== options.channel) throw Error("投稿先設定が変更されたため停止しました。");
  if (command === "upload") await publishPrivate(options, dir, log);
  let lastMessage, file;
  try {
    const report = await verifyRegistration({ ...options, onReport: snapshot => {
      file = saveReport(snapshot, dir);
      if (snapshot.result === "pending" && snapshot.message !== lastMessage) log(snapshot.message);
      if (snapshot.result === "failed" && snapshot.studio) log("確認先", snapshot.studio);
      lastMessage = snapshot.message;
    } });
    if (report.result === "pending") {
      log("検証は未完了です。後で同じフォルダを verify で再確認してください。", report.studio);
    } else {
      log(report.message, report.studio);
      const { width, height, frameRate } = report.originalVideo;
      log("受領した元動画", width + "×" + height, frameRate + "fps", report.receivedBytes + "バイト");
      if (report.thumbnail) log("サムネイルの画像を照合しました。");
      if (report.captionsMatched) log("日本語字幕の配信を確認しました。");
      if (report.warnings.length) log("YouTube の処理警告", report.warnings.join(", "));
      log("手動で確認する項目", report.manualChecks.join("、"));
      log("公開範囲の変更・予約は YouTube Studio で手動で行ってください。");
    }
    return report;
  } finally {
    if (file) log("検証記録", file);
  }
}

async function main([command, arg, ...extra]) {
  if (!command || command === "--help" || command === "help") return console.log(usage);
  if (command === "auth") {
    const flags = [arg, ...extra].filter(flag => flag !== undefined);
    if (new Set(flags).size !== flags.length || flags.some(flag => !["--captions", "--link"].includes(flag))) throw Error(usage);
    const channel = pinned();
    const present = flags.includes("--link") ? link => console.log(link) : signIn;
    return show(await authorize(channel, token => verifyChannel(channel, token), present, credentials, fetch, flags.includes("--captions")));
  }
  let timeoutMs;
  if (extra.length) {
    if (command !== "verify" || extra.length !== 1 || !/^--wait=\d{1,4}$/.test(extra[0])) throw Error(usage);
    timeoutMs = Number(extra[0].slice(7)) * 1000;
    if (timeoutMs > 3600_000) throw Error("待ち時間は0〜3600秒で指定してください。");
  }
  if (command === "pin" && arg) return console.log("固定先", pin(arg));
  const channel = pinned();
  if (command === "setup" && arg) {
    setup(readFileSync(arg === "-" ? 0 : arg, "utf8"), channel);
    return console.log("クライアントをキーチェーンに保存しました。次に auth を実行してください。");
  }
  if (command === "check" && !arg) return show(await verifyChannel(channel, await refresh(channel)()));
  if (command === "forget" && !arg) {
    credentials(channel, "delete");
    return console.log("この Mac の認証情報を消去しました。Google 側の連携解除は https://myaccount.google.com/connections で行ってください。");
  }
  if (!["plan", "upload", "verify"].includes(command) || !arg || arg.startsWith("-")) throw Error(usage);
  const bundle = await prepare(arg);
  try {
    if (command !== "verify") console.log(JSON.stringify({
      channel, folder: bundle.dir, bytes: bundle.size, ...bundle.movie, sha256: bundle.sha,
      ...bundle.metadata, notifySubscribers: false, thumbnail: !!bundle.thumbnail, captions: !!bundle.captions,
    }, null, 2));
    if (command === "plan") {
      console.log("検査完了。Google への通信・動画の送信はありません。");
      return console.log("非公開は upload で、公開・限定公開は https://studio.youtube.com/ で本人が選択します。");
    }
    const journal = {
      load: () => registration(channel, bundle.sha),
      save: data => registration(channel, bundle.sha, "write", data),
    };
    const report = await runRegistration(command, {
      channel, bundle, journal, timeoutMs,
      refresh: () => refresh(channel, credentials, fetch, !!bundle.captions)(),
    });
    if (report.result === "pending") process.exitCode = 2;
  } finally { await bundle.close(); }
}

if (import.meta.main) main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
