# YouTube への非公開登録と検証

`yt="$SKILL_DIR/scripts/youtube.mjs"`。`SKILL_DIR` はスキルの絶対パス。登録には macOS、Node.js 22.18 以降、Swift、FFmpeg と ffprobe を使う。

## 初回設定

改名前に投稿先を固定した場合は、以前の保存先とキーチェーンを引き続き使う。認証情報や登録済み動画の記録を移す必要はない。

[YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com) を有効にし、[Google Auth Platform](https://console.cloud.google.com/auth/overview) で同意画面、必要なテストユーザー、デスクトップ用 OAuth クライアントを設定する。権限は `youtube.readonly` と `youtube.upload`。[投稿先のチャンネル ID](https://www.youtube.com/account_advanced) を確認する。

```sh
yt="$SKILL_DIR/scripts/youtube.mjs"
node "$yt" pin "UCから始まる24文字のチャンネルID"
node "$yt" setup "/安全な場所/client_secret.json"
node "$yt" auth
node "$yt" check
```

`pin` は投稿先を一度だけ固定する。`auth` で既定のブラウザから投稿先を選ぶ。固定先と一致すると Mac のキーチェーンに認証情報を保存する。`check` は認証先と長時間動画の投稿資格を照合する。認証が切れたら `auth` で再接続する。認証用 JSON、トークン、認可 URL は会話や納品物に含めない。

## 本番の検査と登録

`folder` に本番の `out/` または `npm run deliver -- ../v1 --final` で保存したフォルダを指定する。`plan` は通信せずにファイル、固定先、送信内容を表示する。

```sh
folder="/本番フォルダの絶対パス"
node "$yt" plan "$folder"
```

- 必須の `video.mp4`、`title.txt`、`description.txt` と、あれば `thumbnail.png` を登録する。タイトルは 1 行 100 文字以内、概要欄は UTF-8 で 5,000 バイト以内。
- 任意の `upload.json` は `containsSyntheticMedia`、`selfDeclaredMadeForKids`、`attachCaptions` の真偽値を受け取る。[AI 使用](https://support.google.com/youtube/answer/14328491?hl=ja)と子ども向けの申告は未指定なら送らない。
- 字幕も別送する場合は `auth --captions` で追加権限 `youtube.force-ssl` を認可し、`attachCaptions` を `true` にして `captions.srt` を置く。

対象の版の登録を依頼されたら `node "$yt" upload "$folder"` を使う。送信先は固定チャンネル、非公開、予約なし、登録者への通知なし。中断時は同じファイルとコマンドで再開する。転送先や登録内容が一致しない場合は [YouTube Studio](https://studio.youtube.com/) で状態を確認する。

## 登録後の自動検証

`upload` が処理完了を待ち、登録先、非公開・予約なし、本編の形式と尺、タイトル、概要欄、指定した申告・サムネイル・字幕を照合する。登録済みの版を確認するだけなら手元の同じフォルダを使い、再送しない `verify` を実行する。

```sh
node "$yt" verify "$folder"
node "$yt" verify "$folder" --wait=0
```

`--wait` は秒単位で 0〜3600、既定は 1800。終了コードは 0 が合格、2 が反映待ち、1 が失敗。反映待ちは後で `verify` を再実行する。検証記録は設定先の `checks/`（新規設定では `~/.config/create-video/youtube/checks/`）に残る。

[配信画質の API](https://developers.google.com/youtube/v3/docs/videos#contentDetails.definition) は HD と SD の区分まで。4K 再生、著作権チェック、登録時に応答のなかった AI 使用の申告は画面で確認する。公開範囲の変更は本人が Studio で行う。
