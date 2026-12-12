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
import { classNames, htmlTags, tagAttributes } from './html-tags.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_BRIEF_THEME = 'light';

const asset = (name) => readFileSync(path.join(here, '..', 'assets', name), 'utf8');

export function briefCss() {
  return asset('brief.css');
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
    toc.js when the page has a nav.toc, and render-checks.js only while `checks` is set. */
export function injectScripts(source, { checks = false } = {}) {
  const tags = [...htmlTags(source)];
  const toc = tags.some((tag) => tag.name === 'nav' && !tag.closing
    && classNames(tagAttributes(tag.attributes)).includes('toc'));
  const scripts = [['data-brief-toc', 'toc.js', toc], ['data-brief-checks', 'render-checks.js', checks]];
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
  return edits.sort((a, b) => b.start - a.start)
    .reduce((out, { start, end, text }) => out.slice(0, start) + text + out.slice(end), source);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Inject compact brief.css and the bundled scripts into an HTML draft. Idempotent when already injected. */
export function injectBrief(source, css = briefCss(), options = {}) {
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
  const inlineCss = inlineBriefCss(css);
  let hasThemeStyles = false;
  for (const tag of tags.filter((tag) => tag.name === 'style' && !tag.closing)) {
    const style = source.slice(tag.end, tag.contentEnd);
    const updated = updateStyle(style, inlineCss);
    if (updated !== null) return injectScripts(source.slice(0, tag.end) + updated + source.slice(tag.contentEnd), options);
    hasThemeStyles ||= /:root\[data-brief=/.test(style);
  }
  if (hasThemeStyles) return injectScripts(source, options);
  const headEnd = tags.find((tag) => tag.closing && tag.name === 'head');
  if (!headEnd) throw new Error('missing /* {{BRIEF_CSS}} */ placeholder or </head> tag');
  return injectScripts(source.slice(0, headEnd.start) + `<style>\n${inlineCss}\n</style>\n` + source.slice(headEnd.start), options);
}

/** The starter page. The body is a sample to replace: context, contents, one section with cards, a figure and a table. */
export function briefSkeleton({ title, theme = DEFAULT_BRIEF_THEME }) {
  const css = briefCss();
  if (!briefThemes(css).includes(theme)) throw new Error(`unknown theme: ${theme} (available: ${briefThemes(css).join(', ')})`);
  const t = esc(title);
  return injectScripts(`<!doctype html>
<html lang="ja" data-brief="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>${t}</title>
<style>
${inlineBriefCss(css)}
</style>
</head>
<body>
<div class="hero">
  <div class="hero-in">
    <span class="kicker">案件名 ／ ページの種類</span>
    <h1>${t}</h1>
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
    <figure class="fig">
      <p class="fig-title">図に描いたもの</p>
      <p class="fig-lede">範囲や前提を補う一行</p>
      <svg class="fig-wide" viewBox="0 0 862 54" role="img" aria-label="依頼を受け、下書きを作り、公開を判断する流れ">
        <path class="wire" d="M120 24 H289"/>
        <path class="wire" d="M285 20.5 L289 24 L285 27.5"/>
        <path class="wire" d="M407 24 H575"/>
        <path class="wire" d="M571 20.5 L575 24 L571 27.5"/>
        <circle class="node" cx="12" cy="24" r="5.5"/>
        <text class="label" x="26" y="28.5">依頼を受ける</text>
        <text class="sub" x="26" y="47">目的と読み手を確かめる</text>
        <circle class="node" cx="299" cy="24" r="5.5"/>
        <text class="label" x="313" y="28.5">下書きを作る</text>
        <text class="sub" x="313" y="47">図と本文を組む</text>
        <path class="node-focal" d="M586 17 L593 24 L586 31 L579 24 Z"/>
        <text class="label" x="600" y="28.5">公開を判断</text>
        <text class="sub" x="600" y="47">読み手に出してよいか決める</text>
      </svg>
      <svg class="fig-tall" viewBox="0 0 300 142" role="img" aria-label="依頼を受け、下書きを作り、公開を判断する流れ">
        <path class="wire" d="M30 19.5 V51.5"/>
        <path class="wire" d="M26.5 47.5 L30 51.5 L33.5 47.5"/>
        <path class="wire" d="M30 71.5 V102.5"/>
        <path class="wire" d="M26.5 98.5 L30 102.5 L33.5 98.5"/>
        <circle class="node" cx="30" cy="9.5" r="5.5"/>
        <text class="label" x="46" y="14">依頼を受ける</text>
        <text class="sub" x="46" y="32.5">目的と読み手を確かめる</text>
        <circle class="node" cx="30" cy="61.5" r="5.5"/>
        <text class="label" x="46" y="66">下書きを作る</text>
        <text class="sub" x="46" y="84.5">図と本文を組む</text>
        <path class="node-focal" d="M30 106.5 L37 113.5 L30 120.5 L23 113.5 Z"/>
        <text class="label" x="46" y="118">公開を判断</text>
        <text class="sub" x="46" y="136.5">読み手に出してよいか決める</text>
      </svg>
      <figcaption><span class="fig-no">FIG 1</span>図から読み取れる結論を一文で書く。</figcaption>
    </figure>
    <p>図が何を示し、そこから何が言えるかを二、三文で書く。たとえば三つの工程のうち、人が判断する最後の工程だけを強調色のひし形にして、そこが要点だと一目で分かるようにする。ほかの工程は小さな印と文字だけで示し、箱で囲まない。</p>
    <div class="table-wrap"><table>
      <thead><tr><th>評価軸</th><th class="num">標準プラン</th><th class="num">基本プラン</th></tr></thead>
      <tbody><tr><th scope="row">月額費用</th><td class="num">12,000円</td><td class="num">8,000円</td></tr></tbody>
    </table></div>
  </section>

  <footer><p>出典・元資料へのリンク</p></footer>
</div>
</body>
</html>
`);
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
