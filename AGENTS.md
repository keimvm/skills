# リポジトリの管理方針

## 概要

個人用の Agent Skills 集。成果物は `skills/<skill-name>/SKILL.md`（グループ化したものは `skills/<group>/<skill-name>/SKILL.md`）とその補助ファイルで、共通のビルド・テスト・lint のツールチェーンはない。配布・インストール方法は [README.md](README.md) を参照する。

README はスキルの利用者向けとし、用途・インストール・呼び出し方・更新・削除を案内する。スキルの作成・保守・検証に関する手順は、このファイルにまとめる。

## スキルの作成・編集

- 応答・ドキュメント・スキル本文は日本語を基本とする。識別子・ファイル名・コマンドは英語のまま扱う。
- スキルは `skills/<skill-name>/SKILL.md` に配置する。開発支援スキルは `skills/development/<skill-name>/SKILL.md` に置く。`skills` CLI は入れ子のディレクトリも検出するため、インストール時のスキル名は変わらない。
- YAML frontmatter に `name` と `description` を記述する。
  - `name` はディレクトリ名と一致させ、英小文字・数字・ハイフンで 64 文字以内にする。先頭・末尾・連続のハイフンは使わない。
  - `description` は空にせず、用途と使用場面を 1024 文字以内で記述する。
- スキル本文は簡潔にし、必要な手順と期待する出力を記述する。
- 補足ファイルや依存ツールは、必要になった時点で追加する。補足資料や実行スクリプトはスキル配下の `references/`、`scripts/`、`assets/` などに置き、`SKILL.md` から参照する。
- スキルの追加・変更・改名・削除時は、README の「スキル一覧」「インストール」「使い方」も更新する。インストール例の `--skill <name> -g` と呼び出し例も揃える。`development` 配下のスキルは `skills/development/README.md` も更新する。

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

- `html`、`explainer-video`、`create-video` には `disable-model-invocation: true` を付け、ユーザーが明示的に呼んだときだけ起動する前提にする。両動画スキルは Codex 向けの `agents/openai.yaml` でも `policy.allow_implicit_invocation` を `false` にする。
- `shape` は実装前の構想や設計案を比較する相談で自動呼び出しも許可する。通常の実装・修正・テスト・コードレビューだけの依頼を対象にせず、実装には着手しない。
- 各スキルは単体でインストールでき、他スキルの実行や工程順序を前提にしない。開発支援スキルの使い方と依頼例は `skills/development/README.md` にまとめ、ルートの README からリンクする。

## shape スキルの保守

- 相談の目的、利用者が大切にすること、判断の原則、実行を許された範囲を明確にする。合意と保留を書き分ける方針を保ち、考え方や回答の組み立ては状況に応じてモデルに委ねる。
- 指示を足す前に、防ぎたい失敗を具体化し、既存の記述で十分かを確かめる。作例の形式や提案数を一律の決まりにしない。
- モデルや指示を見直すときは、[比較用の相談例](tests/development.md) で自動選択と回答の質を分けて確かめる。指示を減らしても判断の質と依頼範囲を守れるなら、不要な指示を削る。

## html スキルの保守

- 本文・`description`・補助ファイルは移植元に合わせて英語のまま保つ（作例内の日本語ラベル・キャプションを除く）。「日本語を基本とする」の例外とする。
- `SKILL.md` 先頭の Apache License 2.0 の表記と改変した旨のコメント（minorun365/html-share 由来）は削除しない。詳細な変更履歴は Git に任せ、コメントは簡潔に保つ。
- `SKILL.md` には文章・構成の判断基準と下書き・更新の手順を置く。ページの骨組みは `scripts/new-page.mjs`、下書きの組み立ては `scripts/build-page.mjs`、既存 HTML の再計算は `scripts/refresh.mjs` と `scripts/computed.mjs` で管理する。元の下書きがなくても更新できるよう、再計算に必要なデータは HTML 内に保持する。
- 図の共通の決まりは `references/figures.md`、構図の型ごとの寸法は各作例（`assets/examples/*.html`）の冒頭コメントに置き、同じ内容を複数のファイルに書かない。
- ブラウザでの表示確認は `assets/render-checks.js` にまとめる。`new-page.mjs --inject --checks` でページに一時的に埋め込み、`--checks` なしの `--inject` で取り除く。
- `scripts/` や `assets/` のスクリプトを変えたら、ルートで `node --test tests/*.test.mjs` を実行する。表示や操作の回帰テストは `node tests/html-browser.mjs` で別に実行する。内部で `macvm run` を呼び、共有 VM の WebKit で確認する。

## explainer-video スキルの保守

- ナレーションを時間軸にし、台本の合図から図の時刻を決める方針を保つ。図には動画の先頭からの時刻やフレーム番号を直接書かせない。`timeline.json` の時刻は秒で持ち、コマ数は書き出すときに決める。
- 作り方の手順は `SKILL.md`、絵・色・動き・音の決まりは `references/craft.md`、タイトル・概要欄・サムネイルの決まりは `references/youtube.md` に書き、同じ内容を複数のファイルに書かない。
- `assets/template/` はそのまま動く短い見本を兼ねる。変えたら `new-video.mjs` で別フォルダに作り、`npm run voice`、`npm run typecheck`、`npm run storyboard`、`npm run stills`、`npm run draft`、`npm run youtube`、`npm run render` を通す。静止画と、動きのある合図の `npm run motion`、`out/thumbnail.png`、`out/listing.png` を開いて見る。
- 完成見本は `new-video.mjs <作成先> --example=ticket` で共通部分と組み合わせて確認する。`assets/examples/ticket/src/stages/ticket/world.ts` の `ACTS` は、場面ごとに誰が買えるかを決めている。成功と失敗の人数は実際に届く割合に近づけ、台本や流れの時刻を変えたら、画面の成否が話と合っているかを見直す。
- Remotion の各パッケージは同じ版に固定し、まとめて上げる。
- 道具の料金と規約は `references/tools.md`、YouTube の仕様は `references/youtube.md` だけに書き、確認した年月を添える。YouTube の上限を見直したら、`scripts/youtube.mjs` の定数もそろえる。
- 作成スクリプト、テンプレートの `scripts/`、`src/components/traffic.ts`、`src/components/sound.ts`、完成見本の `world.ts` を変えたら、ルートで `node --test tests/*.test.mjs` を実行する（Node.js 22.18 以降）。

## create-video スキルの保守

- 参考動画に合わせて表現を選べるようにする。合図は場面内の発話に合わせ、字幕・動作・図の変化は `src/motion.mjs` の `stateAt` と描画側で共有する。
- 見本の検証には、別フォルダに作成したプロジェクトで `npm install`、`npm run check`、`npm run draft -- --silent` を使える。合図の前後は `out/preview/storyboard/` の連続画像で確認する。実際の音声合成と、外部送信しない模擬応答での検証は分けて報告する。
- 試写コメントの区間は両端を `inspect` と同じ「場面.合図 + コマ数」で持つ。`scripts/review*` を変えたら、ブラウザ用とチャット用で、区間選択、囲み、コピー、`feedback.json` を加えた再試作、修正箇所の連続再生、判定を確認する。分割・連結後も本編の時刻と合図が保たれることを確認し、納品先に指摘を残さない。
- ルートの `node --test tests/*.test.mjs` で台本、時刻、キャッシュを確認する。音声のテストは FFmpeg があれば模擬応答で実行できる。
- YouTube の登録・照合は `node --test tests/create-video-youtube*.test.mjs` で確認できる。Google と YouTube には模擬応答を使い、実際のキーチェーンやチャンネルに触れない。登録済みの作品を検証するときは [再送しない `verify`](skills/create-video/references/youtube.md#登録後の自動検証) を使い、模擬テストと実際の照合を分けて報告する。

## 変更後の確認

ルートで以下を実行し、対象スキルの名前と説明が表示されること、差分に空白エラーがないことを確認する。

```bash
npx skills@latest add . --list
git diff --check
```

ステージ済みの変更には `git diff --cached --check` を使う。
