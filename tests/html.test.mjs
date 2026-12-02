import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkHtml } from '../skills/html/scripts/check-html.mjs';
import { briefCss, briefSkeleton, injectBrief } from '../skills/html/scripts/new-page.mjs';

const toc = "<nav title='1 > 0' CLASS = 'toc other'><a href='#s1'>Section</a></nav>";
const figure = '<figure><svg viewBox="0 0 100 100"><text x="5" y="25">Label</text></svg></figure>';
const page = ({ head = '', body = '', style = '/* {{BRIEF_CSS}} */' } = {}) => `<!doctype html>
<html lang="en" data-brief="light">
<head><meta charset="utf-8"><meta name="viewport"><meta name="robots" content="noindex">
<title>Brief</title><style>${style}</style>${head}</head>
<body><main class="wrap">${body}</main></body>
</html>`;

test('injects one TOC script at the actual body end and preserves scripts and comments', () => {
  const customScript = '<script>const tags = ["</body>", "<style>", "{{BRIEF_CSS}}"];</script>';
  const draft = page({
    head: customScript,
    body: `${toc}<!-- </body> --><textarea></body></textarea><section id="s1">${figure}</section>`,
  });
  const result = injectBrief(draft);
  assert.ok(result.includes(customScript));
  assert.match(result, /<\/main><script data-brief-toc>[\s\S]*?<\/script>\n<\/body>/);
  assert.equal(injectBrief(result), result);
  assert.deepEqual(checkHtml(result).ng, []);
});

test('recognizes only an actual navigation element with the toc class', () => {
  const lookalikes = `<!-- ${toc} --><script>const fake = ${JSON.stringify(toc)};</script>
<template>${toc}</template><nav data-class="toc" class="no-toc"></nav>`;
  assert.doesNotMatch(injectBrief(page({ body: lookalikes })), /<script data-brief-toc>/);
  const withToc = injectBrief(page({ body: '<nav class=toc></nav>' }));
  assert.match(withToc, /<script data-brief-toc>/);
  assert.doesNotMatch(injectBrief(withToc.replace('<nav class=toc></nav>', '')), /<script data-brief-toc>/);
});

test('refreshes bundled styles in place and keeps page-specific styles and scripts', () => {
  const custom = '.custom { color: var(--ink); }';
  const draft = page({ style: `/* {{BRIEF_CSS}} */\n${custom}`, body: toc });
  const original = injectBrief(draft, briefCss().replace('#c15f3c', '#abcdef'));
  const updated = injectBrief(original);
  assert.doesNotMatch(updated, /#abcdef/);
  assert.match(updated, /\/\* brief\.css:end \*\/\n\.custom \{ color: var\(--ink\); \}/);
  assert.equal(updated.match(/brief\.css:start/g).length, 1);
  assert.equal(injectBrief(briefSkeleton({ title: 'Brief' })), briefSkeleton({ title: 'Brief' }));
});

test('preserves an unrecognized stylesheet and reports missing TOC highlight styles', () => {
  const custom = ':root[data-brief="light"] { --ink: black; }';
  const result = injectBrief(page({ style: custom, body: toc + figure }));
  assert.ok(result.includes(`<style>${custom}</style>`));
  assert.ok(checkHtml(result).warn.some((warning) => warning.includes('contents script needs')));
});

test('the TOC script and footer do not count toward prose in the final section', () => {
  const footer = `<footer>${'Unrelated content. '.repeat(20)}</footer>`;
  const result = injectBrief(page({ body: `${toc}<section id="s1"><h2>Last</h2>${figure}</section>${footer}` }));
  assert.ok(checkHtml(result).warn.some((warning) => warning.includes('under 150 characters of prose (Last)')));
});

test('rounded tile classes allow rounded corners only', () => {
  for (const [attributes, warningExpected] of [
    ["class='label tile' rx='10'", false],
    ['class="non-tile" rx="10"', true],
    ['class="tile-extra" ry="0.5"', true],
    ['class="tile" rx="10" filter = "blur(3px)"', true],
    ['class="zone" rx="14" marker-end="url(#arrow)"', true],
  ]) {
    const body = `<svg viewBox="0 0 100 100"><rect ${attributes} x="0" y="0" width="20" height="10"/></svg>`;
    const { warn } = checkHtml(injectBrief(page({ body })));
    assert.equal(warn.some((warning) => warning.includes('use gradients, shadows, markers, or rounded boxes')), warningExpected, attributes);
  }
});

test('render checks are inlined only while requested', () => {
  const draft = page({ body: toc + figure });
  const checked = injectBrief(draft, briefCss(), { checks: true });
  assert.equal(checked.match(/<script data-brief-checks>/g).length, 1);
  assert.equal(injectBrief(checked, briefCss(), { checks: true }), checked);
  assert.ok(checkHtml(checked).warn.some((warning) => warning.includes('render-check script is inlined')));
  assert.equal(injectBrief(checked), injectBrief(draft));
});

test('a page without data-brief is rejected', () => {
  const { ng } = checkHtml(page({ body: figure }).replace(' data-brief="light"', ''));
  assert.ok(ng.some((line) => line.includes('no data-brief attribute')));
});
