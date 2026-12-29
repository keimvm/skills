#!/usr/bin/env node
// Finish a page by inlining the bundled stylesheet (assets/brief.css), or write a starter page.
//   Inject:  node skills/html/scripts/new-page.mjs --inject [--checks] <file.html> [...]
//   Starter: node skills/html/scripts/new-page.mjs <out.html> --title "Title" [--theme light] [--force]
// --inject replaces the CSS placeholder or a previously inlined copy of brief.css. Pages with a nav.toc
// also get assets/toc.js inlined at the end of the body. --checks inlines assets/render-checks.js for
// browser render checks; a later --inject without it removes that script again.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyEdits, classNames, htmlTags, tagAttributes } from './html-tags.mjs';
import { esc } from './markup.mjs';
import { refresh } from './refresh.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_BRIEF_THEME = 'light';

const asset = (name) => readFileSync(path.join(here, '..', 'assets', name), 'utf8');

export function briefCss() {
  return asset('brief.css');
}

// Copied components must work in pre-builder pages, too.
export function componentCss(tags) {
  const used = tags.some((tag) => {
    if (tag.closing) return false;
    const attrs = tagAttributes(tag.attributes);
    return attrs.has('data-brief-auto') || attrs.has('data-brief-review') || attrs.has('data-brief-schedule')
      || attrs.has('data-brief-quiz') || classNames(attrs).some((name) => ['cal-grid', 'pair', 'decide'].includes(name));
  });
  return used ? asset('components.css') : '';
}

/** Single-line brief.css with comments stripped so inlined pages stay compact. */
export function compactBriefCss(css = briefCss()) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, ' ').trim();
}

/** Theme names defined in brief.css, from its :root[data-brief="..."] blocks. */
export function briefThemes(css = briefCss()) {
  return [...new Set([...css.matchAll(/:root\[data-brief="([a-z0-9-]+)"\]\s*\{/g)].map((m) => m[1]))];
}

/** A bundled browser script without comments or indentation. */
export function compactJs(js) {
  return js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}

const CSS_PLACEHOLDER = /\/\*+\s*\{\{BRIEF_CSS\}\}\s*\*+\/|\{\{BRIEF_CSS\}\}/;
const MANAGED_CSS = /\/\* brief\.css:start \*\/[\s\S]*?\/\* brief\.css:end \*\//;

// Compact stylesheets emitted before CSS was marked. Match only the bundled prefix,
// since a page can put its own rules after that prefix in the same <style>.
const LEGACY_CSS = [
  [8117, '93c16279f7b1e7ca1e8e3784609c63fe7a1ba172c59b5a92492f326aa18a1876'], // 918fd0e (main)
  [9662, '986d1ff172a3ca993bd92d0097ceb9dbff311b5c1022b4c04e622ee831a29d85'], // fe1c307
  [10465, 'b3d944e8c84199c56eb89bc28508c88f5dda30410e44ba79772ca3d779d1f8b9'], // 74695e0
  [10734, 'fe348de2b5333826b2358dae51642b72b89fdc8a1371748978130a0710b08a9b'], // 5305e28
];

function inlineBriefCss(css) {
  return `/* brief.css:start */\n${compactBriefCss(css)}\n/* brief.css:end */`;
}

function updateStyle(style, inlineCss) {
  if (MANAGED_CSS.test(style)) return style.replace(MANAGED_CSS, () => inlineCss);
  if (CSS_PLACEHOLDER.test(style)) return style.replace(CSS_PLACEHOLDER, () => inlineCss);

  const trimmed = style.trimStart();
  for (const [length, digest] of LEGACY_CSS) {
    if (trimmed.length < length) continue;
    const prefix = trimmed.slice(0, length);
    if (createHash('sha256').update(prefix).digest('hex') === digest) {
      return style.slice(0, style.length - trimmed.length) + inlineCss + trimmed.slice(length);
    }
  }
  return null;
}

/** Inline the bundled scripts before </body>, replacing earlier copies so updates apply:
    include only the controls present on the page and any requested render checks. */
export function injectScripts(source, { checks = false } = {}) {
  const tags = [...htmlTags(source)];
  const toc = tags.some((tag) => tag.name === 'nav' && !tag.closing
    && classNames(tagAttributes(tag.attributes)).includes('toc'));
  const uses = (name) => tags.some((tag) => !tag.closing && tag.name !== 'script' && tagAttributes(tag.attributes).has(name));
  const scripts = [
    ['data-brief-toc', 'toc.js', toc],
    ['data-brief-drill', 'quiz.js', uses('data-brief-quiz')],
    ['data-brief-answers', 'review.js', uses('data-brief-review')],
    ['data-brief-clock', 'schedule.js', uses('data-brief-schedule')],
    ['data-brief-checks', 'render-checks.js', checks],
  ];
  const edits = tags
    .filter((tag) => tag.name === 'script' && !tag.closing
      && scripts.some(([mark]) => tagAttributes(tag.attributes).has(mark)))
    .map((tag) => ({
      start: tag.start,
      end: tag.elementEnd + (source[tag.elementEnd] === '\n' ? 1 : 0),
      text: '',
    }));
  const text = scripts.filter(([, , wanted]) => wanted)
    .map(([mark, file]) => `<script ${mark}>\n${compactJs(asset(file))}\n</script>\n`).join('');
  if (text) {
    const end = tags.find((tag) => tag.closing && tag.name === 'body')
      ?? tags.find((tag) => tag.closing && tag.name === 'html');
    const index = end?.start ?? source.length;
    edits.push({ start: index, end: index, text });
  }
  return applyEdits(source, edits);
}

/** Inject compact brief.css and the bundled scripts into an HTML draft. Idempotent when already injected. */
export function injectBrief(source, css = briefCss(), options = {}) {
  source = refresh(source, options.warnings);
  const tags = [...htmlTags(source)];
  const htmlTag = tags.find((tag) => tag.name === 'html' && !tag.closing);
  const theme = tagAttributes(htmlTag?.attributes ?? '').get('data-brief')?.trim().toLowerCase() ?? null;
  if (theme === null) {
    throw new Error('<html> is missing data-brief="light" (e.g. <html lang="ja" data-brief="light">)');
  }
  const themes = briefThemes(css);
  if (!themes.includes(theme)) {
    throw new Error(`unknown theme: ${theme} (available: ${themes.join(', ')})`);
  }
  const extra = componentCss(tags);
  const inlineCss = inlineBriefCss(css + extra);
  let hasThemeStyles = false;
  for (const tag of tags.filter((tag) => tag.name === 'style' && !tag.closing)) {
    const style = source.slice(tag.end, tag.contentEnd);
    const updated = updateStyle(style, inlineCss);
    if (updated !== null) return injectScripts(source.slice(0, tag.end) + updated + source.slice(tag.contentEnd), options);
    hasThemeStyles ||= /:root\[data-brief=/.test(style);
  }
  if (hasThemeStyles) {
    // Keep an unknown legacy theme intact and put defaults before its overrides.
    const styles = tags.filter((t) => !t.closing && t.name === 'style');
    const managed = styles.find((t) => tagAttributes(t.attributes).has('data-brief-components'));
    const start = managed?.start ?? styles[0].start;
    const text = extra ? `<style data-brief-components>${compactBriefCss(extra)}</style>` : '';
    return injectScripts(source.slice(0, start) + text + source.slice(managed?.elementEnd ?? start), options);
  }
  const headEnd = tags.find((tag) => tag.closing && tag.name === 'head');
  if (!headEnd) throw new Error('missing /* {{BRIEF_CSS}} */ placeholder or </head> tag');
  return injectScripts(source.slice(0, headEnd.start) + `<style>\n${inlineCss}\n</style>\n` + source.slice(headEnd.start), options);
}

export function pageShell({ title, lang = 'ja', theme = DEFAULT_BRIEF_THEME, body, css = '', auto = false, noFigures = false }) {
  return `<!doctype html>
<html lang="${esc(lang)}" data-brief="${esc(theme)}"${auto ? ' data-brief-auto' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
${noFigures ? '<meta name="brief-figures" content="none">\n' : ''}<title>${esc(title)}</title>
<style>
/* {{BRIEF_CSS}} */${css ? `\n${css}` : ''}
</style>
</head>
<body>
${body}
</body>
</html>
`;
}

/** Legacy example starter. The content builder uses pageShell directly. */
export function briefSkeleton({ title, theme = DEFAULT_BRIEF_THEME }) {
  return injectBrief(pageShell({ title, theme, body: `<div class="hero">
  <div class="hero-in">
    <span class="kicker">案件名 ／ ページの種類</span>
    <h1>${esc(title)}</h1>
    <p class="sub">このページの結論を一文で書く。</p>
    <div class="meta">作成：YYYY-MM-DD（曜）</div>
  </div>
</div>

<div class="wrap">
  <div class="callout">
    <p class="callout-title">背景と結論</p>
    <p>なぜこの資料があるかと、その結論を書く。次に決めることや行動があれば添える。</p>
  </div>

  <nav class="toc">
    <h2>目次</h2>
    <ol>
      <li><a href="#s1"><span class="num">01</span>節の名前</a></li>
    </ol>
  </nav>

  <section id="s1">
    <span class="eyebrow">01</span>
    <h2>節の見出し</h2>
    <p class="lead">この節で言いたいことを一文で書く。</p>
    <div class="grid">
      <div class="card"><h4>カードの題</h4><div class="card-body"><p>カードの本文を一文で書く。</p></div></div>
      <div class="card"><h4>カードの題</h4><div class="card-body"><p>カードの本文を一文で書く。</p></div></div>
    </div>
    ${asset('examples/timeline.html').trimEnd().replaceAll('\n', '\n    ')}
    <p>図が何を示し、そこから何が言えるかを二、三文で書く。たとえばこの工程では、編集者が出典との食い違いを確かめて公開の可否を判断する。承認した記事は予約時刻に自動で公開されるので、配信のたびに編集者が操作する必要はない。</p>
    <div class="table-wrap"><table>
      <thead><tr><th>評価軸</th><th class="num">標準プラン</th><th class="num">基本プラン</th></tr></thead>
      <tbody><tr><th scope="row">月額費用</th><td class="num">12,000円</td><td class="num">8,000円</td></tr></tbody>
    </table></div>
  </section>

  <footer><p>出典・元資料へのリンク</p></footer>
</div>` }));
}

function main(argv) {
  const args = [...argv];
  const flag = (name) => {
    const i = args.indexOf(name);
    if (i < 0) return false;
    args.splice(i, 1);
    return true;
  };
  const take = (name) => {
    const i = args.indexOf(name);
    if (i < 0) return null;
    const [, value] = args.splice(i, 2);
    return value ?? null;
  };
  const inject = flag('--inject');
  const checks = flag('--checks');
  const force = flag('--force');
  const title = take('--title');
  const theme = take('--theme') ?? DEFAULT_BRIEF_THEME;
  const cwd = process.env.INIT_CWD || process.cwd();

  if (inject) {
    if (!args.length) {
      console.error('usage: new-page.mjs --inject [--checks] <file.html> [...]');
      process.exit(2);
    }
    const css = briefCss();
    for (const file of args) {
      const target = path.resolve(cwd, file);
      const updated = injectBrief(readFileSync(target, 'utf8'), css, { checks });
      writeFileSync(target, updated);
      console.log(`injected ${target}${checks ? ' (with render checks; rerun without --checks before delivery)' : ''}`);
    }
    return;
  }

  const out = args[0];
  if (!out || !title) {
    console.error('usage: new-page.mjs <out.html> --title "Title" [--theme light] [--force]\n       new-page.mjs --inject [--checks] <file.html> [...]');
    process.exit(2);
  }
  const target = path.resolve(cwd, out);
  if (existsSync(target) && !force) {
    console.error(`already exists (pass --force to overwrite): ${target}`);
    process.exit(1);
  }
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, briefSkeleton({ title, theme }));
  console.log(`wrote ${target} (theme: ${theme})`);
}

// Compare real paths so the script also runs when invoked through a symlinked skill directory.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
