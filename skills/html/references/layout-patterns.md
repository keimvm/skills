# Specialized layout patterns

`SKILL.md` covers narrative briefs, comparison tables, and timelines. Read only the section below that matches the page you are building. Classes that the skeleton does not show (`.decide`, `.ba`, `.cal-grid`, `.chip`, `.gc-col`) are page CSS you write, so read [design-rules.md](design-rules.md) as well.

## Proposal (asking others to act)

Do not organize a proposal in research order (current state → options → conclusion). Use decision order instead:

1. **Problem**: who is stuck on what today.
2. **Obstacle**: why the current way fails.
3. **Proposal**: one decided course of action (omit rejected alternatives and "unapproved" labels).
4. **Plan**: who does what, by when, and how far.
5. **What to agree on**: only decisions the meeting itself must make (owner assignment, direction); routine execution steps stay in Plan.

Give each section its own figure (~5 total). For engineering readers, name the exact feature, setting, permission, or command alongside a short plain-language gloss.

## Paired commentary

Use a two-column pair (stacking left-then-right on mobile) to separate source material from commentary, problem from response, or request from decision. When reviewing someone else's material, distinguish their text from your advice by position, label, and surface cue at once, keep each pair adjacent, and leave out "next steps" nobody asked for. When advising on someone else's slides, give the advice itself rather than a replacement speech script.

## Before and after

Use for revisions, diffs, or edition comparisons:

- Put Before on the left and After on the right; stack only below `46rem`.
- Show matching scope on both sides (full changed paragraph, cross-referenced neighbors, and parent heading), keep unchanged surrounding items for context, and mark an added/removed item explicitly as "not present" on the opposite side rather than collapsing rows.
- Highlight only the changed words (for a full rewrite, highlight nothing and note it in the heading; one change per card). Compare layouts or slides with rendered images on both sides, not prose descriptions.
- Keep both sides on the page background in hairline frames, distinguished by a `.tag` label rather than a dark/gray disabled-looking fill.
- When answering external feedback, open with a short exchange timeline and label each Before/After card with who commented, when, and what they asked.

## Requesting a decision

- Count decisions first: state the count in the hero, place decision sections first, and compress non-decision sections.
- Put each decision in place inside a `.decide` box (a `var(--line)` hairline frame with a `var(--focal)` label) with concrete options and a recommendation (never collect decisions into a bottom summary table). Add an inline `.tag` (`Decision 2/4`) after the nearest heading text.
- Show the actual material beside the box (full text paragraph or 1–2 relevant rendered images; for sequence edits, show 2–3 neighboring slides/steps on each side to show flow).

## Review checklist and collecting answers

- **Reading tracker**: Add a "reviewed" checkbox inside `.card-body` (never in `h4`) that dims checked cards (`opacity: .4; filter: grayscale(1)`) and persists in `localStorage` under a page-specific key with stable `data-id`s.
- **Answer form (3+ items to accept/reject)**: Give each item proposal-specific options (e.g. `apply v1 / apply v2 / skip`, or `apply / change / skip`—clearing when clicked twice), an optional comment input usable without selecting an option, `localStorage` persistence, and one "copy all answers" button at the bottom that copies only answered/commented items for pasting into chat. Keep the item list short and high-confidence.

## Pages presented while talking

Use one column with expanded reference material and at most 2–4 highlights per section. When scrolling together live:

- Frame items from prior notes or your own draft as checks ("is this still how you see it?") with source and date, not settled facts.
- Title discussion items as short issues ending with `？` (in Japanese, `〜か？`) rather than repeated polite full sentences.
- Propose a concrete scope and ask what is missing or extra (noting additions move to the next phase) instead of asking blank open questions.
- Group items by who decides or supplies them (`<= 3` items per card), include one concrete example from real data per item, and omit note-taking inputs or off-topic items.

## Interactive pages (drills, quizzes, mini-tools)

Replace the scrolling hero/TOC layout with a `100dvh` three-row app shell (top title + progress, middle card scrolling internally, bottom prev/next bar; settings/scores in a bottom sheet) using `brief.css` color tokens. For multiple-choice quizzes, balance option lengths so the correct answer is longest below chance rate (e.g. `< 25%` for 4 choices), include close distractors, and shuffle option order.

## Monthly calendar

Use a calendar—not a table—for dated plans (events, trips, milestones, releases):

1. Monday-start 7-column grid, one full-width block per month stacked vertically; generate day cells with code (never by hand) and report source weekday mismatches rather than hiding them.
2. Put confirmed entries inside day cells (`.chip`, at most 3 chip styles: main, deadline, tentative; tall cells only on `.has` days; never merge entries across days/weeks; note deliberate empty stretches; a `var(--wash)` fill + small holiday name on weekends/holidays). Draw chips as small framed labels in token colors, with `var(--focal)` for the deadline only.
3. Scope all rules under `.cal-grid` using `.cal-grid`, `.dow`, `.day` (plus `.pad`, `.has`), `.dn` (with `i` for weekday and explicit `display` on `.cal-grid .day .dn i.hol` when hiding weekday letters), and `.chip`; fold into a vertical dated list at `@media (max-width: 620px)`.

## Time-axis calendar

For 2–5 days with times, draw day columns (`960px` tall, `40px`/hour grid) rather than time-slot table rows:

- Position events scoped as `.gc-col .ev` with `top: calc(var(--s) / 1440 * 960px)` and `height: calc((var(--e) - var(--s)) / 1440 * 960px)`, opaque `var(--bg)`/`var(--wash)` block fills with 1px `var(--line)` frames, and local time (noting secondary time zones inside the block).
- Prevent clipped labels (`overflow-wrap: break-word`): after render, grow any block whose content exceeds its height and pack colliding blocks into side-by-side lanes (`<= 2` lanes; move cancelled/secondary items below the day) until zero blocks overflow or overlap.
- Below ~140 px column width (7 days on laptop or multi-day on mobile), switch to a single-day view with date tabs.

## Schedule coordination

- Shade leave/non-working spans as hatched `var(--line-soft)` bands, reserve `var(--focal)` for the critical path, show movable vs fixed streams when lines converge on a deadline, repeat the critical path as a horizontal chain labeled in days, surface conditional options from messages, and let bar labels wrap (`white-space: normal`, `left + width <= 100%`).
