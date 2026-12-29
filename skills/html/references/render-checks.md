# Browser render checks

Check the assembled local file. If a browser is unavailable, run the static build and disclose the gap.

1. Add `--checks` to the build or instrument an existing file with `node "<skill-dir>/scripts/new-page.mjs" --inject --checks brief.html`.
2. Open it and evaluate `await briefChecks.widths()`. Expect `[]`. It waits for fonts and checks desktop, phone and breakpoint widths in both themes. For a custom breakpoint pass an array of widths. Temporary frames copy the current DOM, lay out timed events and cycle through date tabs without replaying custom scripts.
3. Inspect the design and interactions directly. Trace the intended relationship, endpoints, labels, fine strokes and reading order. Check custom controls including keyboard access. For a changed state use `briefChecks()` in the live viewport. For dark mode use `briefChecks.scheme('dark')`, then restore with `briefChecks.scheme('auto')`.
4. Reflow crowded labels and fix sizing or positioning at the cause. Do not hide overflow or shrink type. After fixes, reload and repeat. Finish with `node "<skill-dir>/scripts/build-page.mjs" --update brief.html` to remove instrumentation and run the delivery checks.
