import { readFileSync, realpathSync, statSync } from 'node:fs';
import path from 'node:path';
import { applyEdits, attributeEntries, htmlTags } from './html-tags.mjs';
import { at, esc, fields, required } from './markup.mjs';

function raster(src, dir) {
  const root = realpathSync(dir);
  const file = realpathSync(path.resolve(root, src));
  if (path.relative(root, file).split(path.sep)[0] === '..') throw new Error('image outside draft directory');
  if (!statSync(file).isFile()) throw new Error(`expected an image file: ${src}`);
  const data = readFileSync(file);
  const type = data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) ? 'png'
    : data.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'jpeg'
    : /^GIF8[79]a/.test(data.toString('ascii', 0, 6)) ? 'gif'
    : /^RIFF....WEBP/s.test(data.toString('latin1', 0, 12)) ? 'webp' : null;
  if (!type) throw new Error(`unsupported raster image: ${src}`);
  return `data:image/${type};base64,${data.toString('base64')}`;
}

export function image(spec, dir, text, inCard = false) {
  fields(spec, ['src', 'alt', 'caption'], 'image');
  const src = raster(required(spec.src, 'image src'), dir);
  const img = `<img style="display:block;width:100%" src="${src}" alt="${esc(required(spec.alt, 'image alt'))}">`;
  if (inCard) return img + (spec.caption ? `<p class="note">${text(spec.caption, 'image.caption')}</p>` : '');
  return `<figure class="fig">${img}
<figcaption><span class="fig-no" data-brief-figure></span><span class="fig-text">${text(spec.caption, 'image.caption')}</span></figcaption></figure>`;
}

// Rewrite only real, relative img sources. Do not touch markup in scripts, templates or comments.
export function embedImages(source, dir) {
  const edits = [];
  for (const tag of htmlTags(source)) {
    if (tag.closing || tag.name !== 'img') continue;
    const attr = [...attributeEntries(tag.attributes)].find((a) => a.key === 'src');
    const src = attr?.value.trim();
    if (!src || /^(?:[a-z][\w+.-]*:|[/#])/i.test(src)) continue;
    const file = decodeURIComponent(src.split(/[?#]/)[0].replaceAll('&amp;', '&'));
    const offset = tag.end - 1 - tag.attributes.length;
    const data = at(`img src="${src}"`, () => raster(file, dir));
    edits.push({ start: offset + attr.start, end: offset + attr.end, text: `src="${data}"` });
  }
  return applyEdits(source, edits);
}
