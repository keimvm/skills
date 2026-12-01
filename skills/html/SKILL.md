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
3. **Write the HTML draft without inlining CSS**: Write `<file.html>` directly from the v2 skeleton below using `/* {{BRIEF_CSS}} */` and `<!-- {{BRIEF_DEFS}} -->` (no build step, JS framework, CDN, external font, or analytics). Do **not** read `assets/brief.css` or `scripts/new-page.mjs` unless extending them, and read [design-rules.md](references/design-rules.md) **only** when adding custom `<style>` rules beyond `brief.css`.
4. **Inject `brief.css` and run static checks in one step**:
   ```bash
   node <skill-dir>/scripts/new-page.mjs --inject <file.html> && node <skill-dir>/scripts/check-html.mjs <file.html>
   ```
   (`node <skill-dir>/scripts/new-page.mjs <file.html> --title "Title"` is also available when generating from a full starter file.)
   Fix every `NG`, and fix genuine `WARN` items in one pass (leave a `WARN` only when it is an intentional exception noted by the checker, such as a deliberate pattern comparison). Do not patch HTML with regexes; edit structure cleanly or regenerate from source data.
5. **Skip browser rendering by default**: Standard pages built with `brief.css` components are done once `check-html.mjs` prints `OK`—do **not** start a local HTTP server, open a browser, take screenshots, or read [render-checks.md](references/render-checks.md). Run [render-checks.md](references/render-checks.md) only when adding custom layout mechanisms (`cal-grid`, time-axis columns, custom CSS grids, dense multi-branch SVGs) or debugging a reported visual defect.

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
<!-- {{BRIEF_DEFS}} -->
<div class="hero">
  <div class="hero-in">
    <span class="kicker">PROJECT ／ BRIEF TYPE</span>
    <h1>Scope — Page Title</h1>
    <p class="sub">One-sentence takeaway of this page.</p>
    <div class="meta">作成：YYYY-MM-DD（曜）</div>
  </div>
</div>

<div class="wrap">
  <div class="callout blue">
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
      <svg viewBox="0 0 640 132" role="img" aria-label="図の要約">
        <rect class="s-tile" x="8" y="20" width="180" height="92" rx="12"/>
        <text class="on-light" x="98" y="72" font-size="16" font-weight="700" text-anchor="middle">現状・脇役</text>
        <path class="s-arrow" d="M200,58 L214,66 L200,74 Z"/>
        <rect class="s-2" x="226" y="20" width="180" height="92" rx="12"/>
        <text class="on-light" x="316" y="72" font-size="16" font-weight="700" text-anchor="middle">中間段階</text>
        <path class="s-arrow" d="M418,58 L432,66 L418,74 Z"/>
        <rect class="s-deep" x="444" y="20" width="188" height="92" rx="12"/>
        <text class="on-deep" x="538" y="72" font-size="16" font-weight="700" text-anchor="middle">結論・主役</text>
      </svg>
      <figcaption>図のキャプション</figcaption>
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
- **Layout & surfaces**: `.hero > .hero-in` (`.kicker`, `h1`, `.sub`, `.meta`), `.wrap` (`940px` max), `nav.toc`, `section` (`.eyebrow`, `h2`, `p.lead`, `h3`), `.grid > .card` (`> h4` + `.card-body`; `.card.muted` for secondary), `.callout` (warm gold) / `.callout.blue` (white glass), `.table-wrap > table` (`thead` + `tbody`), `p.note` (caption under table), `blockquote`, `footer`.
- **Inline & prose**: `<span class="sent">` (block sentence with vertical gap), `.tag.t-new` (gold pill), `.tag.t-fact` (soft blue pill), `code`, `pre > code`.
- **SVG figure parts**: `.s-deep` (primary gradient + shadow), `.s-ink` (dark solid tag + shadow), `.s-1`..`.s-4` (pale-to-deep teal steps), `.s-tile` (white card + shadow), `.s-line` (connector stroke), `.s-arrow` (arrow polygon/path), `.on-deep` (white text), `.on-light` (dark text). Optional `.fig-wide` + `.fig-tall` pair (switches at `620px`) only for wide diagrams.

## Design contract

- **v2 wash & surfaces**: Headings sit in ink directly on the fixed `body::before` wash; cards, TOC, tables, and figures are translucent surfaces (white in light mode, slate in dark mode). Page-specific CSS must take colors from `brief.css` tokens (`var(--ink)`, `var(--surface)`, `var(--fig-2)`, …), never hardcoded hex or `rgba(255,255,255,…)`, so both modes stay readable. Never add a hero `background`, `.hero * { color: #fff }`, card header bands, per-section color coding, `3px+` colored accent borders on boxes/cards, or decorated quote boxes.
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

- **Coverage & prose balance**: Every page requires at least one `<svg>` or `<img>` (opt out with `<meta name="brief-figures" content="none">` only when a figure truly adds nothing, such as a verbatim message). With 3+ `<section>`s, put figures in more than half of them (about 2–4 figures per page), pairing each figure with **at least 150 characters of prose in the section** and **at most one `<p>` (2–3 sentences) immediately after `<figure>`**.
- **Right shape per content**: Pick distinct SVG layouts from what each section conveys—date cards on an axis for phases, duration-sized horizontal blocks for a day's timetable, left-to-right boxes + arrows for steps, bars from zero for numeric comparisons, and boxes + labeled arrows + dashed ownership boundary (with 1-line role per product) for architecture/data flow. Never repeat the exact same SVG element sequence across figures (`WARN`), and do not draw plain bullet lists or tables as SVGs. Draw inferred/unconfirmed elements dashed and labeled.
- **v2 styling & SVG safety**: Paint 3+ shape SVGs with `brief.css` classes including at least one deep fill (`.s-deep`, `.s-ink`, or `.s-4`), `.s-1`–`.s-4` for steps, `.s-tile` for supporting boxes, `.s-line`/`.s-arrow` for connectors, `.on-deep`/`.on-light` for text, and no box outlines. Keep every `<rect>` and `<text>` inside `viewBox="0 0 W H"`, avoid overlapping labels or dark text over dark lines/fills, and never put a `linearGradient` stroke on a straight horizontal/vertical `<line>` without `gradientUnits="userSpaceOnUse"` (or use `<rect>`). A single `viewBox` around `560–680` wide with `15–16px` labels covers desktop and mobile; add `.fig-wide` + `.fig-tall` only when a wide diagram (`>= 760` wide) would shrink phone labels below ~11 px. For multi-week schedules, use the monthly calendar in [layout-patterns.md](references/layout-patterns.md).

## Delivery checklist

- `check-html.mjs` prints `OK` on the served file path (verifying relative image paths exist and total size stays around 1 MB or less; images meant to be read stay full width with useful `alt` text).
- No secrets, credentials, private URLs, real IP allowlists, personal data, customer names, or internal identifiers appear unless explicitly supplied and authorized (`noindex` is discovery control only, never access control).
