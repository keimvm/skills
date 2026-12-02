# skills

AIエージェントとの会話で、考えの整理や説明資料の作成に使えるスキル集です。

## スキル一覧

| スキル | 用途 |
| --- | --- |
| [html](skills/html/SKILL.md) | メモ・調査・比較・計画などを、図を添えた読みやすい単一HTMLのブリーフにまとめる |
| [svg](skills/svg/SKILL.md) | 文章やデータから、仕組み・判断・違いを目で追えるSVG図解を作る |
| [project-plan](skills/project-start/project-plan/SKILL.md) | 対話で企画の骨格を言葉にし、Markdownの企画書 `requirements.md` に残す |
| [repo-workflow](skills/project-start/repo-workflow/SKILL.md) | エージェントに任せる作業の範囲と、変更・検証・ビルド・共有・公開の分け方を対話で設計し、設計文書に残して作業の土台を実装する |
| [software-spec](skills/project-start/software-spec/SKILL.md) | 企画書を出発点に、実装に必要な最小限の要件と技術構成を対話で決め、二つのMarkdownに残す |

## インストール

Node.jsとnpmが利用できる環境で、次のコマンドを実行し、使いたいスキルと利用するエージェントを選びます。

```bash
npx skills@latest add keimvm/skills
```

スキルを指定してインストールする場合は、使いたいスキルのコマンドを実行します。

```bash
npx skills@latest add keimvm/skills --skill html -g
npx skills@latest add keimvm/skills --skill svg -g
npx skills@latest add keimvm/skills --skill project-plan -g
npx skills@latest add keimvm/skills --skill repo-workflow -g
npx skills@latest add keimvm/skills --skill software-spec -g
```

`-g` は、プロジェクトを問わず使えるようにインストールする指定です。特定のプロジェクトだけで使う場合は、そのディレクトリで `-g` を外して実行します。

## 使い方

Codexでは、会話に `$スキル名` と依頼内容を入力して呼び出します。ほかのエージェントでは、それぞれのスキルの呼び出し方に従ってください。

| スキル | 呼び出し例 |
| --- | --- |
| `html` | `$html この調査メモを見やすいHTMLにまとめて` |
| `svg` | `$svg 雨水タンクで水がたまるときと外に流れ出すときの違いを、1枚の図にして` |
| `project-plan` | `$project-plan このアイデアの目的や範囲を整理したい` |
| `repo-workflow` | `$repo-workflow 検証とビルドと公開を分けて、エージェントには実装とコミットまでを任せたい` |
| `software-spec` | `$software-spec docs/requirements.mdから要件と技術構成を詰めたい` |

対象の文章・資料は、依頼と一緒に貼り付けるか、ファイルを指定してください。`html` の成果物は、ブラウザで直接開ける単一のHTMLファイルです。ページと図は `svg` と同じ編集記事風のスタイル（暖色寄りのグレー、細い罫線、強調色1点）で組み、図は内容に応じて線の図か面の図（角丸のタイルを濃淡で塗り分ける図）で描きます。OSのライト／ダークモードの設定に合わせて配色が切り替わり、目次はスクロールに合わせて読んでいる節を強調します。同梱のスクリプトを使うため、Node.jsが必要です。

既存のHTMLを更新するときは、`--inject` で同梱のCSSと目次スクリプトを再適用できます。詳しい手順は [html スキル](skills/html/SKILL.md) に記載しています。

`svg` の成果物は、ブラウザで直接開いたり、記事や資料に挿入したりできるSVGファイルです。細い枠の額に図題・本体・キャプションを収める編集記事風のスタイルで、ライトモードとダークモードの両方に対応します。文字の階層と細い線で構造を見せる線の図を基本にし、全体像や担当の境界、案の対比は、角丸のタイルを同じ配色の濃淡で塗り分ける面の図で描きます。生成例: [記事が公開されるまで](skills/svg/assets/publish-timeline.svg)、[請求書の承認フロー](skills/svg/assets/invoice-flow.svg)、[雨水タンク](skills/svg/assets/tank-overflow.svg)、[自動校正の導入前後](skills/svg/assets/proofing-bars.svg)、[問い合わせに回答が届くまで（面の図）](skills/svg/assets/inquiry-zones.svg)

### 企画から要件定義・作業の土台づくりへ

新しい開発を始めるときは、`project-plan` → `software-spec` → `repo-workflow` の順に使うと、企画の整理から要件・技術構成の決定、作業ルールの整備までを段階的に進められます。それぞれ単体でも使えます。

アイデアを整理するところから始めるなら、まず `project-plan` を呼び出します。一度に一つの問いに答えながら、目的・実現したい状態・範囲・大切にしたいことを整理し、企画書に保存します。ソフトウェア以外の企画にも使えます。

ソフトウェアとして実現するための要件と技術構成を決めたいときは、`software-spec` を呼び出します。企画書を踏まえ、選択肢と推奨理由を確認しながら一つずつ決め、要件と技術構成を二つの文書に残します。すでに企画書があれば `software-spec` から始められ、企画書がない場合は会話の内容から始めるか先に `project-plan` を使うかを選べます。実装は、文書ができた後に別途依頼してください。

続けて開発の進め方やエージェントの作業範囲を整えたいとき、または既存のリポジトリで重いテスト・ビルドや複雑なコマンドを見直したいときは、`repo-workflow` を呼び出します。企画・仕様文書や既存の設定を読み、「変更」「検証」「ビルド」「共有」「公開」の五つの操作について、エージェントが普段行う範囲と指示したときだけ行う操作、各コマンドの分け方を一つずつ決めます。言語やツール、ホスティングは問いません。設計文書を保存した後、実装に進むことを確認すると、日常の手順正本（`AGENTS.md` など）・スクリプト・自動化の設定など作業の土台を整え、合意したルールに沿ってコミットします（アプリ本体の実装や、共有・手元以外への公開は別途指示するまで行いません）。

いずれも途中で「ここまでを保存して」と頼めます。未確認・案・未検証・未決事項は決まったことと区別して残し、下流の対話で上流の企画や仕様が変わったときは元の文書も合わせて更新します。保存先を指定しなければ、既存の文書配置に合わせ、配置が決まっていない場合は次の場所に保存します。

| スキル | 標準の出力先 |
| --- | --- |
| `project-plan` | `docs/requirements.md` |
| `software-spec` | `docs/software-requirements.md`、`docs/software-stack.md` |
| `repo-workflow` | `docs/repo-workflow.md`（確認後、`AGENTS.md` やスクリプト等の土台を実装） |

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
