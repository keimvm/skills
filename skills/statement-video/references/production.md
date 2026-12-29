# 制作手順と台本の仕様

## 初回の準備

- Node.js 22.18 以降、npm、FFmpeg（libx264 対応）と ffprobe、3D を使う場合は Blender 5.x（5.2.6 で確認）を用意する。`blender` が PATH にない場合は実行ファイルを `BLENDER_BIN` に設定する。macOS の例は `/Applications/Blender.app/Contents/MacOS/Blender`。Remotion の Chromium は初回取得される。既存の対応ブラウザは `REMOTION_BROWSER` で指定できる。
- 新規の音声は日本語の `eleven_v4` を使う。場面の読み上げ文と、抑揚の参考に元の台本で直前にある場面の読み上げ文を ElevenLabs の[時刻付き音声合成](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps)へ送り、利用料が発生する。次の文は語頭が混じることがあるため送らない。声、原稿、音源の利用条件と [Remotion の利用条件](https://www.remotion.dev/docs/license)を用途に合わせて確認する。

### ElevenLabs の初期設定

1. [API Keys](https://elevenlabs.io/app/developers/api-keys) で **Create Key** を選ぶ。名前を `statement-video` にし、**Text to Speech** のみ **Access** にして発行する。[公式の発行手順](https://elevenlabs.io/blog/how-to-integrate-text-to-speech)
2. [My Voices](https://elevenlabs.io/app/voice-lab) で使いたい声の **… → Copy voice ID** を選ぶ。声の表示名と ID は異なる。[公式の確認手順](https://elevenlabs.io/docs/help-center/technical/how-do-i-find-the-voice-id-of-my-voices-via-the-website-and-api)
3. すでに実行環境に下記の環境変数を設定している場合はそのまま使える。Mac で複数の作品に同じ設定を使う場合は、ターミナルで次を実行し、作品フォルダの外に専用ファイルを作る。

```sh
(
  umask 077
  mkdir -p "$HOME/.config/statement-video"
  nano "$HOME/.config/statement-video/elevenlabs.env"
)
```

エディタに次の2行を入力し、右辺を実際の値に置き換える。Control + O、Enter で保存し、Control + X で閉じる。API キーはチャット、台本、コード、ログ、納品物に書かない。

```dotenv
ELEVENLABS_API_KEY=発行したAPIキー
ELEVENLABS_VOICE_ID=コピーした音声ID
```

設定ファイルがあれば中身を表示せず、音声付きの工程で次のように使う。下書きと本番で未生成の声があれば、必要な場面だけ `voice` に戻る。既存の環境変数は [Node.js の仕様](https://nodejs.org/api/cli.html#--env-filefile)により設定ファイルより優先される。

```sh
node --env-file="$HOME/.config/statement-video/elevenlabs.env" scripts/build.mjs voice
node --env-file="$HOME/.config/statement-video/elevenlabs.env" scripts/build.mjs draft --cached-only
node --env-file="$HOME/.config/statement-video/elevenlabs.env" scripts/build.mjs render --cached-only
```

## コマンド

作成したフォルダで実行する。見本のままでも試せる。`npm run` は設定ファイルを自動で読み込まない。

| コマンド | 用途 |
| --- | --- |
| `npm run check` | 台本の構造、合図、舞台ファイルを確認。音声合成なし |
| `npm run draft -- --silent` | 文字数から仮の時刻を置く無音の試写。音声サービスには接続しない |
| `npm run voice` | 絵や音楽が未完成でも語りを合成。調整前の `narration.wav`、語尾を集めた `tails.wav`、時刻表、台本等を `out/voice/` に作る |
| `npm run draft` | 音声を生成し、発話に合わせて 960×540 の下書きと付属物を `out/preview/` に作る |
| `npm run render` | 単独でも実行可能。音声付きの 3840×2160、30 fps と付属物を `out/` に作る |

同じ作成先では一度に一つのビルドを行う。手直しは台本やソースに反映し、描画中の素材は差し替えない。`.cache/` には原文と音声を含む応答、3D連番、合成済みカット、合図ごとの確認画像が残る。納品用ファイルに混ぜない。外部素材を参照する独自実装では、素材の変更もキャッシュキーに含める。

### 部分修正と試写

- 読みと声の設定が同じなら、字幕の表記、合図、前後の場面、図や音を直しても採用済みの声を使う。`voice`、音声付き `draft`、`render` に `--cached-only` を付けると、声の ID でキャッシュを探し、足りなければ送信せず停止する。
- `npm run draft -- --scenes=record,revision --cached-only` は該当場面を台本順につないで `out/excerpt/` に作る。声だけなら `npm run voice -- --scenes=record` で `out/voice-excerpt/` に作る。抜粋の時刻は先頭から振り直す。省いた場面の音は含まず、ループも音量測定も抜粋の先頭から。つながりは最後に全編で確認する。
- `voice` の `tails.wav` は場面ごとに末尾最大2秒を2.5秒間隔で並べたもの。`review.md` に短い断片や余白の候補を出す。息や言いさしと聞き分け、必要な場面だけ `trimEnd` に末尾から除く秒数を指定する。原音は維持し、無音試写には適用しない。合図や字幕が消える編集は止め、語尾の推定時刻をまたぐ編集は警告する。読みや音声を替えたら古い値を外して再試聴する。

### 書き出した動画を調べる

`npm run inspect` は対応する MP4 と時刻表を読み、同じ出力先の `inspect/` に保存する。既定は下書き。`--excerpt` で抜粋、`--final` で本番を調べる。動画の再出力時にはその版の `storyboard/` と `inspect/` を入れ替える。比較用に残す画像やメモは別の場所に保管する。

```sh
npm run inspect -- --overview
npm run inspect -- silence.down record.type
npm run inspect -- --excerpt record.type --offset=6 --crop=124,134,644,230
npm run inspect -- --final silence.down --offset=12
```

`--overview` は全コマの表示時刻を確認してから各場面の発話中の3点を一覧にし、抽出位置を `overview/index.json` に残す。`overview/attention.md` には字幕ファイルと時刻表の不一致、暗転、4秒以上のほぼ静止した画面、1秒以上の無音を記録する。映像と音の候補は縮小映像と音量から拾うため、意図した間との区別は実際に見聞きして判断する。

個別には場面 ID か `場面ID.合図` を指定する。`--offset` は場面の先頭や合図からのコマ数（負なら手前）、`--crop` は左上からの x, y, 幅, 高さを実画素で指定。等倍の `focus.png`、連続3コマの `strip.png`、位置を記した `position.json`、音声付きなら周辺の `sound.wav` を取り出す。`storyboard/` は動作の前・途中・後を離して見るための画像。

## script.json

- `title`、`description`、`sources`（資料名、どの主張の根拠か、URL 等を並べた文字列配列）、`thumbnail`（`scene` に場面 ID、`lines` に各10字以内の2行）、`scenes` を置く。出典が不要なら `sources` は空配列。章の先頭だけに `chapter` を付けると実尺に合わせて概要欄に時刻が入る。[YouTube のチャプター](https://support.google.com/youtube/answer/9884579?hl=ja)の条件は 00:00 開始、3章以上、各10秒以上（2026年12月確認）。
- 各場面は一つのカット。`id` と `lines`、さらに `set` と `view` の組か `graphic` を持つ。ID・合図・舞台・視点の名前は英小文字から始まる英小文字、数字、ハイフン。`pause` は最後の声の後に置く秒数で既定は 0.25。表情を変えたい箇所や沈黙はカットを分ける。
- `lines` は一度に見せる字幕ごとの配列。1行分は46字以内。発話が自然につながるよう句読点を入れる。`[turn]` のような場面内で一意の合図を、読み始めに合わせたい語の直前に入れる。読み分けには下の形式を使い、合図は `read` にだけ入れる。

```json
{
  "id": "record",
  "lines": ["会議では、誰も手を挙げなかった。", {"text": "議事録には全員合意と書いた。", "read": "ぎじろくには[turn]ぜんいんごういとかいた。"}],
  "graphic": {"type": "minutes", "label": "議事録", "before": "異論なし", "after": "全員合意", "at": "turn"},
  "pause": 0.6
}
```

- 文字の時刻は原文に対応する `alignment` から取る。`timeline.json` の `start` は冒頭からの秒数、`lines` と `marks` は場面内の秒数。字幕と発話が対応しないときは処理を止める。原因を確認してから該当する音声キャッシュだけを再生成する。
- `graphic` の `minutes` は記録の書き換え、`compare` は左右比較。`label` は24字、`before` と `after` はそれぞれ12字、比較なら8字以内。別の図を作るときは `src/index.jsx` の `Graphic` と `scripts/timeline.mjs` の入力検証を一緒に拡張する。静止区間は1枚を再利用するため、動く値は `src/motion.mjs` の `stateAt` から返す。
- `set: "meeting"` の `view` は `wide`、`side`、`overhead`。`"move": {"at":"down","seconds":0.9}` でその語から頭を下げる。動作の前後では最初と最後の絵を保持する。動作を省くと静止画を1枚だけ描く。既定は EEVEE。影や反射が重要なカットだけ `"engine":"cycles"` にすると本番で Cycles を使う。
- 3D 映像に注目点を重ねるには `"focus":{"at":"me","x":0.5,"y":0.31}` を置く。画面の左上を (0, 0)、右下を (1, 1) とする。見本では「私」で俯瞰の中の記録者を囲む。
- 新しい舞台は `sets/<set>.py` に `build(scene, view, count)` を作り、カメラと照明、1〜count の動作を定義する。単位はメートル。`count == 1` での姿勢も決める。作品全体の秒数は書き込まない。
- 音源は手元の利用可能な素材を再利用する。新しい音が必要で音声生成プラグイン Sound を使えるときは、オリジナル音源を作成して保存する。`media/` 直下の WAV、FLAC、MP3、M4A を使う。全編のループは最上位の `"bgm":{"file":"room.wav","volume":0.06}`、効果音は場面の `"sounds":[{"at":"turn","file":"key.wav","volume":0.15}]`。`volume` は 0 より大きく 1 以下の倍率。`credit` は概要欄に入る。両方とも省略できる。
- `sounds` では合図を基準に `offset` 秒ずらせる。負なら先行。音源の `from` 秒から `seconds` 秒だけ使い、`fadeIn` と `fadeOut` で出入りを調整できる。フェードアウトには長さの指定が必要。例は `{"at":"turn","file":"room.wav","volume":0.12,"offset":-0.4,"from":2,"seconds":6,"fadeIn":0.4,"fadeOut":1.2}`。音声付きの映像では取得できた音源の長さと切り出す範囲を合成前に照合する。
- FFmpeg がステレオにまとめ、全編の測定結果から一定の増幅量を決め、ピークを抑える。目標は −14 LUFS、−2 dBTP。`review.md` に最終ファイルの実測値と字幕や章の注意箇所が出る。実測で声が聞き取れるかや、固有名の読みまでは判定できない。
