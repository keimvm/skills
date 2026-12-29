# 制作手順と台本の仕様

## 初回の準備

- Node.js 22.18 以降、npm、FFmpeg（libx264 対応）と ffprobe、3D を使う場合は Blender 5.x（5.2.6 で確認）を用意する。`blender` が PATH にない場合は実行ファイルを `BLENDER_BIN` に設定する。macOS の例は `/Applications/Blender.app/Contents/MacOS/Blender`。Remotion の Chromium は初回取得される。既存の対応ブラウザは `REMOTION_BROWSER` で指定できる。
- 音声の新規生成時には場面の読み上げ文と、抑揚の参考に前後の場面の読み上げ文を ElevenLabs の[時刻付き音声合成](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps)へ送り、利用料が発生する。日本語、`eleven_v4` を使う。場面自身の読みと声の設定が同じなら、前後を直しても録音を維持する。声、原稿、音源の利用条件と [Remotion の利用条件](https://www.remotion.dev/docs/license)を用途に合わせて確認する。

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

設定ファイルがある場合は、エージェントは中身を表示せず、音声付きの工程で次のコマンドをそれぞれ使う。上が下書き、下が試写後の本番出力。既存の環境変数があるときは [Node.js の仕様](https://nodejs.org/api/cli.html#--env-filefile)によりそちらが優先される。

```sh
node --env-file="$HOME/.config/statement-video/elevenlabs.env" scripts/build.mjs draft
node --env-file="$HOME/.config/statement-video/elevenlabs.env" scripts/build.mjs render
```

## コマンド

作成したフォルダで実行する。見本のままでも試せる。`npm run` は設定ファイルを自動で読み込まない。

| コマンド | 用途 |
| --- | --- |
| `npm run check` | 台本の構造、合図、舞台ファイルを確認。音声合成なし |
| `npm run draft -- --silent` | 文字数から仮の時刻を置く無音の試写。音声サービスには接続しない |
| `npm run draft` | 音声を生成し、発話に合わせて 960×540 の下書きと付属物を `out/preview/` に作る |
| `npm run render` | 単独でも実行可能。音声付きの 3840×2160、30 fps と付属物を `out/` に作る |

同じ作成先では一度に一つのビルドを行う。出力は再生成されるため、手直しは台本やソースに反映する。`.cache/` には原文と音声を含む応答、3D連番、合成済みカットが残る。納品用ファイルに混ぜない。読みが同じなら下書きから本番へ音声を再利用する。舞台や図を直しても音声は作り直さない。外部素材を参照する独自実装では、素材の変更もキャッシュキーに含める。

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
- FFmpeg がステレオにまとめ、全編の測定結果から一定の増幅量を決め、ピークを抑える。目標は −14 LUFS、−2 dBTP。`review.md` に最終ファイルの実測値と字幕や章の注意箇所が出る。実測で声が聞き取れるかや、固有名の読みまでは判定できない。
