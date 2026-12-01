# Design rules behind the v2 template

`assets/brief.css` already implements these rules. Read this file **only** when adding custom CSS rules or components beyond `brief.css`, so additions do not break contrast, specificity, or mobile layout.

## Surfaces and color

- **Fixed wash + translucent surfaces**: `body::before` holds the fixed radial wash (`var(--wash)`), `html` sets `var(--page-bg)` for overscroll, and content blocks (`.toc`, `.card`, `.callout.blue`, `.table-wrap`, `.fig`) sit on translucent white surfaces (`var(--surface)`, `var(--surface-shadow)`).
- **Tokens for every color**: The `light` theme swaps all tokens for dark values under `prefers-color-scheme: dark`. Write custom colors as `var(--…)` tokens; a new color needs a token in both the `:root[data-brief="light"]` block and its dark block. Keep `.on-light` text on `.s-1`–`.s-4`, `.s-tile`, or the figure background and `.on-deep` text on `.s-deep`/`.s-ink`, since `.on-light` turns pale in dark mode.
- **Thin gradient accents only**: Gradients appear only as thin bars (`.hero-in::before`, `section::before`), `.eyebrow` section numbers (`background-clip: text` with solid fallback), and `.s-deep` SVG fills. Never add a full-width dark hero band, card header bands, per-section hues, square filled number badges, or gradients on `th` cells.
- **Small pills for state**: Use `.tag.t-new` (gold) or `.tag.t-fact` (soft blue) as compact point accents rather than painting large surfaces.
- **One enclosure per level**: Never combine a tinted background, thick colored border (`3px+`), `border-radius`, and `padding` on one box, and never nest a framed box inside a `.card`. Distinguish roles inside a card with a bottom hairline (`var(--hair)`), `.card.muted`, or a small pill label.

## Hero

- Place `.hero` outside `.wrap` and align its contents inside `.hero-in`.
- Keep `.hero` transparent on the wash with token text colors (`var(--blue-deep)` / `var(--ink)`). Never add a hero `background` or `.hero, .hero * { color: #fff }`—both fail `check-html.mjs` on v2 pages.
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
