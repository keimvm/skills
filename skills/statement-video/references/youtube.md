# YouTube への非公開登録と検証

この Mac から本人のチャンネルへ登録するための手順。制作、試写、書き出しでは YouTube に接続しない。送信する版を特定した依頼があったときだけ `upload` を使う。**API で登録する動画は常に非公開。** 公開・限定公開・予約は本人が [YouTube Studio](https://studio.youtube.com/) で設定する。

## 最初に一度だけ

必要なものは macOS、Node.js 22.18 以降、FFmpeg と ffprobe、Swift（Xcode または Command Line Tools）。`SKILL_DIR` はこのスキルのディレクトリの絶対パス。以下の `yt` に [登録用スクリプト](../scripts/youtube.mjs) のパスを設定する。

1. [Google Cloud でプロジェクトを作成](https://console.cloud.google.com/projectcreate)し、そのプロジェクトを選んで [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com) を有効にする。
2. [Google Auth Platform](https://console.cloud.google.com/auth/overview) で「開始」。アプリ名、サポート用メール、連絡先を登録する。個人アカウントは対象を「外部」にし、テスト中は[対象](https://console.cloud.google.com/auth/audience)のテストユーザーに、投稿先を管理する Google アカウントを追加する。
3. [データアクセス](https://console.cloud.google.com/auth/scopes)でスコープを設定する際は `youtube.readonly`（照合）と `youtube.upload`（動画とサムネイル）を使う。[クライアント](https://console.cloud.google.com/auth/clients)で OAuth クライアントを作成し、種類を **デスクトップ アプリ** にする。作成画面の JSON をダウンロードして、作品・Git・共有フォルダの外で管理する。API キーやサービスアカウントは使わない。
4. [YouTube の詳細設定](https://www.youtube.com/account_advanced)で目的のチャンネルの公開 ID を確認する。`@` から始まるハンドルは使わない。以下の ID と JSON のパスを置き換える。

```sh
yt="$SKILL_DIR/scripts/youtube.mjs"
node "$yt" pin "UCから始まる24文字のチャンネルID"
node "$yt" setup "$HOME/Downloads/client_secret_....json"
node "$yt" auth
node "$yt" check
```

`auth` は既定ブラウザで Google の同意画面を開く。ブランドアカウントが複数ある場合は投稿先を選び、閲覧とアップロードの両方を許可する。認証先が固定 ID と一致したときだけ更新トークンを保存する。`check` は読み取り専用。15分を超える動画には [長時間動画の利用資格](https://support.google.com/youtube/answer/71673?hl=ja)も必要で、`allowed` 以外なら送信前に停止する。

認証は [デスクトップ向け OAuth](https://developers.google.com/identity/protocols/oauth2/native-app) の PKCE とループバックを使う。`auth --link` では一時 URL を標準出力に出すので、非公開のログイン画面に直接渡せる場合に限って使う。認可後の戻り先は実行中の Mac の `127.0.0.1`。別の端末なら実行中の Mac に戻るようにポート転送を用意する。ログイン URL、転送先、認可コード、JSON 本文、秘密情報を会話やログに残さない。秘密情報を受け取る必要がある場合は保護された入力欄を使う。`setup -` は標準入力から JSON を読める。

## 作品ごとに

送信用フォルダを一つに絞る。完成した `out` またはそこから取り出した納品用フォルダを指定する。試作、無音の下書き、抜粋と混同しない。ファイル名は次のとおり。

| ファイル | 確認すること |
| --- | --- |
| `video.mp4` | 本番の映像と音声。12時間、256 GiB 以内 |
| `title.txt` | 1行、100文字以内 |
| `description.txt` | 章時刻、音声のクレジット、出典も含め UTF-8 で5,000バイト以内。タイトルと概要欄には半角の不等号を使わない |
| `thumbnail.png` | あれば登録。通常の動画は50 MiB、Movies カテゴリは2 MiB まで |
| `upload.json` | 任意。下の3項目だけを真偽値で指定できる。作品ごとに判断する |
| `captions.srt` | 日本語の時刻付き字幕。`attachCaptions` を有効にしたときのみ必要。20 MiB 以内 |

次は生成音楽を含む一般向け動画で、映像に字幕を焼き込んだ場合の例。対象視聴者や [AI の使用](https://support.google.com/youtube/answer/14328491?hl=ja)は作品を見て決める。`upload.json` がなければ、AI・子ども向けの申告は指定せず、字幕の別送も行わない。

```json
{
  "containsSyntheticMedia": true,
  "selfDeclaredMadeForKids": false,
  "attachCaptions": false
}
```

字幕トラックの追加には [動画などの編集・削除も可能な広い権限](https://developers.google.com/youtube/v3/docs/captions/insert) `youtube.force-ssl` が必要。希望がある場合だけ `auth --captions` で認可し、`attachCaptions` を有効にする。Studio で SRT を手動追加する場合は通常の認可でよい。

```sh
folder="/本番フォルダの絶対パス"
node "$yt" plan "$folder"
node "$yt" check
```

1. `plan` はローカルで固定先、尺、解像度、内容、サムネイル・字幕の有無、申告項目、動画の SHA-256 を表示する。動画を送らず、Google にも接続しない。権利関係、クレジット、概要欄の根拠を確認する。
2. **対象の動画を登録する明示的な依頼がある場合のみ** `node "$yt" upload "$folder"` を実行する。更新トークンで取得した認証先を [channels.list](https://developers.google.com/youtube/v3/docs/channels/list) の `mine=true` で照合し、固定 ID だけが返った場合に進む。`privacyStatus: "private"` と `notifySubscribers=false` を明示する。投稿先や公開範囲を作品の指定で変える機能はない。
3. 本編や付属物を送るたびに所属先、非公開、公開予約なしを再確認する。転送後に自動検証が始まる。検証の結果、処理警告、記録の場所、手動で確認する項目と Studio のリンクを伝える。

## 登録後の自動検証

`upload` は本編と付属物を登録したら、[動画の処理結果](https://developers.google.com/youtube/v3/docs/videos#processingDetails.processingStatus)と元ファイル情報が揃うまで待つ。登録済みの同じ版を指定した場合も再送せずに検証する。手元の本番フォルダはそのまま残す。

| 自動で確認する項目 | 判定に使う情報 |
| --- | --- |
| 登録先と公開範囲 | 本編の SHA-256 から手元の登録記録を引く。認証先と固定先を照合し、[videos.list](https://developers.google.com/youtube/v3/docs/videos/list) で同じ動画 ID、チャンネル、非公開、予約なしを毎回確認 |
| 本編 | 処理成功、受領バイト数、解像度、フレームレート、映像と音声のコーデック、音声チャンネル数、再生時間（差は1秒以内）。HD 以上の作品は配信画質の区分が HD になるまで待つ |
| 表示と申告 | タイトル、言語、章時刻とクレジットを含む概要欄、指定した子ども向け設定を照合。[AI 使用の申告](https://developers.google.com/youtube/v3/docs/videos#status.containsSyntheticMedia)は登録時の応答に値がある場合に限り照合し、記録する |
| サムネイルと字幕 | 送信した場合だけ確認。サムネイルは再圧縮を考慮し、取得した画像と手元の絵を全体と部分ごとに比較する。字幕は [該当する日本語トラック](https://developers.google.com/youtube/v3/docs/captions#snippet.status)が下書きでなく配信中かを確認 |

**登録済みの動画を再確認するときは `verify` を使う。** YouTube から読み取るだけで、投稿・修正・転送再開は行わない。動画 ID を手入力する必要はない。登録記録がない場合や、手元の動画・付属物・指定が登録時と違う場合は停止する。

```sh
node "$yt" verify "$folder"
# 待たずに現在の状態だけを調べる場合
node "$yt" verify "$folder" --wait=0
```

| 終了コード | 結果と対応 |
| --- | --- |
| `0` | `passed`。自動検証に合格。警告と手動確認の項目を読む |
| `2` | `pending`。処理中または反映待ち。後で同じフォルダに `verify` を使う |
| `1` | `failed` または実行エラー。認証、登録記録、相違点を確かめる。検証の失敗を理由に再投稿しない |

待ち時間は既定で30分。`verify` は `--wait=秒`（0〜3600）で調整できる。待機終了後の常駐処理はない。最新の検証結果は `~/.config/statement-video/youtube/checks/<チャンネルID>/<本編のSHA-256>.json` に保存する。トークン、再開 URL、サムネイルの署名付き URL は含めない。手元の SHA-256 は登録記録の検索に使う。YouTube の受領内容は API が返すファイル情報と照合する。

**公開前の手動確認**　[Studio の著作権チェック](https://support.google.com/youtube/answer/57407?hl=ja)と、[視聴画面の最高画質](https://support.google.com/youtube/answer/71674?hl=ja)は本人が確認する。元動画が 4K でも [API の配信画質](https://developers.google.com/youtube/v3/docs/videos#contentDetails.definition)は HD と SD の区分まで。AI 使用の申告は後から API で読み出せない。登録時の応答記録がない場合や、Studio で変更した場合は画面で確認する。

## 中断・再認可

- [再開可能アップロード](https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol)を使う。中断時は同じファイルとコマンドで再実行する。サーバーの受領済みの位置を取得して再開する。トークンを取り直した際にも ID を確認する。動画 ID が残っていれば本編は送らず、未完了の付属物から続行する。
- セッション失効、認証先の不一致、登録済み動画の設定変更、同じ本編に別の付属物が指定された場合は停止する。まず Studio で重複や状態を確認する。強制終了で `~/.config/statement-video/youtube/upload.lock` が残ったときは、ほかに登録処理がないことを確認して空のロックディレクトリだけを取り除く。
- [Google の外部アプリを「テスト中」にした場合](https://developers.google.com/identity/protocols/oauth2#expiration)、この権限の更新トークンは7日で失効する。`auth` で再接続できる。Google のプロジェクトやクライアントを作り直す必要はない。
- 固定 ID は `~/.config/statement-video/youtube/channel-id`。再度の `pin` では別の ID へ変更できない。クライアント情報、更新トークン、動画別の再開情報と二重登録防止記録は Mac のキーチェーンの `statement-video.youtube` に保存する。`forget` はこの Mac の認証情報だけを消す。Google 側の連携は[接続管理](https://myaccount.google.com/connections)で解除できる。

## 仕様と利用範囲

2026年12月確認。[動画登録](https://developers.google.com/youtube/v3/docs/videos/insert)では公開範囲を省くと公開が既定値になる。[動画の各項目](https://developers.google.com/youtube/v3/docs/videos)、[チャンネルの長時間投稿資格](https://developers.google.com/youtube/v3/docs/channels#status.longUploadsStatus)、[サムネイル](https://developers.google.com/youtube/v3/docs/thumbnails/set)も参照。

この手順は本人が非公開を指定し、その後 Studio で自分で公開範囲を決める運用向け。Google の[必須機能](https://developers.google.com/youtube/terms/required-minimum-functionality#uploading-videos)には利用者による公開・限定公開・非公開の選択が含まれる。このコマンドの API 送信は非公開に限定している。第三者向けに提供する場合は、公開範囲の選択、認可とデータ管理を含めて要件への対応を別途確認する。
