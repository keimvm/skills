# AI エージェント向けスキル集

Codex などの AI エージェントで、図解資料や解説動画を作ったり、ソフトウェア開発の相談をしたりできます。**必要なスキルだけをインストールできます。**

## スキル一覧

| やりたいこと | スキル | 得られるもの |
| --- | --- | --- |
| メモや調査結果、予定を見やすくまとめたい | [`html`](skills/html/SKILL.md) | 図解や比較表、カレンダーを入れて PC やスマホで読める 1 つの HTML ファイル |
| 技術や仕組みの解説動画を作りたい | [`explainer-video`](skills/explainer-video/SKILL.md) | ナレーション付き図解動画（4K・60fps）、字幕、YouTube 用のタイトル・概要欄・サムネイル。台本の尺や動き、試聴箇所も確認できます |
| 意見や記事から問題提起・組織論の動画を作りたい | [`statement-video`](skills/statement-video/SKILL.md) | 反論も検討し、3D の情景と図で考えを伝えるナレーション付き動画（4K・30fps）。台本、字幕、タイトル、概要欄、サムネイル、検査記録 |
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

考察動画のスキルには、架空の会議で「異論なし」が「全員合意」に変わる短い見本と、音声の試聴、場面の抜粋、完成動画の検査に使うスクリプトが入っています。

```bash
npx skills@latest add keimvm/skills --skill statement-video -g
```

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

**自分の意見や記事から考察動画を作る**

```text
$statement-video 添付の記事と私のメモから、会議で黙っていた人を
賛成に数えていいのかを考える動画を作って。私の意見は、
反対が出なかったことと全員の賛成を議事録で書き分けたい、です。
反論も取り上げて、5分ほどの完成動画とサムネイルまで仕上げて。
```

「語りだけ先に聴きたい」「議事録を書き換える場面を抜き出して」「採用した音声のまま、図を直して」とも頼めます。

[初回の準備と ElevenLabs の設定方法](skills/statement-video/references/production.md)を確認してください。Blender、Remotion、FFmpeg と ElevenLabs を使います。新たに音声を作る場面と直前の場面の読み上げ文を ElevenLabs に送信します。API キーなしで試すときは「無音の下書きまで」と指定できます。投稿は行いません。

**本棚で読みかけの記事に戻る方法を比べる**

```text
$shape PC で読みかけた記事の続きを、スマホですぐに読みたい。
今の本棚のコードを見て、どんな仕組みが考えられるか比べて、おすすめを教えて。
```

`shape` は方針の提案までで、実装には着手しません。

資料がある場合は、依頼と一緒に貼り付けるか、ファイルを指定してください。

`html`、`explainer-video`、`statement-video` はスキル名を明示して使います。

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
