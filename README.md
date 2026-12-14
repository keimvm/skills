# skills

AIエージェントとの会話で、考えの整理や説明資料の作成に使えるスキル集です。

## スキル一覧

| スキル | 用途 |
| --- | --- |
| [html](skills/html/SKILL.md) | メモ・調査・計画などを、内容に合う図解や表を使ってPC・スマホで読める単一のHTMLにまとめる |
| [discovery](skills/development/discovery/SKILL.md) | 興味や使いづらさを手がかりに、作ってみたいものや新しい体験、解決の方向を探る |
| [software-design](skills/development/software-design/SKILL.md) | 要求や技術構成を少しずつ決め、変更することと維持することを具体例で確かめる |
| [decision-review](skills/development/decision-review/SKILL.md) | 構想・設計・プロジェクトの現状・PR・リリースを評価し、先に対処することと進めてよい範囲を示す |

## インストール

Node.jsとnpmが利用できる環境で、次のコマンドを実行し、使いたいスキルと利用するエージェントを選びます。

```bash
npx skills@latest add keimvm/skills
```

個別にインストールする場合は、使いたいスキルのコマンドだけを実行します。開発支援の3つはそれぞれ単独で使え、作例も付いています。`html` には、ページのスタイル、参考用のSVG作例、HTMLの仕上げと表示確認に使うスクリプトが含まれます。

```bash
npx skills@latest add keimvm/skills --skill html -g
npx skills@latest add keimvm/skills --skill discovery -g
npx skills@latest add keimvm/skills --skill software-design -g
npx skills@latest add keimvm/skills --skill decision-review -g
```

`-g` は、プロジェクトを問わず使えるようにインストールする指定です。特定のプロジェクトだけで使う場合は、そのディレクトリで `-g` を外して実行します。

## 使い方

Codexでは、会話に `$スキル名` と依頼内容を入力して呼び出します。ほかのエージェントでは、それぞれのスキルの呼び出し方に従ってください。

| スキル | 呼び出し例 |
| --- | --- |
| `html` | `$html この運行案内をHTMLにまとめて。日付をまたぐ運休時間がひと目で分かるように図解して。構図はおまかせします` |
| `discovery` | `$discovery 週末に何か面白いものを作りたい。撮りためた写真で何ができそう？` |
| `software-design` | `$software-design 毎週のタスクの予定日を月曜固定にしたい。まず要求書だけ更新して、設計への影響も教えて` |
| `decision-review` | `$decision-review この設計で進めて大丈夫？ 今決めることと、後回しにできることを教えて` |

対象の文章・資料は、依頼と一緒に貼り付けるか、ファイルを指定してください。`html` の成果物は、ブラウザで直接開ける単一のHTMLファイルです。画面が広いときは本文の行を短めに保ち、図表には横幅を広く使います。目次は広い画面では左側、狭い画面では本文の前に置き、読んでいる節を強調します。

図の構図は、読者に何を読み取ってほしいかに合わせて自由に設計します。たとえば、日付をまたぐ運休時間は24時間の文字盤で、複数の路線の運休時間を比べたいときは共通の時間軸で表せます。希望する表現があれば依頼に添えてください。

図は暖色寄りのグレーと細い線を基調に、一番伝えたい箇所に色を付けます。小さな画面でも読みやすい図は1枚のSVGを使い、文字や経路が見づらくなる図はスマホ用に組み直します。配色はOSのライト／ダークモードに合わせて切り替わります。

既存のHTMLには、`--inject` で同梱のCSSと目次スクリプトを再適用できます。本文の構造やSVGの座標は変わりません。図の構図も変えたい場合は、対象のHTMLを指定して `$html このページの図を描き直して` と依頼してください。要約の横並びや数値列の右揃えには、[html スキルのひな形](skills/html/SKILL.md#skeleton) に合わせてクラスを付けます。

### ソフトウェア開発の相談

3つのスキルの使い分け、設計を少しずつ更新する方法、旧版からの移行は [開発支援スキルの使い方](skills/development/README.md) を参照してください。

## 更新・削除

`-g` でインストールしたスキルの例です。`html` は対象のスキル名に置き換えてください。

```bash
# インストール済みのスキルを最新版へ更新
npx skills@latest update html -g

# スキルを削除
npx skills@latest remove html -g
```

プロジェクト単位で入れた場合は、そのプロジェクトで、更新時は `-g` を `-p` に変更し、削除時は `-g` を外して実行します。

## 関連リンク・クレジット

- [skills CLI](https://github.com/vercel-labs/skills)
- [htmlの移植元](https://github.com/minorun365/html-share)（Apache License 2.0。スキル名を `html` とし、スクリプトのパスをスキル基準に変え、範囲をHTMLファイルの作成と確認までに限定し、ページと図を編集記事風のスタイルに変更）
