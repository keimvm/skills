# Complex figures

Read this only for a complex or quality-critical figure (see "Simple and complex figures" in [figures.md](figures.md)). Each such figure gets one subagent, so its author can focus on that figure alone and check how it renders. Start the subagents for several figures in parallel, and keep writing the page while they work.

## Brief for each subagent

1. **Figure number and composition type**: e.g. `FIG 2`, Node flow.
2. **Question and conclusion**: the one question the figure answers, and its one-sentence answer for `figcaption`.
3. **Source facts and fixed terms**: exact numbers, units, and conditions, and the wording the page prose uses, so labels match it.
4. **Prose boundary**: what the surrounding section prose explains, so the figure does not repeat it.
5. **Absolute paths** under `<skill-dir>`:
   - `references/figures.md`
   - the one matching example, `assets/examples/<type>.html`
   - `references/figure-delegation.md` (this file, for the procedure below)
   - `references/render-checks.md`
   - `scripts/new-page.mjs` and `scripts/check-html.mjs`

Ask for the finished `<figure class="fig">…</figure>` fragment only, with no explanation or check log.

## Subagent procedure

1. Read `figures.md` and only the matching example, then draw `<figure class="fig">…</figure>` with `.fig-title`, `.fig-lede`, `svg.fig-wide` (`viewBox="0 0 862 Hb"`), `svg.fig-tall` (`viewBox="0 0 300 Hb"`), and `figcaption` with `span.fig-no`. Use `brief.css` classes only: no `.plate`, `<style>`, or literal colors. Do not read `assets/brief.css`.
2. Paste the figure into this wrapper, saved in a temporary directory outside the user's project (`mktemp -d`):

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
   <body><main class="wrap"><section><h2>FIG check</h2>
   <!-- figure here -->
   </section></main></body>
   </html>
   ```

   Run `node <skill-dir>/scripts/new-page.mjs --inject <tmp.html> && node <skill-dir>/scripts/check-html.mjs <tmp.html>`. Fix every `NG` and figure `WARN`; the `WARN` about under 150 characters of prose belongs to the page and is expected here.
3. When a browser or HTML preview tool is available, open the file at desktop width and at 390 px, each in light and dark, and run the "SVG label bounds and overlaps" and "SVG labels on dark lines and dark fills" scripts from `render-checks.md`. Fix overlapping text, text outside the `viewBox`, lines crossing labels, and lopsided white space until both scripts return `[]`.
4. Delete the temporary directory and return only the `<figure class="fig">…</figure>` fragment.

## Without subagents

Open only the matching example, draw the figure yourself, and when a browser or preview tool is available, run the two SVG scripts in [render-checks.md](render-checks.md) at both widths and in both color schemes on the finished page.
