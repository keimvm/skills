# 道具と利用条件

2026 年 12 月時点の確認内容。料金と規約は変わるので、公開や契約の前にリンク先を見直す。

## 必要なもの

| 役割 | 使うもの | 費用と条件 |
| --- | --- | --- |
| 映像 | [Remotion](https://www.remotion.dev/) | 個人、従業員 3 人以下の営利組織、非営利組織は無料。それ以外は [会社向けライセンス](https://www.remotion.dev/docs/license/pricing) が必要 |
| 声 | [VOICEVOX](https://voicevox.hiroshiba.jp/) | 無料。商用でも使えるが、権利表記と声ごとの規約の確認が必要 |
| 実行環境 | Node.js 22 以降 | ffmpeg と書体は `npm install` で入り、書き出し用の Chrome は初回に自動で入る |

## 書き出しの時間と設定

| コマンド | 出力 | 約 100 秒の動画での所要時間（Apple M4 Pro での実測） |
| --- | --- | --- |
| `npm run draft` | 960×540、30fps | 30 秒 |
| `npm run render` | 3840×2160、60fps | 3 分半 |

`render` は画面を可逆の画像で受け渡し、全体の音量を YouTube の基準に合わせて -14 LUFS に上げる。上限を超える山だけを抑えるので、文ごとに声の大きさが揺れない。

書き出し用の Chrome を取得できない環境では、手元の Chrome Headless Shell のパスを環境変数 `REMOTION_BROWSER` に指定する。

## 声

VOICEVOX のアプリを起動しておくと、`http://127.0.0.1:50021` で使える。アプリを入れない場合は Docker で動かす。

```bash
docker run --rm -p 127.0.0.1:50021:50021 voicevox/voicevox_engine:cpu-latest
```

`script.json` の `voice.style` で声を選び、`credit` も合わせて変える。番号は `curl http://127.0.0.1:50021/speakers` で確かめる。

| 声 | style |
| --- | --- |
| 四国めたん（ノーマル、初期設定） | 2 |
| ずんだもん（ノーマル） | 3 |
| 青山龍星（ノーマル） | 13 |
| No.7（アナウンス） | 30 |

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
