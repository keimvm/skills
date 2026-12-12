# skills

AIエージェントとの会話で、考えの整理や説明資料の作成に使えるスキル集です。

## スキル一覧

| スキル | 用途 |
| --- | --- |
| [html](skills/html/SKILL.md) | メモ・調査・計画などを、内容に合う図解や表を使ってPC・スマホで読める単一のHTMLにまとめる |
| [requirements-design](skills/development/requirements-design/SKILL.md) | 新規プロダクトやシステム全体について、目的・利用者・範囲・受け入れ条件を簡潔な要求文書に整理する |
| [system-design](skills/development/system-design/SKILL.md) | 要求と既存構成をもとに、技術スタックと選定理由、検証・リリース・復旧の方針を簡潔な設計書にまとめる |
| [change-brief](skills/development/change-brief/SKILL.md) | 既存システムへの機能追加・不具合修正・改善を、変更範囲と受け入れ条件が明確な作業依頼にまとめる |
| [decision-review](skills/development/decision-review/SKILL.md) | 設計案・変更・PR・リリースの根拠と影響を確かめ、推奨・未確認事項・次の確認方法を整理する |

## インストール

Node.jsとnpmが利用できる環境で、次のコマンドを実行し、使いたいスキルと利用するエージェントを選びます。

```bash
npx skills@latest add keimvm/skills
```

スキルを指定してインストールする場合は、使いたいスキルのコマンドを実行します。`html` には、ページのスタイル、参考用のSVG作例、HTMLの仕上げと表示確認に使うスクリプトが含まれます。

```bash
npx skills@latest add keimvm/skills --skill html -g
npx skills@latest add keimvm/skills --skill requirements-design -g
npx skills@latest add keimvm/skills --skill system-design -g
npx skills@latest add keimvm/skills --skill change-brief -g
npx skills@latest add keimvm/skills --skill decision-review -g
```

`-g` は、プロジェクトを問わず使えるようにインストールする指定です。特定のプロジェクトだけで使う場合は、そのディレクトリで `-g` を外して実行します。

## 使い方

Codexでは、会話に `$スキル名` と依頼内容を入力して呼び出します。ほかのエージェントでは、それぞれのスキルの呼び出し方に従ってください。

| スキル | 呼び出し例 |
| --- | --- |
| `html` | `$html この運行案内をHTMLにまとめて。日付をまたぐ運休時間がひと目で分かるように図解して。構図はおまかせします` |
| `requirements-design` | `$requirements-design このアイデアの目的・範囲・受け入れ条件を整理して` |
| `system-design` | `$system-design この要求と既存構成を踏まえて技術スタックを選び、主要な処理の流れと検証・運用の方針を短い設計書にまとめて` |
| `change-brief` | `$change-brief この機能追加を既存コードに照らして、変更範囲と受け入れ条件が明確な作業依頼にして` |
| `decision-review` | `$decision-review このPRをマージしてよいか判断するための材料を整理して` |

対象の文章・資料は、依頼と一緒に貼り付けるか、ファイルを指定してください。`html` の成果物は、ブラウザで直接開ける単一のHTMLファイルです。画面が広いときは本文の行を短めに保ち、図表には横幅を広く使います。目次は広い画面では左側、狭い画面では本文の前に置き、読んでいる節を強調します。

図の構図は、読者に何を読み取ってほしいかに合わせて自由に設計します。たとえば、日付をまたぐ運休時間は24時間の文字盤で、複数の路線の運休時間を比べたいときは共通の時間軸で表せます。希望する表現があれば依頼に添えてください。

図は暖色寄りのグレーと細い線を基調に、一番伝えたい箇所に色を付けます。小さな画面でも読みやすい図は1枚のSVGを使い、文字や経路が見づらくなる図はスマホ用に組み直します。配色はOSのライト／ダークモードに合わせて切り替わります。

既存のHTMLには、`--inject` で同梱のCSSと目次スクリプトを再適用できます。本文の構造やSVGの座標は変わりません。図の構図も変えたい場合は、対象のHTMLを指定して `$html このページの図を描き直して` と依頼してください。要約の横並びや数値列の右揃えには、[html スキルのひな形](skills/html/SKILL.md#skeleton) に合わせてクラスを付けます。

### ソフトウェア開発の要求整理・設計・変更・判断

`requirements-design`、`system-design`、`change-brief`、`decision-review` は、要求整理・設計・個別変更の具体化・意思決定を支援する独立した4つのスキルです。使い分け、自動で起動するかどうか、成果物の管理先は [development/README.md](skills/development/README.md) を参照してください。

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
