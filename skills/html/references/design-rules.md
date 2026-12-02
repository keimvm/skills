# Design rules behind the v2 template

`assets/brief.css` already implements these rules. Read this file **only** when adding custom CSS rules or components beyond `brief.css`, so additions do not break contrast, specificity, or mobile layout.

## Surfaces and color

- **Paper and hairlines**: The page and its figures share the `svg` skill's tokens. Everything sits on the flat paper background (`var(--bg)`); blocks are separated by 1px frames and rules (`var(--line-soft)` for frames and dividers, `var(--line)` for table headers and quotes), and only `.callout` and `.card.muted` take the pale `var(--wash)` fill. Figures (`.fig`) are the one exception: a raised plate one step brighter than the paper (`var(--raised)`) with a `var(--line)` frame, so they stand apart from the text without shadows. No gradients, shadows, `backdrop-filter`, or rounded boxes.
- **Tokens for every color**: Text uses `var(--ink)` (headings, main text), `var(--ink-2)` (secondary text, labels), and `var(--faint)` (meta, notes, `FIG` numbers). Figure captions state the conclusion, so they use `var(--ink-2)`. The `light` theme swaps all tokens for dark values under `prefers-color-scheme: dark`; a new color needs a token in both the `:root[data-brief="light"]` block and its dark block.
- **One accent**: `var(--focal)` marks only the one thing the reader must see (a `.tag.t-new`, the decision in a figure). `var(--hue-2)` is an optional second hue for figures, used at low opacity. Never add per-section hues, full-width bands, card header bands, filled number badges, or colored text for emphasis (use `<b>`).
- **One enclosure per level**: Never combine a tinted background, thick colored border (`3px+`), and `padding` on one box, and never nest a framed box inside a `.card`. Distinguish roles inside a card with a bottom hairline (`var(--line-soft)`), `.card.muted`, or a small `.tag` label.

## Type

- Headings are `var(--ink)` at weight 600; secondary text and figure captions are `var(--ink-2)`, meta `var(--faint)`.
- Small structural labels (`.kicker`, `.eyebrow`, `.toc h2`, `.fig-no`, table-of-contents numbers) use `var(--mono)` at 11.5–12px with `.03`–`.08em` tracking, matching the figure eyebrows and `FIG` numbers. Use the same for any custom label of this kind instead of a colored pill.

## Hero

- Place `.hero` outside `.wrap` and align its contents inside `.hero-in`.
- Keep `.hero` transparent on the page with token text colors (`var(--ink)` / `var(--ink-2)`). Never add a hero `background` or `.hero, .hero * { color: #fff }`—both fail `check-html.mjs` on v2 pages.
- Keep top padding at `calc(64px + env(safe-area-inset-top, 0px))` or more (`brief.css` uses `76px` desktop / `68px` mobile) so titles clear phone status bars.
- Limit the hero to `.kicker`, `h1`, one `.sub` line, and `.meta`. Put `code`, long paths, and navigation chips in `.wrap` or `footer`.

## Scoping and specificity

- Scope custom body rules under `.wrap` or component roots (`.cal-grid`, `.gc-col .ev`) so generic names like `.day` or `.ev` never collide across components.
- Pair text `color` and `background` at matching specificity. Because `.wrap code` (0,1,1) beats bare `pre code` (0,0,2), always write `.wrap pre` and `.wrap pre code` with explicit `color` (bare `pre`/`code` fails `check-html.mjs`).
- Style container headers via child selectors (`.card > h4`, `.ba > section > h5`) so nested headings are unaffected.

## Tables

- Always include an explicit `<thead>` around header rows; `<table><tr><th>` creates only `<tbody>` and loses `thead` styling.
- Never set `min-width` on `table` (fails `check-html.mjs`), and use `white-space: nowrap` only on short headings or numbers.
- Wrap tables in `.table-wrap` for horizontal touch scrolling, keep columns readable around 390 px, and convert wide-only tables into cards or a figure.
- For multi-option comparisons ("show X for each Y"), put options across columns, group rows under merged category cells, and merge repeated values with `colspan` so differences stand out.

## Cards and spacing

- `.card` uses `overflow: hidden` with zero outer padding: `.card > h4` sits above a hairline and text goes inside `.card-body`. With three or fewer single-word items, write a list instead of cards.
- Keep at least `36px` bottom padding on `section` and `16–24px` vertical margin between adjacent blocks (CSS Grid `gap` only spaces items inside the grid).
- **No accent edges**: Never add a `3px+` colored border on one side of a card or box (fails `check-html.mjs`); only `h1`–`h6` headings (such as `h3`) may carry a left rule.

## Images

- Show images meant to be read (screenshots, documents, slides) at full width, stacked one per row with a caption; two-column Before/After image pairs need roughly 760 px of container width.
- Keep the total HTML file around 1 MB or less by embedding fewer images (or choosing the smaller of reduced-palette PNG vs JPEG), not by shrinking images containing readable text.
- For product comparisons, include an item-specific image (verify `og:image` is not a shared site logo), an official link, and a purchase link.
