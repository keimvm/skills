# AI エージェント向けスキル集

Codex などの AI エージェントで、図解資料を作ったり、ソフトウェア開発の相談をしたり、サブエージェントに作業を分担させたりできます。**必要なスキルだけをインストールできます。**

## スキル一覧

| やりたいこと | スキル | 得られるもの |
| --- | --- | --- |
| メモや調査結果を図解したい | [`html`](skills/html/SKILL.md) | PC やスマホで読める 1 つの HTML ファイル |
| 作りたいものや別の解決策を探したい | [`discovery`](skills/development/discovery/SKILL.md) | 具体的な案と、手軽に試す方法 |
| 仕様や使う技術を決めたい | [`software-design`](skills/development/software-design/SKILL.md) | 設計案とその理由、動作の確認方法 |
| 今の案で進めてよいか知りたい | [`decision-review`](skills/development/decision-review/SKILL.md) | 推奨と根拠、懸念がある場合は進められる条件 |
| 調査や実装をサブエージェントに分担させたい | [`swarm`](skills/swarm/SKILL.md) | メイン会話で各担当の成果を確認し、統合した結果 |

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

使いたいスキルのコマンドだけを実行してください。例えば、今の案を評価するなら `decision-review` だけで始められます。

```bash
npx skills@latest add keimvm/skills --skill html -g
```

```bash
npx skills@latest add keimvm/skills --skill discovery -g
```

```bash
npx skills@latest add keimvm/skills --skill software-design -g
```

```bash
npx skills@latest add keimvm/skills --skill decision-review -g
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

**たまった記事を読み返す方法を探す**

```text
$discovery AI に作ってもらった解説記事、一度読んで終わりだともったいない。
つい読み返したくなるような仕組み、何か作れないかな？
```

**自分用の本棚に記事を追加する手順を決める**

```text
$software-design PC とスマホで使える、自分用の本棚を作りたい。
まずは AI が作った HTML の記事を本棚に追加する流れから、一つずつ決めよう。
```

**機能を盛り込みすぎていないか確かめる**

```text
$decision-review 自分用の本棚に記事が 50 本くらいある。
内容は覚えていてもタイトルが出てこないことが多いんだけど、
フォルダ、タグ、全文検索を一度に入れる案、どう思う？
```

**本棚の検索機能の実装とテストを分担する**

```text
$swarm 本棚の記事をタイトルと本文で検索できるようにして。
PC とスマホの両方で、検索結果から記事を開けることも確認して。
```

資料がある場合は、依頼と一緒に貼り付けるか、ファイルを指定してください。

`html` と `swarm` はスキル名を明示して使います。`swarm` にはサブエージェントを呼び出せる環境が必要です。

開発支援の 3 つは、自動選択に対応したエージェントなら相談内容だけでも使えます。通常の実装・修正・テスト・コードレビューは、スキル名を付けずにそのまま依頼できます。

[開発支援スキルの使い方と返答例を見る →](skills/development/README.md)

## 更新・削除

`html` を対象のスキル名に置き換えてください。プロジェクト単位で入れた場合は、そのフォルダで実行します。

| 操作 | 全プロジェクト共通 | このプロジェクトだけ |
| --- | --- | --- |
| 更新 | `npx skills@latest update html -g` | `npx skills@latest update html -p` |
| 削除 | `npx skills@latest remove html -g` | `npx skills@latest remove html` |

## 関連リンク・クレジット

- [skills CLI](https://github.com/vercel-labs/skills)
- [html の移植元「HTML共有くん」](https://github.com/minorun365/html-share)（Apache License 2.0）。スキル名とスクリプトの参照先を変更し、機能をローカルでの HTML 作成・確認に絞り、ページと図のデザインを変更しています。
