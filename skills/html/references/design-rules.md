# Design rules for custom CSS

`assets/brief.css` already implements these rules. Read this only when a page adds CSS rules or components of its own, so the additions keep the look, stay readable in both color schemes, and hold up on phones. The builder puts the draft's `css` after the bundled rules.

## Surfaces and color

- **Paper and hairlines.** Everything sits on the flat paper (`var(--bg)`). Blocks are separated by 1px frames and rules: `var(--line-soft)` for frames and dividers, `var(--line)` for table headers and quotes. Only `.callout` and `.card.muted` take the pale `var(--wash)` fill. Figures are the one exception: a plate one step brighter than the paper with a `var(--line)` frame, which sets them apart from the text without shadows.
- **Tokens for every color.** Text is `var(--ink)` (headings, main text), `var(--ink-2)` (secondary text, labels, figure captions), or `var(--faint)` (meta, notes, `FIG` numbers). The tokens switch to dark values under `prefers-color-scheme: dark`, so a literal color breaks one of the two modes. A new color needs a token in both the `:root[data-brief="light"]` block and its dark block.
- **One accent.** `var(--focal)` marks only the one thing the reader must see, such as a `.tag.t-new` or the decision in a figure. `var(--hue-2)` is a second hue for figures, used at low opacity. No per-section hues, full-width bands, card header bands, filled number badges, or colored text for emphasis (use `<b>`).
- **One enclosure per level.** Do not combine a tinted background, a thick colored border, and padding on one box, and do not nest a framed box inside a `.card`. Separate roles inside a card with a bottom hairline, `.card.muted`, or a small `.tag`.
- **No accent edges.** A colored border of 3px or more on one side of a card or box fails the checker. Only headings may carry a left rule.

## Type

- Headings are `var(--ink)` at weight 600.
- Small structural labels (`.kicker`, `.eyebrow`, the contents heading and numbers, `.fig-no`) use `var(--mono)` at 11.5–12px with `.03`–`.08em` tracking. Give a custom label of this kind the same treatment instead of a colored pill.

## Hero

- `.hero` sits outside `.wrap` with its contents inside `.hero-in`, limited to `.kicker`, `h1`, one `.sub` line, and `.meta`. Put `code`, long paths, and navigation chips in `.wrap` or `footer`.
- Keep it transparent with token text colors. A hero `background` or `.hero, .hero * { color: #fff }` fails the checker.
- Keep the top padding at `calc(64px + env(safe-area-inset-top, 0px))` or more, so the title clears phone status bars.

## Scoping and specificity

- Scope custom rules under `.wrap` or a component root (`.cal-grid`, `.gc-col .ev`), so generic names like `.day` or `.ev` never collide across components.
- Pair `color` and `background` at matching specificity. `.wrap code` (0,1,1) beats a bare `pre code` (0,0,2), so write `.wrap pre` and `.wrap pre code` with an explicit `color`; bare `pre` or `code` rules fail the checker.
- Style container headers through child selectors (`.card > h4`, `.ba > section > h5`), so nested headings are unaffected.

## Custom components

- For tables beyond the standard block, keep a `.table-wrap` around the table, use an explicit `thead` and let long values wrap. Avoid fixed minimum widths. Merge repeated values only where the comparison stays unambiguous.
- Keep at least 36px bottom padding on sections and 16–24px vertical margin between adjacent blocks. Grid gaps only separate items inside the grid.
- A side-by-side pair of readable images needs about 760px of container width. Stack at narrower widths. Prefer fewer images over reducing readable text to fit the file budget.
