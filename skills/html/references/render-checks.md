# Browser render checks

Check the assembled page in one pass, including all complex figures. This exercises real container widths, page CSS and shared IDs. Isolate a fragment only to diagnose a defect. If browser access is unavailable, still run the final static checks and disclose the gap.

1. Temporarily instrument the draft:
   ```bash
   node "<skill-dir>/scripts/new-page.mjs" --inject --checks "<file.html>"
   ```
2. Open the local file. After fonts load, evaluate `briefChecks()` at desktop width and 390px. It checks the current viewport in both themes and restores automatic colors. Expect `[]`. For tight layouts try 320px and both sides of the affected breakpoint. Open hidden panels or states that contain relevant content.
3. Inspect the rendered result too. Check that the intended drawing appears once at each width. Trace the key relationship, endpoints, labels and reading order. Check dark colors with `briefChecks.scheme('dark')` and restore with `briefChecks.scheme('auto')`. Exercise custom controls, including by keyboard.
4. Fix causes and reload. Recheck affected widths and states. The script stays installed during content edits. Return to the [final command](../SKILL.md#finish-and-verify) to remove it and check the delivered file.

## Interpreting results

- **Clipping, collisions and contrast.** Reflow labels, move geometry or adjust the frame. Never shrink text to hide a problem. The script samples visible outlines after transforms. Inspect fine strokes, intentional overlap, masks, reused symbols and complex fills directly.
- **Overflow and calendar chips.** Fix the reported component, wrapping or grid constraints. Never hide overflow on the document.
- **Static checks.** `check-html.mjs` cannot judge rendered geometry or meaning. A warning about the temporary check script is expected only during verification.
