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

export function tagAttributes(source) {
  const attributes = new Map();
  for (const [, name, quoted, singleQuoted, bare] of source.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=`<>]+)))?/g)) {
    const key = name.toLowerCase();
    if (!attributes.has(key)) attributes.set(key, quoted ?? singleQuoted ?? bare ?? '');
  }
  return attributes;
}

export function classNames(attributes) {
  return (attributes.get('class') ?? '').split(/[\t\n\f\r ]+/);
}
