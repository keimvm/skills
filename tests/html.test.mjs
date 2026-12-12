import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { checkHtml } from '../skills/html/scripts/check-html.mjs';
import { classNames, htmlTags, tagAttributes } from '../skills/html/scripts/html-tags.mjs';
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

test('every documented figure ships with a checked wide and phone drawing', () => {
  const examples = new URL('../skills/html/assets/examples/', import.meta.url);
  const guide = readFileSync(new URL('../../references/figures.md', examples), 'utf8');
  const files = readdirSync(examples).filter((file) => file.endsWith('.html'));
  const links = [...guide.matchAll(/\(\.\.\/assets\/examples\/([^)]+\.html)\)/g)].map((m) => m[1]);
  assert.deepEqual(new Set(links), new Set(files));
  for (const file of files) {
    const body = readFileSync(new URL(file, examples), 'utf8');
    const draft = page({ body }).replace('lang="en"', 'lang="ja"');
    assert.deepEqual(checkHtml(injectBrief(draft)), { ng: [], warn: [] }, file);
    const drawings = [...htmlTags(body)].filter((tag) => tag.name === 'svg' && !tag.closing)
      .map((tag) => tagAttributes(tag.attributes));
    assert.equal(drawings.length, 2, file);
    for (const [variant, width] of [['fig-wide', 862], ['fig-tall', 300]]) {
      const attrs = drawings.find((svg) => classNames(svg).includes(variant));
      assert.ok(attrs?.get('viewbox')?.startsWith(`0 0 ${width} `), `${file}: ${variant}`);
      assert.equal(attrs.get('role'), 'img', file);
      assert.ok(attrs.get('aria-label')?.trim(), file);
    }
    assert.equal(drawings[0].get('aria-label'), drawings[1].get('aria-label'), file);
  }
});

const drawing = (attrs = '', marks = '<circle class="ring" cx="45" cy="50" r="32"/>') =>
  `<svg viewBox="0 0 300 100" role="img" aria-label="A night service interval" ${attrs}>${marks}</svg>`;
const checkFigures = (...frames) => checkHtml(injectBrief(page({
  body: frames.map((frame) => `<figure class="fig">${frame}</figure>`).join(''),
})));

test('a compact original drawing or matching responsive drawings work without an example', () => {
  const compact = drawing('style="max-width:368px"', `
    <g transform="translate(150 50)">
      <path class="flow" d="M-20 -34.64 A40 40 0 0 1 20 -34.64"/>
      <text class="label" x="-6" y="-10">0</text>
      <text class="note" x="-12" y="12">4 h</text>
    </g>`);
  const wide = drawing("class='other fig-wide'").replace('0 0 300', '0 0 862');
  const tall = drawing('CLASS = "fig-tall"');
  assert.deepEqual(checkFigures(compact, wide + tall), { ng: [], warn: [] });
  for (const frame of [wide, tall, wide + wide, wide + drawing(), drawing('class="fig-wide fig-tall"')]) {
    assert.ok(checkFigures(frame).ng.some((line) => line.includes('fig-wide') && line.includes('fig-tall')), frame);
  }
  assert.equal(checkFigures(wide, tall).ng.length, 2);
  assert.ok(checkFigures(wide + '<!-- ' + tall + ' -->').ng.length);
  assert.ok(checkFigures(wide + tall.replace('night', 'day')).warn.some((line) => line.includes('aria-label')));
});

test('the checker distinguishes local SVG coordinates from real clipping, including after a group', () => {
  const rect = '<rect width="20" height="10" y="-5" x="-10" class="area"/>';
  const local = `<defs><g id="stop">${rect}</g></defs>
    <g transform="translate(40 20)"><g>${rect}</g></g>
    <use href="#stop" x="120" y="50"/>
    <text transform="translate(100 70)" x="-15" y="-10">Open</text>`;
  assert.deepEqual(checkFigures(drawing('', local)), { ng: [], warn: [] });
  const outside = checkFigures(drawing('', local + rect + '<text y="120" x="50">End</text>'));
  assert.ok(outside.ng.some((line) => line.includes('rect(-10,-5,20,10)') && line.includes('text(50,120)')));
  const shifted = drawing('', rect).replace('0 0 300 100', '-20,-20,300,100');
  assert.deepEqual(checkFigures(shifted), { ng: [], warn: [] });
  assert.ok(checkFigures(shifted.replace('-20,-20', '0,0')).ng.length);
  assert.ok(checkFigures(drawing('', local), drawing('', local)).ng.some((line) => line.includes('stop')));
});

test('figure checks catch invalid viewBoxes, missing alternatives and tiny single-view labels', () => {
  for (const attrs of ['', 'viewBox="0 0 0 80"', 'viewBox="0 0 300"', 'viewBox="0 0 80 -1"']) {
    const report = checkFigures(drawing().replace('viewBox="0 0 300 100"', attrs));
    assert.ok(report.ng.some((line) => line.includes('viewBox')), attrs);
  }
  const unlabeled = drawing().replace('role="img" aria-label="A night service interval"', '');
  assert.ok(checkFigures(unlabeled).warn.some((line) => line.includes('aria-label')));
  const large = drawing('', '<text class="label" x="100" y="50">Midnight</text>').replace('0 0 300', '-5 0 750');
  assert.ok(checkFigures(large).warn.some((line) => line.includes('420')));
  assert.deepEqual(checkFigures(drawing().replace('0 0 300', '0 0 750')), { ng: [], warn: [] });
});

test('matching compositions can compare different values without a warning about element order', () => {
  const interval = (hours) => drawing('', `
    <path class="spine" d="M10 50 H290"/>
    <path class="flow" d="M10 50 h${hours * 20}"/>
    <text class="label" x="10" y="30">${hours} h</text>`).replace('A night service interval', `${hours} h`);
  assert.deepEqual(checkFigures(interval(3), interval(5)), { ng: [], warn: [] });
});

test('a text-only brief needs an explicit opt-out and comments cannot supply a drawing', () => {
  const body = `<!-- ${drawing()} --><template>${drawing()}</template><p>Short notice.</p>`;
  const head = '<meta name="brief-figures" content="none">';
  assert.ok(checkHtml(injectBrief(page({ head: `<!-- ${head} -->`, body }))).ng.some((line) => line.includes('no figure')));
  for (const meta of [head, "<meta content='none' name='brief-figures'>"]) {
    assert.deepEqual(checkHtml(injectBrief(page({ head: meta, body }))), { ng: [], warn: [] });
  }
});

test('a page without data-brief is rejected', () => {
  const { ng } = checkHtml(page({ body: figure }).replace(' data-brief="light"', ''));
  assert.ok(ng.some((line) => line.includes('no data-brief attribute')));
});

test('cohesive Japanese paragraphs pass while per-sentence breaks and walls of text warn', () => {
  const jaPage = (prose) => injectBrief(page({
    body: `<section id="s1"><h2>概要</h2>${prose}${figure}</section>`,
  }).replace('lang="en"', 'lang="ja"'));

  const cohesive = jaPage(`
    <p>背景として「従来の手順では確認が漏れる。」という課題があり、作業の手戻りが発生していました。そこで自動検証を導入し、変更のたびに結果記録を残す構成へ切り替えました。これにより確認の手間を減らしながら品質を保てます。</p>
    <p>次の段階では運用手順書を更新し、チーム全体へ展開します。</p>
    <div class="table-wrap"><table><thead><tr><th>項目</th><th>内容</th></tr></thead>
      <tbody><tr><td>費用</td><td>月額：8,000円<br>初期費用：0円</td></tr></tbody></table></div>
    <blockquote><p>引用の一文目です。<br>引用の二文目です。</p></blockquote>`);
  assert.deepEqual(checkHtml(cohesive), { ng: [], warn: [] });
  assert.deepEqual(checkHtml(briefSkeleton({ title: 'Brief' })), { ng: [], warn: [] });

  const brBroken = jaPage(`<p>${'あ'.repeat(80)}です。<br>${'い'.repeat(80)}ます。</p>`);
  assert.ok(checkHtml(brBroken).warn.some((w) => w.includes('break lines after sentences')));

  const sentBroken = jaPage(`<p><span class="sent">${'あ'.repeat(80)}です。</span><span class="sent">${'い'.repeat(80)}ます。</span></p>`);
  assert.ok(checkHtml(sentBroken).warn.some((w) => w.includes('break lines after sentences')));

  const choppy = jaPage('<p>一文目の説明です。</p><p>二文目の説明です。</p><p>三文目の説明です。</p>' + `<p>${'う'.repeat(130)}ます。</p>`);
  assert.ok(checkHtml(choppy).warn.some((w) => w.includes('three or more one-sentence <p> tags')));

  const wall = jaPage(`<p>${Array.from({ length: 5 }, (_, i) => `${'え'.repeat(65)}${i + 1}です。`).join('')}</p>`);
  assert.ok(checkHtml(wall).warn.some((w) => w.includes('pack five or more sentences')));
});
