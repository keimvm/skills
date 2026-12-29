// Shared text and data checks. Only authored markup (figures and custom blocks) bypasses escaping.
export function at(path, read) {
  try { return read(); } catch (error) {
    throw new Error(`${path}: ${error.message}`, { cause: error });
  }
}

export function required(value, label) {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`expected nonempty text for ${label}`);
  return value;
}

export function items(value, label) {
  if (!Array.isArray(value) || !value.length) throw new Error(`expected a nonempty array for ${label}`);
  return value;
}

export function fields(value, allowed, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`expected an object for ${label}`);
  const extra = Object.keys(value).filter((key) => !allowed.includes(key));
  if (extra.length) throw new Error(`unknown ${label} field: ${extra.join(', ')}`);
}

export function esc(value) {
  if (typeof value !== 'string' && !Number.isFinite(value)) throw new Error('expected text or a number');
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export const serial = (n) => String(n).padStart(2, '0');

// Always work with civil days, even around DST and across year boundaries.
export function day(iso, weekday) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso) || iso.startsWith('0000')) throw new Error(`expected YYYY-MM-DD: ${iso}`);
  const date = new Date(iso + 'T00:00:00Z');
  if (!Number.isFinite(+date) || !date.toISOString().startsWith(iso)) throw new Error(`invalid date: ${iso}`);
  const index = date.getUTCDay();
  const ja = '日月火水木金土'[index];
  const en = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][index];
  if (weekday !== undefined && weekday !== ja && weekday !== en) {
    throw new Error(`weekday mismatch: ${iso} is ${ja} (${en}), source says ${weekday}`);
  }
  return { date, index, ja, en };
}

export function dateText(iso, short, japanese, weekday) {
  const { date, ja, en } = day(iso, weekday);
  const value = short ? `${date.getUTCMonth() + 1}/${date.getUTCDate()}` : iso;
  return japanese ? `${value}（${ja}）` : `${value} (${en})`;
}

export function resolveDate(value, dates) {
  if (typeof value !== 'string' || !value.startsWith('@')) return value;
  const name = value.slice(1);
  if (!Object.hasOwn(dates, name)) throw new Error(`unknown date reference: ${value}`);
  return dates[name];
}

// Titles and SVG labels support dates but cannot contain interactive markup.
export function labelText(value, japanese, label) {
  if (Array.isArray(value)) {
    const runs = items(value, label).map((v, i) => typeof v === 'string' ? v : at(`run[${i}]`, () => labelText(v, japanese, label)));
    return required(runs.join(''), label);
  }
  if (value && typeof value === 'object' && 'date' in value) {
    fields(value, ['date', 'short', 'weekday'], label);
    return dateText(value.date, value.short, japanese, value.weekday);
  }
  return required(value, label);
}

export function inline(value, japanese, dates = {}) {
  if (Array.isArray(value)) return items(value, 'inline text').map((v, i) => at(`run[${i}]`, () => inline(v, japanese, dates))).join('');
  if (!value || typeof value !== 'object') return esc(value);
  if ('date' in value) {
    fields(value, ['date', 'short', 'weekday'], 'date');
    const iso = resolveDate(value.date, dates);
    const text = dateText(iso, value.short, japanese, value.weekday);
    const ref = iso === value.date ? '' : ` data-brief-ref="${esc(value.date)}"`;
    return `<time datetime="${iso}" data-brief-date="${value.short ? 'short' : 'iso'}"${ref}>${text}</time>`;
  }
  if ('href' in value) {
    fields(value, ['href', 'text'], 'link');
    const href = required(value.href, 'href');
    const local = /^#[^\s]+$/.test(href);
    if (!local && (!/^https?:\/\/[^\s]+$/i.test(href) || !URL.canParse(href))) throw new Error(`invalid link: ${href}`);
    return `<a href="${esc(href)}"${local ? '' : ' target="_blank" rel="noopener"'}>${esc(required(value.text, 'link text'))}</a>`;
  }
  fields(value, ['b', 'code'], 'inline');
  const [key] = Object.keys(value);
  if (Object.keys(value).length !== 1) throw new Error('use one inline format per run');
  return `<${key}>${esc(value[key])}</${key}>`;
}

// A data block is inert even when a label contains a literal closing script tag.
export function dataBlock(kind, value) {
  const json = JSON.stringify(value, null, 2).replaceAll('<', '\\u003c');
  return `<script type="application/json" data-brief-source="${kind}">
${json}
</script>`;
}

// Retain trailing decimal zeroes in numeric JSON tokens in bar rows (Node 22+).
export function parseDraft(source) {
  const decimals = new WeakMap();
  return JSON.parse(source, function (key, value, context) {
    if (typeof value === 'number' && Array.isArray(this) && /^\d+\.\d*0$/.test(context?.source)) {
      if (!decimals.has(this)) decimals.set(this, new Map());
      decimals.get(this).set(key, context.source);
    }
    if (key === 'bars' && Array.isArray(value?.rows)) {
      for (const row of value.rows) {
        for (const [index, raw] of decimals.get(row) ?? []) row[index] = raw;
      }
    }
    return value;
  });
}
