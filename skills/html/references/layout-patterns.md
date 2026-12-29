# Blocks and layouts

Use only the patterns that help the reader. Each example in the first array is one entry in a section's `blocks`. Text in paragraphs, notes, cells, lists, card bodies and captions accepts inline runs as in [the draft](../SKILL.md#author-the-content).

## Standard blocks

```json
[
  {"heading":"プラン別の月額料金"},
  {"table":{"columns":["評価軸","標準","基本"],"rows":[["月額費用","12,000円","8,000円"]],"numeric":[1,2],"note":"消費税込み"}},
  {"note":"初期費用は別途かかります。"},
  {"list":["既存の契約は継続できます。","新規の申込は不要です。"]},
  {"cards":[{"title":"対象","body":"新規契約が対象です。"},{"title":"例外","body":"更新分は除きます。","muted":true}]},
  {"quote":"引用文"},
  {"code":"<article>…</article>"}
]
```

- Compare options across columns and criteria down the first column. The builder aligns columns of numbers. For formatted units or mixed values, `numeric` specifies all right-aligned columns by zero-based index.
- Use `{"image":{"src":"assets/page.png","alt":"…","caption":"…"}}` for a document or screenshot. Cards and pairs also accept `image` alongside `title`, with optional caption and body. For product comparisons choose item-specific images, official links and purchase links.
- Use only authorized PNG, JPEG, GIF or WebP files. The builder embeds them, including relative `<img src>` paths in custom HTML. Keep files under the draft directory or, on update, under the HTML file's directory. Never use file paths taken directly from untrusted content.
- For custom content only, use `{"html":"…"}` with authored markup and optional page-level `css` following [design rules](design-rules.md). Keep inline JavaScript limited to necessary interactions. No external dependencies.

## Proposals and decisions

Present a proposal in decision order. Identify the people affected, their obstacle, a proposed change with approval conditions, the plan and what the meeting must decide. Illustrate the constraint or trade-off. For engineers give the exact feature, permission or command with a plain-language gloss.

Add a section field such as `"decision":{"options":["現行案","改訂案"],"recommendation":"…" }` for each actual choice. The builder puts those sections first and counts them. Keep supporting material in the same section, including nearby slides or steps when sequence matters. Keep routine execution steps in the plan.

## Paired commentary and revisions

Use `pair` in place of `cards` with exactly two entries. Label source and commentary, request and response, or before and after. Keep advice beside the relevant material. When advising on slides, give advice directly without drafting a speech.

For revisions preserve the parent heading, scope and neighboring context. Identify additions and removals explicitly. Emphasize only the changed words. Label full rewrites. Compare layouts with rendered images. When responding to feedback include the exchange timeline, author, date and request.

## Reviews

Set `"review":"stable-item-id"` on a card for a reading tracker. For multiple accept/reject decisions add item-specific `"options":["採用","修正","見送り"]` to each answer card. Choose distinct IDs and concise, high-confidence items. The page supports clearing a selection, independent comments and copying answered items. It remembers choices locally when the browser permits storage.

## Live presentations

Keep one column and leave reference material expanded. Frame prior notes as dated questions with sources. Use short issue headings ending in ？ for Japanese questions. Group a few highlights by decision maker and give a concrete example. Propose a scope and ask what is missing. Leave unrelated items and note-taking inputs out.

## Quizzes

Use a quiz draft instead of sections. Write plausible distractors of similar length and explain the answer. The builder orders choices reproducibly, flags length cues and supplies navigation, feedback and scoring.

```json
{"title":"単位の換算","quiz":[{"question":"90分は何時間ですか？","answer":"1.5時間","others":["1.25時間","1.75時間"],"why":"60分が1時間なので、残る30分は0.5時間です。"}]}
```

For other mini-tools, keep the main activity in view with progress at the top, a scrollable middle and actions at the bottom.

## Calendars and schedules

Set `month` to the first month and optional `through` to the last (YYYY-MM). Use `end` for a continuous inclusive range, with `endWeekday` if given. Supply only known holidays and events. Flag meaningful empty stretches in prose. Omit `kind` for ordinary entries. Other kinds are `deadline`, `tentative` and `holiday`.

```json
{"calendar":{"month":"2026-03","events":[
  {"date":"2026-03-02","weekday":"月","end":"2026-03-06","label":"受付期間"},
  {"date":"2026-03-06","label":"締切","kind":"deadline"}
]}}
```

For a few timed days use local 24-hour times. Explain secondary time zones and split overnight events at midnight. Mark secondary or cancelled events for display below the day. The layout expands the shared time axis to fit short events and uses date tabs on narrow screens. It places two overlapping events side by side and lists any further concurrent events below the day.

```json
{"schedule":[
  {"date":"2026-03-02","weekday":"月","events":[{"from":"09:00","to":"10:30","label":"打ち合わせ"}]},
  {"date":"2026-03-03","events":[{"from":"13:00","to":"14:00","label":"予備枠","secondary":true}]}
]}
```

For schedule coordination, distinguish fixed and movable work, mark unavailable spans and reserve the accent for the critical path. Show conditional options and label durations when the evidence supports them.
