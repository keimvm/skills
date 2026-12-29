---
name: explainer-video
disable-model-invocation: true
description: 技術や仕組みを図解アニメーションとナレーションで説明する YouTube 向けの動画を、Remotion と音声合成で台本から mp4 まで作り、タイトル、概要欄、サムネイルもそろえる。「〜の解説動画を作って」「この技術記事を解説動画にして」「YouTube 用の図解動画にして」などの依頼や、このスキルで作った動画、サムネイル、概要欄の修正で使う。自分の意見を軸にした問題提起や組織論の考察動画、実写の編集、ほかの方法で作った動画のサムネイル制作、Remotion を使ったアプリの開発には使わない。
---

# explainer-video

ナレーションを時間軸にする。台本で「何を言ったら何が動くか」を決めると、音声から合図の時刻、字幕、目次が決まる。手で秒数やコマ番号を突き合わせない。

## 話を決める

視聴者、見終わったときに答えられる問い、長さを決める。指定がなければ初級者のエンジニア向け、5〜10 分、横長と伝えて進める。資料や公式情報で内容を確かめ、使った出典は `script.json` の `youtube.sources` に残す。

身近な例を 1 つ選び、視聴者の予想から始める。どこを見れば答えが分かるかを考え、用語は必要になる場面を見せてから名付ける。確認できた具体的な値を使い、仮の数値はそう断る。最後は同じ例に戻って最初の問いに答える。

## 台本を書く

新規なら利用者の作業フォルダに作る。修正なら既存のプロジェクトの `package.json` にあるコマンドを使い、依頼された部分だけを扱う。

```bash
node <このスキル>/scripts/new-video.mjs <作成先> --install
cd <作成先>
```

通常はランチの待ち時間の見本から始める。通信や行列の完成見本なら `--example=ticket`、短い図の作例なら [craft.md](references/craft.md) のファイル名を `--example=flow` のように指定すると対応する台本も入る。

`script.json` の `title` に仮の動画タイトル、`scenes` に話す順にシーンを書く。画面の文字を読み上げるだけにならないよう、耳で分かる文にする。

```json
{
  "id": "entrance", "stage": "main", "title": "どこに送る？",
  "lines": "送り先を誰が決めるのでしょうか。そこで入口に置くのが、[lb]ロードバランサーです。"
}
```

- `lines` は段落なら「。」「！」「？」と改行で分かれ、1 文ずつ字幕になる。文の区切りや間を演出するなら `["問いです。", 0.6, "答えです。"]` のように文と秒数の配列で書く。
- `[lb]` は直後の語を読む合図。名前は英小文字で始め、続きに英小文字・数字・ハイフンを使う。読みを直す語だけ台本の `readings` に `{"API":"エーピーアイ"}` のように書く。字幕は原文のまま。
- 同じ図を続ける間は同じ `stage` を使う。省略時はシーンの `id` が図の名前になる。
- 最初と章の始まりに `title` で短い問いを付ける。章の続きでは省き、導入やまとめで見出しを隠すなら `"numbered": false` にする。

`npm run plan` で台本を検査し、尺の見積もりと図のひな形を作る。長い動画では、図を描く前に合図を除いた `out/script.txt` を利用者に見せる。長さの警告は話のテンポに合わせて判断する。字幕を焼き込む場合だけ台本の `captions` を `true` にする。

## 図と投稿用の素材を作る

- [craft.md](references/craft.md) で題材に合う見せ方を選ぶ。`main` は `src/stages/Diagram.tsx`、ほかの図は `src/stages/<図の名前>/index.tsx` の `Diagram` を描く。図の登録は自動。
- `useCues()` の `on("lb")` は合図で 0 から 1 へ動く値、`at("lb")` は図の中の時刻。シーンの `id` と `start`、`end` も使える。動きは合図からのずれと経過時間で計算する。CSS の transition や animation は使わない。
- [youtube.md](references/youtube.md) に沿って `script.json` の `title` と `youtube`、`src/Thumbnail.tsx` を題材に合わせる。タイトルとサムネイルを並べたときに、問いと見どころが伝わるようにする。

## 確かめて渡す

`npm run review` で音声、時刻表、型検査、絵コンテ、静止画、全編の下書き、動きの比較、投稿用素材をまとめて用意する。描画時は古い時刻表や不足した音声を作り直す。エンジンにつながらないときの下書きは見積もり。実音声に替えるには起動後に `npm run voice` を実行する。声・BGM の選択と利用条件は [tools.md](references/tools.md) を参照する。

1. `out/review.txt` の注意点と試聴候補を読む。`stills/` の個別画像、`motion/auto/` の連続したコマと `draft.mp4` を見て、話と絵の一致、因果関係、視線の流れを [craft.md の観点](references/craft.md#見るところ) で判断する。発音や抑揚、声と効果音の聞き取りやすさは音で確かめる。詳しい読みと音量差は `voice.txt` と `sound.txt` にある。
2. `out/thumbnail.png` と `out/listing.png` を開き、縮小したときに絵と言葉が伝わるかを見る。
3. 確認後に `npm run render` で 4K・60fps の `out/video.mp4` を作る（フル HD は `-- --1080`）。`out/delivery.txt` の実測値と、完成動画から抽出された `sample-*.png` を見て、にじみや欠けを確かめる。

途中確認や部分修正では必要な出力だけを作る。同名の合図は `シーンid.合図` で区別できる。

```bash
npm run storyboard -- mean spread twice     # 合図を省けば全シーン
npm run stills -- main                      # 図を絞る
npm run motion -- spread 2 --zoom=800,540,4 # 合図から 2 秒を拡大
npm run draft -- --scene=change             # out/clip.mp4
npm run draft -- --from=spread --to=sum
npm run draft -- --cue=twice --seconds=5
npm run youtube                             # 投稿用素材だけ
```

完成時は `out/delivery.txt` にある動画、字幕、タイトル、概要欄、サムネイルを渡し、サムネイルは返答にも表示する。採用タイトルと狙いの違う別案、該当する投稿時の選択事項、聞いてほしい時刻、未確認点を添える。固有名詞など自動抽出から漏れる語も考慮し、実際に試聴した範囲と数値だけの確認を区別する。**公開・投稿は利用者が頼んだときだけ行う。**
