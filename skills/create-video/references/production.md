# 制作に使える道具

`SKILL_DIR` はこのスキルの絶対パス。Node.js 22.18 以降、npm、FFmpeg（libx264）と ffprobe、日本語フォントを使う。

## 参考動画

```sh
node "$SKILL_DIR/scripts/reference.mjs" "$YOUTUBE_URL" reference
```

空の保存先に `reference.json`（題名・尺・概要欄から拾った章・取得範囲）、取得できたサムネイルとシーク用の一覧画像を置く。各画像を左上から右へ数え、0 始まりのコマ番号を使うと概算の秒数は `firstSecond + 番号 × step`。声、音、正確な間は本編で確認する。手元に映像があれば `node "$SKILL_DIR/scripts/rhythm.mjs" 参考.mp4 out/preview/video.mp4` で下端の字幕を除いた画面の変化を比べられる。

## 制作フォルダ

```sh
node "$SKILL_DIR/scripts/new-video.mjs" film
cd film
```

空の作成先に短い動作見本が入る。標準は Canvas。3D を使う場合は作成時に `--3d` を付ける。修正時は同じ制作フォルダと音声キャッシュを使う。

## 字幕と音声のレビュー

構成が決まったら、`script.json` を全編の台本に差し替える。場面の ID を保ち、以降の修正はこのファイルに反映する。映像の指定や描画用の `npm install` は後でよい。

```json
{
  "title": "拍手",
  "voicevox": { "name": "青山龍星", "speaker": 13 },
  "scenes": [{
    "id": "intro",
    "narration": "拍手が起きた。\n[shift]その人は、まだ何もしていない。",
    "pause": 0.6
  }]
}
```

- `narration` から字幕を自動分割する。改行は字幕の切れ目。`[名前]` は次の語を指す合図。ID・合図・画面名は英小文字始まりの英小文字、数字、ハイフン。
- `readings` は表記と読みの対応表。台本全体と場面に書け、長い語と同じ語の場面指定を優先する。直接指定する場合は `narration` の代わりに `lines` を使う。各要素は 46 字以内の字幕文字列か `{"text":"十分です。","read":"じゅっぷんです。","wrap":2}`。任意の `wrap` は画面内で折り返す文字数。
- `leadIn`、`pause`、`trimEnd` は発話前の間、発話後の間、語尾を切る秒数。台本の `captionHold` は発話後の間も最後の字幕を残す設定。既定は `narration` で有効、`lines` で無効。`chapter` は章名。先頭場面から章を付けると全編 MP4 にも入る。

1. [声と送信先](#音)を確認して `npm run voice` を実行する。合成できないときは台本と字幕案を先に示し、音声や時刻が未確定であることと不足条件を伝える。無断で別の声や有料サービスに切り替えない。
2. `out/voice/review.md` で短い字幕や読みを確認し、気になる語尾は `tails.wav` と通しの音声で聴き比べる。実際に聴いた範囲と機械検査を区別する。
3. `out/voice/` の **`script.md`（通し台本）、`captions.srt`（字幕）、`narration.wav`（全編の声と間）** をリンクし、[チャットでの表示手順](#修正と再試写)で同じフォルダの `review-chat*.html` を表示する。手元では `review.html` を開く。
4. 字幕を押すとその行から再生できる。「コメント」で言い回し・読み・間・字幕の切れ目などの要望を書き、「まとめてコピー」でチャットに貼り付けてもらう。分割したチャット版はページごとにコピーする。番号と時刻は全編に対応する。
5. 字幕を分割・結合すると後続の番号が変わる。貼られた「字幕コメント」は、修正前の `captions.srt` と `timeline.json` で全件の字幕番号・場面 ID・引用を照合してから `script.json` に反映する。番号・時刻・引用だけの指示も受け付ける。
6. 修正後は `npm run voice` で全編を更新する。前後だけ聴き直すには `npm run voice -- --around=intro --cached-only`（`out/voice-excerpt/`、番号と時刻は抜粋内）。

旧版の制作フォルダで試聴ページやコメント欄が出ない場合は、そのフォルダで `node "$SKILL_DIR/assets/template/scripts/build.mjs" voice` を使う。合成済みの声だけを使うなら末尾に `--cached-only` を付ける。

## 映像化

了承後に `npm install` を実行し、同じ場面に映像の指定を加える。`description`、`sources`、`thumbnail`（`scene` と 1〜2 行の `lines`）は任意。

- Canvas では上の場面に `"cuts": [{"view":"wide"},{"view":"close","at":"shift"}]` を加える。`cuts[].at` で画面を切り替え、`cue` と `seconds` で動作の開始と長さを指定できる。`src/scenes.mjs` の `draw(canvas, s)` と `thumbnail` を差し替える。座標は 960×540。`src/motion.mjs` の `stateAt` が `s.view`、字幕 `s.rows`、画面内の経過秒 `s.t`、合図からの秒数 `s.since("shift")`、発話終了からの秒数 `s.afterVoice` を返す。場面の自由な描画パラメータは `data` から `s.data` に渡せる。
- 3D では Remotion の描画は `src/index.jsx`、Blender 5.x の舞台は `sets/`。場面の `set` と `view` で舞台と視点、`move.at` と `move.seconds` で動きの合図と長さを指定する。実行ファイルは `REMOTION_BROWSER` と `BLENDER_BIN` で指定できる。

`npm run check` を通し、`npm run draft -- --cached-only` で確認済みの声を使う。VOICEVOX で新しい合図の時刻が必要なら、読み上げ文と声の設定が変わっていないことを確認し、`npm run voice` で時刻を補う。試作の `captions.srt` を了承済みの版と照合する。

## 音

- 標準はローカルの [VOICEVOX](https://voicevox.hiroshiba.jp/)（`VOICEVOX_PORT` の既定値は 50021）。台本の `voicevox` に `name` とスタイル番号 `speaker` を指定。場面別に `speedScale`、`pitchScale`、`intonationScale`、`pauseLengthScale`、`prePhonemeLength`、`postPhonemeLength` を変えられる。
- `voicevox` を省くと ElevenLabs を使う。`ELEVENLABS_VOICE_ID` と新規合成用の `ELEVENLABS_API_KEY` が必要。新規合成では対象と直前の場面の読み上げ文を送信し、料金が発生する。
- `media/` 直下に音源を置く。全編ループは台本の `bgm`、個別の音は場面の `sounds` 配列に `file`、`volume`（0 より大きく 1 以下）と任意の `credit` を指定する。例は `{"file":"hall.wav","volume":0.2,"at":"shift","until":"last.bow","fadeOut":0.4}`。開始は場面冒頭または `at` の合図。終了は `seconds` か `until`（場面 ID、`場面ID.合図`、`@end`）。`offset`、`from`、`fadeIn`、`fadeOut` は秒単位。

## 試作・修正・納品

| 制作フォルダで実行 | 出力 |
| --- | --- |
| `npm run voice` | 映像の指定なしで[全編の台本・字幕・音声と試聴ページ](#字幕と音声のレビュー)を `out/voice/` に作成 |
| `npm run check` | 台本、合図、素材指定の検査 |
| `npm run stills` | Canvas の全カットの絵を仮時刻で `out/stills/` に一覧化。合成・動画化なし。`-- --cached-only --scenes=intro` で合成済みの声に合わせて選択 |
| `npm run draft` | 音声付き軽量試作。960×540、30 fps、`out/preview/` |
| `npm run draft -- --silent` | 文字数から時刻を仮置きした無音試作 |
| `npm run review` | 直近の試作から試写ページを更新。全編を見直すときは `-- --full`、部分試作は `-- --excerpt` |
| `npm run draft -- --around=intro` | 前後を含めた試作を `out/excerpt/` へ。`--scenes=intro,move` なら指定場面だけ |
| `npm run inspect -- --overview` | 書き出した動画の一覧画像、表示時刻、章、字幕、暗転、静止、無音の検査 |
| `npm run inspect -- intro.shift --offset=-1` | 合図の 1 コマ前。任意で `--crop=x,y,幅,高さ` |
| `npm run inspect -- --clip=intro,move` | 指定した 2 場面を両端に含む区間を `inspect/` に保存。全編の音と字幕をそのまま使う |
| `npm run render -- --cached-only` | 本番。3840×2160、30 fps、`out/` |
| `npm run deliver -- ../v1` | 映像と付属物を新しいフォルダへ複製し、SHA-256 で照合 |

`voice`、`draft`、`render` は既存の声を再利用する。`--cached-only` は音声・発話時刻が足りないときに合成先へ接続せず停止する。`inspect` と `deliver` の対象は標準で軽量試作。`--excerpt` で部分試作、`--final` で本番を選ぶ。

各動画の `review.html` で台詞検索、頭出し、場面ごとのコメントができる。`review.md` は短い字幕や語尾の候補、`timeline.json` は場面・字幕・合図の時刻。`storyboard/` に合図前後の連続画像がある。[YouTube 登録・検証](youtube.md)は別コマンド。

## 修正と再試写

T3 Code では `voice`、`draft` または `review` が出力した `review-chat.html` の絶対パスを `html_preview` に渡し、同じパスと確認した高さで `html_render` を呼ぶ。HTML やメディアの全文を会話に展開しない。分割時は `review-chat-001.html` から順に同じ方法で表示する。HTML を表示できない環境では音声や動画と同じフォルダの `review.html` を使える。

以下は映像の試写に使う。

- 全編が HTML ごと 25 MiB に収まれば元の MP4 を埋め込む。超える場合だけチャット用に音声や映像を軽くする。さらに大きい場合は章、場面の順に境目を選んで分ける。1 場面でも収まらなければ途中で分ける。
- `feedback.json` に未完了の `reply` があれば、該当区間に前後 0.5 秒を付け、重なる部分をまとめて再試写する。分割や連結をしても、本編の時刻・合図でコメントできる。全編を見直す場合は `npm run review -- --full`。明示的に `--scenes` や `--around` で作った部分試作は抜粋内の時刻を使う。
- 旧版の制作フォルダは、そのフォルダで `node "$SKILL_DIR/assets/template/scripts/review.mjs"` を実行すれば、既存の MP4 と時刻表から更新できる。縮小画像がない版では目盛りが出る。

コマをドラッグして区間を選び、必要なら映像上を囲んでコメントを追加する。停止中の 1 コマにも書ける。長編では「ここから」「ここまで」で再生中やコマ送りでも両端を指定できる。C キーで停止して入力、⌘ / Ctrl + Enter で追加して再生。チャット版は自動保存しないので、各ページでまとめてコピーしてチャットに貼り付ける。

```text
#1 stop.push から 53 コマ 〜 again.back から 11 コマ（00:06.70 〜 00:07.97） 画面 wide 範囲（960×540）左上 120,140 右下 320,380
→ ここを赤い丸に変える
```

両端とも指定のコマを含める。位置は各端の場面・合図からのコマ数で特定する。例の始点は `npm run inspect -- stop.push --offset=53`、終点は `npm run inspect -- again.back --offset=11` で確認できる。表示時刻はその版だけの目安。場面をまたぐ場合も両端の間を通して直し、指定外の部分に影響がないか確かめる。

制作フォルダの `feedback.json` に指摘と対応を記録してから次の試作を作る。

```json
[
  {
    "id": 1, "scene": "stop", "cue": "push", "offset": 53,
    "end": { "scene": "again", "cue": "back", "offset": 11 },
    "area": [120, 140, 320, 380],
    "text": "ここを赤い丸に変える",
    "reply": "場面の切り替わりをまたいで丸を赤にしました。"
  }
]
```

- 番号と位置を引き継ぐ。合図がなければ `cue`、1 コマなら `end` を省く。囲みは `area` に左上と右下、点は `pos` に `[x, y]` を書く。座標は 960×540。未対応なら `reply` を省く。
- 修正箇所は個別に、または前後に少し余白を付けて続けて再生できる。「OK」は `"done": true`、「まだ」は追記を `text` に反映し、直したら `reply` を更新する。済んだ番号は再利用しない。場面や合図を改名したら両端も揃える。
- 絵だけの修正では音声付き試作の `--cached-only`、無音なら `--silent` を使える。長い作品の部分確認は `--scenes` または `--around` で対象区間の途中の場面も含める。全編で場面を削除した場合は、再生できなくても対応内容に判定を付けられる。
- 返答・判定だけを変えたら `npm run review` で更新する。本編は作り直さず、同じ区間の変換結果も再利用する。納品は `npm run deliver` を使い、`feedback.js` と `review-chat*.html` を渡さない。
