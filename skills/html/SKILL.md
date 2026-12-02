---
name: html
description: Create a polished, self-contained, responsive single HTML file (a briefing) from notes, research, comparisons, plans, or reports, built on the bundled v2 brief.css template and checker. Use when the user asks to turn content into a readable HTML page, visual brief, dashboard, comparison, timeline, or report, including Japanese requests such as 「見やすいHTMLにして」 or 「HTMLでまとめて」.
disable-model-invocation: true
---

<!--
  Derived from HTML共有くん (https://github.com/minorun365/html-share) skills/create-html/SKILL.md
  Copyright 2026 Minoru Onda
  Licensed under the Apache License, Version 2.0.

  Modifications (2026):
  - Renamed the skill from `create-html` to `html`.
  - Made script paths relative to this skill's directory so the skill works from any repository.
  - Limited the scope to creating and checking the HTML file; publishing and registration
    instructions were removed.
  - Unified guidance on the v2 (`data-brief`) template, added `new-page.mjs --inject` so drafts
    omit inlined `brief.css`, narrowed when `references/` and browser checks run, and condensed
    `SKILL.md` and `references/` to reduce token and runtime overhead.
  - Made the `light` theme follow `prefers-color-scheme: dark` by moving every color in `brief.css`
    into theme tokens with dark values.
  - Restyled the page and its figures after this repository's `svg` skill: warm-gray tokens with one
    accent, hairline frames instead of glass surfaces and shadows, and figure classes and composition
    rules (`references/figures.md`) in place of the gradient `.s-*` parts and `svg.brief-defs`.
  - Added inline `<figure class="fig">` examples under `assets/examples/` (wide `862` + phone `300`)
    and `references/figure-delegation.md`, which hands complex or quality-critical figures to one
    subagent each with a brief, a static check, and browser render checks.
  - Tightened the gap between sentences in a paragraph, shortened the space above the footer, gave
    figure captions the darker `--ink-2` (with `FIG` numbers in `--faint`), and moved `.toc` into a
    fixed left rail on screens `1240px` and wider.
  - Added tile figures after the `svg` skill's "面の図": flat rounded zones, panels, and tiles in warm-gray
    tone steps with one `--focal-fill` answer tile (`.zone`, `.panel`, `.tile`, `.tone-1` to `.tone-3`,
    `.fill-ink`, `.fill-focal`, `.pipe`, `.head`), the `assets/examples/zone-tiles.html` example, and a
    checker exception for rounded corners on those parts only.
  - Fixed visible defects: strict Japanese line breaking, phrase-based breaks in table headings and row
    labels, row headers (`th scope="row"`) styled like body cells, three-card grids that never leave
    one card alone in a row, and a styled `details`/`summary` disclosure.
  - Added `assets/toc.js`, which `new-page.mjs` inlines on pages with a `nav.toc` so the contents
    highlight the section being read (`aria-current`), with a hairline marker on the wide-screen rail.
  - Updated reinjection to replace bundled CSS in place and preserve page code. Fixed fragment
    decoding, short-page highlighting, table wrapping, and the prose and SVG decoration checks.
-->

# Create HTML

Turn the user's content into one complete, calm, readable `.html` file that opens directly in a browser. Keep the information primary; styling exists to make the structure easy to scan.

## Workflow

`<skill-dir>` is the directory containing this `SKILL.md`. Always invoke bundled scripts by their resolved path under `<skill-dir>`.

1. **Confirm scope**: Identify the source material, audience, and purpose from the conversation and local files. Never invent facts, metrics, or commitments. If dates appear, compute weekdays accurately with code (never guess).
2. **Pick the smallest fitting structure**:
   - **Narrative brief**: Hero → optional two-column `.toc` → one claim + evidence per `<section>` → closing decision/next action only if warranted.
   - **Comparison**: `.table-wrap > table` when 3+ options share criteria (criteria in column 1, options across columns; highlight one recommendation only if supported). For two versions, use Before/After.
   - **Timeline / workflow**: Ordered vertical steps (use `departure → arrival` ranges only for transit; write milestones/starts as single times).
   - **Specialized layouts**: Read **only** the matching section of [layout-patterns.md](references/layout-patterns.md) when building an action proposal for a decision meeting, paired source/commentary review, Before/After diff, inline `.decide` decision request, review checklist / multi-item answer collector, live screen-share agenda, single-screen interactive drill/quiz, monthly or time-axis calendar, or multi-stream schedule coordination.
3. **Write the HTML draft without inlining CSS**: Write `<file.html>` directly from the v2 skeleton below using `/* {{BRIEF_CSS}} */`. Add plain JavaScript only for interactions the page requires, such as [saving and copying answers](references/layout-patterns.md#review-checklist-and-collecting-answers). Keep all code in the file and avoid build steps, frameworks, CDNs, external fonts, and analytics. Read [figures.md](references/figures.md) before drawing the first figure. Do **not** read `assets/brief.css` or `scripts/new-page.mjs` unless extending them, and read [design-rules.md](references/design-rules.md) **only** when adding custom `<style>` rules beyond `brief.css`.
4. **Inject `brief.css` and run static checks in one step**:
   ```bash
   node <skill-dir>/scripts/new-page.mjs --inject <file.html> && node <skill-dir>/scripts/check-html.mjs <file.html>
   ```
   (`node <skill-dir>/scripts/new-page.mjs <file.html> --title "Title"` is also available when generating from a full starter file.)
   When updating an existing page, `--inject` also refreshes the marked or recognized bundled stylesheet and preserves separate page-specific rules.
   Fix every `NG`, and fix genuine `WARN` items in one pass (leave a `WARN` only when it is an intentional exception noted by the checker, such as a deliberate pattern comparison). Do not patch HTML with regexes; edit structure cleanly or regenerate from source data.
5. **Skip page-level browser rendering by default**: Standard pages built with `brief.css` components and simple figures are done once `check-html.mjs` prints `OK`—do **not** start a local HTTP server, open a browser, take screenshots, or read [render-checks.md](references/render-checks.md). Complex figures are checked one by one as they are drawn (see the Figures section). Run page-level [render-checks.md](references/render-checks.md) only when adding custom layout mechanisms (`cal-grid`, time-axis columns, custom CSS grids) or debugging a reported visual defect.

## v2 skeleton and class reference

Start `<title>` and the file name with the specific scope of the page. Keep page-specific CSS (if any) after `/* {{BRIEF_CSS}} */` inside `<style>`.

```html
<!doctype html>
<html lang="ja" data-brief="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>Scope — Page Title</title>
<style>
/* {{BRIEF_CSS}} */
</style>
</head>
<body>
<div class="hero">
  <div class="hero-in">
    <span class="kicker">PROJECT ／ BRIEF TYPE</span>
    <h1>Scope — Page Title</h1>
    <p class="sub">One-sentence takeaway of this page.</p>
    <div class="meta">作成：YYYY-MM-DD（曜）</div>
  </div>
</div>

<div class="wrap">
  <div class="callout">
    <p><b>背景と結論</b></p>
    <p><span class="sent">なぜこの資料を作成したかと結論を書く。</span><span class="sent">次に決めることや行動があれば添える。</span></p>
  </div>

  <nav class="toc">
    <h2>目次</h2>
    <ol>
      <li><a href="#s1"><span class="num">01</span>節の見出し</a></li>
    </ol>
  </nav>

  <section id="s1">
    <span class="eyebrow">01</span>
    <h2>節の見出し</h2>
    <p class="lead">この節の要点を一文で書く。</p>
    <div class="grid">
      <div class="card"><h4>カード見出し</h4><div class="card-body"><p>1〜2文（120字以内）で要点を書く。</p></div></div>
      <div class="card muted"><h4>補足・比較対象</h4><div class="card-body"><p>脇役や従来案は muted に置く。</p></div></div>
    </div>
    <figure class="fig">
      <p class="fig-title">図に描いたもの</p>
      <p class="fig-lede">範囲や前提を補う一行</p>
      <svg class="fig-wide" viewBox="0 0 862 54" role="img" aria-label="図の要約">
        <path class="wire" d="M120 24 H289"/>
        <path class="wire" d="M285 20.5 L289 24 L285 27.5"/>
        <path class="wire" d="M407 24 H575"/>
        <path class="wire" d="M571 20.5 L575 24 L571 27.5"/>
        <circle class="node" cx="12" cy="24" r="5.5"/>
        <text class="label" x="26" y="28.5">依頼を受ける</text>
        <text class="sub" x="26" y="47">目的と読み手を確かめる</text>
        <circle class="node" cx="299" cy="24" r="5.5"/>
        <text class="label" x="313" y="28.5">下書きを作る</text>
        <text class="sub" x="313" y="47">図と本文を組む</text>
        <path class="node-focal" d="M586 17 L593 24 L586 31 L579 24 Z"/>
        <text class="label" x="600" y="28.5">公開を判断</text>
        <text class="sub" x="600" y="47">読み手に出してよいか決める</text>
      </svg>
      <svg class="fig-tall" viewBox="0 0 300 142" role="img" aria-label="図の要約">
        <path class="wire" d="M30 19.5 V51.5"/>
        <path class="wire" d="M26.5 47.5 L30 51.5 L33.5 47.5"/>
        <path class="wire" d="M30 71.5 V102.5"/>
        <path class="wire" d="M26.5 98.5 L30 102.5 L33.5 98.5"/>
        <circle class="node" cx="30" cy="9.5" r="5.5"/>
        <text class="label" x="46" y="14">依頼を受ける</text>
        <text class="sub" x="46" y="32.5">目的と読み手を確かめる</text>
        <circle class="node" cx="30" cy="61.5" r="5.5"/>
        <text class="label" x="46" y="66">下書きを作る</text>
        <text class="sub" x="46" y="84.5">図と本文を組む</text>
        <path class="node-focal" d="M30 106.5 L37 113.5 L30 120.5 L23 113.5 Z"/>
        <text class="label" x="46" y="118">公開を判断</text>
        <text class="sub" x="46" y="136.5">読み手に出してよいか決める</text>
      </svg>
      <figcaption><span class="fig-no">FIG 1</span>図から読み取れる結論を一文で書く。</figcaption>
    </figure>
    <p><span class="sent">図が何を示し、そこから何が言えるかを1段落（2〜3文）で説明する。</span><span class="sent">図がある節は全体で150文字以上の本文を保ち、図の直後に段落を2つ以上並べない。</span></p>
    <div class="table-wrap"><table>
      <thead><tr><th>評価軸</th><th>案A</th><th>案B</th></tr></thead>
      <tbody><tr><td>月額費用</td><td>12,000円</td><td>8,000円</td></tr></tbody>
    </table></div>
  </section>

  <footer><p>出典：<a href="https://example.com" target="_blank" rel="noopener">元資料の名称</a></p></footer>
</div>
</body>
</html>
```

Built-in classes in `brief.css` (theme: `data-brief="light"`, which switches to dark colors automatically under `prefers-color-scheme: dark`):
- **Layout & surfaces**: `.hero > .hero-in` (`.kicker`, `h1`, `.sub`, `.meta`), `.wrap` (`940px` max), `nav.toc` (a fixed left rail at `>= 1240px`; keep it a direct child of `.wrap`; `new-page.mjs` inlines `assets/toc.js` before `</body>` so the link of the section being read is highlighted), `section` (`.eyebrow`, `h2`, `p.lead`, `h3`), `.grid > .card` (`> h4` + `.card-body`; `.card.muted` for secondary), `.callout` (pale wash), `.table-wrap > table` (`thead` + `tbody`), `p.note` (caption under table), `blockquote`, `details > summary` (hairline disclosure rows with a `+`/`−` marker), `footer`.
- **Inline & prose**: `<span class="sent">` (block sentence with a small gap; paragraphs keep a larger gap), `.tag.t-new` (accent label, for the one new item), `.tag.t-fact` (gray label), `code`, `pre > code`.
- **Figure frame**: `figure.fig` > `p.fig-title`, `p.fig-lede`, `svg.fig-wide` (body `862` wide) + `svg.fig-tall` (body `300` wide, shown at `<= 767px`), `figcaption` (`span.fig-no` + conclusion).
- **SVG figure parts**: text `.label`, `.note`, `.sub`, `.eyebrow`, `.metric`, `.focal-text`, `.mono`; lines `.wire` (paths and chevrons), `.flow` (the emphasized path), `.spine`, `.rule`, `.level` (dashed reference); marks `.node`, `.node-focal`, `.halo`, `.ring`, `.tick`, `.gem`; objects `.wall`, `.water`, `.surface`, `.area`, `.bar-base`, `.bar-focal`. Tile figures: regions `.zone`, `.panel`; tiles `.tile`, `.tone-1` to `.tone-3`, `.fill-focal`, `.fill-ink` (pills) with `.on-fill` and `.pill-text`; lines `.pipe`, `.pipe-focal` with filled arrowheads `.head`, `.head-focal`. Details in [figures.md](references/figures.md).

## Design contract

- **Paper, hairlines, one accent**: The page follows the `svg` skill's look: warm grays on a flat paper background (`--bg`), figures on a raised plate one step brighter (`--raised`, set by `.fig`), 1px hairline frames and rules (`--line`, `--line-soft`), square corners, and `--focal` reserved for the one thing the reader must see. Page-specific CSS takes colors from `brief.css` tokens only (`var(--ink)`, `var(--ink-2)`, `var(--faint)`, `var(--wash)`, …), never hardcoded hex, so both modes stay readable (`check-html.mjs` warns on literal colors, gradients, shadows, blur, and rounded boxes in page CSS). Never add gradients, shadows, blur, rounded boxes, a hero `background`, `.hero * { color: #fff }`, card header bands, per-section color coding, or `3px+` colored accent borders on boxes/cards.
- **Tables & accessibility**: No vertical table borders, no `table { min-width }`, no `nowrap` on long text, and never shrink text to force fit—keep columns few so `.table-wrap` reads cleanly on mobile. Maintain ordered semantic headings (`h1` → `h2` → `h3` → `h4`), high contrast, descriptive links, and minimal CSS/SVG icons rather than emoji decoration.

## Writing and checker rules

Keep prose calm, concrete, and aligned with `check-html.mjs` thresholds on the first pass:

- **Tone & Japanese phrasing**: Write explanatory prose that never addresses the reader ("let me", "I tried"). In Japanese, use polite `です・ます` form and connect related facts naturally (`〜で、`, `〜ので、`) rather than choppy one-fact sentences. Never use Markdown `**bold**` (use `<b>`). Avoid vague `〜のまま` promises (state what the user actually does) and coined Japanese replacements for standard IT terms (write `デプロイ`, `Lambda`, etc. as engineers say them).
- **Japanese sentence breaks**: Never run two Japanese sentences together in `<p>`, `<li>`, `<td>`, or `<dd>`. Wrap each sentence in `<span class="sent">…</span>` (or break with `<br>` in tight cells) and keep paragraphs to 2–3 sentences.
- **Headings**: Keep `h1`–`h4` to one short noun phrase **without parentheticals** `(…)` / `（…）` (weekday marks like `（金）` are allowed). Do not use question headings; any Japanese question line ending in `か` elsewhere must end with `？`.
- **Container size limits**:
  - **Lists** (`<ul>`/`<ol>` outside `.toc`): **2–3 items max** (`4+` triggers `WARN`). Merge items, split into category boxes of `<= 3` items, or draw steps as a figure. Never open `<li>` with bold label + colon (`<b>項目：</b>`).
  - **Cards**: **1–2 sentences (`<= 120` characters)** inside `.card-body`; promote longer explanations to an `<h3>` subsection with a table, highlights, or figure. Use a list instead of cards when headings are single words for `<= 3` items.
  - **Tables**: **Under 10 body rows** per table and at most ~5 tables per page. Never write a daily schedule (`HH:MM` rows) as a table—draw a timeline or time axis instead. Show numbers as a compact chart plus a ~5-row summary table.
- **Information order & focus**:
  - Introduce unfamiliar products/mechanisms with what they do, their familiar equivalent, and who uses them when, before steps or results.
  - Spend the most space on core items (each with a figure and problem → approach → status → next step). Keep one main point per screen; omit backstory/rejected options from leads, captions, and cells, and never make the reader read the same item list twice (in both an overview table and section prose/recap).
  - Avoid 3+ item visual legends, abstract IDs (`S1`, `案A` without meaning), or repeating numbers in multiple units. Frame option comparisons around user-visible situations (topic → current problem → alternative and its pain → proposed option → one-line summary), putting internal setting/protocol names in parentheses once only where needed.
- **Dates, links & audience**:
  - Append accurate weekdays to every date and both ends of ranges (`3/2（月）〜3/6（金）`), except inside calendar grids.
  - Link every cited source inline where used with `target="_blank" rel="noopener"` (expand shortened URLs).
  - Match the target audience: external or third-party pages include only settled material useful to those readers today—omit internal deliberation, insider nicknames/"we", unmade user commitments, verification logs (report those in chat), or replacement speech scripts when advising on someone else's slides. When updating a page, replace with the current round instead of appending below.

## Figures

Follow [figures.md](references/figures.md): decide the question and its answer first, pick the composition type from the content, and draw with the figure classes on fixed columns and row pitch.

- **Simple vs. complex**: Draw simple figures inline, opening at most the one matching example under `assets/examples/`. For complex or quality-critical figures (branching node flows, state comparisons, dense figures, or when the user asks for visual verification), read [figure-delegation.md](references/figure-delegation.md) and give each figure its own subagent, in parallel when subagents are available.
- **Coverage & prose balance**: Every page requires at least one `<svg>` or `<img>` (opt out with `<meta name="brief-figures" content="none">` only when a figure truly adds nothing, such as a verbatim message). With 3+ `<section>`s, put figures in more than half of them (about 2–4 figures per page), pairing each figure with **at least 150 characters of prose in the section** and **at most one `<p>` (2–3 sentences) immediately after `<figure>`**.
- **Line or tile figure**: Draw line figures by default. Use a tile figure (rounded tiles in tone steps inside dashed zones or washed panels) for an overview, responsibility or layer boundaries, or a side-by-side comparison of setups, and when the user asks for that look. Never mix the two in one figure.
- **Right shape per content**: A timeline for steps and owners, a node flow for branches and loops, a cross-section for states under conditions, zero-based bars for quantities, zones and tiles for who handles which part of a flow. Never repeat the exact same SVG element sequence across figures (`WARN`), and do not draw plain bullet lists or tables as SVGs. Draw inferred/unconfirmed elements dashed and labeled. For multi-week schedules, use the monthly calendar in [layout-patterns.md](references/layout-patterns.md).
- **Style & SVG safety**: Line figures use marks and type instead of boxes and 1px lines with open chevron arrows; tile figures use flat rounded tiles and 1.5px lines with filled arrowheads. Both put `--focal` on one concept per figure and use no gradients, shadows, markers, or literal colors (`WARN`); rounded corners are allowed only on the tile-figure parts. Draw the body `862` wide with a `300`-wide `.fig-tall` version for phones (`WARN` when a figure wider than `420` has none). Keep every `<rect>` and `<text>` inside the `viewBox` and avoid overlapping labels or lines crossing labels.

## Delivery checklist

- `check-html.mjs` prints `OK` on the served file path (verifying relative image paths exist and total size stays around 1 MB or less; images meant to be read stay full width with useful `alt` text).
- No secrets, credentials, private URLs, real IP allowlists, personal data, customer names, or internal identifiers appear unless explicitly supplied and authorized (`noindex` is discovery control only, never access control).
