// デスクトップ用クライアントと更新トークンは、投稿先ごとに macOS キーチェーンへ。
import { randomBytes, createHash } from "node:crypto";
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import { readFileSync, mkdirSync, writeFileSync, lstatSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const keychain = fileURLToPath(new URL("keychain.swift", import.meta.url));
const tokenEndpoint = "https://oauth2.googleapis.com/token";
// 改名前に固定したチャンネルでは、認証・中断位置・二重登録防止の記録も同じ場所から読む。
export function youtubeStorage(root) {
  const previous = "statement-video";
  const oldPin = join(root, previous, "youtube", "channel-id");
  const name = lstatSync(oldPin, { throwIfNoEntry: false }) ? previous : "create-video";
  return { dir: join(root, name, "youtube"), service: name + ".youtube" };
}
const storage = youtubeStorage(join(homedir(), ".config"));
export const localDir = storage.dir;
export const scopes = ["youtube.readonly", "youtube.upload"].map(s => "https://www.googleapis.com/auth/" + s);
const captionScopes = ["https://www.googleapis.com/auth/youtube.force-ssl"];

export function validChannel(id) {
  if (typeof id !== "string" || !/^UC[A-Za-z0-9_-]{22}$/.test(id)) throw Error("固定するチャンネル ID は UC で始まる24文字です。");
  return id;
}

export function pin(id, dir = localDir) {
  validChannel(id);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  try {
    writeFileSync(join(dir, "channel-id"), id + "\n", { flag: "wx", mode: 0o600 });
  } catch (e) {
    if (e.code !== "EEXIST") throw e;
    if (pinned(dir) !== id) throw Error("別のチャンネルに固定済みです。設定は変更しません。");
  }
  return pinned(dir);
}

export function pinned(dir = localDir) {
  const file = join(dir, "channel-id");
  try {
    if (!lstatSync(file).isFile()) throw Error("チャンネル設定にリンクは使えません。");
    return validChannel(readFileSync(file, "utf8").trim());
  } catch (e) {
    if (e.code === "ENOENT") throw Error("投稿先が未設定です。最初に pin <チャンネルID> を実行してください。");
    throw e;
  }
}

export function credentials(channel, method = "read", value) {
  validChannel(channel);
  return keychainItem(channel, method, value);
}

export function registration(channel, sha, method = "read", value) {
  validChannel(channel);
  if (!/^[a-f0-9]{64}$/.test(sha)) throw Error("動画の識別情報が不正です。");
  return keychainItem(channel + "/" + sha, method, value);
}

function keychainItem(account, method, value) {
  if (process.platform !== "darwin") throw Error("認証情報の保管には macOS キーチェーンを使います。");
  const result = spawnSync("/usr/bin/swift", [keychain, method, account, storage.service],
    { input: value ? JSON.stringify(value) : "", encoding: "utf8", timeout: 60000 });
  if (result.status === 44 && method !== "write") return null;
  if (result.status !== 0) throw Error("キーチェーンの操作に失敗しました。ログイン状態と Swift の導入を確認してください。");
  if (method !== "read") return null;
  try { return JSON.parse(result.stdout); } catch { throw Error("キーチェーンの保存内容を確認してください。"); }
}

export function desktopClient(data) {
  let doc;
  try { doc = JSON.parse(data)?.installed; } catch {}
  const client_id = doc?.client_id?.trim?.(), client_secret = doc?.client_secret?.trim?.();
  if (!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(client_id ?? "") ||
      !/^[A-Za-z0-9_-]{10,}$/.test(client_secret ?? "")) {
    throw Error("Google Cloud のデスクトップ アプリ用 JSON を指定してください。");
  }
  return { client_id, client_secret };
}

export function setup(data, channel = pinned(), store = credentials) {
  const next = desktopClient(data);
  const old = store(channel);
  if (old && old.client_id !== next.client_id) throw Error("別のクライアントが登録済みです。変更には先に forget が必要です。");
  store(channel, "write", { ...old, ...next });
}

async function token(data, fetcher = fetch) {
  let result, body;
  try {
    result = await fetcher(tokenEndpoint, { method: "POST", body: new URLSearchParams(data),
      redirect: "error", signal: AbortSignal.timeout(30000) });
    body = await result.json();
  } catch { throw Error("Google 認証サーバーに接続できません。"); }
  if (!result.ok || typeof body?.access_token !== "string" || !body.access_token) {
    if (body?.error === "invalid_grant") throw Error("Google の認可が失効しました。auth で接続し直してください。");
    throw Error("Google のトークン取得に失敗しました。OAuth クライアントと認可を確認してください。");
  }
  return body;
}

// ランダムなポートで IPv4 ループバックだけを待ち受ける。認可コードはログに出さない。
export async function consent(clientId, present, timeout = 600000, requested = scopes) {
  const state = randomBytes(32).toString("base64url");
  const verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const redirect = "http://127.0.0.1:" + server.address().port + "/oauth2callback";
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({ client_id: clientId, response_type: "code", state, redirect_uri: redirect,
    scope: requested.join(" "), access_type: "offline", prompt: "consent select_account",
    code_challenge_method: "S256", code_challenge: challenge });
  let timer;
  try {
    const code = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error("Google のログインが時間切れです。auth を再実行してください。")), timeout);
      server.on("request", (req, res) => {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("Referrer-Policy", "no-referrer");
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        let input;
        try { input = new URL(req.url, redirect); } catch {}
        if (!input || req.method !== "GET" || req.headers.host !== new URL(redirect).host ||
            input.origin + input.pathname !== redirect || input.searchParams.get("state") !== state) {
          res.writeHead(400).end("このリクエストは受け付けられません。");
          return;
        }
        const answer = input.searchParams.get("code");
        if (input.searchParams.has("error") || !answer) {
          res.writeHead(400).end("認可が完了しませんでした。");
          reject(Error("Google の認可がキャンセルされました。"));
          return;
        }
        res.end("Google から応答を受け取りました。この画面を閉じ、チャンネルの照合結果を端末でご確認ください。");
        resolve(answer);
      });
      Promise.resolve(present(url.toString())).catch(reject);
    });
    return { code, code_verifier: verifier, redirect_uri: redirect };
  } finally {
    clearTimeout(timer);
    server.close();
    server.closeIdleConnections();
  }
}

export async function authorize(channel, verify, present, store = credentials, fetcher = fetch, captions = false) {
  validChannel(channel);
  const client = store(channel);
  if (!client) throw Error("デスクトップ アプリの設定がありません。setup を先に実行してください。");
  const { client_id, client_secret } = client;
  const requested = captions ? captionScopes : scopes;
  const approval = await consent(client_id, present, undefined, requested);
  const result = await token({ ...approval, client_id, client_secret, grant_type: "authorization_code" }, fetcher);
  if (result.scope && requested.some(scope => !result.scope.split(" ").includes(scope))) {
    throw Error("必要な権限が揃いません。auth で認可項目を確認してください。");
  }
  const info = await verify(result.access_token);
  if (info?.id !== channel) throw Error("チャンネルが異なるため認可を保存しません。");
  if (!result.refresh_token) throw Error("更新トークンが得られません。Google 側の連携を解除して再認可してください。");
  store(channel, "write", { client_id, client_secret, refresh_token: result.refresh_token, captions });
  return info;
}

export function refresh(channel, store = credentials, fetcher = fetch, needCaptions = false) {
  const present = store(channel);
  if (!present?.refresh_token) throw Error("Google の認可が必要です。auth を実行してください。");
  if (needCaptions && !present.captions) throw Error("字幕の登録には auth --captions での追加の認可が必要です。");
  return async () => {
    const { client_id, client_secret, refresh_token } = present;
    const result = await token({ client_id, client_secret, refresh_token, grant_type: "refresh_token" }, fetcher);
    if (result.refresh_token && result.refresh_token !== refresh_token) {
      present.refresh_token = result.refresh_token;
      store(channel, "write", present);
    }
    return result.access_token;
  };
}
