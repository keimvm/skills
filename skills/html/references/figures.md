# Figures

## Design from the evidence

Decide what the reader should be able to point to without reading the caption. Choose the spatial relationship that makes it visible. Invent the composition, combine techniques or adapt an example. Use the gallery and CSS classes only where they help.

For example, an overnight closure can be hard to read as two calendar entries. On a 24-hour dial one arc crosses midnight. Mark both endpoints, label the next day and give the duration. If the real question is how several closures compare in length, align their intervals on one time scale instead.

1. **Place the evidence first.** Draw the decisive gap, change, route or common reference. Use space, position, shape, texture, custom paths or a small illustration purposefully. Group related marks. Leave breathing room between groups. Repeat a layout for direct comparisons. Keep ordinary lists and lookup tables in HTML.
2. **Keep the encoding honest.** Use the same units, scale and viewpoint for like quantities or states. Start length comparisons at zero. Show proportional time only when durations are known. Label schematics and estimates. Distinguish inferred links with a label and a different stroke. Never add unsupported order, precision or causality.
3. **Guide the eye.** Use the page tokens in SVG attributes (`stroke="var(--ink)"`, `fill="var(--wash)"`) or the classes below. Reserve `--focal` for the key distinction. Pair color with a label or shape. Keep supporting geometry quiet. Inside `.fig`, `--bg` and `--wash` match the plate. Check both themes.
4. **Label locally.** Place names near marks and conditions on the paths they govern. Use leaders or a small key only where they reduce ambiguity. Budget about 1em per full-width character, 0.6em per half-width and 10px clear of adjacent marks. Set a text class or token fill so labels survive dark mode. Reflow instead of shrinking or forcing `textLength`.
5. **Resolve complexity.** For paths, distinguish alternatives from simultaneous work. Show the join condition and return destination. Separate crossings from junctions. For layers, align landmarks in local coordinates and keep labels outside projections. When crowded, pair an overview with a close-up or split independent questions.

## Figure blocks

Write one title, optional lede, alternative text and caption per figure. The alternative text should convey decisive values, units and conditions. The caption states the finding. Choose one of the following ways to draw it.

```json
{"figure":{
  "title":"公開までの流れ",
  "alt":"原稿の整理後に編集者が確認し、承認された記事だけを配信する。",
  "caption":"編集者が承認した記事だけが配信される。",
  "timeline":[{"label":"原稿の整理"},{"label":"確認","note":"編集者が承認","focal":true},{"label":"配信"}]
}}
```

- Use `timeline` for order alone. The builder spaces milestones by order and wraps labels. For proportional time use a schedule or a custom drawing. Milestone labels and notes, series names and row labels accept plain text and date runs such as `["受付 ",{"date":"2026-03-02","short":true}]`.
- For a paired comparison replace `timeline` with `"bars":{"series":["導入前","導入後"],"unit":"%","rows":[["承認率",41,68],["訂正率",6.2,2.4]]}`. Use one unit and two nonnegative numbers per row. Set `max` to set an explicit upper bound. The default upper bound is 100 for percentages up to 100 and otherwise the largest value. Both presets derive the desktop and phone SVGs from the same data.
- Bar values can also be decimal strings such as `"62.0"` or `"1,440,000"`. Keep source precision. The builder groups thousands and uses the numeric value to scale the bars.
- For original geometry use `"drawing":{"width":300,"height":160,"marks":"<circle class='ring' cx='150' cy='80' r='60'/>"}`. Supply only authored inner SVG markup. The builder supplies the frame, viewBox, accessible labels and numbering. Local IDs, use references and paint URLs in attributes are scoped to each drawing. Links to page sections retain their targets.
- When scaling loses detail, replace `drawing` with `wide` and `tall` drawing objects. Stack, rotate or reroute on phones. Keep labels, endpoints and strokes inside each view. Treat branches, loops, matched states, layers, dense labels, transforms and clipping as complex for [render checks](render-checks.md).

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
