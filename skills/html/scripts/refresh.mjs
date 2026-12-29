// The editable HTML is sufficient for subsequent updates. Only refresh marked output.
import { applyEdits, classNames, elements, htmlTags, tagAttributes } from './html-tags.mjs';
import { refreshComputed } from './computed.mjs';
import { serial } from './markup.mjs';

// Enroll new top-level sections in this brief, leaving nested components alone.
function addSections(source, tags) {
  const stack = [];
  const ids = new Set(tags.filter((t) => !t.closing).map((t) => tagAttributes(t.attributes).get('id')));
  const edits = [];
  let nextId = 1;
  for (const tag of tags) {
    if (tag.closing) {
      const i = stack.findLastIndex((n) => n.name === tag.name);
      if (i >= 0) stack.length = i;
      continue;
    }
    const attrs = tagAttributes(tag.attributes);
    if (tag.name === 'section' && stack.at(-1)?.wrap && !attrs.has('data-brief-section')) {
      let extra = ' data-brief-section';
      if (!attrs.has('id')) {
        while (ids.has(`s${nextId}`)) nextId++;
        extra += ` id="s${nextId++}"`;
      }
      edits.push({ start: tag.end - 1, end: tag.end - 1, text: extra });
    }
    if (tag.end === tag.elementEnd && !tag.attributes.endsWith('/') &&
        !/^(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)$/.test(tag.name)) {
      stack.push({ name: tag.name, wrap: classNames(attrs).includes('wrap') });
    }
  }
  return edits.length ? applyEdits(source, edits) : source;
}

export function refresh(source, warnings) {
  const tags = [...htmlTags(source)];
  const root = tagAttributes(tags.find((t) => t.name === 'html' && !t.closing)?.attributes ?? '');
  const japanese = /^ja\b/i.test(root.get('lang'));
  const auto = root.has('data-brief-auto');
  source = refreshComputed(source, tags, japanese, auto, warnings);
  if (!auto) return source;
  source = addSections(source, [...htmlTags(source)]);
  const nodes = elements(htmlTags(source), ['title', 'h1', 'section', 'h2', 'ol', 'span']);
  const edits = [];
  const replace = (node, text) => {
    if (node.elementEnd === node.end) throw new Error(`missing </${node.name}>`);
    edits.push({ start: node.end, end: node.contentEnd, text });
  };
  // Headings are plain text in generated pages. Never copy active markup into a link or title.
  const heading = (node) => source.slice(node.end, node.contentEnd)
    .replace(/<!--[\s\S]*?-->|<[^>]*>/g, '').replaceAll('<', '&lt;').trim();
  const title = nodes.find((n) => n.name === 'title');
  const h1 = nodes.find((n) => n.name === 'h1');
  if (title && h1) replace(title, heading(h1));

  const sections = nodes.filter((n) => n.name === 'section' && n.attrs.has('data-brief-section'));
  const links = sections.map((section, index) => {
    const id = section.attrs.get('id');
    const children = nodes.filter((n) => n.start >= section.end && n.start < section.contentEnd);
    const h2 = children.find((n) => n.name === 'h2');
    const number = children.find((n) => n.attrs.has('data-brief-number'));
    if (!id || !h2 || !heading(h2)) throw new Error(`incomplete managed section ${index + 1}`);
    const label = serial(index + 1);
    if (number) replace(number, label);
    else edits.push({ start: section.end, end: section.end, text: `<span class="eyebrow" data-brief-number>${label}</span>` });
    return `<li><a href="#${id.replaceAll('"', '&quot;')}"><span class="num">${label}</span>${heading(h2)}</a></li>`;
  });
  const count = nodes.filter((n) => n.attrs.has('data-brief-decision')).length;
  let decision = 0;
  let figure = 0;
  for (const node of nodes) {
    if (node.attrs.has('data-brief-contents')) replace(node, links.join('\n'));
    if (node.attrs.has('data-brief-count')) replace(node, japanese ? `判断事項 ${count} 件` : `Decisions: ${count}`);
    if (node.attrs.has('data-brief-decision')) replace(node, `${japanese ? '判断' : 'Decision'} ${++decision}/${count}`);
    if (node.attrs.has('data-brief-figure')) replace(node, `FIG ${++figure}`);
  }
  return applyEdits(source, edits);
}
