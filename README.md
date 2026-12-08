# skills

AIエージェントとの会話で、考えの整理や説明資料の作成に使えるスキル集です。

## スキル一覧

| スキル | 用途 |
| --- | --- |
| [html](skills/html/SKILL.md) | メモ・調査・比較・計画などを、図を添えた読みやすい単一HTMLのブリーフにまとめる |
| [svg](skills/svg/SKILL.md) | 文章やデータから、仕組み・判断・違いを目で追えるSVG図解を作る |
| [requirements-design](skills/development/requirements-design/SKILL.md) | 新規プロダクトやシステム全体について、目的・利用者・範囲・受け入れ条件を簡潔な要求文書に整理する |
| [system-design](skills/development/system-design/SKILL.md) | 要求と既存構成をもとに、技術スタックと選定理由、検証・リリース・復旧の方針を簡潔な設計書にまとめる |
| [change-brief](skills/development/change-brief/SKILL.md) | 既存システムへの機能追加・不具合修正・改善を、変更範囲と受け入れ条件が明確な作業依頼にまとめる |
| [decision-review](skills/development/decision-review/SKILL.md) | 設計案・変更・PR・リリースの根拠と影響を確かめ、推奨・未確認事項・次の確認方法を整理する |

## インストール

Node.jsとnpmが利用できる環境で、次のコマンドを実行し、使いたいスキルと利用するエージェントを選びます。

```bash
npx skills@latest add keimvm/skills
```

スキルを指定してインストールする場合は、使いたいスキルのコマンドを実行します。

```bash
npx skills@latest add keimvm/skills --skill html -g
npx skills@latest add keimvm/skills --skill svg -g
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
| `html` | `$html この調査メモを見やすいHTMLにまとめて` |
| `svg` | `$svg 雨水タンクで水がたまるときと外に流れ出すときの違いを、1枚の図にして` |
| `requirements-design` | `$requirements-design このアイデアの目的・範囲・受け入れ条件を整理して` |
| `system-design` | `$system-design この要求と既存構成を踏まえて技術スタックを選び、主要な処理の流れと検証・運用の方針を短い設計書にまとめて` |
| `change-brief` | `$change-brief この機能追加を既存コードに照らして、変更範囲と受け入れ条件が明確な作業依頼にして` |
| `decision-review` | `$decision-review このPRをマージしてよいか判断するための材料を整理して` |

対象の文章・資料は、依頼と一緒に貼り付けるか、ファイルを指定してください。`html` の成果物は、ブラウザで直接開ける単一のHTMLファイルです。ページと図は `svg` と同じ編集記事風のスタイル（暖色寄りのグレー、細い罫線、強調色1点）で組み、図は内容に応じて線の図か面の図（角丸のタイルを濃淡で塗り分ける図）で描きます。OSのライト／ダークモードの設定に合わせて配色が切り替わり、目次はスクロールに合わせて読んでいる節を強調します。同梱のスクリプトを使うため、Node.jsが必要です。

既存のHTMLを更新するときは、`--inject` で同梱のCSSと目次スクリプトを再適用できます。詳しい手順は [html スキル](skills/html/SKILL.md) に記載しています。

`svg` の成果物は、ブラウザで直接開いたり、記事や資料に挿入したりできるSVGファイルです。細い枠の額に図題・本体・キャプションを収める編集記事風のスタイルで、ライトモードとダークモードの両方に対応します。文字の階層と細い線で構造を見せる線の図を基本にし、全体像や担当の境界、案の対比は、角丸のタイルを同じ配色の濃淡で塗り分ける面の図で描きます。生成例: [記事が公開されるまで](skills/svg/assets/publish-timeline.svg)、[請求書の承認フロー](skills/svg/assets/invoice-flow.svg)、[雨水タンク](skills/svg/assets/tank-overflow.svg)、[自動校正の導入前後](skills/svg/assets/proofing-bars.svg)、[問い合わせに回答が届くまで（面の図）](skills/svg/assets/inquiry-zones.svg)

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
- [htmlの移植元](https://github.com/minorun365/html-share)（Apache License 2.0。スキル名を `html` とし、スクリプトのパスをスキル基準に変え、範囲をHTMLファイルの作成と確認までに限定し、ページと図のスタイルを `svg` に合わせて変更）
