#!/usr/bin/env node
// Create or finalize a page with the v2 stylesheet (assets/brief.css) inlined.
//   Starter: node skills/html/scripts/new-page.mjs <out.html> --title "Title" [--theme light] [--force]
//   Inject:  node skills/html/scripts/new-page.mjs --inject <file.html> [...]
// In --inject mode, replaces /* {{BRIEF_CSS}} */ (or injects <style> before </head>) idempotently
// so the author can draft the HTML without reading or regenerating brief.css. Pages with a nav.toc
// also get assets/toc.js (contents highlight that follows scrolling) inlined before </body>.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_BRIEF_THEME = 'light';

export function briefCss() {
  return readFileSync(path.join(here, '..', 'assets', 'brief.css'), 'utf8');
}

/** Single-line brief.css with comments stripped so inlined pages stay compact. */
export function compactBriefCss(css = briefCss()) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, ' ').trim();
}

/** Theme names defined in brief.css, from its :root[data-brief="..."] blocks. */
export function briefThemes(css = briefCss()) {
  return [...new Set([...css.matchAll(/:root\[data-brief="([a-z0-9-]+)"\]\s*\{/g)].map((m) => m[1]))];
}

export function tocJs() {
  return readFileSync(path.join(here, '..', 'assets', 'toc.js'), 'utf8');
}

/** toc.js without comments or indentation. */
export function compactTocJs(js = tocJs()) {
  return js.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
}

const TOC_SCRIPT = /<script data-brief-toc>[\s\S]*?<\/script>\n?/;

/** Inline toc.js before </body> when the page has a .toc; replaces an earlier copy so updates apply. */
export function injectToc(source, js = tocJs()) {
  const stripped = source.replace(TOC_SCRIPT, '');
  if (!/<nav\b[^>]*class="[^"]*\btoc\b/i.test(stripped)) return stripped;
  if (!/<\/body>/i.test(stripped)) throw new Error('missing </body> tag for the contents script');
  return stripped.replace(/<\/body>/i, () => `<script data-brief-toc>\n${compactTocJs(js)}\n</script>\n</body>`);
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Inject compact brief.css into an HTML draft. Idempotent when already injected. */
export function injectBrief(source, css = briefCss()) {
  const htmlTag = source.match(/<html\b[^>]*>/i)?.[0] ?? '';
  const theme = htmlTag.match(/\bdata-brief\s*=\s*["']([^"']*)["']/i)?.[1].trim().toLowerCase() ?? null;
  if (theme === null) {
    throw new Error('<html> is missing data-brief="light" (e.g. <html lang="ja" data-brief="light">)');
  }
  const themes = briefThemes(css);
  if (!themes.includes(theme)) {
    throw new Error(`unknown theme: ${theme} (available: ${themes.join(', ')})`);
  }
  const inlineCss = compactBriefCss(css);
  let out = source;
  if (/\/\*+\s*\{\{BRIEF_CSS\}\}\s*\*+\/|\{\{BRIEF_CSS\}\}/.test(out)) {
    out = out.replace(/\/\*+\s*\{\{BRIEF_CSS\}\}\s*\*+\/|\{\{BRIEF_CSS\}\}/g, () => inlineCss);
  } else if (!/:root\[data-brief=/.test(out)) {
    if (/<\/head>/i.test(out)) {
      out = out.replace(/<\/head>/i, () => `<style>\n${inlineCss}\n</style>\n</head>`);
    } else {
      throw new Error('missing /* {{BRIEF_CSS}} */ placeholder or </head> tag');
    }
  }
  return injectToc(out);
}

/** The starter page. The body is a sample to replace: context, contents, one section with cards, a figure and a table. */
export function briefSkeleton({ title, theme = DEFAULT_BRIEF_THEME }) {
  const css = briefCss();
  if (!briefThemes(css).includes(theme)) throw new Error(`unknown theme: ${theme} (available: ${briefThemes(css).join(', ')})`);
  const t = esc(title);
  return injectToc(`<!doctype html>
<html lang="ja" data-brief="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>${t}</title>
<style>
${compactBriefCss(css)}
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
    <p><b>このページの経緯</b></p>
    <p>いつ何を頼まれ、なぜこの形にしたかを書く。結論と次にすることもここに置く。</p>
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
    <p><span class="sent">図が何を示し、そこから何が言えるかを二、三文で書く。</span><span class="sent">たとえば三つの工程のうち、人が判断する最後の工程だけを強調色のひし形にして、そこが要点だと一目で分かるようにする。</span><span class="sent">ほかの工程は小さな印と文字だけで示し、箱で囲まない。</span></p>
    <div class="table-wrap"><table>
      <thead><tr><th>項目</th><th>内容</th></tr></thead>
      <tbody><tr><td>案A</td><td>42</td></tr><tr><td>案B</td><td>24</td></tr></tbody>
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
  const force = flag('--force');
  const title = take('--title');
  const theme = take('--theme') ?? DEFAULT_BRIEF_THEME;
  const cwd = process.env.INIT_CWD || process.cwd();

  if (inject) {
    if (!args.length) {
      console.error('usage: new-page.mjs --inject <file.html> [...]');
      process.exit(2);
    }
    const css = briefCss();
    for (const file of args) {
      const target = path.resolve(cwd, file);
      const updated = injectBrief(readFileSync(target, 'utf8'), css);
      writeFileSync(target, updated);
      console.log(`injected ${target}`);
    }
    return;
  }

  const out = args[0];
  if (!out || !title) {
    console.error('usage: new-page.mjs <out.html> --title "Title" [--theme light] [--force]\n       new-page.mjs --inject <file.html> [...]');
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
