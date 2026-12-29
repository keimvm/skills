#!/usr/bin/env node
// Static checks for pages built with the html skill.
//   node skills/html/scripts/check-html.mjs <file.html> [...]
// Prints NG lines for defects and WARN lines for things to review. Exits 1 when any NG is found.
// Each check targets a failure that renders silently: the page still opens, but text vanishes,
// a band disappears, an image breaks, or everything below a point loses its container.
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compactBriefCss, componentCss } from './new-page.mjs';
import { classNames, htmlTags, tagAttributes } from './html-tags.mjs';

const TILE_CLASSES = new Set(['zone', 'panel', 'tile', 'tone-1', 'tone-2', 'tone-3', 'fill-ink', 'fill-focal']);

function hasFigureDecoration({ tags }) {
  for (const tag of tags) {
    if (tag.closing) continue;
    if (['lineargradient', 'radialgradient', 'filter'].includes(tag.name)) return true;
    const attrs = tagAttributes(tag.attributes);
    if (['filter', 'marker-start', 'marker-mid', 'marker-end'].some((name) => attrs.has(name))) return true;
    if (tag.name === 'rect' && ['rx', 'ry'].some((name) => parseFloat(attrs.get(name)) > 0)
      && !classNames(attrs).some((cls) => TILE_CLASSES.has(cls))) return true;
  }
  return false;
}

const SVG_DEFINITIONS = new Set(['defs', 'symbol', 'marker', 'clippath', 'mask', 'pattern']);
const SVG_GROUPS = new Set(['svg', 'g', 'a', 'switch', ...SVG_DEFINITIONS]);

// Only compare coordinates in the root viewBox. The browser measures transformed
// geometry, text extents and paths. Definition coordinates can be entirely local.
function checkBounds(svg, ng) {
  const [left, top, width, height] = svg.box;
  const over = [];
  const local = [];
  for (const { name, closing, attributes } of svg.tags.slice(1)) {
    if (closing) {
      if (SVG_GROUPS.has(name)) local.pop();
      continue;
    }
    if (!SVG_GROUPS.has(name) && name !== 'rect' && name !== 'text') continue;
    const attrs = tagAttributes(attributes);
    const transformed = local.at(-1) || attrs.has('transform') || attrs.has('clip-path')
      || /(?:transform|clip-path)\s*:/i.test(attrs.get('style') ?? '');
    if (SVG_GROUPS.has(name)) {
      if (!attributes.endsWith('/')) local.push(transformed || SVG_DEFINITIONS.has(name) || name === 'svg');
      continue;
    }
    if (transformed || (name === 'text' && !attrs.has('x') && !attrs.has('y'))) continue;
    const x = Number(attrs.get('x') ?? 0), y = Number(attrs.get('y') ?? 0);
    const w = name === 'rect' ? Number(attrs.get('width')) : 0;
    const h = name === 'rect' ? Number(attrs.get('height')) : 0;
    if (x < left || y < top || x + w > left + width || y + h > top + height) {
      over.push(name === 'rect' ? `rect(${x},${y},${w},${h})` : `text(${x},${y})`);
    }
  }
  if (over.length) ng.push(`svg #${svg.index} (viewBox ${width}x${height}) has shapes outside: ${over.slice(0, 5).join(' ')}`);
}

function checkFrame({ drawings, index, styled }, ng, warn) {
  const wide = drawings.filter((d) => d.wide);
  const tall = drawings.filter((d) => d.tall);
  if (wide.length || tall.length) {
    if (!styled || wide.length !== 1 || tall.length !== 1 || wide[0] === tall[0]) {
      ng.push(`figure #${index}: pair one .fig-wide with one .fig-tall inside .fig, or omit both classes for a single SVG`);
    } else if (wide[0].label && tall[0].label && wide[0].label !== tall[0].label) {
      warn.push(`figure #${index}: aria-label differs between layouts; check that the facts and conditions agree`);
    }
  }
  for (const svg of drawings) {
    if (styled && (svg.attrs.get('role') !== 'img' || !(svg.label || svg.attrs.get('aria-labelledby')?.trim()))) {
      warn.push(`svg #${svg.index}: give the drawing role="img" and a meaningful aria-label or aria-labelledby`);
    }
    if (!svg.wide && svg.box[2] > 420 && svg.tags.some((tag) => tag.name === 'text')) {
      warn.push(`svg #${svg.index}: labeled view wider than 420; check phone legibility and recompose as .fig-wide and .fig-tall if needed`);
    }
  }
}

// Use actual tags for targets, including forward references. Never follow a URL during validation.
function checkReferences(tags, css, ng, warn) {
  const entries = tags.filter((tag) => !tag.closing).map(({ name, attributes }) => [name, tagAttributes(attributes)]);
  const reviews = new Set();
  const ids = new Set(entries.map(([, attrs]) => attrs.get('id')).filter(Boolean));
  const resource = (url, name) => {
    if (url && !/^(?:data:|#)/i.test(url.trim())) ng.push(`embed the ${name} resource: ${url.slice(0, 80)}`);
  };
  const checkCss = (rules) => {
    if (/@import\b/i.test(rules)) ng.push('embed stylesheet imports');
    for (const [, url] of rules.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) resource(url, 'CSS');
  };
  checkCss(css);
  for (const [name, attrs] of entries) {
    if (attrs.has('data-brief-review')) {
      const id = attrs.get('data-brief-review');
      if (!id.trim()) ng.push('missing review ID');
      if (reviews.has(id)) ng.push(`duplicate review ID: ${id}`);
      reviews.add(id);
    }
    const href = (attrs.get('href') ?? attrs.get('xlink:href') ?? '').trim();
    if (name === 'a' && href.startsWith('#') && href.length > 1) {
      const id = href.slice(1);
      let decoded = id;
      try { decoded = decodeURIComponent(id); } catch { /* literal percent */ }
      if (decoded.toLowerCase() !== 'top' && !ids.has(id) && !ids.has(decoded)) ng.push(`missing link target: ${href}`);
    }
    if (name === 'a' && /^https?:/i.test(href) &&
        (attrs.get('target') !== '_blank' || !attrs.get('rel')?.split(/\s+/).includes('noopener'))) {
      warn.push(`source link needs target="_blank" rel="noopener": ${href.slice(0, 80)}`);
    }
    if (name === 'img' && !attrs.get('alt')?.trim()) warn.push('image has no description; supply alt text unless decorative');
    if (['iframe', 'base', 'embed', 'object'].includes(name)) ng.push(`unexpected <${name}> in a standalone brief`);
    const loads = (attrs.get('rel') ?? '').toLowerCase().split(/\s+/).some((rel) =>
      ['stylesheet', 'icon', 'preload', 'modulepreload', 'prefetch', 'preconnect', 'dns-prefetch', 'manifest', 'apple-touch-icon'].includes(rel));
    if ((name === 'link' && loads) || name === 'image' || name === 'use') resource(href, name);
    if (['script', 'source', 'img', 'audio', 'video', 'track'].includes(name)) resource(attrs.get('src'), name);
    if (attrs.has('srcset')) ng.push('embed one image instead of relying on srcset');
    if (attrs.has('poster')) resource(attrs.get('poster'), 'poster');
    if (attrs.has('style')) checkCss(attrs.get('style'));
  }
}

function checkSvgReferences(svg, documentIds, variants, ng, warn) {
  const ids = new Set();
  const refs = new Set();
  for (const tag of svg.tags) {
    if (tag.closing) continue;
    for (const [key, value] of tagAttributes(tag.attributes)) {
      if (key === 'id') ids.add(value);
      if (tag.name !== 'a' && /^(?:xlink:)?href$/.test(key) && value.startsWith('#')) refs.add(value.slice(1));
      if (/^(?:fill|stroke|clip-path|filter|mask|marker-\w+|style)$/.test(key)) {
        for (const [, id] of value.matchAll(/url\(\s*["']?#([^)"'\s]+)["']?\s*\)/gi)) refs.add(id);
      }
    }
  }
  for (const id of refs) {
    if (ids.has(id)) continue;
    if (!documentIds.has(id)) ng.push(`svg #${svg.index}: missing local reference #${id}`);
    else if (variants.has(id)) warn.push(`svg #${svg.index}: #${id} may be hidden in another responsive layout`);
  }
}

// Group actual SVG roots by frame so a phone drawing elsewhere cannot complete a pair.
// A nested SVG has its own coordinates but belongs to the same drawing.
function checkDrawings(tags, source, ng, warn) {
  const ids = new Set();
  const frames = [];
  const drawings = [];
  let frame, start;
  let depth = 0;
  for (const [i, tag] of tags.entries()) {
    const { name, closing, attributes } = tag;
    if (!closing && /\bid\s*=/i.test(attributes)) {
      const id = tagAttributes(attributes).get('id');
      if (id && ids.has(id)) ng.push(`duplicate id "${id}"; use unique IDs across sections and SVG variants`);
      if (id) ids.add(id);
    }
    if (name === 'figure' && !depth) {
      if (closing) {
        frame = null;
      } else {
        const styled = classNames(tagAttributes(attributes)).includes('fig');
        frame = { index: frames.length + 1, drawings: [], styled };
        frames.push(frame);
      }
    }
    if (name !== 'svg') continue;
    if (!closing) {
      if (!depth) start = i;
      if (!attributes.endsWith('/')) depth++;
    } else if (depth) {
      depth--;
    } else {
      ng.push('unexpected closing </svg>');
      continue;
    }
    if (depth) continue;

    const attrs = tagAttributes(tags[start].attributes);
    const classes = classNames(attrs);
    const box = (attrs.get('viewbox') ?? '').trim().split(/(?:\s*,\s*|\s+)/).map((v) => v ? Number(v) : NaN);
    const svg = {
      index: drawings.length + 1, attrs, box, label: attrs.get('aria-label')?.trim(),
      wide: classes.includes('fig-wide'), tall: classes.includes('fig-tall'),
      tags: tags.slice(start, i + 1), markup: source.slice(tags[start].start, tag.end),
    };
    drawings.push(svg);
    frame?.drawings.push(svg);
    if (box.length === 4 && box.every(Number.isFinite) && box[2] > 0 && box[3] > 0) {
      checkBounds(svg, ng);
    } else if (frame?.styled || attrs.has('viewbox')) {
      ng.push(`svg #${svg.index}: supply a viewBox with four numbers and positive width and height`);
    }
  }
  if (depth) ng.push(`svg #${drawings.length + 1}: missing closing </svg>`);
  const variants = new Set();
  for (const svg of drawings.filter((d) => d.wide || d.tall)) {
    for (const tag of svg.tags) {
      const id = tagAttributes(tag.attributes).get('id');
      if (id) variants.add(id);
    }
  }
  for (const svg of drawings) checkSvgReferences(svg, ids, variants, ng, warn);
  for (const item of frames) checkFrame(item, ng, warn);
  return drawings;
}

// Heading text of the closest <h2> before `index`, so a warning names the section it belongs to.
function sectionAt(body, index) {
  const heads = [...body.slice(0, index).matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)];
  const title = heads.at(-1)?.[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  return title ? title.slice(0, 40) : 'top of page';
}

// Item count of every list, counting only its own <li> and not those of nested lists.
function listSizes(body) {
  const stack = [];
  const sizes = [];
  for (const m of body.matchAll(/<(\/?)(ul|ol|li)\b[^>]*>/gi)) {
    const [closing, tag] = [m[1] === '/', m[2].toLowerCase()];
    if (tag === 'li') {
      if (!closing && stack.length) stack.at(-1).items += 1;
    } else if (!closing) {
      stack.push({ index: m.index, items: 0 });
    } else if (stack.length) {
      sizes.push(stack.pop());
    }
  }
  return sizes;
}

// Relative image paths that do not exist next to the file. A wrong digit in a generated file name
// (page-9.png against page-09.png) passes every other check and shows up only as a broken image.
export function missingImages(source, baseDir, tags = [...htmlTags(source)]) {
  return tags.filter((t) => !t.closing && t.name === 'img')
    .map((t) => tagAttributes(t.attributes).get('src')?.trim())
    .filter((src) => src && !/^([a-z][a-z0-9+.-]*:|\/|#)/i.test(src))
    .filter((src) => {
      const file = src.split(/[?#]/)[0];
      let decoded = file;
      try { decoded = decodeURI(file); } catch { /* keep the raw path */ }
      return !existsSync(path.join(baseDir, decoded));
    });
}

export function checkHtml(html, { baseDir } = {}) {
  const ng = [];
  const warn = [];
  const tags = [...htmlTags(html)];
  const scripts = tags.filter((tag) => tag.name === 'script' && !tag.closing);
  // Ignore script text while keeping offsets for the checks that label sections.
  const source = scripts.reduceRight((out, { start, elementEnd }) =>
    out.slice(0, start) + ' '.repeat(elementEnd - start) + out.slice(elementEnd), html);
  const css = [...source.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const bodyStart = tags.find((tag) => tag.name === 'body' && !tag.closing);
  const bodyEnd = tags.find((tag) => tag.name === 'body' && tag.closing);
  const body = bodyStart ? source.slice(bodyStart.end, bodyEnd?.start) : '';
  // Literal syntax in examples and quotations is evidence, not leftover draft formatting.
  const withoutExamples = (s) => s.replace(/<(code|blockquote)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  const text = withoutExamples(body).replace(/<style\b[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, ' ');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ sel: m[1].trim(), decl: m[2] }));
  const has = (re) => re.test(source);

  checkReferences(tags, css, ng, warn);
  if (tags.some((tag) => tag.name === 'main' && tagAttributes(tag.attributes).has('data-long-answers'))) {
    warn.push('the correct choice is longest at or above chance; review answer-length cues');
  }

  // Document skeleton. A fragment without meta charset is decoded as Latin-1 once it is served.
  if (!/^\s*<!doctype html>/i.test(source)) ng.push('missing <!doctype html>');
  if (!/<html\b[^>]*\blang=/i.test(source)) ng.push('<html> has no lang attribute');
  if (!/<meta\s+charset=["']?utf-8/i.test(source)) ng.push('missing <meta charset="utf-8">');
  if (!/name=["']viewport["']/i.test(source)) ng.push('missing viewport meta');
  if (!/name=["']robots["'][^>]*noindex/i.test(source)) ng.push('missing robots noindex meta');
  const authored = withoutExamples(source);
  if (/\{\{BRIEF_CSS\}\}/.test(authored)) {
    ng.push('unresolved {{BRIEF_CSS}}; run new-page.mjs --inject <file.html>');
  } else if (/\{\{[A-Z0-9_]+\}\}/.test(authored)) {
    ng.push('unresolved {{PLACEHOLDER}}');
  }

  // Stylesheet structure. Copying CSS together with its <style> tags closes the sheet early.
  const opens = (source.match(/<style\b/gi) ?? []).length;
  const closes = (source.match(/<\/style>/gi) ?? []).length;
  if (opens !== closes) ng.push(`<style> open/close mismatch (${opens}/${closes})`);
  if (/<style\b[^>]*>(?:(?!<\/style>)[\s\S])*<style\b/i.test(source)) ng.push('<style> nested inside <style>');

  // Markdown habits leaking into HTML: the asterisks render as-is.
  if (/\*\*[^*\s][^*]*\*\*/.test(text)) ng.push('Markdown **bold** in page text; use <b>');

  // <html data-brief="<theme>"> selects a theme block of assets/brief.css.
  // Read only the first <html> tag: brief.css itself mentions `<html data-brief>` in a comment.
  const htmlTag = tags.find((tag) => tag.name === 'html' && !tag.closing);
  const theme = tagAttributes(htmlTag?.attributes ?? '').get('data-brief')?.trim().toLowerCase() ?? null;
  if (theme === null) {
    ng.push('<html> has no data-brief attribute; write the page from the skeleton (<html lang="ja" data-brief="light">)');
  } else if (!/^[a-z0-9-]+$/.test(theme)) {
    ng.push(`data-brief="${theme}" is not a theme name (lowercase letters, digits, hyphens)`);
  } else if (!new RegExp(`:root\\[data-brief=["']${theme}["']\\]\\s*\\{`).test(css)) {
    ng.push(`data-brief="${theme}" has no :root[data-brief="${theme}"] block; run new-page.mjs --inject <file.html>`);
  }
  // The hero has no band and sits on the page background, so white text or a background of its own breaks it.
  const heroRules = rules.filter((r) => /^\.hero$/.test(r.sel));
  if (/\.hero\s*,\s*\.hero\s*\*\s*\{[^}]*color\s*:\s*#fff/i.test(css)) {
    ng.push('white hero text rule `.hero, .hero *`; the hero has no band, so the text disappears on the page background');
  }
  if (heroRules.some((r) => /background/.test(r.decl))) ng.push('hero has a background; keep the heading on the page instead of a band');
  for (const r of heroRules) {
    const heroPad = r.decl.match(/padding(?:-top)?\s*:\s*([^;]+)/)?.[1] ?? '';
    if (!heroPad) continue;
    const px = Number(heroPad.match(/(\d+(?:\.\d+)?)px/)?.[1] ?? 0);
    if (!heroPad.includes('safe-area-inset-top') || px < 64) {
      ng.push('hero top padding must be calc(64px + env(safe-area-inset-top, 0px)) or more; less padding puts the title under the phone status bar');
    }
  }

  // Tables: without an explicit <thead> the browser builds only <tbody> and the header band vanishes.
  if (has(/<table\b/i) && has(/<th\b/i) && !has(/<thead\b/i)) ng.push('<table> uses <th> without an explicit <thead>');
  if (rules.some((r) => /(^|[\s,>])th\b/.test(r.sel) && /gradient|--[\w-]*grad\b/.test(r.decl))) ng.push('gradient on th restarts per cell; put it on thead');
  if (rules.some((r) => /(^|[\s,>])table\b/.test(r.sel) && /min-width\s*:\s*[1-9]/.test(r.decl))) ng.push('table has min-width; it forces horizontal overflow on phones');

  // Code blocks: `.wrap code` (0,1,1) beats a bare `pre code` (0,0,2) and paints white text on a pale background.
  if (rules.some((r) => /^(pre|code|pre\s+code)$/.test(r.sel)) && has(/class=["'][^"']*\bwrap\b/)) {
    ng.push('bare pre/code rule next to .wrap; scope it as `.wrap pre` / `.wrap pre code` with explicit color');
  }

  // A decorated quote box: tinted background + thick left rule + rounded corners + padding in one rule.
  for (const r of rules) {
    const d = r.decl;
    if (/background(-color)?\s*:\s*(?!transparent|none)/.test(d) && /border-left\s*:\s*([3-9]|\d\d)px/.test(d)
      && /border-radius/.test(d) && /padding/.test(d)) {
      ng.push(`decorated quote box in \`${r.sel}\`; use either a light surface or a thin rule, not both`);
    }
  }

  // An accent edge: one side of a card or box drawn as a thick colored rule (a top or left stripe).
  // It reads as a stock AI-generated layout. Headings (the default h3 rule) are exempt.
  for (const r of rules) {
    const d = r.decl;
    if (/border-(top|left|right|bottom)(-width)?\s*:\s*([3-9]|\d\d)px/.test(d)
      && /border-radius|padding|background/.test(d) && !/(^|[\s,>+~])h[1-6]\b/.test(r.sel)) {
      ng.push(`accent edge on \`${r.sel}\`; frame cards with a 1px hairline and mark state with a small mark or label`);
    }
  }

  // Unbalanced <div>: an extra close ends .wrap early and every later section runs full width.
  const divDelta = (body.match(/<div\b/gi) ?? []).length - (body.match(/<\/div>/gi) ?? []).length;
  if (divDelta) ng.push(`<div> open/close delta ${divDelta > 0 ? '+' : ''}${divDelta}`);

  // Stray characters from another script. They look like the intended glyphs and pass proofreading.
  if (/<html\b[^>]*\blang=["']ja/i.test(source)) {
    const stray = [...new Set(text.match(/[Ѐ-ӿᄀ-ᇿ㄰-㆏가-힯]/g) ?? [])];
    if (stray.length) ng.push(`unexpected Hangul/Cyrillic characters in Japanese text: ${stray.join(' ')}`);
  }

  // Images: checked only when the caller knows where the file lives.
  if (baseDir) {
    for (const src of missingImages(source, baseDir, tags)) ng.push(`image not found: ${src}`);
  }

  const marked = (name) => scripts.some((tag) => tagAttributes(tag.attributes).has(name));
  if (marked('data-brief-checks')) warn.push('render-check script is inlined; rerun new-page.mjs --inject without --checks before delivery');
  if (marked('data-brief-toc') && !/\.toc\s+a\[aria-current\]/.test(css)) {
    warn.push('contents script needs the current brief.css to highlight the active link; restore /* {{BRIEF_CSS}} */ in place of the old bundled CSS and run new-page.mjs --inject again');
  }
  const figs = checkDrawings(tags, source, ng, warn);
  // The figure classes of the earlier slide-style template are no longer defined and render as black fills.
  const old = figs.filter(({ markup }) => /class=["'][^"']*\b(?:s-deep|s-ink|s-[1-4]|s-tile|s-line|s-arrow|on-deep|on-light)\b/.test(markup)).length;
  if (old) ng.push(`${old} figure(s) use removed classes (.s-deep, .s-1 to .s-4, .s-tile, .on-light, …); redraw them with .node, .wire, .label and the other figure classes in brief.css`);
  const decorated = figs.filter(hasFigureDecoration).length;
  if (decorated) warn.push(`${decorated} figure(s) use gradients, shadows, markers, or rounded boxes; keep effects that encode information, check their rendering in both themes and remove incidental decoration`);
  // Literal colors skip the dark-mode switch of the tokens.
  const literal = figs.filter(({ markup }) => /\b(?:fill|stroke|stop-color)\s*[=:]\s*["']?\s*(?:#|rgb|hsl)/i.test(markup)).length;
  if (literal) warn.push(`${literal} figure(s) hardcode colors; use the figure classes or var(--…) tokens so dark mode works`);

  // Page-specific CSS (everything but the inlined brief.css) keeps the same look: flat paper, hairlines, token colors.
  const components = compactBriefCss(componentCss(tags));
  let customCss = css.replace(compactBriefCss(), '');
  if (components) customCss = customCss.replace(components, '');
  if (components && !tagAttributes(htmlTag?.attributes ?? '').has('data-brief-auto') &&
      /\.(?:cal-grid|day|chip|dow|dn|gc(?:-[a-z]+)?|ev|pair|review|quiz|decide)\b/.test(customCss)) {
    warn.push('custom component styles on legacy page; check for conflicts with bundled defaults');
  }
  const pageRules = [...customCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map((m) => ({ sel: m[1].trim(), decl: m[2] }));
  const sels = (re) => [...new Set(pageRules.filter((r) => re.test(r.decl)).map((r) => `\`${r.sel}\``))].slice(0, 4).join(', ');
  const deco = sels(/gradient\(|box-shadow\s*:\s*(?!none)|text-shadow\s*:\s*(?!none)|backdrop-filter|drop-shadow|border-radius\s*:\s*(?:[4-9]|\d\d)px/i);
  if (deco) warn.push(`page CSS adds gradients, shadows, blur, or rounded boxes (${deco}); use flat token fills, 1px hairlines, and square corners`);
  const literalCss = [...new Set(pageRules.filter((r) => !/^:root\b/.test(r.sel) && /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?)\(/i.test(r.decl)).map((r) => `\`${r.sel}\``))].slice(0, 4).join(', ');
  if (literalCss) warn.push(`page CSS hardcodes colors (${literalCss}); use brief.css tokens, or add a token to both the light and dark :root blocks`);

  // Pages with no visual relationship to explain can opt out explicitly.
  const optOut = tags.some((tag) => {
    if (tag.closing || tag.name !== 'meta') return false;
    const attrs = tagAttributes(tag.attributes);
    return attrs.get('name')?.toLowerCase() === 'brief-figures' && attrs.get('content')?.toLowerCase() === 'none';
  });
  if (!optOut && !figs.length && !tags.some((tag) => tag.name === 'img' && !tag.closing)) ng.push('no figure on the page; use a figure or image block, or set "figures": false in a text-only draft (<meta name="brief-figures" content="none"> in HTML)');

  // Review items, not defects.
  // A handful of figures with the rest in text cards still reads as text-heavy, so name the sections without one.
  const sections = body.split(/<section\b/i).slice(1).map((sec) => sec.split(/<\/section\s*>/i, 1)[0]);
  const bare = sections
    .filter((sec) => !/<svg\b|<img\b/i.test(sec))
    .map((sec, i) => (sec.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] ?? `section ${i + 1}`).replace(/<[^>]+>/g, '').trim().slice(0, 30));
  if (!optOut && sections.length >= 3 && bare.length * 2 >= sections.length) {
    warn.push(`${bare.length} of ${sections.length} sections have no figure (${bare.join(', ')}); consider a figure only where it would clarify the evidence`);
  }
  // The opposite imbalance: a section with figures but almost no prose leaves the reader to guess what each figure means.
  const thin = sections
    .filter((sec) => /<svg\b|<img\b/i.test(sec))
    .filter((sec) => sec
      .replace(/<(svg|figure|h2|h3|style)\b[\s\S]*?<\/\1>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, '').length < 150)
    .map((sec, i) => (sec.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i)?.[1] ?? `section ${i + 1}`).replace(/<[^>]+>/g, '').trim().slice(0, 30));
  if (thin.length) warn.push(`sections with figures but under 150 characters of prose (${thin.join(', ')}); check that the text explains the finding and its significance`);
  // The upper bound: two or more paragraphs after one figure turn the page back into a wall of text.
  const heavy = [...body.matchAll(/<\/figure>((?:\s*(?:<!--[\s\S]*?-->\s*)*<p\b(?![^>]*class="(?:note|lead)")[^>]*>[\s\S]*?<\/p>)+)/gi)]
    .filter((m) => (m[1].match(/<p\b/gi) ?? []).length >= 2)
    .map((m) => sectionAt(body, m.index));
  if (heavy.length) warn.push(`two or more paragraphs follow a figure (${heavy.join(', ')}); keep one paragraph of two or three sentences per figure`);
  // A heading or card title with a parenthetical tacked on is hard to scan; weekday marks such as （金） are fine.
  const parenHeads = [...body.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi)]
    .map((m) => m[2].replace(/<[^>]+>/g, '').replace(/[（(](?:[月火水木金土日祝・]+|Sun|Mon|Tue|Wed|Thu|Fri|Sat)[）)]/g, '').trim())
    .filter((text) => /[（(]/.test(text));
  // A Japanese line in question form (ending in か, ですか, ますか) without a question mark reads as AI-written.
  // Words that merely end in か (ほか, わずか, いくつか) are excluded.
  const noQ = [...new Set(body.replace(/<(style|script|svg)[\s\S]*?<\/\1>/gi, '').split(/<[^>]+>/).map((t) => t.trim())
    .filter((t) => /[\u3040-\u30ff\u4e00-\u9fff]/.test(t) && /か$/.test(t)
      && !/(?:ほ|わず|いくつ|確|静|何|どこ|誰|いつ|なに|どれ|しか|豊|細|鮮|速|愚|穏|僅|浅)か$/.test(t)))];
  if (noQ.length) warn.push(`${noQ.length} Japanese line(s) in question form without a question mark ("${noQ[0].slice(-20)}"); add ？ or rewrite as a statement`);
  // A date such as 3/2 without a weekday makes the reader stop and work out the day; write 3/2（月）.
  // Fractions, ratios, and step/decision counts (1/2倍, 3/5件, Decision 2/4) are excluded.
  const prose = withoutExamples(body).replace(/<time\b[^>]*\bdata-brief-date[^>]*>[\s\S]*?<\/time>/gi, ' ').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ');
  const bareDates = [...prose.matchAll(/(?<![\d/.]|(?:Decision|Step|Phase|Part|判断|全)\s*)(1[0-2]|0?[1-9])\/(3[01]|[12]\d|0?[1-9])(?![\d/]|\s*[（(](?:[月火水木金土日]|Sun|Mon|Tue|Wed|Thu|Fri|Sat)|(?:件|社|名|人|回|個|枚|本|台|問|章|節|項目|ページ|ステップ|倍|割|程度))/gi)].map((m) => m[0]);
  if (bareDates.length) warn.push(`${bareDates.length} date(s) without a weekday ("${[...new Set(bareDates)].slice(0, 3).join('", "')}"); use a date run with the source year`);
  // Promising that nothing has to change ("今の形のまま", "Excelのまま") reads as AI-written; say what the reader does instead.
  const mama = prose.match(/[^\s。、「」（）]{1,10}のまま/g);
  if (mama) warn.push(`${mama.length} phrase(s) promise that something stays as it is ("${mama[0]}"); write what the reader actually does instead`);
  // Renaming established IT terms ("本番への配置" for deploy, "通知の係" for a function) reads as AI-written; keep the loanword or product name.
  const coined = prose.match(/[一-龠ぁ-んァ-ヶ]{1,6}の係|本番への?配置|未配置|配置(後|直後|待ち|しました|します|する)/g);
  if (coined) warn.push(`${coined.length} phrase(s) rename an established IT term ("${coined[0]}"); write "デプロイ", "Lambda" or the product name as engineers say it`);
  if (parenHeads.length) warn.push(`${parenHeads.length} heading(s) carry a parenthetical ("${parenHeads[0].slice(0, 30)}"); keep the title to one short phrase and move the detail into the text`);
  // Paragraphs hold one cohesive point (2–4 sentences) without per-sentence line breaks.
  // Flag sentence-by-sentence breaks (<br> after 。 or legacy .sent spans), runs of three or more
  // one-sentence <p> tags, and blocks that pack five or more sentences into one wall of text.
  const sentenceEnds = (s) => {
    let depth = 0, ends = 0;
    [...s].forEach((ch, i) => {
      if ('「（(『【'.includes(ch)) depth++;
      else if ('」）)』】'.includes(ch)) depth = Math.max(0, depth - 1);
      else if ('。！？'.includes(ch) && depth === 0 && s.slice(i + 1).trim()) ends++;
    });
    return ends;
  };
  const proseBody = body
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, (m) => ' '.repeat(m.length))
    .replace(/<(blockquote|footer)\b[\s\S]*?<\/\1>/gi, (m) => ' '.repeat(m.length));
  const blocks = [...proseBody
    .matchAll(/<(p|li|td|dd)\b[^>]*>((?:(?!<\/?(?:p|li|td|th|tr|table|dd|dt|dl|ul|ol|div|section|figure)\b)[\s\S])*)/gi)]
    .map((m) => ({ index: m.index, html: m[2], text: m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() }));
  const hasSentenceBreak = (inner) => {
    const afterBr = inner.match(/[。！？][」）)』】]*(?:<\/[a-z0-9]+>)*\s*<br\s*\/?>([\s\S]*)/i)?.[1];
    if (afterBr && afterBr.replace(/<[^>]+>/g, '').trim()) return true;
    const afterSent = inner.match(/<span\b[^>]*\bclass=["']sent["'][^>]*>[\s\S]*?<\/span>\s*<span\b[^>]*\bclass=["']sent["'][^>]*>([\s\S]*)/i)?.[1];
    return Boolean(afterSent && afterSent.replace(/<[^>]+>/g, '').trim());
  };
  const lineBroken = blocks.filter(({ html }) => hasSentenceBreak(html));
  if (lineBroken.length) {
    warn.push(`${lineBroken.length} block(s) break lines after sentences (first one in "${sectionAt(body, lineBroken[0].index)}"); keep related sentences flowing together and break only between <p> paragraphs where the topic shifts`);
  }
  const isSingleJapaneseSentence = (fragment) => {
    const t = fragment.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    return /[\u3040-\u30ff\u4e00-\u9fff]/.test(t) && /[。！？][」）)』】]*$/.test(t) && sentenceEnds(t) === 0;
  };
  const singleSentenceRuns = [...proseBody.matchAll(/<p\s*>(?:(?!<\/p>)[\s\S])*<\/p>(?:\s*(?:<!--[\s\S]*?-->\s*)*<p\s*>(?:(?!<\/p>)[\s\S])*<\/p>){2,}/gi)]
    .filter((m) => {
      let run = 0;
      for (const p of m[0].matchAll(/<p\s*>((?:(?!<\/p>)[\s\S])*)<\/p>/gi)) {
        run = isSingleJapaneseSentence(p[1]) ? run + 1 : 0;
        if (run >= 3) return true;
      }
      return false;
    });
  if (singleSentenceRuns.length) {
    warn.push(`${singleSentenceRuns.length} run(s) of three or more one-sentence <p> tags (first one in "${sectionAt(body, singleSentenceRuns[0].index)}"); merge sentences on the same point into cohesive 2–4 sentence paragraphs`);
  }
  const longBlocks = blocks.filter(({ text }) => {
    if (/[\u3040-\u30ff\u4e00-\u9fff]/.test(text)) return text.length >= 300 && sentenceEnds(text) >= 4;
    return text.length >= 600 && (text.match(/[.!?](?=\s|$)/g) ?? []).length >= 5;
  });
  if (longBlocks.length) {
    warn.push(`${longBlocks.length} block(s) pack five or more sentences into one paragraph or item (first one in "${sectionAt(body, longBlocks[0].index)}"); group 2–4 related sentences per paragraph and start a new <p> where the topic shifts`);
  }
  const tables = (source.match(/<table\b/gi) ?? []).length;
  if (tables > 5) warn.push(`${tables} tables; more than five usually means the structure, not the content, is heavy`);
  // Busy sections: a long table or list usually means rows were appended after each round of feedback.
  for (const m of body.matchAll(/<table\b[\s\S]*?<\/table>/gi)) {
    const rows = (m[0].replace(/<thead\b[\s\S]*?<\/thead>/gi, '').match(/<tr\b/gi) ?? []).length;
    if (rows >= 10) warn.push(`"${sectionAt(body, m.index)}" has a ${rows}-row table; regroup it into category boxes of up to three items, or a figure`);
  }
  // A day's schedule written as a "time | what to do" table: draw it as a time axis with activity bands plus a vertical timeline.
  for (const sec of body.matchAll(/<section\b[\s\S]*?<\/section>/gi)) {
    const timeRows = (sec[0].match(/<tr\b[^>]*>\s*<td\b[^>]*>(?:<[^>]+>)*\s*(?:\S{1,3}\s+)?\d{1,2}:\d{2}/gi) ?? []).length;
    if (timeRows >= 4) warn.push(`"${sectionAt(body, sec.index)}" has ${timeRows} table rows that start with a time; draw a schedule as a time axis with activity bands and a vertical timeline instead of a table`);
  }
  // The table of contents is a list of sections, not a list to read, so it is left out (blanked to keep the offsets).
  const noToc = body.replace(/<nav\b[\s\S]*?<\/nav>|<(ol|ul)\b[^>]*class="[^"]*\btoc\b[\s\S]*?<\/\1>/gi, (m) => ' '.repeat(m.length));
  for (const list of listSizes(noToc)) {
    // Keep each list to two or three items: from four on, readers mostly stop reading it.
    if (list.items >= 4) warn.push(`"${sectionAt(body, list.index)}" has a list of ${list.items} items; cut or merge it to two or three, split it into category boxes, or draw a sequence as a figure`);
  }
  // A card is a container for a title and a short note. A card body that runs past 120 characters makes the reader dig
  // small text out of a box; promote it to an h3 subsection and split it into a table, highlights, or a figure.
  for (const m of body.matchAll(/<div class="card[ "][^>]*>\s*<h4>([\s\S]*?)<\/h4>\s*<div class="card-body">([\s\S]*?)<\/div>\s*<\/div>/g)) {
    const chars = m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, '').length;
    if (chars > 120) warn.push(`card "${m[1].replace(/<[^>]+>/g, '').trim()}" holds ${chars} characters; keep a card to two sentences and move the rest into an h3 subsection with a table, highlights, or a figure`);
  }
  // List items that open with a bold label and a colon read as a filled-in template.
  const labelled = body.match(/<li\b[^>]*>\s*<(b|strong)\b[^>]*>[^<]{1,30}[：:]\s*<\/\1>/gi) ?? [];
  if (labelled.length) warn.push(`${labelled.length} list item(s) start with a bold label and a colon; rewrite each as one plain sentence at the same level of detail`);
  const kb = Buffer.byteLength(source) / 1024;
  if (kb > 1024) warn.push(`page is ${Math.round(kb)} KB; embedded images above about 1 MB slow every later check`);

  return { ng, warn };
}

export function printReport(file, { ng, warn }) {
  for (const line of ng) console.log(`NG   ${file}: ${line}`);
  for (const line of warn) console.log(`WARN ${file}: ${line}`);
  if (!ng.length) console.log(`OK   ${file}`);
}

// Compare real paths so the script also runs when invoked through a symlinked skill directory.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error('usage: check-html.mjs <file.html> [...]');
    process.exit(2);
  }
  let failed = false;
  for (const file of files) {
    const { ng, warn } = checkHtml(readFileSync(file, 'utf8'), { baseDir: path.dirname(path.resolve(file)) });
    printReport(file, { ng, warn });
    failed ||= ng.length > 0;
  }
  process.exit(failed ? 1 : 0);
}
