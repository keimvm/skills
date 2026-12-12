# Browser render checks

The static checker cannot see how a page renders: labels that overlap or leave their box, text sitting on a line, content wider than the screen. Run these checks only for a complex figure, a page with custom layout CSS (calendars, time-axis columns, custom grids), or a visual defect the user reports. Standard pages need only `check-html.mjs`. Without a browser or preview tool, skip the checks and tell the user the rendering was not verified.

## Run the checks

1. Inline the check script into the page:
   ```bash
   node <skill-dir>/scripts/new-page.mjs --inject --checks <file.html>
   ```
2. Open the file in the browser and evaluate `briefChecks()` in the page. It returns the issues found at the current viewport width, in both light and dark, and `[]` when the page is clean. Run it at desktop width and again at 390px. If the tool cannot run scripts on a local file, serve the file's directory from a local HTTP server for the duration of the check.
3. Fix the cause of each issue and repeat from step 1 until both widths return `[]`.
4. Run the normal finish command (`--inject` without `--checks`), which removes the check script.

`briefChecks()` reports:

- **Clipped geometry** such as a return path, arrowhead or endpoint beyond the `viewBox`. Suspect outlines are sampled after group transforms. Inspect fine strokes at the edges as well.
- **Figure labels** that run outside the `viewBox`, stick out of their box, overlap another label, sit on a line, or have too little contrast against the fill under them. Cut words or move the label; never shrink the type.
- **Page text** with too little contrast against its background.
- **Horizontal overflow** at the current width, naming the first elements that cause it. Fix the cause (`nowrap`, a fixed width, a missing `min-width: 0`); never hide it with `overflow-x: hidden` on `html` or `body`.
- **Calendar chips** (`.cal-grid .chip`) that leave their day cell.

Then look at the page itself, since some defects have no measure: lopsided white space, an arrow that misses its target, a custom badge or illustration misaligned with its neighbors. `briefChecks.scheme('dark')` switches the page to its dark colors for a look or a screenshot when the tool cannot emulate dark mode; `'light'` and `'auto'` switch back.

## One figure in isolation

A complex figure is drawn and checked on its own before it goes into the page.

1. Read [figures.md](figures.md) and only the matching example, then draw the `<figure class="fig">…</figure>` with both SVG bodies, using `brief.css` classes only.
2. Save the figure in this wrapper, in a temporary directory outside the user's project (`mktemp -d`):
   ```html
   <!doctype html>
   <html lang="ja" data-brief="light">
   <head>
   <meta charset="utf-8">
   <meta name="viewport" content="width=device-width, initial-scale=1">
   <meta name="robots" content="noindex, nofollow">
   <title>FIG check</title>
   <style>/* {{BRIEF_CSS}} */</style>
   </head>
   <body><div class="wrap">
   <!-- figure here -->
   </div></body>
   </html>
   ```
3. Inject with `--checks` and run the static checker:
   ```bash
   node <skill-dir>/scripts/new-page.mjs --inject --checks <tmp.html> && node <skill-dir>/scripts/check-html.mjs <tmp.html>
   ```
   Fix every `NG` and `WARN`; the `WARN` about the inlined render-check script is expected here.
4. Run `briefChecks()` as above at both widths, so that the wide body and the phone body are each measured, and fix the figure until both return `[]`.
5. Delete the temporary directory and hand back only the `<figure class="fig">…</figure>` fragment.
