# 道具と利用条件

2026 年 12 月時点の確認内容。料金と規約は変わるので、公開や契約の前にリンク先を見直す。

## 必要なもの

| 役割 | 使うもの | 費用と条件 |
| --- | --- | --- |
| 映像 | [Remotion](https://www.remotion.dev/) | 個人、従業員 3 人以下の営利組織、非営利組織は無料。それ以外は [会社向けライセンス](https://www.remotion.dev/docs/license/pricing) が必要 |
| 声 | [VOICEVOX](https://voicevox.hiroshiba.jp/) | 無料。商用でも使えるが、権利表記と声ごとの規約の確認が必要 |
| 実行環境 | Node.js 22 以降 | ffmpeg と書体は `npm install` で入り、書き出し用の Chrome は初回に自動で入る |

## 書き出しの時間と設定

Apple M4 Pro で音声生成とブラウザの取得を済ませてから測った目安。動画の長さに加え、図の複雑さ、初回の準備、同時に動かす処理で変わる。

| コマンド | 出力 | 平均の見本（39 秒） | チケット購入（1 分 53 秒） |
| --- | --- | ---: | ---: |
| `npm run storyboard` | シーンごとの絵コンテ | 2 秒 | 2 秒 |
| `npm run draft` | 960×540、30fps | 14 秒 | 37 秒 |
| `npm run render` | 3840×2160、60fps | 55 秒 | 3 分 54 秒 |

`render` は画面を可逆のままエンコーダーに渡し、音は 48 kHz の非圧縮 WAV で受け取る。全体を -14 LUFS に合わせ、上限を超える山だけを抑えてから AAC に 1 度だけ圧縮する。最後に完成した mp4 の音量と最大ピークを表示する。

書き出し用の Chrome を取得できない環境では、手元の Chrome Headless Shell のパスを環境変数 `REMOTION_BROWSER` に指定する。

## 声

VOICEVOX のアプリを起動しておくと、`http://127.0.0.1:50021` で使える。アプリを入れない場合は Docker で動かす。

```bash
docker run --rm -p 127.0.0.1:50021:50021 voicevox/voicevox_engine:cpu-latest
```

`npm run speakers` で起動中のエンジンの話者とスタイルを一覧にし、`script.json` の `voice.style` に番号を指定する。初期設定は四国めたん（ノーマル）。音声合成時に VOICEVOX から話者名を取得して概要欄に入れる。別の表記が必要な場合は `voice.credit` が優先される。他のエンジンでは規約に合わせて明記する。

エンジンを使わず図を先に作るときは `npm run voice -- --silent`。見積もりで作った時刻表は `npm run voice` で実音声に替え、合図のタイミングを確認する。

声ごとに規約が違う。[VOICEVOX の公式サイト](https://voicevox.hiroshiba.jp/) から選んだ声の規約を開き、用途が許されるかと表記の書き方を確かめる。

### ほかの声を使う

- [AivisSpeech](https://github.com/Aivis-Project/AivisSpeech-Engine): より自然な抑揚がほしいとき。VOICEVOX とほぼ同じ API なので、`voice.engine` を `http://127.0.0.1:10101` に、`voice.style` をそのエンジンの番号に変える。拍ごとの長さを返さないため、文の途中の合図は拍数の割合で見積もる。静止画では分からないずれなので、動画で確かめる。条件は音声モデルごとに違う。
- [ElevenLabs](https://elevenlabs.io/ja/pricing): 有料のクラウド音声。商用利用は有料プランから。同梱の `voice.mjs` は対応していないので、使うなら音声と時刻の取得を書き足す。

## BGM

なくてもよい。使う場合は利用者が選んだ曲を `public/` に置き、`script.json` に足す。

```json
"bgm": { "file": "bgm.mp3", "volume": 0.06, "credit": "曲名 / 作者 / URL" }
```

配布元の規約で、動画での利用、収益化、表記の要否を確かめる。YouTube に出すなら、YouTube Studio の「オーディオ ライブラリ」が選びやすい。

音が重なって声が聞き取りにくくなる場合は、`volume` を下げる。効果音は `npm run voice` のときに計算で作るので、権利表記は要らない。

## 書体、絵、ロゴ

- 書体は Inter、Noto Sans JP、JetBrains Mono（いずれも SIL Open Font License）。`npm install` で入る。
- 小さな記号は同梱の `lucide-react` を使う（`strokeWidth={1.25}` 前後で線画にそろえる）。
- 製品ロゴは各社の商標規定に従う。必要がなければ名前の文字で示す。
- 他の動画の画面、図、キャラクターは写さない。参考動画からは、テンポや説明の順序などの考え方だけを取り入れる。
