# 図のスタイル

[claude.dev の記事](https://claude.dev/blog/solving-code-review-at-anthropic/)のインラインSVG（図A〜D）を元にした、編集記事向けのスタイル。描き方は2つあり、額・トークン・文字の階層・強調色1点は共通にする。掲載先にブランドやデザインの指定があれば、トークンの値を差し替え、寸法と部品はそのまま使う。

- **線の図**（既定）: 箱と色で飾らず、文字の階層・細い線・小さな印・余白で構造を見せる。順序、分岐、状態の違い、数量を正確に追わせる図に使う。
- **面の図**: 角丸のタイルを濃淡の段階で塗り分け、担当や層の境界でまとまりを見せる。全体像、担当の境界、2〜3案の対比、段階が深まる工程の概観に使う。詳細は[面の図](#面の図パネルとタイル)。

1つの図では2つを混ぜない。以下、とくに断りのない決まりは線の図のもの。

## この見た目を作っているもの

1. **額で包む。** 細い枠の中に、図題と一行の補足、本体、罫線で区切ったキャプション帯を置く。キャプション帯の左には等幅の図番号（`FIG 1`）を添える。
2. **列と行に乗せる。** 本体の x 座標は2〜3本の列にしぼり、行は一定の送りで並べる。印・ラベル・説明・凡例の左端を同じ列にそろえる。
3. **文字で語り、印は小さく。** 工程や項目は箱で囲まず、直径 11〜14px の印と太字のラベルで示す。囲みを描くのは、層・容器・領域そのものが意味を持つときだけにする。
4. **強調色は1点。** 暖色寄りのグレーの濃淡で組み、強調色は図の答えにあたる1つの概念（人の判断、変更後の値、結論の経路など）だけに使う。面積は図全体のごく一部にとどめる。
5. **線は 1px。** `fill="none"`、角と端は丸める。矢印は `marker` を使わず、線の終点に開いた山形を別の `path` で描く。印には背景色の縁取り（ハロー）を付け、線を印の手前で切る。
6. **言葉は短く。** ラベルは体言止めか短い動詞句、説明は1行（長くても2行）、凡例と経路の条件は数語にする。

グラデーション、影、フィルタ、角丸の箱、太い枠線、アイコンの絵は使わない（角丸の箱は面の図でだけ使う）。

## 額とトークン

単体ファイルは次の骨組みから始める。`fig-id` を図ごとに一意な `id` に置き換え、トークンとクラスをその `id` で囲う。単体でも、同じページにインラインで複数並べても衝突しない。ダークモードは `prefers-color-scheme` で切り替える。

```xml
<svg xmlns="http://www.w3.org/2000/svg" id="fig-id" width="683" height="H" viewBox="0 0 683 H"
     role="img" aria-labelledby="fig-id-title fig-id-desc" lang="ja" xml:lang="ja">
  <title id="fig-id-title">図題</title>
  <desc id="fig-id-desc">図から読み取れる関係</desc>
  <style>
    #fig-id { --bg:#faf9f5; --wash:#f1efe8; --ink:#141413; --ink-2:#4c4b45; --faint:#73726b; --muted:#65645e; --mark:#3d3d3a; --base:#8e8c87; --line:#14141338; --line-soft:#1414131c; --focal:#c15f3c; --hue-2:#4f70a0; }
    @media (prefers-color-scheme: dark) {
      #fig-id { --bg:#141413; --wash:#1c1c1a; --ink:#faf9f5; --ink-2:#b0aea5; --faint:#87867f; --muted:#8f8e87; --mark:#d1cfc5; --base:#73716c; --line:#faf9f529; --line-soft:#faf9f517; --focal:#d97757; --hue-2:#7191c0; }
    }
    #fig-id text { font-family: system-ui, -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif; }
    #fig-id .mono { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
    /* 額 */
    #fig-id .plate { fill: var(--bg); stroke: var(--line-soft); }
    #fig-id .title { font-size: 18px; font-weight: 500; fill: var(--ink); }
    #fig-id .lede { font-size: 12.5px; fill: var(--faint); }
    #fig-id .tag { font-size: 12px; font-weight: 500; letter-spacing: .03em; fill: var(--faint); }
    #fig-id .caption { font-size: 14px; fill: var(--ink-2); }
    #fig-id .rule { fill: none; stroke: var(--line-soft); }
    /* 本体の文字 */
    #fig-id .eyebrow { font-size: 11.5px; font-weight: 500; letter-spacing: .08em; fill: var(--ink-2); }
    #fig-id .label { font-size: 14px; font-weight: 500; fill: var(--ink); }
    #fig-id .note { font-size: 13px; fill: var(--ink-2); }
    #fig-id .sub { font-size: 12.5px; fill: var(--muted); }
    #fig-id .focal-text { font-weight: 500; fill: var(--focal); }
    /* 線と印 */
    #fig-id .wire { fill: none; stroke: var(--muted); stroke-linejoin: round; stroke-linecap: round; }
    #fig-id .spine { fill: none; stroke: var(--line); }
    #fig-id .node { fill: var(--mark); stroke: var(--bg); stroke-width: 2; }
    #fig-id .node-focal { fill: var(--focal); stroke: var(--bg); stroke-width: 2; }
    #fig-id .halo { fill: var(--bg); stroke: var(--bg); stroke-width: 2; }
    #fig-id .ring { fill: none; stroke: var(--muted); }
    #fig-id .tick { fill: none; stroke: var(--mark); stroke-linejoin: round; stroke-linecap: round; }
    #fig-id .gem { fill: var(--focal); }
  </style>

  <rect class="plate" x="0.5" y="0.5" width="682" height="H-1"/>
  <text class="title" x="16" y="34">図題</text>
  <text class="lede" x="16" y="55">何を描いた図かを補う一行</text>

  <g transform="translate(16 76)">
    <!-- 本体。幅 651、高さ Hb の座標で描く -->
  </g>

  <path class="rule" d="M0.5 (Hb+92.5) H682.5"/>
  <text class="tag mono" x="16" y="Hb+118">FIG 1</text>
  <text class="caption" x="88" y="Hb+118">図から読み取れる結論の一文</text>
</svg>
```

- 本体の高さを `Hb` とすると、全体の高さは `H = Hb + 135`、キャプション帯の罫線は `y = Hb + 92.5`、キャプションのベースラインは `y = Hb + 118`。キャプションを2行にするときは、2行目を 22px 下に置き、`H` を 22 増やす。
- 図題は何を描いたか、補足は範囲や前提、キャプションは結論を書く。キャプションは1行 40字以内。図番号は掲載先の表記に合わせ、単独の図なら `FIG` だけにする。
- 使わないトークンとクラスは消す。題材固有の形（容器の壁、水、棒など）は、作例のようにトークンを使ったクラスを足して描く。

| トークン | 用途 |
| --- | --- |
| `--bg` | 背景。ハローの色にも使う |
| `--wash` | 領域のごく薄い塗り |
| `--ink` / `--ink-2` | 図題・主ラベル / 説明文、凡例、条件、区分見出し、キャプション |
| `--faint` | 図題の下の補足、図番号 |
| `--muted` | 本体の補足文、矢印、配線、印の輪郭 |
| `--mark` | 通常の印、物の輪郭 |
| `--base` | 比較の基準側（変更前など）の棒や印 |
| `--line` / `--line-soft` | 背骨・層の輪郭 / 額の枠、区切り線、層の塗り |
| `--focal` | 強調。1つの図で1つの概念だけ |
| `--hue-2` | 任意の副色。水や第2系列などに `fill-opacity: .16` 程度で使う |

## 文字

| 役割 | クラス | サイズ・太さ | 色 |
| --- | --- | --- | --- |
| 図題 | `.title` | 18px / 500 | `--ink` |
| 図題の下の補足 | `.lede` | 12.5px / 400 | `--faint` |
| 区分見出し | `.eyebrow` | 11.5px / 500、字間 .08em | `--ink-2` |
| 主ラベル（工程名、項目名） | `.label` | 14px / 500 | `--ink` |
| 説明文、条件、凡例、値 | `.note` | 13px / 400 | `--ink-2` |
| 補足（ラベルの下の一行） | `.sub` | 12.5px / 400 | `--muted` |
| 強調する値・条件 | `.focal-text` | 本来のサイズ / 500 | `--focal` |
| キャプション | `.caption` | 14px / 400 | `--ink-2` |
| 図番号 | `.tag mono` | 12px / 500、字間 .03em | `--faint` |

- 英字だけの区分見出しは `.mono` の大文字 11px にする（例: `BEFORE MERGE`）。
- 文字幅は、和文と全角の約物を 1em、半角の英数字を 0.6em で見積もる。14px の和文8文字なら 112px。線や隣の列との間は 10px 以上空け、見積もりが列の幅を超えるなら言葉を削る。
- `<text>` は1行ずつ置き、折り返しは手で決める。和文の行送りは 19px。`textLength` で伸縮させない。

## 構図の型

本体は幅 651 の座標で描く。題材に近い型の寸法から始め、作例のファイルを開いて座標の取り方を確かめる。型に当てはまらない題材は、列と行送りの決め方だけを借りて構図を作る。

### 行程表（[publish-timeline.svg](../assets/publish-timeline.svg)）

時系列の工程、担当、状態を一覧にする。左端の背骨に状態の印を並べ、ラベルの列と説明の列に分ける。

- 列: 印の中心 `x=7.5`、ラベル `x=28`、説明 `x=228`。ラベルが長いときは説明の列を右へ動かし、最長のラベルの端から 30px 以上空ける。
- 行: 印の中心はラベルのベースラインの 4.5px 上。1行の行は 30px 送り。説明を2行にした行は、次の行まで 49px 送る。
- 区分見出しは、前の行の最後のベースラインから 40px 下。その 24px 下に最初のラベルを置く。
- 背骨は `.spine` で最初の印から最後の印まで引き、印より先に描く。
- 凡例は、最後のベースラインから 34px 下。印の中心から 14.5px 右に文字を置き、次の印まで 24px 以上空ける。

状態の印は中心を原点にして描き、`translate` で置く。凡例ではハローを省く。

```xml
<!-- 完了・自動 -->
<g transform="translate(7.5 33.5)"><circle class="halo" r="7"/><circle class="ring" r="6.5"/><path class="tick" d="M-3 0 L-0.8 2.3 L3.2 -2.2"/></g>
<!-- 人の判断（強調） -->
<g transform="translate(7.5 157.5)"><circle class="halo" r="7"/><path class="gem" d="M0 -7 L7 0 L0 7 L-7 0 Z"/></g>
<!-- やり直し・復旧 -->
<g transform="translate(7.5 315.5)"><circle class="halo" r="7"/><path class="tick" d="M5.6 2 A6 6 0 1 1 3.4 -5"/><path class="tick" d="M0.6 -6.6 L3.6 -5 L2.6 -1.8"/></g>
```

### 節点の流れ（[invoice-flow.svg](../assets/invoice-flow.svg)）

分岐、合流、循環を示す。節点は半径 5.5 の円、種類の違う工程（判断、例外）は中心から頂点まで 7 のひし形にする。

- 列: 651 を3等分した `x=12, 229, 446` を基本にし、経路の条件を線の上に載せる区間は列を広げる。段の間隔は 92〜110px。
- 文字: ラベルは印の中心から 14px 右、ベースラインは中心の 4.5px 下。補足はその 18.5px 下。
- 矢印: 線はラベルの右端から 10px 空けて始め、次の印の中心の 10px 手前（ひし形は 11px 手前）で止める。終点に腕 4px・幅 7px の山形を描く。
- 折れ線は直角に曲げる。戻りの経路は図の外周を回す。
- 条件は線の上なら線から 8〜9px 上のベースラインに中央ぞろえ、縦の線なら 14px 右に置く。強調する条件だけ `.focal-text` にする。
- 線を先に、印を後に描く。

```xml
<path class="wire" d="M120 24 H190"/>
<path class="wire" d="M186 20.5 L190 24 L186 27.5"/>      <!-- 右向き -->
<path class="wire" d="M196.5 101 L200 105 L203.5 101"/>   <!-- 下向き -->
<circle class="node" cx="200" cy="24" r="5.5"/>
<text class="label" x="214" y="28.5">発注書と自動照合</text>
<text class="sub" x="214" y="47">金額と品目を突き合わせる</text>
<path class="node-focal" d="M200 109 L207 116 L200 123 L193 116 Z"/>
```

### 断面・層の比較（[tank-overflow.svg](../assets/tank-overflow.svg)）

物や仕組みの状態を、条件を変えて見比べる。

- 同じ形を `<g transform="translate(…)">` で並べ、変わる部分（水面、経路）だけを描き分ける。向き、縮尺、基準の高さをそろえる。
- 基準の線は `stroke-dasharray="3 3"` の破線にし、並べた図をまたいで1本で通す。名前は線のすぐ上に一度だけ書く。
- 物の輪郭は `--mark` の 1.5px、中身は `--hue-2` の薄い塗りと 1px の境界線。結果の違いを生む経路だけを `--focal` の 1.5px にする。
- 各パネルの左上に、状態の名前（`.label`）と条件（`.sub`、18.5px 下）を置く。部位の名前は対象のすぐそばに `.sub` で書き、引き出し線は使わない。
- 重なった層を描くときは、`--line-soft` で塗り `--line` で縁取った平行四辺形を 50px 送りで積む。立体感は傾きだけで出す。通り抜ける経路は破線、止まる位置は半径 4.5 の `--focal` の点、副次的な経路は `opacity: .55` にする。

### 前後比較の棒（[proofing-bars.svg](../assets/proofing-bars.svg)）

- 指標ごとに、13px / 500 の指標名、基準側の棒、強調側の棒を縦に並べる。指標名のベースラインから棒の上端まで 12px、棒は高さ 14px・角丸なし、2本の間は 6px。
- 次の指標までは 82px 送り、間に `.rule` を本体の幅いっぱいに引く。
- 棒はゼロ起点。同じ単位の指標は同じ尺度で描き、単位が違う指標は尺度を分ける。尺度はコメントに書いておく。
- 値は棒の端から 8px 右。基準側は `.note`、強調側は 13px / 500 の `--ink`。
- 凡例は最後の棒から 15px 下。見本は 10px の正方形、文字はその 6px 右。
- クラスは `.metric { font-size: 13px; font-weight: 500; fill: var(--ink); }`、`.bar-base { fill: var(--base); }`、`.bar-focal { fill: var(--focal); }` を足す。

```xml
<text class="metric" x="0" y="14">差し戻しなしで承認された原稿</text>
<rect class="bar-base" x="0" y="26" width="147.6" height="14"/>
<text class="note" x="155.6" y="37">41%</text>
<rect class="bar-focal" x="0" y="46" width="244.8" height="14"/>
<text class="metric" x="252.8" y="57">68%</text>
<path class="rule" d="M0 76.5 H651"/>
```

## 面の図（パネルとタイル）

作例: [問い合わせに回答が届くまで](../assets/inquiry-zones.svg)。項目を角丸のタイルに入れ、塗りの濃さで段階を、破線の境界で担当や層のまとまりを示す。強調色1点、トークンだけで塗る、ライトとダークの切り替えは線の図と同じ。グラデーション、影、フィルタ、`marker` は使わず、塗りは平らにする。

### トークンとクラス

額の骨組みに、次のトークンとクラスを足す。

```css
#fig-id { --tone-1:#e6e2d6; --tone-2:#d9d4c5; --tone-3:#c8c2b0; --focal-fill:#b5532f; }
@media (prefers-color-scheme: dark) {
  #fig-id { --tone-1:#2a2926; --tone-2:#363531; --tone-3:#413f3a; --focal-fill:#d97757; }
}
#fig-id .zone { fill: none; stroke: var(--base); stroke-dasharray: 4 4; }
#fig-id .panel { fill: var(--wash); }
#fig-id .tile { fill: var(--bg); stroke: var(--line); }
#fig-id .tone-1 { fill: var(--tone-1); }
#fig-id .tone-2 { fill: var(--tone-2); }
#fig-id .tone-3 { fill: var(--tone-3); }
#fig-id .fill-ink { fill: var(--mark); }
#fig-id .fill-focal { fill: var(--focal-fill); }
#fig-id .on-fill { fill: var(--bg); }
#fig-id .pill-text { font-size: 13px; font-weight: 500; }
#fig-id .pipe { fill: none; stroke: var(--muted); stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
#fig-id .pipe-focal { fill: none; stroke: var(--focal); stroke-width: 1.5; stroke-linejoin: round; stroke-linecap: round; }
#fig-id .head { fill: var(--muted); }
#fig-id .head-focal { fill: var(--focal); }
```

| 部品 | クラス | 使いどころ |
| --- | --- | --- |
| 境界 | `.zone`（`rx="14"`） | 担当、システム、層の範囲。破線で囲み、中は塗らない |
| パネル | `.panel`（`rx="14"`） | 対比する案や状態のまとまり。`--wash` で薄く塗る |
| 名札 | `.fill-ink`（高さ24、`rx="12"`）＋ `.pill-text.on-fill` | 境界やパネルの名前。左上に置く |
| 通常のタイル | `.tile`（`rx="10"`） | 起点、受け手、補助の項目 |
| 段階のタイル | `.tone-1` → `.tone-3` | 工程が進む、層が深まる順に濃くする。4段以上に分けない |
| 答えのタイル | `.fill-focal` ＋ 文字に `.on-fill` | 図の答えにあたる1つだけ |
| 線と矢じり | `.pipe` ＋ `.head` | 流れ。強調する経路だけ `.pipe-focal` ＋ `.head-focal` |

- 名札はすべて `.fill-ink` にし、強調色は答えのタイルか経路のどちらか1つだけに使う。
- タイルの中の文字は `.label`（1行目）と `.note`（2行目）にし、中央ぞろえにする。`.sub` は `--tone-2` 以上の濃さの上ではコントラストが足りないため、境界の中の余白にだけ使う。

### 寸法

- タイルは2行なら高さ52（ベースラインは上端から23と41）、1行なら高さ40（ベースラインは上端から25）。文字の左右に12px以上の余白を残し、見積もりがはみ出すなら言葉を削る。
- 境界・パネルの内側の余白は12px。名札は左上から12px内側（上端 `y+12`、高さ24）、最初のタイルは名札の下端から12px下に置く。
- 縦に並べるタイルは74px送り（間22px）、横に並べるタイルの間は40px以上空け、その間に矢印を通す。
- 3列の境界は幅196・間30（`x=0, 227, 454`）、タイルは境界の12px内側で幅173。2列のパネルは幅300・間51で、間に矢じりだけを置く。
- 境界は、その担当が関わる行だけを囲む。関わらない行は境界の外の余白にし、待機は境界の中を `.level` の破線でつなぐ。
- 枠線のある長方形（`.tile`、`.zone`）は座標を `.5` に置き、幅と高さを1減らす。塗りだけのタイルは整数の座標にする。

### 矢印

- 線は1.5px、角は直角に曲げる。線は出発するタイルの縁から1px外で始め、矢じりの付け根で止める。
- 矢じりは塗りの三角形を別の `path` で描く。長さ8・幅8で、先端を行き先の縁に合わせる。
- 戻りや送り返しの経路は、境界の外の余白か、タイルの行の間を通す。条件は線の上 8px のベースラインに `.note` で中央ぞろえにする。

```xml
<path class="pipe" d="M186 74 H231"/>
<path class="head" d="M231 70 L239 74 L231 78 Z"/>                 <!-- 右向き。先端 x=239 がタイルの左端 -->
<path class="pipe" d="M325.5 101 V114"/>
<path class="head" d="M321.5 113 L325.5 121 L329.5 113 Z"/>        <!-- 下向き -->
<rect class="fill-ink" x="239" y="12" width="76" height="24" rx="12"/>
<text class="pill-text on-fill" x="277" y="28.5" text-anchor="middle">自動処理</text>
<rect class="tone-1" x="239" y="48" width="173" height="52" rx="10"/>
<text class="label" x="325.5" y="71" text-anchor="middle">内容で振り分け</text>
<text class="note" x="325.5" y="89" text-anchor="middle">料金・不具合・その他</text>
```

### 対比パネル

2つの案や状態を見比べるときは、`.panel` を左右に並べ、それぞれの名札の下にタイルを同じ行で積む。同じ行に対応する項目を置き、変わった結果だけを濃い段階か `.fill-focal` にする。パネルの間には右向きの矢じり（長さ12・幅16）だけを置き、線は引かない。狭幅版ではパネルを縦に積み、矢じりを下向きにする。

```xml
<!-- 本体の高さ 240 の例。矢じりはパネルの縦の中央に置く -->
<rect class="panel" x="0" y="0" width="300" height="240" rx="14"/>
<rect class="panel" x="351" y="0" width="300" height="240" rx="14"/>
<path class="head" d="M319.5 112 L331.5 120 L319.5 128 Z"/>
```

## 配置の決まり

- 左端をそろえる。図題、区分見出し、印、区切り線、凡例の始点を、額の左余白（本体の `x=0` 付近）に合わせる。
- 本体は幅 651 を使い切る構図にし、高さは内容で決める。大きな空白ができたら、列の幅と段の数を見直す。
- 1px の水平・垂直線は座標を `.5` に置く。それ以外の座標は整数か `.5` にそろえる。
- 凡例は印の種類を分けたときだけ、本体の左下に横一列で置く。見本は図中の印そのものを使う。
- 破線は基準、通り抜ける経路、待機など、実線と意味が違うものだけに使う。

## 狭幅版とインライン掲載

- 面の図の狭幅版は、境界やパネルを幅300で縦に積み、タイルを幅272（`x=14`）にする。戻りの経路が図全体をまたぐときは、受け手の境界を末尾にもう一度置き、矢印を下へ通す。
- スマホ向けの狭幅版（[publish-timeline-narrow.svg](../assets/publish-timeline-narrow.svg)）は、本体を幅 300 で描き、額の幅を 332 にする。文字サイズは下げない。行程表は説明をラベルの下の行（19px 送り、1行 20字以内）に移し、次の行まで 30px 空ける。横の流れは縦一列に組み直す（印 `x=30`、文字 `x=46`、52px 送り、戻りの経路は左端の `x=8` を回す）。凡例が横に収まらなければ 24px 送りで縦に積む。キャプションは `x=88` のまま1行 16字以内で折り返す。
- HTML の `<figure>` にインラインで載せるときは、額・図題・補足・キャプションを HTML 側で組み、SVG は本体だけにする（`viewBox="0 0 651 Hb"`、`<g transform>` と `.plate` は外す）。トークンは掲載先の値に合わせる。
