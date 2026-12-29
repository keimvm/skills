#!/usr/bin/env node
// Compile an authored JSON draft, or refresh an existing HTML file without a sidecar.
//   node build-page.mjs draft.json out.html [--force] [--checks]
//   node build-page.mjs --update out.html [--checks]
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { embedImages, image } from './images.mjs';
import { checkHtml, printReport } from './check-html.mjs';
import { figure } from './figures.mjs';
import { at, dataBlock, esc, fields, inline, items, parseDraft, required } from './markup.mjs';
import { quiz } from './quiz.mjs';
import { injectBrief, pageShell } from './new-page.mjs';

function table(spec, text) {
  fields(spec, ['columns', 'rows', 'numeric', 'note'], 'table');
  const columns = items(spec.columns, 'columns');
  const rows = items(spec.rows, 'rows');
  rows.forEach((row, i) => {
    if (!Array.isArray(row) || row.length !== columns.length) throw new Error(`table row ${i + 1} needs ${columns.length} cells`);
  });
  const numeric = spec.numeric ?? columns.map((_, i) => i).filter((i) => i && rows.every((row) => typeof row[i] === 'number'));
  if (!Array.isArray(numeric) || numeric.some((i) => !Number.isInteger(i) || i < 0 || i >= columns.length)) {
    throw new Error('numeric must contain zero-based column indices');
  }
  const tr = (row, head, index) => '<tr>' + row.map((cell, i) => {
    const tag = head || i === 0 ? 'th' : 'td';
    const scope = head ? ' scope="col"' : i === 0 ? ' scope="row"' : '';
    return `<${tag}${scope}${numeric.includes(i) ? ' class="num"' : ''}>${text(cell, head ? `columns[${i}]` : `rows[${index}][${i}]`)}</${tag}>`;
  }).join('') + '</tr>';
  return `<div class="table-wrap"><table>
<thead>${tr(columns, true)}</thead>
<tbody>${rows.map((row, i) => tr(row, false, i)).join('\n')}</tbody>
</table></div>${spec.note ? `\n<p class="note">${text(spec.note, 'note')}</p>` : ''}`;
}

function cards(list, text, japanese, ids, pair, dir) {
  if (pair && list.length !== 2) throw new Error('pair needs two cards');
  return `<div class="grid${pair ? ' pair' : ''}">\n` + list.map((card, i) => at(`${pair ? 'pair' : 'cards'}[${i}]`, () => {
    fields(card, ['title', 'image', 'body', 'muted', 'review', 'options'], 'card');
    let controls = '';
    if (card.review != null || card.options != null) {
      const id = required(card.review, 'stable review ID');
      if (ids.has(id)) throw new Error(`duplicate review ID: ${id}`);
      ids.add(id);
      const inputs = card.options
        ? items(card.options, 'options').map((v) => `<button type="button" aria-pressed="false">${esc(required(v, 'option'))}</button>`).join('')
          + `<textarea aria-label="${japanese ? 'コメント' : 'Comment'}"></textarea>`
        : `<label><input type="checkbox"> ${japanese ? '確認済み' : 'Reviewed'}</label>`;
      controls = `<div class="review" data-brief-review="${esc(id)}">${inputs}</div>`;
    }
    const media = card.image ? image(card.image, dir, text, true) : '';
    const body = media && card.body === undefined ? '' : `<p>${text(card.body, 'body')}</p>`;
    return `<div class="card${card.muted ? ' muted' : ''}"><h4>${text(card.title, 'title')}</h4><div class="card-body">${media}${body}${controls}</div></div>`;
  })).join('\n') + '\n</div>';
}

export function buildPage(draft, { dir = '.', checks = false } = {}) {
  if (draft?.quiz != null) {
    fields(draft, ['title', 'quiz', 'lang'], 'quiz page');
    const { title, lang = 'ja' } = draft;
    const body = quiz(draft.quiz, required(title, 'title'), /^ja\b/i.test(required(lang, 'lang')));
    return injectBrief(pageShell({ lang, title, body, noFigures: true, auto: true }), undefined, { checks });
  }
  fields(draft, ['title', 'summary', 'kicker', 'lang', 'meta', 'callout', 'toc', 'sections', 'footer', 'figures', 'css', 'dates'], 'page');
  const { title, lang = 'ja', kicker, meta, callout, toc, footer, css } = draft;
  const ja = /^ja\b/i.test(required(lang, 'lang'));
  const text = (value, name = 'text') => at(name, () => {
    if (value == null || (typeof value === 'string' && !value.trim())) throw new Error('expected nonempty text');
    return inline(value, ja, draft.dates);
  });
  const reviews = new Set();
  let copy = false;
  let figures = 0;
  function block(entry) {
    if (typeof entry === 'string' || Array.isArray(entry)) return `<p>${text(entry)}</p>`;
    fields(entry, ['heading', 'note', 'quote', 'code', 'list', 'table', 'cards', 'pair', 'calendar', 'schedule', 'figure', 'image', 'html'], 'block');
    if (Object.keys(entry).length !== 1) throw new Error('expected one block type');
    const [[key, value]] = Object.entries(entry);
    switch (key) {
      case 'heading': return `<h3>${text(value, 'heading')}</h3>`;
      case 'note': return `<p class="note">${text(value, key)}</p>`;
      case 'quote': return `<blockquote>${text(value, key)}</blockquote>`;
      case 'code': return `<pre><code>${esc(value)}</code></pre>`;
      case 'list': return `<ul>${items(value, 'list').map((v, i) => `<li>${text(v, `list[${i}]`)}</li>`).join('')}</ul>`;
      case 'table': return at('table', () => table(value, text));
      case 'pair':
      case 'cards':
        items(value, key);
        copy ||= value.some((card) => card?.options != null);
        if (value.some((card) => card?.image)) figures++;
        return cards(value, text, ja, reviews, key === 'pair', dir);
      case 'calendar':
      case 'schedule': return dataBlock(key, value);
      case 'figure': return at('figure', () => figure(value, ++figures, text));
      case 'image': return at('image', () => image(value, dir, text));
      case 'html': return embedImages(required(value, 'authored HTML'), dir);
    }
  }

  const sections = items(draft.sections, 'sections');
  const metadata = [];
  if (sections.some((s) => s?.decision)) metadata.push('<span data-brief-count></span>');
  if (meta) metadata.push(text(meta, 'meta'));
  const body = ['<div class="hero"><div class="hero-in">'];
  if (draft.dates !== undefined) body.unshift(dataBlock('dates', draft.dates));
  if (kicker) body.push(`<span class="kicker">${text(kicker, 'kicker')}</span>`);
  body.push(`<h1>${text(title, 'title')}</h1>`, `<p class="sub">${text(draft.summary, 'summary')}</p>`);
  if (metadata.length) body.push(`<div class="meta">${metadata.join(' · ')}</div>`);
  body.push('</div></div>', '<main class="wrap">');
  if (callout) {
    fields(callout, ['title', 'body'], 'callout');
    body.push(`<div class="callout"><p class="callout-title">${text(callout.title, 'callout.title')}</p><p>${text(callout.body, 'callout.body')}</p></div>`);
  }
  if (toc) {
    const name = toc === true ? (ja ? '目次' : 'Contents') : required(toc, 'contents title');
    body.push(`<nav class="toc"><h2>${esc(name)}</h2><ol data-brief-contents></ol></nav>`);
  }
  // Preserve the relative order within both groups and the original section targets.
  const ordered = sections.map((section, i) => ({ section, i }))
    .sort((a, b) => Number(!!b.section?.decision) - Number(!!a.section?.decision));
  ordered.forEach(({ section, i }) => at(`sections[${i}]`, () => {
    fields(section, ['title', 'lead', 'id', 'blocks', 'decision'], 'section');
    const id = section.id ?? `s${i + 1}`;
    if (!/^[\p{L}\p{N}_.:-]+$/u.test(required(id, 'section ID'))) throw new Error(`invalid section ID: ${id}`);
    body.push(`<section id="${id}" data-brief-section>`, '<span class="eyebrow" data-brief-number></span>',
      `<h2>${text(section.title, 'title')}</h2>`);
    if (section.decision) {
      fields(section.decision, ['options', 'recommendation'], 'decision');
      const { options, recommendation } = section.decision;
      body.push('<span class="tag decision-tag" data-brief-decision></span>',
        `<div class="decide"><b>${ja ? '選択肢' : 'Options'}</b>${block({ list: options })}`,
        `<b>${ja ? '提案' : 'Recommendation'}</b><p>${text(recommendation, 'decision.recommendation')}</p></div>`);
    }
    if (section.lead) body.push(`<p class="lead">${text(section.lead, 'lead')}</p>`);
    items(section.blocks, 'blocks').forEach((entry, j) => {
      body.push(at(`blocks[${j}]`, () => block(entry)));
    });
    body.push('</section>');
  }));
  if (copy) body.push(`<div class="review"><button type="button" data-brief-copy>${ja ? '回答をまとめてコピー' : 'Copy answers'}</button><output></output></div>`);
  if (footer) body.push(`<footer>${text(footer, 'footer')}</footer>`);
  body.push('</main>');
  if (draft.figures === false && figures) throw new Error('remove figures:false when including figures');
  if (css != null && /<\/style/i.test(required(css, 'CSS'))) throw new Error('expected CSS rules only');
  return injectBrief(pageShell({ lang, title: '', css, auto: true, noFigures: draft.figures === false, body: body.join('\n') }), undefined, { checks });
}

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    force: { type: 'boolean' }, checks: { type: 'boolean' }, update: { type: 'boolean' },
  } });
  const { force, checks, update } = values;
  const target = positionals.at(-1);
  if (positionals.length !== (update ? 1 : 2) || !/\.html?$/i.test(target) || (update && force)) {
    throw new Error('usage: build-page.mjs draft.json out.html [--force] [--checks] | --update out.html [--checks]');
  }
  const input = positionals[0];
  if (!update && path.resolve(input) === path.resolve(target)) throw new Error('input and output must differ');
  const source = readFileSync(input, 'utf8');
  const dir = path.dirname(input);
  const warnings = [];
  const html = update ? injectBrief(embedImages(source, dir), undefined, { checks, warnings })
    : buildPage(parseDraft(source), { dir, checks });
  const report = checkHtml(html, { baseDir: path.dirname(path.resolve(target)) });
  report.warn.push(...new Set(warnings));
  if (report.ng.length) process.exitCode = 1;
  else {
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, html, { flag: update || force ? 'w' : 'wx' });
  }
  printReport(target, report);
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) {
    console.error(`NG   ${error.message}`);
    process.exitCode = 1;
  }
}
