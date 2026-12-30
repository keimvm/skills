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
npm install
```

空の作成先に短い動作見本が入る。標準は Canvas。3D を使う場合は作成時に `--3d` を付ける。Remotion の描画は `src/index.jsx`、Blender 5.x の舞台は `sets/`。場面の `set` と `view` で舞台と視点、`move.at` と `move.seconds` で動きの合図と長さを指定する。実行ファイルは `REMOTION_BROWSER` と `BLENDER_BIN` で指定できる。

## 台本と描画

`script.json` の `title` と `scenes` を作品に合わせる。`description`、`sources`、`thumbnail`（`scene` と 1〜2 行の `lines`）は任意。Canvas の場面の例。

```json
{
  "id": "intro",
  "narration": "拍手が起きた。\n[shift]その人は、まだ何もしていない。",
  "cuts": [{"view": "wide"}, {"view": "close", "at": "shift"}],
  "pause": 0.6
}
```

- `narration` から字幕を自動分割する。改行は字幕の切れ目。`[名前]` は次の語を指す合図。ID・合図・画面名は英小文字始まりの英小文字、数字、ハイフン。
- `readings` は表記と読みの対応表。台本全体と場面に書け、長い語と同じ語の場面指定を優先する。直接指定する場合は `narration` の代わりに `lines` を使う。各要素は 46 字以内の字幕文字列か `{"text":"十分です。","read":"じゅっぷんです。","wrap":2}`。任意の `wrap` は画面内で折り返す文字数。
- `cuts[].at` で画面を切り替え、`cue` と `seconds` で動作の開始と長さを指定できる。`src/scenes.mjs` の `draw(canvas, s)` と `thumbnail` を差し替える。座標は 960×540。`src/motion.mjs` の `stateAt` が `s.view`、字幕 `s.rows`、画面内の経過秒 `s.t`、合図からの秒数 `s.since("shift")`、発話終了からの秒数 `s.afterVoice` を返す。場面の自由な描画パラメータは `data` から `s.data` に渡せる。
- `leadIn`、`pause`、`trimEnd` は発話前の間、発話後の間、語尾を切る秒数。台本の `captionHold` は発話後の間も最後の字幕を残す設定。既定は `narration` で有効、`lines` で無効。`chapter` は章名。先頭場面から章を付けると全編 MP4 にも入る。

## 音

- 標準はローカルの [VOICEVOX](https://voicevox.hiroshiba.jp/)（`VOICEVOX_PORT` の既定値は 50021）。台本の `voicevox` に `name` とスタイル番号 `speaker` を指定。場面別に `speedScale`、`pitchScale`、`intonationScale`、`pauseLengthScale`、`prePhonemeLength`、`postPhonemeLength` を変えられる。
- `voicevox` を省くと ElevenLabs を使う。`ELEVENLABS_VOICE_ID` と新規合成用の `ELEVENLABS_API_KEY` が必要。新規合成では対象と直前の場面の読み上げ文を送信し、料金が発生する。
- `media/` 直下に音源を置く。全編ループは台本の `bgm`、個別の音は場面の `sounds` 配列に `file`、`volume`（0 より大きく 1 以下）と任意の `credit` を指定する。例は `{"file":"hall.wav","volume":0.2,"at":"shift","until":"last.bow","fadeOut":0.4}`。開始は場面冒頭または `at` の合図。終了は `seconds` か `until`（場面 ID、`場面ID.合図`、`@end`）。`offset`、`from`、`fadeIn`、`fadeOut` は秒単位。

## 試作・修正・納品

| 制作フォルダで実行 | 出力 |
| --- | --- |
| `npm run check` | 台本、合図、素材指定の検査 |
| `npm run stills` | Canvas の全カットの絵を仮時刻で `out/stills/` に一覧化。合成・動画化なし。`-- --cached-only --scenes=intro` で合成済みの声に合わせて選択 |
| `npm run draft` | 音声付き軽量試作。960×540、30 fps、`out/preview/` |
| `npm run draft -- --silent` | 文字数から時刻を仮置きした無音試作 |
| `npm run voice` | `out/voice/` に語り、語尾を集めた WAV、読みと時刻 |
| `npm run draft -- --around=intro` | 前後を含めた試作を `out/excerpt/` へ。`--scenes=intro,move` なら指定場面だけ |
| `npm run inspect -- --overview` | 書き出した動画の一覧画像、表示時刻、章、字幕、暗転、静止、無音の検査 |
| `npm run inspect -- intro.shift --offset=-1` | 合図の 1 コマ前。任意で `--crop=x,y,幅,高さ` |
| `npm run inspect -- --clip=intro,move` | 指定した 2 場面を両端に含む区間を `inspect/` に保存。全編の音と字幕をそのまま使う |
| `npm run render -- --cached-only` | 本番。3840×2160、30 fps、`out/` |
| `npm run deliver -- ../v1` | 映像と付属物を新しいフォルダへ複製し、SHA-256 で照合 |

`voice`、`draft`、`render` は既存の声を再利用する。`--cached-only` は音声・発話時刻が足りないときに合成先へ接続せず停止する。`inspect` と `deliver` の対象は標準で軽量試作。`--excerpt` で部分試作、`--final` で本番を選ぶ。

各動画の `review.html` で台詞検索、頭出し、時刻付きメモの保存ができる。`review.md` は短い字幕や語尾の候補、`timeline.json` は場面・字幕・合図の時刻。`storyboard/` に合図前後の連続画像がある。[YouTube 登録・検証](youtube.md)は別コマンド。
