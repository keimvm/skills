# AI エージェント向けスキル集

Codex などの AI エージェントで、図解資料や解説動画を作ったり、ソフトウェア開発の相談をしたりできます。**必要なスキルだけをインストールできます。**

## スキル一覧

| やりたいこと | スキル | 得られるもの |
| --- | --- | --- |
| メモや調査結果、予定を見やすくまとめたい | [`html`](skills/html/SKILL.md) | 図解や比較表、カレンダーを入れて PC やスマホで読める 1 つの HTML ファイル |
| 技術や仕組みの解説動画を作りたい | [`explainer-video`](skills/explainer-video/SKILL.md) | ナレーション付き図解動画（4K・60fps）、字幕、YouTube 用のタイトル・概要欄・サムネイル。台本の尺や動き、試聴箇所も確認できます |
| 伝えたいニュアンスを参考動画のテイストで表現したい | [`create-video`](skills/create-video/SKILL.md) | YouTube リンクを参考にした軽量試作、チャット内での区間コメントと修正箇所の再試写、4K 動画と字幕・台本・サムネイルの作成。YouTube への非公開登録と検証にも対応します |
| 実装前に複数の案を比べて方針を絞りたい | [`shape`](skills/development/shape/SKILL.md) | 各案の得失、推奨案とその理由、推奨が変わる条件 |

## インストール

[Node.js](https://nodejs.org/ja/) と npm が使える環境で、ターミナルから次のコマンドを実行します。

`-g` は全プロジェクト共通の指定です。**特定のプロジェクトだけ**で使う場合は、そのフォルダで `-g` を `-p` に替えてください。

```bash
npx skills@latest add keimvm/skills -g
```

1. 矢印キーで移動し、**使いたいスキルだけ**をスペースキーで選びます（複数選択可）。
2. Enter で確定し、利用するエージェントと選んだスキルを確認して **Yes** を選びます。
3. 最後に `find-skills` の追加を勧められたら、**No** で完了です。

<details>
<summary>スキル名を指定して 1 つだけインストールする</summary>

使いたいスキルのコマンドだけを実行してください。

`html` にはページを生成・更新・検査するスクリプトが付属します。作成と更新には Node.js 22 以降を推奨します。完成したファイルはブラウザだけで開けます。

```bash
npx skills@latest add keimvm/skills --skill html -g
```

解説動画のスキルには、台本から絵コンテや確認用動画を作るスクリプト、短い見本、7 種類の図の作例、チケット購入の完成見本が入っています。

```bash
npx skills@latest add keimvm/skills --skill explainer-video -g
```

`create-video` には Node.js 22.18 以降、npm、FFmpeg と ffprobe、日本語フォントを使います。音声は手元の [VOICEVOX](https://voicevox.hiroshiba.jp/) が標準です。ElevenLabs や 3D 描画も選べます。T3 Code では長編もチャット内で試写できます。追加のサーバーは不要です。[制作に使える道具](skills/create-video/references/production.md)

```bash
npx skills@latest add keimvm/skills --skill create-video -g
```

旧名 `statement-video` からの切り替えも上のコマンドを使います。既存の制作フォルダはそのまま使えます。

YouTube への非公開登録と検証には、Mac で [Google Cloud と投稿先チャンネルを設定](skills/create-video/references/youtube.md)し、FFmpeg と ffprobe を用意します。制作や書き出しは Google アカウントがなくてもできます。

```bash
npx skills@latest add keimvm/skills --skill shape -g
```

</details>

<details>
<summary>使いたいスキルが一覧に出ないとき</summary>

上のコマンドは GitHub の `main` ブランチからインストールします。手元にこの README と同じ版のリポジトリがある場合は、リポジトリのルートで次のコマンドを実行し、使いたいスキルを選んでください。

```bash
npx skills@latest add . -g
```

</details>

## 使い方

Codex のチャットに **`$スキル名` と依頼内容**を入力します。Claude Code では `/html` のようにスキル名の前に `/` を付けます。以下の例はどれも単独で試せます。

**身近な操作から技術の仕組みを学ぶ**

```text
$html 「Google でログイン」を押すと、裏側で何が起きてるの？
画面の動きとデータの流れを、初心者向けに図解付きの HTML にまとめて。
```

**日程をカレンダーで共有する**

```text
$html 2026年3月2日から6日までが受付期間で、3月10日が結果発表です。
曜日を添えて、締切がひと目で分かるカレンダー付きの HTML にして。
```

このスキルで作ったカレンダーや時間割、工程図、棒グラフは、更新用のデータも HTML に含まれます。元の下書きがなくても、ファイルを指定して更新できます。

```text
$html 受付日程.html の結果発表を 3 月 11 日に変更して。本文とカレンダーの両方に反映して。
```

**仕組みの解説動画を作る**

```text
$explainer-video ロードバランサーがなぜ必要なのかを、
チケット発売を例にして、初心者向けの 3 分の動画にして。
まず、長さの見積もり付きの台本と、アクセスが集中する場面と分散した場面の絵コンテを見せて。
```

「サーバーが止まる場面だけ、音声付きで見せて」「読みや効果音を確認したい箇所を時刻付きで教えて」のように、続けて頼めます。YouTube への投稿は自分で行います。

音声を付けるときは [VOICEVOX](https://voicevox.hiroshiba.jp/) を起動しておいてください。音声なしでも絵コンテや動きを試せます。[必要な道具と利用条件](skills/explainer-video/references/tools.md)

**伝えたいニュアンスと参考動画の YouTube リンクを渡す**

```text
$create-video 何度止めても鳴る目覚ましに、最後はこっちが謝りたくなる。
その感じを、真顔で語る動画にして。語り口も間も絵も音も、この動画にできるだけ寄せて。
参考動画　〈YouTube リンク〉
```

最初は 960×540 の試作で確認します。T3 Code ではチャット内でそのまま再生できます。長編は必要に応じて自動で軽量化し、入りきらなければ章や場面の境目で分けて表示します。

1. 動画の下のコマをドラッグして区間を選びます。長編では「ここから」「ここまで」を使うと、再生中やコマ送りでも両端を指定できます。
2. 必要なら映像をドラッグして気になる部分を囲み、コメントを書いて「追加」を押します。
3. 何か所か書いたら、まとめてコピーしてチャットに貼り付けます。分割されている場合はページごとにコピーします。再読み込みでコメントが消えるので、閉じる前にコピーしてください。

```text
$create-video このコメントをもとに試作を直して。
〈コピーしたコメント〉
```

次の試作では修正箇所とその前後だけを続けて再生し、各コメントに「OK」か「まだ」を付けて返せます。「まだ」には追加の要望も書けます。分割版でも修正箇所だけの再試写でも、コメントには本編の時刻が付きます。全編を見直したいときは「全編を見せて」と伝えてください。

ローカルの `review.html` では、ブラウザの保存機能が使えるときに書きかけのコメントも自動保存します。

```text
$create-video 目覚ましが止まった直後に少し間を置いて。その前後だけ試作して。
$create-video この版で全編を 4K に仕上げて、納品用フォルダにまとめて。
```

YouTube への送信は別の依頼です。[非公開登録](skills/create-video/references/youtube.md)では投稿先を照合し、登録後の処理結果を自動で確認します。

```text
$create-video この本番フォルダを YouTube に非公開で登録して。
$create-video この版の登録結果を再送せずに検証して。
```

**本棚で読みかけの記事に戻る方法を比べる**

```text
$shape PC で読みかけた記事の続きを、スマホですぐに読みたい。
今の本棚のコードを見て、どんな仕組みが考えられるか比べて、おすすめを教えて。
```

`shape` は方針の提案までで、実装には着手しません。

資料がある場合は、依頼と一緒に貼り付けるか、ファイルを指定してください。

`html`、`explainer-video`、`create-video` はスキル名を明示して使います。

`shape` は自動選択に対応したエージェントなら依頼内容だけでも使えます。通常の実装・修正・テスト・コードレビューは、スキル名を付けずにそのまま依頼できます。

[開発支援スキルの使い方と依頼例を見る →](skills/development/README.md)

## 更新・削除

`html` を対象のスキル名に置き換えてください。プロジェクト単位で入れた場合は、そのフォルダで実行します。

| 操作 | 全プロジェクト共通 | このプロジェクトだけ |
| --- | --- | --- |
| 更新 | `npx skills@latest update html -g` | `npx skills@latest update html -p` |
| 削除 | `npx skills@latest remove html -g` | `npx skills@latest remove html` |

## 関連リンク・クレジット

- [skills CLI](https://github.com/vercel-labs/skills)
- [html の移植元「HTML共有くん」](https://github.com/minorun365/html-share)（Apache License 2.0）。スキル名とスクリプトの参照先を変更し、機能をローカルでの HTML 作成・確認に絞り、ページと図のデザインを変更しています。
