# Figures

## Design from the evidence

Decide what the reader should be able to point to without reading the caption. Choose the spatial relationship that makes it visible. Invent the composition, combine techniques or adapt an example. Use the gallery and CSS classes only where they help.

For example, an overnight closure can be hard to read as two calendar entries. On a 24-hour dial one arc crosses midnight. Mark both endpoints, label the next day and give the duration. If the real question is how several closures compare in length, align their intervals on one time scale instead.

1. **Place the evidence first.** Draw the decisive gap, change, route or common reference. Use space, position, shape, texture, custom paths or a small illustration purposefully. Group related marks. Leave breathing room between groups. Repeat a layout for direct comparisons. Keep ordinary lists and lookup tables in HTML.
2. **Keep the encoding honest.** Use the same units, scale and viewpoint for like quantities or states. Start length comparisons at zero. Show proportional time only when durations are known. Label schematics and estimates. Distinguish inferred links with a label and a different stroke. Never add unsupported order, precision or causality.
3. **Guide the eye.** Use the page tokens in SVG attributes (`stroke="var(--ink)"`, `fill="var(--wash)"`) or the classes below. Reserve `--focal` for the key distinction. Pair color with a label or shape. Keep supporting geometry quiet. Inside `.fig`, `--bg` and `--wash` match the plate. Check both themes.
4. **Label locally.** Place names near marks and conditions on the paths they govern. Use leaders or a small key only where they reduce ambiguity. Budget about 1em per full-width character, 0.6em per half-width and 10px clear of adjacent marks. Set a text class or token fill so labels survive dark mode. Reflow instead of shrinking or forcing `textLength`.
5. **Resolve complexity.** For paths, distinguish alternatives from simultaneous work. Show the join condition and return destination. Separate crossings from junctions. For layers, align landmarks in local coordinates and keep labels outside projections. When crowded, pair an overview with a close-up or split independent questions.

## Frame and responsive layout

```html
<figure class="fig">
  <p class="fig-title">図の主題</p>
  <p class="fig-lede">読み取りに必要な前提があれば添える</p>
  <svg viewBox="0 0 300 220" style="max-width:368px" role="img" aria-label="…">…</svg>
  <figcaption><span class="fig-no">FIG 1</span>図から読み取れる結論を短く書く。</figcaption>
</figure>
```

- **One drawing** works when labels and evidence stay clear on phones. Omit both variant classes. Fit the `viewBox` to the drawing and cap the display width for a compact illustration. The dimensions above are illustrative.
- **Two drawings** help when scaling loses detail, especially for labeled views wider than 420 units. Replace the single SVG with siblings inside the same frame, removing the inline width cap. Use `.fig-wide` (typically 862 units) above 767px and `.fig-tall` (typically 300 units) at or below it. Stack, rotate or reroute to keep type readable. Use unique IDs across the document and keep paint and clip references within each variant.
- Give each drawing `role="img"` and a meaningful `aria-label` that conveys the same decisive values, units and conditions at either width. Number figures in reading order. Let the caption state the finding and a short paragraph explain its significance.
- Check each route, scale and label against the source at both sizes. Include strokes, endpoints and text inside the `viewBox`. Treat branches, loops, matched states, layers, dense labels, transforms and clipping as complex for [render checks](render-checks.md).

## Useful classes

| Purpose | Classes |
| --- | --- |
| Type | `.label` (14px), `.note` (13px), `.sub` (12.5px), `.index`, `.eyebrow`, `.mono` |
| Numbers and emphasis | `.metric`, `.value`, `.focal-text` |
| Paths and guides | `.wire`, `.flow`, `.spine`, `.rule`, `.guide`, `.level` |
| Marks | `.node`, `.node-focal`, `.halo`, `.ring`, `.tick`, `.gem` |
| Shapes and fills | `.wall`, `.water`, `.surface`, `.area`, `.bar-base`, `.bar-focal` |
| Groups | `.zone`, `.panel`, `.tile`, `.tone-1` to `.tone-3`, `.fill-focal`, `.fill-ink`, `.on-fill`, `.pill-text` |
| Connectors | `.pipe`, `.head`, `.pipe-focal`, `.head-focal` |

## Optional examples

Skip these when the design is clear. For a specific construction detail, start with the opening comment of the closest example. Read its markup only as needed. Borrow the technique and recompute positions for the actual data and longest labels.

- [Timeline](../assets/examples/timeline.html) — spacing milestones and rotating a spine
- [Conditional flow](../assets/examples/node-flow.html) — labeling a fork and its outcomes
- [Parallel review](../assets/examples/parallel-review.html) — joining paths and routing a return
- [Cross-section](../assets/examples/cross-section.html) — aligning a threshold across states
- [Map layers](../assets/examples/map-layers.html) — projecting and assembling a shared plan
- [Paired bars](../assets/examples/before-after-bars.html) — comparing changes across units
- [Zones and tiles](../assets/examples/zone-tiles.html) — showing ownership and handoffs
