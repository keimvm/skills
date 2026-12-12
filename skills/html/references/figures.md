# Figures

Use inline SVG in the page's editorial style. Build structure with type, small marks, fine lines and open space. Use the classes in `brief.css` and its color tokens so both themes work without a figure stylesheet.

## Pick the relationship to show

Write the reader's question and its answer in one sentence each. For "when does water flow out?", the answer is "when the surface reaches the lower edge of the overflow". The evidence is the distance between two heights. Put them on a shared reference before adding any words.

Open **one** example, chosen by the relationship. Each starts with its construction and dimensions, then shows the complete figure at both widths. Reuse the geometry with the source's facts, units and conditions. Never invent a scale, order or causal link.

| Question | Composition | Example |
| --- | --- | --- |
| When does someone intervene? | Timeline. Place milestones on one spine. Use equal spans for order and proportional spans for elapsed time. | [timeline.html](../assets/examples/timeline.html) |
| Which condition sends an item down another path? | Conditional flow. Show a direct route, a detour and where each outcome ends. | [node-flow.html](../assets/examples/node-flow.html) |
| Which tasks run together, and what has to be done again? | Parallel branches, a join and a return to a specific step. | [parallel-review.html](../assets/examples/parallel-review.html) |
| What changes at a threshold? | Matched cross-sections. Keep the viewpoint, scale and datum fixed across states. | [cross-section.html](../assets/examples/cross-section.html) |
| How do parts fit together? | Exploded layers and their assembled view, both drawn from the same coordinates. | [map-layers.html](../assets/examples/map-layers.html) |
| How much did a measure change? | Paired bars from zero. Use one scale per unit, label values directly and align the differences. | [before-after-bars.html](../assets/examples/before-after-bars.html) |
| Who owns each step, and where does work change hands? | Zones and tiles. Group steps by owner. For a comparison, align equivalent steps across panels. | [zone-tiles.html](../assets/examples/zone-tiles.html) |

Use a **line figure** by default. A mark and a short label are enough for a step. Draw an enclosure when the container or boundary matters. Use a **tile figure** for membership, responsibility or side-by-side setups, with flat tiles in dashed zones or washed panels. Keep one visual language within a figure.

## Frame and sizes

The HTML frame carries the title, lede and conclusion. Each SVG holds just the drawing.

```html
<figure class="fig">
  <p class="fig-title">請求書の照合と支払予約</p>
  <p class="fig-lede">発注書と金額・品目を照らし合わせる例</p>
  <svg class="fig-wide" viewBox="0 0 862 236" role="img" aria-label="…">…</svg>
  <svg class="fig-tall" viewBox="0 0 300 339" role="img" aria-label="…">…</svg>
  <figcaption><span class="fig-no">FIG 2</span>照合で差が出た請求書と10万円以上の請求書は、担当者が確認する。</figcaption>
</figure>
```

- The title names the subject, the lede gives the premise and the caption states the conclusion in up to 40 characters. Number figures in page order. Give both SVGs the same meaningful `aria-label` describing the relationship, including the decisive values or conditions.
- Draw the wide body at 862 units, with a height fitted to the content. Anything wider than 420 also gets a 300-wide `.fig-tall` body for screens up to 767px. Recompose at the same type sizes. Move notes under labels, rotate a spine or stack views. Preserve parallel work, shared scales and return destinations.
- Keep marks, arrow tips, strokes and text inside the `viewBox`. Put 1px horizontal and vertical strokes on half units where practical. Preserve exact proportions for data.
- Inside the frame `var(--bg)` and `var(--wash)` resolve to the plate colors. Use them for paper and fills.

## Compose the drawing

1. **Place the evidence first.** Establish an axis or a pair of aligned views. Give repeated units a common pitch, align like labels on one baseline and leave extra space between groups. Size columns for the longest label. Use spare width for comparisons, parallel tracks or a detail that explains the result.
2. **Control emphasis.** Keep the supporting structure pale, the primary marks and names dark, and the warm accent on one idea. A change of shape, line weight or wording must identify it even without color. Reserve the second hue for material such as water. Avoid decoration, gradients, shadows, filters, `marker`, literal colors and rounded boxes outside the tile parts.
3. **Label locally.** Place names by their marks and conditions on the outgoing segment they govern. Use a fine leader for a distant part, ending short of the object. Keep notes to one line or two. Use a small key made from the actual marks only when direct labeling would repeat words.
4. **Budget for type.** Allow 1em per full-width character, about 0.6em per half-width character and at least 10px clear of adjacent columns and paths. Use one `<text>` per line, stepping Japanese baselines by 19px. Shorten or reflow crowded lines. Never shrink text or force it with `textLength`.

## Complex drawings

- **Flows.** Trace one item from entry to every possible exit. Distinguish alternatives (conditions on the fork) from parallel work (a shared start and an explicit join condition). Reserve a clear outside lane for feedback and end its arrow at the step that repeats. A waiting line has no arrow.
- **Routing.** Order branches to avoid crossings. Put a dot only at a real junction. If independent lines must cross, break the secondary line at the crossing. Use consistent bends, with a short straight run into each arrow. Draw wires first, then marks with paper halos and an open gap to each arrow tip. Keep dashed references distinct from any labeled uncertainty.
- **Physical structure.** Draw in local coordinates. Repeat a section with `<g transform="translate(…)">` or project each layer with the same matrix and a different offset. Align corresponding points with faint guides. Paint back to front and keep text outside scaled or skewed groups. Repeat small paths directly to preserve their styles.
- **Density.** Keep interacting parts together. If paths still compete with labels, pair an overview with a close-up, repeating the same landmarks and terms. Split independent questions into separate figures.

## Classes

| Class | Use |
| --- | --- |
| `.label`, `.note`, `.sub` | Main name (14px, 600), explanation or condition (13px), secondary line (12.5px) |
| `.index`, `.eyebrow`, `.mono` | Step number (12px mono), tracked group name (11.5px), monospaced text |
| `.metric`, `.value`, `.focal-text` | Bar value (13px), key number or change (21px), accent added to a text class |
| `.wire`, `.flow` | Path and separate open chevron (1px), emphasized route (1.5px) |
| `.spine`, `.rule`, `.guide`, `.level` | Axis, divider, faint dashed alignment, stronger dashed reference |
| `.node`, `.node-focal` | Filled mark with paper halo, neutral or accent |
| `.halo`, `.ring`, `.tick`, `.gem` | Paper disc, outline circle, check or arc, accent diamond |
| `.wall`, `.water`, `.surface`, `.area` | Object outline, translucent contents, surface, washed region |
| `.bar-base`, `.bar-focal` | Baseline and emphasized bars |
| `.zone`, `.panel`, `.tile`, `.tone-1` to `.tone-3` | Dashed boundary, washed group, outlined tile, increasing depth |
| `.fill-focal`, `.fill-ink`, `.on-fill`, `.pill-text` | Accent or dark fill, contrasting text on either, group name pill text |
| `.pipe`, `.head`, `.pipe-focal`, `.head-focal` | Tile connector and filled arrowhead, neutral or accent |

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
- Trace each branch, join and return in both widths. Check the numbers, units, directions and conditions against the source and the accessible description.
