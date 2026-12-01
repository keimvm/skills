# 図のスタイル

[claude.dev の記事](https://claude.dev/blog/solving-code-review-at-anthropic/)のインラインSVG（図A〜D）を元にした、編集記事向けのスタイル。箱と色で飾らず、文字の階層・細い線・小さな印・余白で構造を見せる。掲載先にブランドやデザインの指定があれば、トークンの値を差し替え、部品と考え方はそのまま使う。

## 原則

- 文字を主役にする。工程や項目は箱で囲まず、小さな印と太字のラベルで示す。囲みが必要なのは、層や領域そのものが意味を持つときだけにする。
- 線はすべて 1px、`fill="none"`、角と端は丸める。矢印は `marker` を使わず、線の終点に開いた山形を別の `path` で描く。
- 色は暖色寄りのグレーの濃淡で組み、強調色は図の答えにあたる1つの概念（人の判断、変更後の値、結論の経路など）だけに使う。物質や系列の区別にどうしても色相が要るときだけ、副色を薄く足す。
- 印には背景色の縁取り（ハロー）を付け、背後の線を印の手前で切る。線は印より先に描く。
- 座標は整数か `.5` にそろえる。1px の水平・垂直線は `.5` に置くとにじまない。

## トークン

`<svg>` に図ごとに一意な `id` を付け、トークンとクラスをその `id` で囲う。単体ファイルでも、インラインで同じページに複数並べても衝突しない。ダークモードは `prefers-color-scheme` で切り替える。

```xml
<style>
  #fig-id { --bg:#faf9f5; --wash:#f1efe8; --ink:#141413; --ink-2:#4c4b45; --muted:#65645e; --mark:#3d3d3a; --base:#8e8c87; --line:#14141338; --line-soft:#1414131c; --focal:#c15f3c; --hue-2:#4f70a0; }
  @media (prefers-color-scheme: dark) {
    #fig-id { --bg:#141413; --wash:#1c1c1a; --ink:#faf9f5; --ink-2:#b0aea5; --muted:#8f8e87; --mark:#d1cfc5; --base:#73716c; --line:#faf9f529; --line-soft:#faf9f517; --focal:#d97757; --hue-2:#7191c0; }
  }
  #fig-id text { font-family: system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; }
  #fig-id .mono { font-family: ui-monospace, "SF Mono", Menlo, monospace; }
  #fig-id .ground { fill: var(--bg); }
  #fig-id .title { font-size: 16px; font-weight: 500; fill: var(--ink); }
  #fig-id .label { font-size: 14px; font-weight: 500; fill: var(--ink); }
  #fig-id .note { font-size: 13px; fill: var(--ink-2); }
  #fig-id .sub { font-size: 12.5px; fill: var(--muted); }
  #fig-id .eyebrow { font-size: 11px; font-weight: 500; letter-spacing: .08em; fill: var(--ink-2); }
  #fig-id .focal-text { font-weight: 500; fill: var(--focal); }
  #fig-id .wire { fill: none; stroke: var(--muted); stroke-width: 1; stroke-linejoin: round; stroke-linecap: round; }
  #fig-id .rule { fill: none; stroke: var(--line-soft); stroke-width: 1; }
  #fig-id .node { fill: var(--mark); stroke: var(--bg); stroke-width: 2; }
  #fig-id .node-focal { fill: var(--focal); stroke: var(--bg); stroke-width: 2; }
</style>
```

| トークン | 用途 |
| --- | --- |
| `--bg` | 背景。ハローの色にも使う |
| `--wash` | 領域や層のごく薄い塗り |
| `--ink` / `--ink-2` | 主ラベル / 説明文、凡例、条件 |
| `--muted` | 補足文、矢印、配線 |
| `--mark` | 通常の印、物の輪郭 |
| `--base` | 比較の基準側（変更前など）の棒や印 |
| `--line` / `--line-soft` | 軸・背骨の線 / 区切り線、層の塗り |
| `--focal` | 強調。1つの図で1つの概念だけ |
| `--hue-2` | 任意の副色。水や第2系列などに `fill-opacity: .16` 程度で使う |

使わないトークンとクラスは消してよい。グラデーション、影、フィルタ、角丸の箱、太い枠線は使わない。

## 文字

| 役割 | サイズ・太さ | 色 |
| --- | --- | --- |
| 図題（単体ファイルのみ） | 16px / 500 | `--ink` |
| 主ラベル（工程名、項目名） | 14px / 500 | `--ink` |
| 説明文、条件、凡例、キャプション | 13px / 400 | `--ink-2` |
| 補足（ラベルの下の一行） | 12.5px / 400 | `--muted` |
| 区分見出し | 11px / 500、字間 .08em | `--ink-2` |
| 強調する値・条件 | 本来のサイズ / 500 | `--focal` |

- 英字の区分見出しは `.mono` の大文字にする（例: `BEFORE MERGE`）。日本語の区分見出しは等幅にせず、12px / 500、字間 .04em にする。
- 主ラベルの下に補足を置くときは、ベースラインを 17.5〜18px 下げる。説明文を折り返すときの行送りは 17px。
- 文字幅は、和文を 1em、英数字を 0.55〜0.6em で見積もる。14px の和文8文字なら約 112px。線や隣の要素との間は 10px 以上空ける。
- `<text>` は1行ずつ置き、折り返しは手で決める。テキストを `textLength` で伸縮させない。

## 部品

**印（ノード）** 半径 5.5 の円。判断・例外など種類の違う工程は、中心から頂点まで 8 のひし形にする。文字は印の中心から 14px 右に置き、ベースラインを中心より 4.5px 下げる。

```xml
<circle class="node" cx="30" cy="104" r="5.5"/>
<text class="label" x="44" y="108.5">請求書を受領</text>
<text class="sub" x="44" y="126">PDFから項目を読み取る</text>
<polygon class="node-focal" points="340,226 348,234 340,242 332,234"/>
```

**矢印** 線は次の印の中心から 10px 手前、または文字の端から 10〜14px 手前で止める。終点に、腕 4px・幅 7px の山形を描く。

```xml
<path class="wire" d="M30 114 L30 160"/>
<path class="wire" d="M26.5 156 L30 160 L33.5 156"/>  <!-- 下向き -->
<path class="wire" d="M243 36.5 L247 40 L243 43.5"/>  <!-- 右向き -->
```

折れ線は直角で曲げ、`L` で角を作る（`stroke-linejoin: round` で角が丸まる）。戻りの経路は図の外周を回し、経路の途中に何を戻すのかを 13px の文字で添える。経路の条件は、その線の上か横に置く。

**背骨と状態の印** 時系列や工程の一覧は、左端に `--line` の縦線を通し、各行の印を線の上に重ねる。完了は `--muted` の輪郭円の中にチェック、人の判断は `--focal` のひし形、というように印の形で種類を区別し、図の下に凡例を置く。

**区分** 区分見出しの上に、前の区分から 24〜40px の余白を取る。区切り線が必要なら `.rule` を図の幅いっぱいに引く。

**棒（前後比較）** 高さ 14px、角丸なし、ゼロ起点。比較する2本は 6px 空けて縦に並べ、基準側は `--base`、強調側は `--focal` にする。値は棒の端から 8px 右に置き、基準側は 400 の `--ink-2`、強調側は 500 の `--ink`。指標ごとに主ラベルを上に置き、指標の間を `.rule` で区切る。

```xml
<text class="label" x="2" y="14">1回の修正で通過</text>
<rect x="2" y="26" width="234" height="14" style="fill:var(--base)"/>
<text class="note" x="244" y="37">65%</text>
<rect x="2" y="46" width="280.8" height="14" style="fill:var(--focal)"/>
<text class="label" x="290.8" y="57">78%</text>
```

**凡例** 図の下端に横一列で置く。見本は図中の印そのもの、または 10px の正方形。見本から 14〜16px 右に 13px の `--ink-2` で書き、次の項目まで 24px 以上空ける。

**破線・薄い線** `stroke-dasharray="3 3"` は基準の高さ、通り抜ける経路、待機など、実線と意味が違うものだけに使う。副次的な経路は `opacity: .55` で下げる。

**層・領域** 層は `--line-soft` で塗り、輪郭を `--line` で引く。立体感は平行四辺形の傾きだけで出し、影は付けない。

## 寸法と配置

- 記事本文向けは幅 651（表示幅 660px の枠に 16px の余白を見込んだ値）、スマホ向けの狭幅版は幅 300 で作り、表示は最大 420px にする。狭幅版では横の流れを縦に組み直し、文字サイズは下げない。
- 単体ファイルは外周に 24px の余白を取り、図題・補足を上に、凡例・区切り線・キャプションを下に置く。HTML の `<figure>` に載せるときは、図題とキャプションを HTML 側に出し、SVG には図の本体だけを残す。
- 左端をそろえる。図題、区分見出し、印の左端、区切り線の始点を同じ x に置く。
- 単体ファイルには `--bg` で塗った背景の `<rect class="ground">` を最初に置く。インラインで掲載先の背景に乗せるときは外し、トークンを掲載先の値に合わせる。

## 作例

- [請求書の承認フロー](../assets/invoice-flow.svg): 縦の工程、分岐と合流、強調する条件、印の凡例。
- [雨水タンク](../assets/tank-overflow.svg): 左右に同じ断面を並べ、水面と流出経路だけを変える。副色の使い方。
