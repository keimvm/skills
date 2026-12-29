// Locate tags in a brief without reserializing the author's markup.
const rawText = new Set(['script', 'style', 'textarea', 'title', 'xmp', 'iframe', 'noembed', 'noframes', 'noscript']);

export function* htmlTags(source) {
  const pattern = /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<(\/?)([a-z][\w:-]*)(?=[\s/>])((?:"[^"]*"|'[^']*'|[^'">])*)>/gi;
  let templateDepth = 0;
  for (let match; (match = pattern.exec(source));) {
    if (!match[2]) continue;
    const closing = match[1] === '/';
    const name = match[2].toLowerCase();
    const start = match.index;
    const end = pattern.lastIndex;
    let contentEnd = end;
    let elementEnd = end;
    if (!closing && rawText.has(name)) {
      const close = new RegExp(`</${name}\\s*>`, 'gi');
      close.lastIndex = end;
      const endTag = close.exec(source);
      contentEnd = endTag?.index ?? source.length;
      elementEnd = endTag ? close.lastIndex : source.length;
      pattern.lastIndex = elementEnd;
    }
    if (name === 'template') {
      templateDepth = Math.max(0, templateDepth + (closing ? -1 : 1));
    } else if (!templateDepth) {
      yield { name, closing, start, end, contentEnd, elementEnd, attributes: match[3] };
    }
  }
}

export function* attributeEntries(source) {
  for (const match of source.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g)) {
    const [raw, name, quoted, singleQuoted, bare] = match;
    yield { key: name.toLowerCase(), value: quoted ?? singleQuoted ?? bare ?? '', start: match.index, end: match.index + raw.length };
  }
}

export function tagAttributes(source) {
  const attributes = new Map();
  for (const { key, value } of attributeEntries(source)) {
    if (!attributes.has(key)) attributes.set(key, value);
  }
  return attributes;
}

export function classNames(attributes) {
  return (attributes.get('class') ?? '').split(/[\t\n\f\r ]+/);
}

// Pair only elements of interest. Keep source offsets so edits preserve unrelated bytes.
export function elements(tags, names) {
  const result = [];
  const stacks = new Map(names.map((name) => [name, []]));
  for (const tag of tags) {
    const stack = stacks.get(tag.name);
    if (!stack) continue;
    if (tag.closing) {
      const start = stack.pop();
      if (start) {
        start.contentEnd = tag.start;
        start.elementEnd = tag.end;
      }
    } else {
      const element = { ...tag, attrs: tagAttributes(tag.attributes) };
      result.push(element);
      if (!rawText.has(tag.name) && !tag.attributes.endsWith('/')) stack.push(element);
    }
  }
  return result;
}

export function applyEdits(source, edits) {
  let offset = 0;
  const parts = [];
  for (const { start, end, text } of edits.sort((a, b) => a.start - b.start)) {
    if (start < offset) throw new Error('overlapping managed elements');
    parts.push(source.slice(offset, start), text);
    offset = end;
  }
  return parts.join('') + source.slice(offset);
}
