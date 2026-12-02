# Figures

Inline SVG figures in an editorial style: structure comes from type hierarchy, small marks, thin lines, and white space, in warm grays with one accent. `brief.css` defines every class below with light and dark values, so a figure carries no `<style>` and no literal colors.

## Decide what the figure proves

Write down, one sentence each, the question the reader should be able to answer from the figure, and its answer. For "when does water flow out?" the answer is "when the surface reaches the lower edge of the overflow", so the figure must let the reader compare those two heights. Settle the positions, lengths, boundaries, and paths that prove the answer before boxing every noun in the source.

| The reader wants to know | Composition |
| --- | --- |
| At which stage who decides | Steps along one axis, with the owner and the condition right at the decision point. Align events that happen at the same time. |
| What passes where and where it stops | Draw the layers or boundaries and follow one representative item from the entrance. Show pass, stop, and detour by where the line ends. |
| How a result feeds the next decision | Find where inputs merge and which step receives the result. End the return arrow at that step and say what it returns. |
| What changes when a condition changes | Keep orientation, viewpoint, and reference position identical across states, so the difference sits in the same place. |
| How much quantities differ | One unit and one scale, each value next to its mark. Bars start at zero. Different units get separate axes. |

When there is too much to show, follow one representative path or split the question into separate figures. Add no numbers, causes, or order that the source lacks, and state any explanatory assumption briefly.

## Pick a type and open its example

| Type | Use it for | Example |
| --- | --- | --- |
| Timeline | Steps, owners, and states along one spine | [timeline.html](../assets/examples/timeline.html) |
| Node flow | Branches, merges, and loops | [node-flow.html](../assets/examples/node-flow.html) |
| Cross-section and layers | The same object under different conditions, layered boundaries | [cross-section.html](../assets/examples/cross-section.html) |
| Before/after bars | Quantities compared from zero | [before-after-bars.html](../assets/examples/before-after-bars.html) |
| Zones and tiles, comparison panels | Who handles which part of a flow; two or three setups side by side | [zone-tiles.html](../assets/examples/zone-tiles.html) |

Open only the example for the type you are drawing. Each one starts with that type's columns, pitch, and parts, followed by a complete figure in both widths. For a subject that fits no type, borrow how the nearest type fixes its columns and row pitch.

The first four are **line figures**, the default: no boxes, for when the reader must follow exact order, branches, states, or quantities. The last is a **tile figure**: flat rounded tiles in tone steps inside dashed zones or washed panels, for overviews, responsibility or layer boundaries, and side-by-side setups, where what belongs to which group is the point, or when the user asks for that look. A page may use both, but one figure never mixes them.

## Frame and sizes

The HTML frame carries the title, lede, and caption; each SVG holds only the figure body.

```html
<figure class="fig">
  <p class="fig-title">請求書が支払われるまで</p>
  <p class="fig-lede">自動照合で済む請求書と、担当者の確認に回る請求書の分かれ目</p>
  <svg class="fig-wide" viewBox="0 0 862 186" role="img" aria-label="…">…</svg>
  <svg class="fig-tall" viewBox="0 0 300 300" role="img" aria-label="…">…</svg>
  <figcaption><span class="fig-no">FIG 2</span>照合で差異が出た請求書と高額の請求書だけが、担当者の確認に回る。</figcaption>
</figure>
```

- **Words.** The title says what is drawn, the lede gives scope or premise, and the caption states the conclusion in one line of 40 characters or fewer. Number figures `FIG 1`, `FIG 2`, … in page order.
- **Wide body.** `viewBox="0 0 862 Hb"`, shown at its own size in the page column. The height follows the content; use the full width.
- **Phone body.** Scaled to a phone, a wide drawing shrinks 14px labels to about 5px, so every figure wider than 420 also gets a `.fig-tall` body 300 wide, shown at 767px and below. Keep the type sizes and recompose instead: notes move under their labels, horizontal flows become one vertical column, legends stack. Each example shows how. Both bodies must mean the same.
- **Coordinates.** Everything stays inside the `viewBox`. Put 1px horizontal and vertical lines on `.5` coordinates and keep other coordinates integer or `.5`.
- **Paper.** The frame is a raised plate: inside it `var(--bg)` and `var(--wash)` already resolve to the plate's colors, so use those two for paper fills and never `--raised` directly.

## Drawing rules

- **Columns and rows.** Limit the body's x coordinates to two or three columns and step rows at a constant pitch. Left-align marks, labels, notes, and legends on those columns.
- **Type, not boxes.** Show a step or item with an 11–14px mark and a `.label`. Draw an enclosure only when the layer, container, or region itself means something.
- **One accent.** Build in warm grays and spend `--focal` on exactly one concept per figure, the answer: the human decision, the new value, the concluding path. Make the same distinction readable from the mark's shape or the label too.
- **Lines mean one thing each.** Arrows show flow or transition; dashed lines show a reference, pass-through, or waiting. Line-figure arrows are a 1px path ending in an open chevron drawn as a second path. Marks get a paper halo (`.node` has one built in; put `.halo` behind custom marks), and lines stop short of them.
- **Short words.** Labels are noun phrases or short verb phrases, notes one line (two at most), conditions and legends a few words. Prefer a word next to the object over a legend; add a legend only when mark types differ, in one row at the bottom left, built from the marks themselves.
- **Flat.** No gradients, shadows, filters, `marker`, thick outlines, pictorial icons, or literal colors, and no rounded corners outside the tile-figure parts. The checker warns on these.

## Classes

| Kind | Class | Use |
| --- | --- | --- |
| Text | `.label` | Main label of a step or item, 14px / 500 |
| | `.note` | Note, condition, legend, value, 13px |
| | `.sub` | One line under a label, 12.5px, lighter |
| | `.eyebrow` | Group heading inside the figure, 11.5px, tracked. English-only: add `.mono`, uppercase, `font-size="11"` |
| | `.metric` | Bar name and the emphasized bar value, 13px / 500 |
| | `.focal-text` | Added to a size class for the one emphasized value or condition |
| Lines | `.wire` | Paths and their chevrons, 1px |
| | `.flow` | The one emphasized path, 1.5px accent |
| | `.spine`, `.rule`, `.level` | Timeline axis, divider, dashed reference |
| Marks | `.node`, `.node-focal` | Filled mark and its accent variant |
| | `.halo`, `.ring`, `.tick`, `.gem` | Parts of composed marks: paper disc, outline circle, check or arc stroke, accent diamond |
| Objects | `.wall`, `.water`, `.surface`, `.area` | Object outline (1.5px), second-hue contents and their boundary, washed region |
| | `.bar-base`, `.bar-focal` | Bars |
| Tile figures | `.zone`, `.panel`, `.tile`, `.tone-1` to `.tone-3`, `.fill-focal`, `.fill-ink`, `.on-fill`, `.pill-text`, `.pipe`, `.pipe-focal`, `.head`, `.head-focal` | Explained at the top of zone-tiles.html |

- Estimate text width at 1em per Japanese character or full-width mark and 0.6em per half-width character: eight 14px Japanese characters take 112px. Keep 10px or more between text and a line or the next column. When the estimate overflows, cut words rather than shrink type.
- Place one `<text>` per line and break lines by hand; Japanese lines step 19px. Never stretch text with `textLength`.
- `<use>` copies can lose class styles, so redraw a repeated shape inside `<g transform>`.

## Simple and complex figures

- **Simple** (a linear timeline of a few steps, plain before/after bars): draw it inline while drafting the page. No browser check is needed.
- **Complex** (a node flow with branches, merges, or loops; a cross-section or layer comparison; a tile figure with zones or a return path; any figure dense with elements or conditions; or one the user wants verified visually): draw it on its own and check how it renders, following "One figure in isolation" in [render-checks.md](render-checks.md).

With subagents available, give each complex figure its own subagent, started in parallel, and keep writing the page meanwhile. Each brief contains:

1. The figure number and type, such as `FIG 2`, node flow.
2. The question the figure answers and the one-sentence answer for the caption.
3. The source facts with exact numbers, units, and conditions, in the wording the page uses, so labels match the prose.
4. What the surrounding prose already explains, so the figure does not repeat it.
5. Absolute paths to this file, the matching example, `render-checks.md`, and the two scripts in `<skill-dir>/scripts/`.

Ask for the finished `<figure class="fig">…</figure>` fragment only, without explanation or a check log.

## Before handing over

- Hide the caption and point at the evidence for the opening question on the figure itself: follow a branch to both ends, a comparison to both values or references. Where the reader would need the prose to understand it, fix the layout or the labels.
- Check numbers, units, directions, and conditions against the source.
