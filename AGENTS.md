# リポジトリの管理方針

## 概要

個人用の Agent Skills 集。成果物は `skills/<skill-name>/SKILL.md`（グループ化したものは `skills/<group>/<skill-name>/SKILL.md`）とその補助ファイルで、共通のビルド・テスト・lint のツールチェーンはない。配布・インストール方法は [README.md](README.md) を参照する。

README はスキルの利用者向けとし、用途・インストール・呼び出し方・更新・削除を案内する。スキルの作成・保守・検証に関する手順は、このファイルにまとめる。

## スキルの作成・編集

- 応答・ドキュメント・スキル本文は日本語を基本とする。識別子・ファイル名・コマンドは英語のまま扱う。
- スキルは `skills/<skill-name>/SKILL.md` に配置する。ソフトウェア開発の要求整理・設計・変更・判断を支援するスキル（`requirements-design`、`system-design`、`change-brief`、`decision-review`）は `skills/development/<skill-name>/SKILL.md` にまとめる。`skills` CLI は入れ子のディレクトリも検出するため、インストール時のスキル名は変わらない。
- YAML frontmatter に `name` と `description` を記述する。
  - `name` はディレクトリ名と一致させ、英小文字・数字・ハイフンで 64 文字以内にする。先頭・末尾・連続のハイフンは使わない。
  - `description` は空にせず、用途と使用場面を 1024 文字以内で記述する。
- スキル本文は簡潔にし、必要な手順と期待する出力を記述する。
- 補足ファイルや依存ツールは、必要になった時点で追加する。補足資料や実行スクリプトはスキル配下の `references/`、`scripts/`、`assets/` などに置き、`SKILL.md` から参照する。
- スキルの追加・変更・改名・削除時は、README の「スキル一覧」「インストール」「使い方」も更新する。インストール例の `--skill <name> -g` と呼び出し例も揃える。

新規スキルは、以下をひな形に `skills/<skill-name>/SKILL.md` を作成する。frontmatter の詳細は [Agent Skills仕様](https://agentskills.io/specification) を参照する。

```markdown
---
name: my-skill
description: このスキルで何を行い、どのような依頼で使うか。
---

# スキル名

エージェントが従う手順と、期待する出力を記述する。
```

## 呼び出しとスキル間の連携

- `html` と `svg` には `disable-model-invocation: true` を付け、ユーザーが明示的に呼んだときだけ起動する前提にする。
- `development` 配下の4スキル（`requirements-design`、`system-design`、`change-brief`、`decision-review`）は自動呼び出しも許可する（`SKILL.md` に `disable-model-invocation: true` を付けず、`agents/openai.yaml` も `allow_implicit_invocation: true` とする）。
- `development` 配下の4スキルはそれぞれ独立して単体でも組み合わせて使え、他スキルの実行や厳密な工程順序を前提にしない。既存の文書構成・Issue・PR（新規の既定候補は `docs/requirements.md`・`docs/design.md`）を正本として扱い、判断・文書作成を支援する（実装・設定変更・外部投稿・承認・マージ・デプロイ自体は別途依頼された範囲で行う）。

## html スキルの保守

- 本文・`description`・補助ファイルは移植元に合わせて英語のまま保つ（作例内の日本語ラベル・キャプションを除く）。「日本語を基本とする」の例外とする。
- `SKILL.md` 先頭の Apache License 2.0 の表記と改変した旨のコメント（minorun365/html-share 由来）は削除しない。詳細な変更履歴は Git に任せ、コメントは簡潔に保つ。
- ページと図の見た目は `svg` スキルに合わせる。`skills/svg/references/style.md` のトークン・クラス・構図の型や `skills/svg/assets/` の作例を変えたら、`skills/html/assets/brief.css`・`skills/html/references/figures.md`・`skills/html/assets/examples/` も見直す。`html` は単体でもインストールされるため、`svg` のファイルを参照せず内容を写して持つ。ただし図の額は `html` だけ本文から離すため、紙面より一段明るい面（`--raised`）と `--line` の枠にしている。`svg` の額（`.plate`）を写すときもこの差は残す。
- 読み込む量を抑えるため、`SKILL.md` にはページの骨組みと文章・構成の決まりだけを置く。図の共通の決まりは `references/figures.md`、構図の型ごとの寸法は各作例（`assets/examples/*.html`）の冒頭コメントに置き、同じ内容を複数のファイルに書かない。
- ブラウザでの表示確認は `assets/render-checks.js` にまとめる。`new-page.mjs --inject --checks` でページに一時的に埋め込み、`--checks` なしの `--inject` で取り除く。
- `scripts/` や `assets/` のスクリプトを変えたら、ルートで `node --test tests/` を実行する。

## 変更後の確認

ルートで以下を実行し、対象スキルの名前と説明が表示されること、差分に空白エラーがないことを確認する。

```bash
npx skills@latest add . --list
git diff --check
```

ステージ済みの変更には `git diff --cached --check` を使う。
