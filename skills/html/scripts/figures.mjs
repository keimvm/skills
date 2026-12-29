import { at, dataBlock, esc, fields, items, labelText, required, serial } from './markup.mjs';
import { applyEdits, htmlTags } from './html-tags.mjs';

// Estimate label lengths conservatively. Actual glyph bounds are checked in the browser.
const widthOf = (s) => [...s].reduce((n, c) => n + (/[ -~]/.test(c) ? 0.65 : 1), 0);
function lines(text, width, size) {
  const rows = [''];
  // Keep values and their units together. Attach closing punctuation to the preceding
  // token and opening punctuation to the following one before deciding line breaks.
  const tokens = text.match(/[「『（(【]*(?:\d+(?:[,.\/:\-]\d+)*(?:（[月火水木金土日]）| \((?:Sun|Mon|Tue|Wed|Thu|Fri|Sat)\)|[%％円年月日時分秒件人台本]|[A-Za-z]+)?|[A-Za-z][A-Za-z0-9]*|[^\n])[、。,，.！？!?」』）)】]*/gu) ?? [];
  for (const word of tokens) {
    const pieces = widthOf(word) * size <= width ? [word] : [...word];
    for (const piece of pieces) {
      if (widthOf(rows.at(-1) + piece) * size > width) rows.push('');
      if (rows.at(-1) || piece.trim()) rows[rows.length - 1] += piece;
    }
  }
  return rows;
}

const label = (cls, x, y, text, anchor = 'start') =>
  `<text class="${cls}" x="${x}" y="${y}" text-anchor="${anchor}">${esc(text)}</text>`;

function timeline(steps, width, ja) {
  const vertical = width === 300 || steps.length > 5;
  const slot = width / steps.length;
  let y = 16;
  let height = 0;
  let lastY;
  const marks = steps.map((step, i) => at(`timeline[${i}]`, () => {
    fields(step, ['label', 'note', 'focal'], 'milestone');
    const x = vertical ? 42 : Math.round(slot * (i + 0.5));
    const cy = vertical ? y : 40;
    lastY = cy;
    const anchor = vertical ? 'start' : 'middle';
    const w = vertical ? width - 70 : slot - 16;
    const texts = lines(labelText(step.label, ja, 'step label'), w, 14)
      .map((s) => [step.focal ? 'label focal-text' : 'label', s]);
    if (step.note) texts.push(...lines(labelText(step.note, ja, 'step note'), w, 13).map((s) => ['note', s]));
    const row = vertical ? cy + 5 : 76;
    height = Math.max(height, row + texts.length * 21 - 9);
    y = height + 26;
    return [
      label('index', vertical ? 2 : x, vertical ? cy + 4 : 15, serial(i + 1), anchor),
      `<circle class="${step.focal ? 'node-focal' : 'node'}" cx="${x}" cy="${cy}" r="${step.focal ? 8 : 5}"/>`,
      ...texts.map(([cls, s], j) => label(cls, vertical ? 64 : x, row + j * 21, s, anchor)),
    ].join('\n');
  }));
  const spine = vertical ? `M42 16 V${lastY}` : `M${slot / 2} 40 H${width - slot / 2}`;
  return { width, height, marks: `<path class="spine" d="${spine}"/>\n${marks.join('\n')}` };
}

// One scale per comparison, with zero as the common origin. Keep original values as labels.
function barValue(value, unit) {
  const formatted = typeof value === 'string' && /^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(value);
  const number = formatted ? Number(value.replaceAll(',', '')) : value;
  if (!Number.isFinite(number) || number < 0) throw new Error('expected two nonnegative numbers');
  const [integer, decimal] = String(value).split('.');
  const grouped = integer.replace(/\B(?=(?:\d{3})+(?!\d))/g, ',');
  return { number, text: grouped + (decimal ? '.' + decimal : '') + unit };
}

function bars(data, width, ja) {
  fields(data, ['series', 'rows', 'unit', 'max'], 'bars');
  const { unit = '' } = data;
  const series = items(data.series, 'series').map((s) => labelText(s, ja, 'series name'));
  if (series.length !== 2 || typeof unit !== 'string') throw new Error('expected two series and a unit');
  const rows = items(data.rows, 'bar rows').map((row, i) => at(`bars.rows[${i}]`, () => {
    if (items(row, 'bar row').length !== 3) throw new Error('bar rows need a label and two nonnegative numbers');
    return [labelText(row[0], ja, 'bar label'), barValue(row[1], unit), barValue(row[2], unit)];
  }));
  const values = rows.flatMap((row) => row.slice(1));
  const largest = Math.max(...values.map((v) => v.number));
  const max = data.max ?? (unit === '%' && largest <= 100 ? 100 : largest || 1);
  if (!Number.isFinite(max) || max <= 0 || max < largest) throw new Error('bar scale does not fit the data');
  const x = 12 + Math.ceil(Math.max(...series.map(widthOf)) * 13);
  const span = width - x - 14 - Math.ceil(Math.max(...values.map((v) => widthOf(v.text))) * 13);
  if (span < width * 0.4) throw new Error('use shorter series names or units to leave room for the bars');
  let y = 17;
  const marks = [];
  for (const [name, a, b] of rows) {
    for (const line of lines(name, width - 8, 14)) {
      marks.push(label('label', 2, y, line));
      y += 20;
    }
    for (const [i, value] of [a, b].entries()) {
      const length = Number((value.number / max * span).toFixed(4));
      marks.push(label('note', 2, y + 4, series[i]),
        `<rect class="bar-${i ? 'focal' : 'base'}" x="${x}" y="${y - 6}" width="${length}" height="12"/>`,
        label('metric', x + length + 8, y + 4, value.text));
      y += 22;
    }
    y += 16;
  }
  return { width, height: y - 22, marks: marks.join('\n') };
}

// Keep references local even when two drawings reuse the same clip or marker name.
function scopeMarks(marks, prefix) {
  const edits = [];
  for (const tag of htmlTags(marks)) {
    if (tag.closing) continue;
    const text = marks.slice(tag.start, tag.end).replace(
      /(\s[\w:-]+\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g,
      (all, attr, double, single, bare) => {
        const key = attr.split('=')[0].trim().toLowerCase();
        const value = double ?? single ?? bare;
        let scoped = value;
        if (key === 'id' || key === 'aria-labelledby' || key === 'aria-describedby') {
          scoped = value.replace(/\S+/g, (id) => prefix + id);
        } else if (tag.name !== 'a' && ['href', 'xlink:href'].includes(key)) {
          scoped = value.replace(/^#/, '#' + prefix);
        } else if (/^(?:fill|stroke|clip-path|filter|mask|marker-\w+|style)$/.test(key)) {
          scoped = value.replace(/url\(\s*['"]?#/gi, (start) => start + prefix);
        }
        if (value === scoped) return all;
        const q = single != null ? "'" : '"';
        return attr + q + scoped + q;
      });
    edits.push({ start: tag.start, end: tag.end, text });
  }
  return applyEdits(marks, edits);
}

export function presetDrawings(data, ja) {
  fields(data, ['alt', 'timeline', 'bars'], 'chart');
  if (!!data.timeline === !!data.bars) throw new Error('choose timeline or bars');
  const alt = esc(required(data.alt, 'chart alt'));
  return [['wide', 862], ['tall', 300]].map(([variant, width]) => {
    const { height, marks } = data.timeline
      ? timeline(items(data.timeline, 'timeline'), width, ja) : bars(data.bars, width, ja);
    return `<svg class="fig-${variant}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${alt}">\n${marks}\n</svg>`;
  }).join('\n');
}

export function figure(spec, index, inline) {
  fields(spec, ['title', 'lede', 'caption', 'alt', 'drawing', 'wide', 'tall', 'timeline', 'bars'], 'figure');
  const { title, lede, caption, alt, drawing, wide, tall } = spec;
  const svg = (view, variant) => {
    fields(view, ['width', 'height', 'marks'], 'drawing');
    const { width, height, marks } = view;
    if (![width, height].every((n) => Number.isFinite(n) && n > 0)) throw new Error('invalid drawing dimensions');
    const attrs = variant ? ` class="fig-${variant}"` : width <= 420 ? ' style="max-width:368px"' : '';
    const body = scopeMarks(required(marks, 'SVG marks'), `f${index}-${variant || 'single'}-`);
    return `<svg${attrs} viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(required(alt, 'figure alt'))}">\n${body}\n</svg>`;
  };
  if ([drawing, wide || tall, spec.timeline, spec.bars].filter(Boolean).length !== 1 || !!wide !== !!tall) {
    throw new Error('choose one drawing, a wide/tall pair, timeline or bars');
  }
  const drawings = drawing ? svg(drawing) : wide ? svg(wide, 'wide') + '\n' + svg(tall, 'tall')
    : dataBlock('chart', { alt, timeline: spec.timeline, bars: spec.bars });
  return `<figure class="fig">
<p class="fig-title">${inline(title, 'title')}</p>
${lede ? `<p class="fig-lede">${inline(lede, 'lede')}</p>\n` : ''}${drawings}
<figcaption><span class="fig-no" data-brief-figure></span><span class="fig-text">${inline(caption, 'caption')}</span></figcaption>
</figure>`;
}
