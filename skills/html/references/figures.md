# Figures

Inline SVG figures follow the editorial style of the `svg` skill (adapted from the inline figures A–D of [this claude.dev article](https://claude.dev/blog/solving-code-review-at-anthropic/#the-life-of-a-change)). Structure is carried by type hierarchy, small marks, 1px lines, and white space, not by boxes and color. `brief.css` already defines every class below, with light and dark values, so a figure needs no `<style>` of its own.

## Decide what to draw

Write down, one sentence each, the question the reader should be able to answer from the figure and its answer. For "when does water flow out?", the answer is "when the surface reaches the lower edge of the overflow"; the figure must let the reader compare those two heights. Decide the positions, lengths, boundaries, and paths that prove the answer before boxing every noun in the source.

| The reader wants to know | Composition |
| --- | --- |
| At which stage who decides | Steps along one axis; put the owner and the condition right at the decision point. Align events that happen at the same time. |
| What passes where and where it stops | Draw the layers or boundaries and follow one representative item from the entrance. Show pass, stop, and detour by where the line ends. |
| How a result feeds the next decision | Find where inputs merge and which step receives the result. End the return arrow at that step and say what it returns. |
| What changes when a condition changes | Keep orientation, viewpoint, and reference position identical across states so the difference sits in the same place. |
| How much quantities differ | One unit and one scale; put each value next to its mark. Bars start at zero. Separate axes for different units. |

The title (`.fig-title`) says what is drawn, the lede (`.fig-lede`) gives scope or premise, and the caption (`figcaption`) states the conclusion. Never add numbers, causes, or order not in the source; state explanatory assumptions briefly. When there is too much, pick one representative path or split the question into separate figures.

## Style rules

- **Columns and rows**: Limit the body's x coordinates to two or three columns and step rows at a constant pitch. Left-align marks, labels, notes, and legends on those columns, and use the full body width.
- **Type, not boxes**: Show steps and items with an 11–14px mark and a `.label`, not an enclosing box. Draw an enclosure only when the layer, container, or region itself means something.
- **One accent**: Build in warm grays. Use `--focal` (`.node-focal`, `.gem`, `.flow`, `.focal-text`, `.bar-focal`) for exactly one concept per figure: the answer (the human decision, the new value, the concluding path). Make the same distinction readable by mark shape or label too.
- **1px lines**: `fill="none"`, round joins and caps. Draw arrows as an open chevron path at the end of the line, never `marker`. Give marks a paper halo (`.node` has one; `.halo` behind custom marks) and stop lines short of them.
- **Short words**: Labels are noun phrases or short verb phrases, notes one line (two at most), legends and path conditions a few words.
- **Never**: gradients, shadows, filters, rounded boxes, thick outlines, pictorial icons, or literal colors (`check-html.mjs` warns).
- **Lines mean one thing each**: arrows for flow or transition, dashed (`.level`, or `stroke-dasharray="3 3"`) for references, pass-through, or waiting. Prefer a short word next to the object over a legend; add a legend only when mark types differ, in one row at the bottom left, using the marks themselves.

## Frame and sizes

The HTML frame carries the title, lede, and caption band; each SVG holds only the body.

```html
<figure class="fig">
  <p class="fig-title">請求書が支払われるまで</p>
  <p class="fig-lede">自動照合で済む請求書と、担当者の確認に回る請求書の分かれ目</p>
  <svg class="fig-wide" viewBox="0 0 862 186" role="img" aria-label="…">…</svg>
  <svg class="fig-tall" viewBox="0 0 300 300" role="img" aria-label="…">…</svg>
  <figcaption><span class="fig-no">FIG 2</span>照合で差異が出た請求書と高額の請求書だけが、担当者の確認に回る。</figcaption>
</figure>
```

- **Wide body**: `viewBox="0 0 862 Hb"`; it renders at its own size in the 940px page column. Height follows the content. The `svg` skill draws standalone bodies 651 wide; here the coordinates below are widened to 862, keeping the type sizes.
- **Phone body**: a wide drawing on a phone shrinks 14px labels to about 5px, so draw a `.fig-tall` version with body width `300` (shown at `<= 767px`). Do not shrink type: move notes under their labels (19px pitch, `<= 20` Japanese characters per line, 30px to the next row), turn horizontal flows into one vertical column (marks `x=30`, text `x=46`, 52px pitch, return paths around `x=8`), and stack legends at 24px pitch. Keep both versions meaning the same. A figure drawn `<= 420` wide may stay single.
- **Caption**: one line of `<= 40` characters. Number figures `FIG 1`, `FIG 2`, … in page order.
- Every `<rect>` and `<text>` stays inside the `viewBox`. Put 1px horizontal and vertical lines on `.5` coordinates and keep other coordinates integer or `.5`.

## Type

| Role | Class | Size / weight |
| --- | --- | --- |
| Section label inside the figure | `.eyebrow` | 11.5px / 500, tracking .08em (English-only: `.mono`, uppercase, `font-size="11"`) |
| Main label (step, item) | `.label` | 14px / 500 |
| Note, condition, legend, value | `.note` | 13px / 400 |
| Line under a label | `.sub` | 12.5px / 400 |
| Bar metric name | `.metric` | 13px / 500 |
| Emphasized value or condition | `.focal-text` (with the size class) | 500, `--focal` |

- Estimate widths at 1em per Japanese character or full-width mark and 0.6em per half-width character: eight 14px Japanese characters take 112px. Keep 10px or more from lines and the next column; if the estimate overflows the column, cut words.
- Place one `<text>` per line and break lines by hand; Japanese line pitch is 19px. Never stretch with `textLength`.
- `<use>` copies may lose class styles, so redraw repeated shapes inside `<g transform>`.

## Composition types

Start from the closest type's dimensions; for a subject that fits none, borrow only how columns and row pitch are fixed. Complete inline `<figure class="fig">` examples (both `862`-wide `.fig-wide` and `300`-wide `.fig-tall`, using `brief.css` classes only) live under `assets/examples/`. **Open only the single example matching the type you are drawing**—never read all four examples upfront.

| Type | Best for | Inline example |
| --- | --- | --- |
| Timeline | Steps, owners, and states along one spine | [timeline.html](../assets/examples/timeline.html) |
| Node flow | Branches, merges, and loops | [node-flow.html](../assets/examples/node-flow.html) |
| Cross-section and layers | States under conditions, layered boundaries | [cross-section.html](../assets/examples/cross-section.html) |
| Before/after bars | Zero-based quantity comparisons | [before-after-bars.html](../assets/examples/before-after-bars.html) |

### Timeline (steps, owners, states)

A spine at the left carries state marks; labels and notes form two columns.

- Columns: mark center `x=7.5`, label `x=28`, note `x=300` (move the note column right when a label is long, keeping 30px from the longest label's end).
- Rows: mark center 4.5px above the label baseline. One-line rows step 30px; a row with a two-line note steps 49px.
- Group headings (`.eyebrow`) sit 40px below the previous last baseline, with the first label 24px below.
- Draw the `.spine` from the first to the last mark before the marks. The legend goes 34px below the last baseline, text 14.5px right of each mark center, 24px or more to the next mark.

```xml
<!-- done / automatic -->
<g transform="translate(7.5 33.5)"><circle class="halo" r="7"/><circle class="ring" r="6.5"/><path class="tick" d="M-3 0 L-0.8 2.3 L3.2 -2.2"/></g>
<!-- human decision (focal) -->
<g transform="translate(7.5 157.5)"><circle class="halo" r="7"/><path class="gem" d="M0 -7 L7 0 L0 7 L-7 0 Z"/></g>
<!-- redo / recovery -->
<g transform="translate(7.5 315.5)"><circle class="halo" r="7"/><path class="tick" d="M5.6 2 A6 6 0 1 1 3.4 -5"/><path class="tick" d="M0.6 -6.6 L3.6 -5 L2.6 -1.8"/></g>
```

### Node flow (branches, merges, loops)

Nodes are `r="5.5"` circles; a different kind of step (decision, exception) is a diamond reaching 7 from its center.

- Columns: thirds of 862 at `x=12, 299, 586`; widen a span when a path condition sits on its line. Tiers 92–110px apart.
- Text: label 14px right of the mark center with its baseline 4.5px below the center; `.sub` 18.5px below that.
- Arrows: start 10px after the label's end and stop 10px before the next mark center (11px for a diamond), ending in a chevron with 4px arms and 7px width. Bend at right angles; route return paths around the outside.
- Conditions: on a horizontal line, centered on a baseline 8–9px above it; on a vertical line, 14px to its right. Only the emphasized condition is `.focal-text`.
- Draw lines first, marks after.

```xml
<path class="wire" d="M120 24 H190"/>
<path class="wire" d="M186 20.5 L190 24 L186 27.5"/>      <!-- right -->
<path class="wire" d="M196.5 101 L200 105 L203.5 101"/>   <!-- down -->
<circle class="node" cx="200" cy="24" r="5.5"/>
<text class="label" x="214" y="28.5">発注書と自動照合</text>
<text class="sub" x="214" y="47">金額と品目を突き合わせる</text>
<path class="node-focal" d="M200 109 L207 116 L200 123 L193 116 Z"/>
```

### Cross-section and layers (states under conditions)

- Repeat the same shape with `<g transform="translate(…)">` and redraw only what changes (water level, path). Keep orientation, scale, and reference height identical.
- Run the reference line (`.level`) as one dashed line across the panels, named once just above it.
- Object outlines `.wall` (1.5px), contents `.water` with a `.surface` boundary, and only the path that makes the difference `.flow`.
- Put each panel's state (`.label`) and condition (`.sub`, 18.5px below) at its top left. Name parts with `.sub` right beside them; no leader lines.
- Stacked layers: parallelograms filled `var(--line-soft)` and outlined `var(--line)`, stepped 50px, depth only by slant. Pass-through paths dashed, stopping points `r="4.5"` `--focal` dots, secondary paths `opacity=".55"`.

### Before/after bars (quantities)

- Per metric: `.metric` name, base bar (`.bar-base`), focal bar (`.bar-focal`) stacked. 12px from the name baseline to the bar top, bars 14px tall with square ends, 6px between the two.
- 82px to the next metric, with a full-width `.rule` between.
- Zero-based. One scale per unit; note the scale in a comment.
- Values 8px right of the bar end: base side `.note`, focal side `.metric`.
- Legend 15px below the last bar: 10px squares, text 6px to their right.

```xml
<text class="metric" x="0" y="14">差し戻しなしで承認された原稿</text>
<rect class="bar-base" x="0" y="26" width="246" height="14"/>
<text class="note" x="254" y="37">41%</text>
<rect class="bar-focal" x="0" y="46" width="408" height="14"/>
<text class="metric" x="416" y="57">68%</text>
<path class="rule" d="M0 76.5 H862"/>
```

## Authoring workflow and subagent delegation

Split figure authoring into two tiers so routine pages stay fast while complex diagrams get dedicated focus and render verification.

### Simple figures (parent agent draws inline)

- Applies to clear, low-density compositions such as a linear few-step timeline or straightforward before/after bars.
- The parent agent follows this file (opening at most the one matching example under `assets/examples/` if helpful), writes `<figure class="fig">…</figure>` directly into the page draft, and skips browser render checks.

### Complex or quality-critical figures (delegate to subagents)

- Applies to node flows with branches, merges, or loops; cross-section or layered state comparisons; high-density figures with many elements or conditions; or whenever the user requests visual verification or extra figure quality.
- When subagents are available, launch **one subagent per complex figure** (in parallel if the page has multiple complex figures).

**Parent brief to each subagent** (include all 5 items):

1. **Figure number and composition type**: e.g. `FIG 2` and `Node flow`.
2. **Question and conclusion**: the single question the figure answers and its one-sentence conclusion (for `figcaption`).
3. **Exact source facts and fixed terms**: exact numbers, units, conditions, and canonical wording so labels match the page prose.
4. **Prose boundary**: what the surrounding section prose covers, so the figure does not repeat it.
5. **Resolved `<skill-dir>` paths**:
   - `<skill-dir>/references/figures.md`
   - The single matching example file (`<skill-dir>/assets/examples/<type>.html`)
   - `<skill-dir>/assets/brief.css`
   - `<skill-dir>/references/render-checks.md`
   - `<skill-dir>/scripts/new-page.mjs`
   - `<skill-dir>/scripts/check-html.mjs`

**Subagent procedure and deliverable**:

1. Read `references/figures.md` and **only** the matching example file to anchor coordinates and spacing, then author `<figure class="fig">…</figure>` containing both `svg.fig-wide` (`viewBox="0 0 862 Hb"`) and `svg.fig-tall` (`viewBox="0 0 300 Hb"`), built solely with `brief.css` classes (no `.plate`, inline `<style>`, or literal colors).
2. Wrap the figure in a minimal temporary HTML file with `/* {{BRIEF_CSS}} */`, inject CSS and run static checks (`node <skill-dir>/scripts/new-page.mjs --inject <tmp.html> && node <skill-dir>/scripts/check-html.mjs <tmp.html>`). When a browser or HTML preview tool is available, inspect the rendered figure in both **light and dark** color schemes at **desktop width and phone width (390 px)** and run the SVG checks in `references/render-checks.md` to fix overlapping text, `viewBox` clipping, lines crossing labels, or unbalanced whitespace.
3. Delete the temporary verification HTML file and return **only** the completed `<figure class="fig">…</figure>` HTML fragment to the parent agent.

### Fallback when subagents are unavailable

If the environment has no subagent tool, the parent agent opens only the matching example file under `assets/examples/`, authors the figure itself, and runs the SVG checks in [render-checks.md](render-checks.md) when a browser or preview tool is available.

## Before handing over

- Hide the caption and check that you can point at the evidence for the opening question on the figure itself: follow a branch to both ends, a comparison to both values or references. Fix layout or labels where the reader would need the prose.
- Check numbers, units, directions, and conditions against the source.
- Complex figures should have passed the static checks and (where a browser/preview tool is available) the SVG checks in [render-checks.md](render-checks.md) at both widths and in both color schemes before insertion.
