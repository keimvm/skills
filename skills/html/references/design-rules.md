# Design rules for custom CSS

`assets/brief.css` already implements these rules. Read this only when a page adds CSS rules or components of its own, so the additions keep the look, stay readable in both color schemes, and hold up on phones. Page rules go after the placeholder in the page's `<style>`.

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

## Tables

- Wrap header rows in an explicit `<thead>`. Without it the browser builds only a `<tbody>` and the header styling is lost.
- Never set `min-width` on `table` (it fails the checker), and use `white-space: nowrap` only on short headings or numbers.
- Wrap tables in `.table-wrap`, keep columns readable around 390px, and turn a table that only works wide into cards or a figure.
- For a comparison across options, put the options in columns, group rows under merged category cells, and merge repeated values with `colspan` so the differences stand out.

## Cards and spacing

- `.card` has no outer padding: `.card > h4` sits above a hairline and text goes inside `.card-body`.
- Keep at least 36px bottom padding on `section` and 16–24px vertical margin between adjacent blocks. Grid `gap` only spaces items inside the grid.

## Images

- Show images meant to be read (screenshots, documents, slides) at full width, one per row with a caption. A two-column before/after pair of images needs about 760px of container width.
- Keep the file around 1 MB by embedding fewer images, or by choosing the smaller of reduced-palette PNG and JPEG, not by shrinking images that contain readable text.
- For product comparisons, include an image specific to each item (check that `og:image` is not a shared site logo), an official link, and a purchase link.
