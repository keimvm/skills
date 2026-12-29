// Only data needed for computed blocks is retained. Do not persist raw source files,
// local paths or arbitrary HTML. Refresh never evaluates this JSON as code.
import { createHash } from 'node:crypto';
import { calendar, schedule } from './calendar.mjs';
import { presetDrawings } from './figures.mjs';
import { applyEdits, attributeEntries, elements, tagAttributes } from './html-tags.mjs';
import { at, dateText, day, parseDraft, resolveDate } from './markup.mjs';

function resolveDates(value, dates, used) {
  if (Array.isArray(value)) return value.map((item) => resolveDates(item, dates, used));
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (key !== 'date' && key !== 'end') return [key, resolveDates(item, dates, used)];
    const iso = resolveDate(item, dates);
    used.add(iso);
    return [key, iso];
  }));
}

const renderers = new Map([['calendar', calendar], ['schedule', schedule], ['chart', presetDrawings]]);
const endMark = '<!-- /brief:output -->';
const digest = (s) => createHash('sha256').update(s.replaceAll('\r\n', '\n')).digest('hex');

export function refreshComputed(source, tags, ja, auto, warnings) {
  const blocks = tags.filter((tag) => tag.name === 'script' && !tag.closing).map((tag) => {
    const attrs = tagAttributes(tag.attributes);
    return { ...tag, kind: attrs.get('data-brief-source'), type: attrs.get('type') };
  }).filter((tag) => tag.kind !== undefined);
  const read = (block) => {
    if (block.type !== 'application/json' || block.contentEnd === source.length) throw new Error('invalid JSON data block');
    return parseDraft(source.slice(block.end, block.contentEnd));
  };
  const registries = blocks.filter((block) => block.kind === 'dates');
  if (registries.length > 1) throw new Error('duplicate dates block');
  const dates = registries.length ? at('dates', () => read(registries[0])) : {};
  if (!dates || typeof dates !== 'object' || Array.isArray(dates)) throw new Error('expected a dates object');
  for (const [name, iso] of Object.entries(dates)) {
    if (!/^[\p{L}\p{N}_.-]+$/u.test(name)) throw new Error(`invalid date name: ${name}`);
    at(`dates.${name}`, () => day(iso));
  }

  const edits = [];
  const used = new Set();
  for (const [index, block] of blocks.entries()) {
    if (block.kind === 'dates') continue;
    const render = renderers.get(block.kind);
    if (!render) throw new Error(`unknown computed block: ${block.kind}`);
    at(`${block.kind} (data block ${index + 1})`, () => {
      const start = block.elementEnd;
      const tail = source.slice(start);
      const marker = /^\s*<!-- brief:output ([a-f0-9]{64}) -->\r?\n/.exec(tail);
      if (!marker && /^\s*<!--\s*brief:output/.test(tail)) throw new Error('invalid output marker');
      let end = start;
      if (marker) {
        const body = start + marker[0].length;
        const close = source.indexOf(endMark, body);
        if (close < 0 || digest(source.slice(body, close)) !== marker[1]) {
          throw new Error('generated markup was edited; restore it and edit the preceding JSON instead');
        }
        end = close + endMark.length;
      }
      const html = render(resolveDates(read(block), dates, used), ja) + '\n';
      edits.push({ start, end, text: `\n<!-- brief:output ${digest(html)} -->\n${html}${endMark}` });
    });
  }

  // Refresh dates before deriving the title and contents from heading text.
  if (!auto) return applyEdits(source, edits);
  for (const node of elements(tags, ['time'])) {
    if (!node.attrs.has('data-brief-date')) continue;
    if (node.elementEnd === node.end) throw new Error('missing </time>');
    const ref = node.attrs.get('data-brief-ref');
    const iso = resolveDate(ref ?? node.attrs.get('datetime'), dates);
    const short = node.attrs.get('data-brief-date') === 'short';
    const text = dateText(iso, short, ja);
    const previous = source.slice(node.end, node.contentEnd);
    if (ref) {
      const attr = [...attributeEntries(node.attributes)].find((a) => a.key === 'datetime');
      if (!attr || (attr.value !== iso && previous === text && dateText(attr.value, short, ja) !== text)) {
        throw new Error(`edit ${ref} in the dates block instead of changing datetime`);
      }
      const offset = node.end - 1 - node.attributes.length;
      edits.push({ start: offset + attr.start, end: offset + attr.end, text: `datetime="${iso}"` });
    } else if (warnings && previous !== text && [...used].some((d) => dateText(d, short, ja) === previous)) {
      warnings.push(`changed an independent date to ${text}, but a generated block still uses ${previous}. Check the block's JSON and use a shared date for the same event`);
    }
    edits.push({ start: node.end, end: node.contentEnd, text });
  }
  return applyEdits(source, edits);
}
