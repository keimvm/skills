import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildPage } from '../skills/html/scripts/build-page.mjs';
import { checkHtml } from '../skills/html/scripts/check-html.mjs';
import { htmlTags, tagAttributes } from '../skills/html/scripts/html-tags.mjs';
import { injectBrief } from '../skills/html/scripts/new-page.mjs';

const skill = new URL('../skills/html/', import.meta.url);
const cli = fileURLToPath(new URL('scripts/build-page.mjs', skill));
const draft = (blocks, extra) => ({
  title: '結果', summary: '受付を開始します。', figures: false, sections: [{ title: '受付', blocks }], ...extra,
});
const attrs = (html, element) => [...htmlTags(html)].filter((t) => !t.closing && t.name === element)
  .map((t) => Object.fromEntries(tagAttributes(t.attributes)));
const temporary = (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'html test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
};

test('every JSON example in the skill builds, passes static checks and can be refreshed', () => {
  for (const file of ['SKILL.md', 'references/layout-patterns.md', 'references/figures.md']) {
    const guide = readFileSync(new URL(file, skill), 'utf8');
    for (const [, json] of guide.matchAll(/```json\n([\s\S]*?)```/g)) {
      const data = JSON.parse(json);
      const spec = data.title ? data : draft(Array.isArray(data) ? data : [data], { figures: !!data.figure });
      const html = buildPage(spec);
      assert.deepEqual(checkHtml(html).ng, [], file);
      assert.equal(injectBrief(html), html);
      assert.equal(buildPage(spec), html);
    }
  }
});

test('plain source text stays inert, including in headers, links, code, cards and tables', () => {
  const source = '<script>alert("x")</script> & <a href="#fake">link</a>';
  const data = draft([
    [source, { b: source }, { code: source }, { href: 'https://example.org/?a=1&b=2', text: source }],
    { code: source }, { cards: [{ title: source, body: source }] },
    { table: { columns: [source, '費用'], rows: [[source, 0], ['B', 20]] } },
  ], { title: source, summary: source, kicker: source, toc: true });
  data.sections[0].title = source;
  const html = buildPage(data);
  assert.deepEqual(attrs(html, 'script'), [{ 'data-brief-toc': '' }]);
  assert.deepEqual(attrs(html, 'a'), [{ href: '#s1' }, { href: 'https://example.org/?a=1&amp;b=2', target: '_blank', rel: 'noopener' }]);
  assert.ok(!html.includes(source));
  assert.ok(html.includes('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;'));
  assert.equal(attrs(html, 'th')[1].class, 'num');
  assert.equal(attrs(html, 'th')[2].scope, 'row');
  assert.ok(attrs(html, 'td').every((cell) => cell.class === 'num'));
  assert.deepEqual(checkHtml(html).ng, []);
  for (const href of ['javascript:alert(1)', '//remote/path', 'file:///etc/hosts', 'https://']) {
    assert.throws(() => buildPage(draft([[{ href, text: 'link' }]])), /invalid link/);
  }
  assert.throws(() => buildPage(draft([{ table: { columns: ['A', 'B'], rows: [['A']] } }])), /row 1/);
  assert.throws(() => buildPage(draft([{ typo: 1 }])), /unknown block/);
});

test('refresh tracks section order, title, dates, and figures without altering custom scripts or legacy content', () => {
  const fig = { figure: { title: '工程', alt: '工程', caption: '順番', timeline: [{ label: '準備' }, { label: '受付' }] } };
  const custom = '<script>const example = "<span data-brief-figure>FIG 99</span>";</script>';
  const html = buildPage(draft([], { figures: true, toc: true, css: '.wrap .new { color: var(--ink); }', sections: [
    { id: '日程', title: '初日', blocks: [[{ date: '2026-03-02' }], fig, { html: custom }] },
    { title: '2日目', blocks: [fig] },
  ] }));
  const [, first, second] = html.match(/(<section [\s\S]*?<\/section>)\s*(<section [\s\S]*?<\/section>)/);
  const changed = html.replace(first + '\n' + second, second + '\n' + first)
    .replace('>2日目</h2>', '>最終日</h2>').replace('>結果</h1>', '>更新版</h1>').replace('datetime="2026-03-02"', 'datetime="2026-03-03"');
  const refreshed = injectBrief(changed);
  assert.equal(injectBrief(refreshed), refreshed);
  assert.deepEqual(attrs(refreshed, 'a').map((a) => a.href), ['#s2', '#日程']);
  assert.match(refreshed, /<title>更新版<\/title>/);
  assert.match(refreshed, /01<\/span>最終日<\/a>/);
  assert.match(refreshed, /2026-03-03（火）/);
  assert.match(refreshed, /id="s2"[\s\S]*?FIG 1[\s\S]*?id="日程"[\s\S]*?FIG 2/);
  assert.ok(refreshed.includes(custom));
  assert.ok(refreshed.includes('.wrap .new { color: var(--ink); }'));
  assert.deepEqual(checkHtml(refreshed).ng, []);
  const legacy = changed.replace(' data-brief-auto', '');
  const updated = injectBrief(legacy);
  assert.equal(updated.slice(updated.indexOf('<body>')), legacy.slice(legacy.indexOf('<body>')));
  assert.ok(!updated.includes('.gc-col{'));
  assert.ok(updated.includes('.wrap .new { color: var(--ink); }'));
});

test('civil days include leap days, range endpoints, Monday padding, month boundaries and supplied holidays', () => {
  const calendar = { month: '2024-02', events: [
    { date: '2024-02-29', weekday: '木', label: '締切', kind: 'deadline' },
    { date: '2024-02-12', label: '振替休日', kind: 'holiday' },
  ] };
  const html = buildPage(draft([
    [{ date: '2024-02-29', short: true }, '〜', { date: '2024-03-01', short: true, weekday: 'Fri' }],
    { calendar }, { calendar: { month: '2025-02' } },
  ]));
  assert.match(html, /2\/29（木）<\/time>〜<time [^>]+>3\/1（金）/);
  assert.equal(attrs(html, 'time').length, 2 + 29 + 28);
  assert.equal((html.split('datetime="2024-02-01"')[0].match(/class="day pad"/g) ?? []).length, 3);
  assert.match(html, /<time class="dn" datetime="2024-02-29">29<i>木<\/i>/);
  assert.match(html, /<i class="hol">振替休日/);
  assert.match(html, /<div class="chip deadline">締切/);
  assert.deepEqual(checkHtml(html), { ng: [], warn: [] });
  assert.throws(() => buildPage(draft([[{ date: '2025-02-29' }]])), /invalid date/);
  assert.throws(() => buildPage(draft([[{ date: '2024-02-29', weekday: '水' }]])), /weekday mismatch/);
  assert.throws(() => buildPage(draft([{ calendar: { ...calendar, month: '2024-03' } }])), /outside/);
});

test('timed days validate time and inject the packing script only when needed', () => {
  const build = (from, to) => buildPage(draft([{ schedule: [{ date: '2026-12-31', events: [{ from, to, label: '終了' }] }] }]));
  const html = build('23:45', '24:00');
  assert.match(html, /--s:1425;--e:1440/);
  assert.deepEqual(attrs(html, 'script'), [{ type: 'application/json', 'data-brief-source': 'schedule' }, { 'data-brief-clock': '' }]);
  assert.equal(injectBrief(html), html);
  for (const pair of [['10:60', '11:00'], ['14:00', '14:00'], ['15:00', '13:30'], ['00:00', '24:01']]) {
    assert.throws(() => build(...pair), /invalid/);
  }
});

test('responsive bars share values, scale and description across widths', () => {
  const bars = { series: ['前', '後'], unit: '%', rows: [['割合', 20, 80], ['別枠', 0, 40]] };
  const draw = () => buildPage(draft([{ figure: { title: '変化', alt: '20% → 80%', bars, caption: '増加' } }], { figures: true }));
  const html = draw();
  assert.deepEqual(attrs(html, 'svg').map((a) => [a.class, a['aria-label']]), [['fig-wide', '20% → 80%'], ['fig-tall', '20% → 80%']]);
  for (const svg of html.match(/<svg[\s\S]*?<\/svg>/g)) {
    const widths = attrs(svg, 'rect').map((a) => Number(a.width));
    assert.equal(widths[1], 4 * widths[0]);
    assert.equal(widths[2], 0);
    assert.equal(widths[3], widths[1] / 2);
  }
  assert.deepEqual(checkHtml(html).ng, []);
  bars.max = 70;
  assert.throws(draw, /scale/);
  bars.rows[0][1] = -10;
  assert.throws(draw, /nonnegative/);
});

test('original SVG reference IDs are local and a missing reference or section target fails checks', () => {
  const view = { width: 300, height: 100, marks: `<defs><path id="line" d="M1 1H20"/><clipPath id="cut"><circle r="5"/></clipPath></defs>
    <use href='#line' clip-path="url(#cut)"/><text x="10" y="50">#line</text>` };
  const html = buildPage(draft([{ figure: { title: '比較', alt: '経路', caption: '結果', wide: view, tall: view } },
    [{ href: '#日程', text: 'Link' }]], { figures: true }));
  assert.match(html, /href='#f1-wide-line'/);
  assert.match(html, /url\(#f1-tall-cut\)/);
  assert.match(html, />#line<\/text>/);
  assert.ok(checkHtml(html).ng.some((s) => s.includes('missing link target')));
  const local = html.replace('id="s1"', 'id="日程"').replace('href="#日程"', 'href="#%E6%97%A5%E7%A8%8B"');
  assert.deepEqual(checkHtml(local).ng, []);
  const broken = local.replace('url(#f1-tall-cut)', 'url(#f1-wide-cut)');
  assert.ok(checkHtml(broken).warn.some((s) => s.includes('hidden in another responsive layout')));
  const missing = local.replace('url(#f1-tall-cut)', 'url(#missing)');
  assert.ok(checkHtml(missing).ng.some((s) => s.includes('missing local reference')));
});

test('raster assets are inlined and paths cannot escape the draft through a symlink', (t) => {
  const dir = temporary(t);
  mkdirSync(path.join(dir, 'draft'));
  const bytes = 'R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  writeFileSync(path.join(dir, 'dot.gif'), Buffer.from(bytes, 'base64'));
  symlinkSync('../dot.gif', path.join(dir, 'draft', 'dot.gif'));
  const data = draft([{ image: { src: 'dot.gif', alt: '画素', caption: '点' } }], { figures: true });
  const html = buildPage(data, { dir });
  assert.equal(attrs(html, 'img')[0].src, 'data:image/gif;base64,' + bytes);
  assert.deepEqual(checkHtml(html).ng, []);
  assert.throws(() => buildPage(data, { dir: path.join(dir, 'draft') }), /outside/);
  const external = html.replace('data:image/gif;base64,' + bytes, 'https://example.org/remote.gif');
  assert.ok(checkHtml(external).ng.some((s) => s.includes('embed')));
});

test('decision sections take precedence and interactive assets stay scoped to their uses', () => {
  const selection = { title: '案', body: '内容', review: 'v1', options: ['採用', '保留'] };
  const data = draft([], { toc: true, sections: [
    { title: '背景', blocks: ['経緯'] },
    { title: '承認', decision: { options: ['採用', '保留'], recommendation: '採用' }, blocks: [{ cards: [selection] }] },
  ] });
  const html = buildPage(data);
  assert.deepEqual(attrs(html, 'a').map((a) => a.href), ['#s2', '#s1']);
  assert.match(html, /判断事項 1 件/);
  assert.match(html, /判断 1\/1/);
  assert.deepEqual(attrs(html, 'script'), [{ 'data-brief-toc': '' }, { 'data-brief-answers': '' }]);
  assert.equal(injectBrief(html), html);
  data.sections[1].blocks[0].cards.push(selection);
  assert.throws(() => buildPage(data), /duplicate review ID/);
  const quiz = { title: 'Quiz', lang: 'en', quiz: [{ question: 'Q', answer: 'long answer', others: ['a', 'b'], why: 'Because' }] };
  const page = buildPage(quiz);
  quiz.quiz[0].others.reverse();
  assert.equal(buildPage(quiz), page);
  assert.deepEqual(attrs(page, 'script'), [{ 'data-brief-drill': '' }]);
  assert.ok(checkHtml(page).warn.some((s) => s.includes('longest')));
});

test('CLI validates before overwriting, cleans temporary checks and works via a linked skill', (t) => {
  const dir = temporary(t);
  symlinkSync(path.dirname(cli), path.join(dir, 'scripts'));
  const run = (...args) => spawnSync(process.execPath, ['scripts/build-page.mjs', ...args], { cwd: dir, encoding: 'utf8' });
  const input = 'draft.json', output = 'build/brief.html';
  const write = (data) => writeFileSync(path.join(dir, input), JSON.stringify(data));
  const read = () => readFileSync(path.join(dir, output), 'utf8');
  write(draft(['本文'], { toc: true }));
  const result = run(input, output, '--checks');
  assert.equal(result.status, 0, result.stderr);
  assert.ok(attrs(read(), 'script').some((s) => 'data-brief-checks' in s));
  assert.equal(run('--update', output).status, 0);
  const final = read();
  assert.deepEqual(attrs(final, 'script'), [{ 'data-brief-toc': '' }]);
  assert.equal(run(input, output).status, 1);
  assert.equal(run(input, output, '--force').status, 0);
  assert.equal(read(), final);
  write(draft([[{ href: '#missing', text: 'unknown' }]]));
  const invalid = run(input, output, '--force');
  assert.equal(invalid.status, 1);
  assert.match(invalid.stdout, /missing link target/);
  assert.equal(read(), final);
});

test('inclusive calendar ranges cross year boundaries and check both supplied weekdays', () => {
  const event = { date: '2026-12-31', end: '2027-01-02', weekday: '木', endWeekday: '土', label: '休業' };
  const calendar = { month: '2026-12', through: '2027-01', events: [event] };
  const build = () => buildPage(draft([{ calendar }]));
  const html = build();
  assert.equal(attrs(html, 'time').length, 62);
  assert.equal(html.match(/>休業</g).length, 3);
  event.endWeekday = '金';
  assert.throws(build, /weekday mismatch/);
  delete event.endWeekday;
  event.end = '2026-12-30';
  assert.throws(build, /reversed date range/);
});

test('code and quotations preserve literal formatting without masking draft placeholders in prose', () => {
  const example = '**bold** {{VALUE}} 3/2';
  const html = buildPage(draft([{ code: example }, { quote: example }, ['例 ', { code: example }]]));
  assert.deepEqual(checkHtml(html), { ng: [], warn: [] });
  const invalid = checkHtml(buildPage(draft([{ quote: example }, example])));
  assert.ok(invalid.ng.some((s) => s.includes('PLACEHOLDER')));
  assert.ok(invalid.ng.some((s) => s.includes('Markdown')));
  assert.ok(invalid.warn.some((s) => s.includes('weekday')));
});

test('update from a single file synchronizes shared dates, headings, range cells, timed events and both SVGs', (t) => {
  const dir = temporary(t);
  const file = path.join(dir, 'schedule.html');
  const date = { date: '@result', short: true };
  const blocks = [
    { calendar: { month: '2026-03', events: [
      { date: '2026-03-09', end: '@result', label: '受付' },
      { date: '@result', label: '発表' }, { date: '2026-03-10', label: '別件' },
    ] } },
    { schedule: [{ date: '@result', events: [{ from: '09:00', to: '10:00', label: '発表' }] }] },
    { figure: { title: ['工程', date], alt: '発表時刻', caption: [date, 'に発表'], timeline: [{ label: date }] } },
    { figure: { title: '配信数', alt: '前後', caption: '増加', bars: { series: ['前', '後'], rows: [[date, 12, 34]] } } },
  ];
  const spec = draft(blocks, { title: ['発表', date], summary: [date, 'に発表します。'], dates: { result: '2026-03-10' }, toc: true, figures: true });
  spec.sections[0].title = ['日程', date];
  const original = buildPage(spec);
  const edited = original.replace('"result": "2026-03-10"', '"result": "2026-03-11"')
    .replace('"from": "09:00"', '"from": "09:30"').replace(/\b34\n/, '68\n');
  writeFileSync(file, edited);
  const update = () => spawnSync(process.execPath, [cli, '--update', file], { encoding: 'utf8' });
  const result = update();
  assert.equal(result.status, 0, result.stderr);
  const html = readFileSync(file, 'utf8');
  assert.equal(injectBrief(html), html);
  assert.match(html, /<title>発表3\/11（水）<\/title>/);
  assert.match(html, /01<\/span>日程3\/11（水）<\/a>/);
  assert.match(html, /datetime="2026-03-10">10<i>火<\/i><\/time><div class="chip main">受付<\/div><div class="chip main">別件/);
  assert.match(html, /datetime="2026-03-11">11<i>水<\/i><\/time><div class="chip main">受付<\/div><div class="chip main">発表/);
  assert.match(html, /<b>2026-03-11（水）<\/b>.*--s:570;--e:600/);
  assert.equal(html.match(/>3\/11（水）<\/text>/g).length, 4);
  assert.equal(html.match(/>68<\/text>/g).length, 2);
  for (const svg of html.match(/<svg[\s\S]*?<\/svg>/g).slice(2)) {
    const [before, after] = attrs(svg, 'rect').map((rect) => Number(rect.width));
    assert.ok(Math.abs(before / after - 12 / 68) < 0.00001);
  }
  assert.ok(!html.includes('3/10（火）'));
  assert.throws(() => injectBrief(html.replace('"result":', '"other":')), /unknown date reference/);
  assert.throws(() => injectBrief(html.replace('datetime="2026-03-11"', 'datetime="2026-03-12"')), /edit @result/);
  const conflict = html.replace('>発表</div>', '>変更</div>');
  writeFileSync(file, conflict);
  assert.match(update().stderr, /generated markup was edited/);
  assert.equal(readFileSync(file, 'utf8'), conflict);
});

test('a label cannot end an embedded JSON block or create executable markup on refresh', () => {
  const label = '</script><script>alert(1)</script>';
  const html = buildPage(draft([{ calendar: { month: '2026-03', events: [{ date: '2026-03-10', label }] } }]));
  assert.deepEqual(attrs(html, 'script'), [{ type: 'application/json', 'data-brief-source': 'calendar' }]);
  assert.ok(!html.includes(label));
  assert.ok(html.includes('&lt;/script&gt;&lt;script&gt;alert(1)&lt;/script&gt;'));
  assert.equal(injectBrief(html), html);
});

test('a changed standalone date warns if the former date is still used by a computed event', (t) => {
  const file = path.join(temporary(t), 'dates.html');
  const event = { date: '2026-03-10', label: '結果発表' };
  const original = buildPage(draft([{ calendar: { month: '2026-03', events: [event] } }],
    { summary: ['結果発表は', { date: event.date, short: true }, 'です。'] }));
  writeFileSync(file, original.replace('datetime="2026-03-10"', 'datetime="2026-03-11"'));
  const updated = spawnSync(process.execPath, [cli, '--update', file], { encoding: 'utf8' });
  assert.equal(updated.status, 0, updated.stderr);
  assert.match(updated.stdout, /WARN .*3\/11（水）.*still uses 3\/10（火）/);
  assert.equal(injectBrief(readFileSync(file, 'utf8')), readFileSync(file, 'utf8'));
});

test('new top-level sections acquire numbers and unique anchors, nested sections stay private', () => {
  const original = buildPage(draft(['本文'], { toc: true }));
  const added = '<section><h2>追加</h2><section id="s2"><h3>補足</h3></section></section><section id="最後"><h2>最後</h2></section>';
  const html = injectBrief(original.replace('</main>', added + '</main>'));
  assert.deepEqual(attrs(html, 'a').map((a) => a.href), ['#s1', '#s3', '#最後']);
  assert.match(html, /data-brief-number>02<\/span><h2>追加/);
  assert.match(html, /data-brief-number>03<\/span><h2>最後/);
  assert.ok(html.includes('<section id="s2"><h3>補足'));
  assert.equal(injectBrief(html), html);
  assert.deepEqual(checkHtml(html).ng, []);
});

test('older pages retain their styles, canonical links, #top navigation and shared SVG defs', () => {
  const legacy = buildPage(draft(['本文'])).replace(' data-brief-auto', '')
    .replace(/<style>[\s\S]*?<\/style>/, '<link rel="canonical" href="https://example.org/"><style>:root[data-brief="light"]{--ink:navy}.chip{font-weight:600}</style>')
    .replace('</main>', '<a href="#top">先頭へ</a><div class="cal-grid"></div><svg><use href="#icon"/></svg><svg><defs><path id="icon"/></defs></svg></main>');
  const html = injectBrief(legacy);
  assert.match(html, /<style data-brief-components>\.cal-grid\{display:grid/);
  assert.ok(html.includes('}.chip{font-weight:600}'));
  assert.deepEqual(checkHtml(html).ng, []);
  assert.ok(checkHtml(html).warn.some((s) => s.includes('custom component styles')));
  assert.equal(injectBrief(html), html);
  assert.ok(checkHtml(html.replace('rel="canonical"', 'rel="stylesheet"')).ng.some((s) => s.includes('embed the link')));
  assert.ok(checkHtml(html.replace('id="icon"', 'id="other"')).ng.some((s) => s.includes('missing local reference')));
});

test('a copied schedule on a pre-builder page gets both the stylesheet and the clock script', () => {
  const body = buildPage(draft([{ schedule: [{ date: '2026-03-01' }] }]))
    .match(/<script type="application\/json"[\s\S]*?<!-- \/brief:output -->/)[0];
  const legacy = buildPage(draft(['元の節'])).replace(' data-brief-auto', '');
  const plain = injectBrief(legacy);
  assert.ok(!plain.includes('.gc-col{'));
  const html = injectBrief(plain.replace('</main>', body + '</main>'));
  assert.ok(html.includes('.gc-col{'));
  assert.ok(html.includes('<script data-brief-clock>'));
  assert.equal(injectBrief(html), html);
  assert.deepEqual(checkHtml(html).ng, []);
});

test('headings, cards and chart labels accept date runs, with weekday checks in both languages', () => {
  const date = { date: '2026-03-02', short: true, weekday: 'Mon' };
  const data = draft([
    { heading: ['開始 ', date] }, { cards: [{ title: date, body: '受付' }] },
    { figure: { title: date, alt: '時刻', caption: date, timeline: [{ label: ['Start ', date], note: date }] } },
  ], { figures: true, toc: true, title: date });
  data.sections[0].title = ['受付 ', date];
  for (const [lang, label] of [['ja', '3/2（月）'], ['en', '3/2 (Mon)']]) {
    const html = buildPage({ ...data, lang });
    assert.ok(html.includes('<title>' + label + '</title>'));
    assert.ok(html.includes('受付 ' + label + '</a>'));
    assert.ok(html.includes('>Start ' + label + '</text>'));
    assert.ok(html.includes('<h4><time datetime="2026-03-02"'));
    assert.deepEqual(checkHtml(html).warn.filter((s) => /weekday|parenthetical/.test(s)), []);
  }
  data.sections[0].blocks[2].figure.timeline[0].note = { ...date, weekday: '火' };
  assert.throws(() => buildPage(data), /timeline\[0\].*weekday mismatch/);
});

test('chart labels keep numeric units and punctuation together and bar values retain precision', (t) => {
  const dir = temporary(t);
  const timeline = [{ label: 'あ'.repeat(14) + '12,000円。' }, { label: 'い'.repeat(16) + '。' },
    { label: 'う'.repeat(13) + '（62.0%）' }];
  const figure = { title: '比較', alt: '数値', caption: '結果' };
  const bars = { series: ['前', '後'], rows: [['費用', '1,440,000', 720000], ['割合', '62.0', '62.00']] };
  const data = draft([{ figure: { ...figure, timeline } }, { figure: { ...figure, bars } }], { figures: true });
  const input = path.join(dir, 'draft.json'), file = path.join(dir, 'page.html');
  writeFileSync(input, JSON.stringify(data).replace('"62.0"', '62.0'));
  const result = spawnSync(process.execPath, [cli, input, file], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const html = readFileSync(file, 'utf8');
  const svg = html.match(/<svg[\s\S]*?<\/svg>/g);
  assert.ok(svg[1].includes('>12,000円。</text>'));
  assert.ok(svg[1].includes('>（62.0%）</text>'));
  assert.ok(!svg[1].includes('>。</text>'));
  for (const chart of svg.slice(2)) {
    for (const value of ['1,440,000', '720,000', '62.0', '62.00']) assert.ok(chart.includes('>' + value + '</text>'), value);
    const [a, b] = attrs(chart, 'rect');
    assert.equal(Number(a.width), 2 * Number(b.width));
  }
  assert.equal(injectBrief(html), html);
  bars.rows[0][1] = '144,00';
  assert.throws(() => buildPage(data), /nonnegative/);
});

test('card, pair, custom and newly inserted local images are embedded without touching inert markup', (t) => {
  const dir = temporary(t);
  const bytes = 'R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==';
  const src = 'pixel 1.gif';
  writeFileSync(path.join(dir, src), Buffer.from(bytes, 'base64'));
  const card = { title: '画像', image: { src, alt: '点' } };
  const raw = `<img title="src='missing'" SRC = 'pixel%201.gif?v=1' alt='点'>`;
  const inert = '<!-- <img src="missing"> --><template><img src="not-here"></template>';
  const html = buildPage(draft([{ cards: [card] }, { pair: [card, { title: '説明', body: '内容' }] },
    { html: raw + inert }], { figures: true }), { dir });
  assert.equal(attrs(html, 'img').length, 3);
  const file = path.join(dir, 'page.html');
  writeFileSync(file, html.replace('</main>', '<img src=pixel%201.gif alt="点"></main>'));
  const result = spawnSync(process.execPath, [cli, '--update', file], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const out = readFileSync(file, 'utf8');
  assert.deepEqual(attrs(out, 'img').map((img) => img.src), Array(4).fill('data:image/gif;base64,' + bytes));
  assert.ok(out.includes(inert));
  assert.ok(out.includes('title="src=\'missing\'"'));
});

test('edited review IDs must still be unique and ties do not count as a longest-answer cue', () => {
  const cards = ['one', 'two'].map((review) => ({ title: review, body: '確認', review }));
  const html = buildPage(draft([{ cards }]));
  const edited = html.replace('data-brief-review="two"', 'data-brief-review="one"');
  assert.ok(checkHtml(injectBrief(edited)).ng.includes('duplicate review ID: one'));
  const quiz = [{ question: '質問', answer: 'あい', others: ['うえ', 'お'], why: '解説' }];
  assert.ok(!checkHtml(buildPage({ title: '例', quiz })).warn.some((s) => s.includes('longest')));
  quiz[0].answer += 'か';
  assert.ok(checkHtml(buildPage({ title: '例', quiz })).warn.some((s) => s.includes('longest')));
});

test('bad input identifies the section, block, field and item that needs attention', () => {
  const invalid = (block, error) => assert.throws(() => buildPage(draft(['先頭', block])), error);
  invalid({ cards: [{ title: '資料', body: [null] }] }, /sections\[0\].*blocks\[1\].*cards\[0\].*body.*run\[0\]/);
  invalid({ table: { columns: ['列'], rows: [[null]] } }, /blocks\[1\].*table.*rows\[0\]\[0\]/);
  invalid({ calendar: { month: '2026-03', events: [{ date: '2026-03-40', label: '予定' }] } }, /calendar.*events\[0\].*date.*invalid/);
  invalid({ schedule: [{ date: '2026-03-01', events: [{ from: '09:80' }] }] }, /schedule.*days\[0\].*events\[0\].*from/);
  assert.throws(() => buildPage(draft([], { sections: [null] })), /sections\[0\].*expected an object/);
  assert.throws(() => buildPage({ title: '問題', quiz: [null] }), /quiz\[0\].*expected an object/);
  assert.throws(() => buildPage(draft(['本文'], { summary: null })), /summary.*expected nonempty/);
});
