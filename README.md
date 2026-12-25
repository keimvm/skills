# AI エージェント向けスキル集

Codex などの AI エージェントで、図解資料を作ったり、ソフトウェア開発の相談をしたり、サブエージェントに作業を分担させたりできます。**必要なスキルだけをインストールできます。**

## スキル一覧

| やりたいこと | スキル | 得られるもの |
| --- | --- | --- |
| メモや調査結果を図解したい | [`html`](skills/html/SKILL.md) | PC やスマホで読める 1 つの HTML ファイル |
| 技術や仕組みの解説動画を作りたい | [`explainer-video`](skills/explainer-video/SKILL.md) | ナレーション・効果音付きの図解動画（4K・60fps の mp4）と字幕ファイル、YouTube に載せるタイトル・概要欄・サムネイル |
| 実装前に複数の案を比べて方針を絞りたい | [`shape`](skills/development/shape/SKILL.md) | 各案の得失、推奨案とその理由、推奨が変わる条件 |
| 調査や実装をサブエージェントに分担させたい | [`swarm`](skills/development/swarm/SKILL.md) | メイン会話で各担当の成果を確認し、統合した結果 |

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

```bash
npx skills@latest add keimvm/skills --skill html -g
```

```bash
npx skills@latest add keimvm/skills --skill explainer-video -g
```

```bash
npx skills@latest add keimvm/skills --skill shape -g
```

```bash
npx skills@latest add keimvm/skills --skill swarm -g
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

Codex のチャットに **`$スキル名` と依頼内容**を入力します。Claude Code では `/swarm` のようにスキル名の前に `/` を付けます。以下の例はどれも単独で試せます。

**身近な操作から技術の仕組みを学ぶ**

```text
$html 「Google でログイン」を押すと、裏側で何が起きてるの？
画面の動きとデータの流れを、初心者向けに図解付きの HTML にまとめて。
```

**仕組みの解説動画を作る**

```text
$explainer-video ロードバランサーがなぜ必要なのかを、
初心者向けの 3 分の解説動画にして。
```

できあがった動画について「サムネイルの言葉を変えて」「タイトルの別案を出して」のように、続けて頼むこともできます。YouTube への投稿は自分で行います。

声の合成に [VOICEVOX](https://voicevox.hiroshiba.jp/)（無料）を使うので、先に起動しておいてください。映像を作る Remotion は個人や 3 人以下の会社なら無料です。同梱の見本は、ロードバランサーの役割をチケット購入の例でたどる約 1 分 40 秒の動画です。[道具と利用条件の詳細](skills/explainer-video/references/tools.md)

**本棚で読みかけの記事に戻る方法を比べる**

```text
$shape PC で読みかけた記事の続きを、スマホですぐに読みたい。
今の本棚のコードを見て、どんな仕組みが考えられるか比べて、おすすめを教えて。
```

`shape` は方針の提案までで、実装には着手しません。

**本棚の検索機能の実装とテストを分担する**

```text
$swarm 本棚の記事をタイトルと本文で検索できるようにして。
PC とスマホの両方で、検索結果から記事を開けることも確認して。
```

資料がある場合は、依頼と一緒に貼り付けるか、ファイルを指定してください。

`html` と `swarm` はスキル名を明示して使います。`swarm` にはサブエージェントを呼び出せる環境が必要です。

`explainer-video` と `shape` は自動選択に対応したエージェントなら依頼内容だけでも使えます。通常の実装・修正・テスト・コードレビューは、スキル名を付けずにそのまま依頼できます。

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
