/* Browser render checks for pages built with the html skill: what the static checker cannot see.
   `new-page.mjs --inject --checks <file.html>` inlines this file; a plain --inject removes it again.
   Evaluate await briefChecks.widths() for the responsive pass or briefChecks() for the current state.
   briefChecks.scheme('dark' | 'light' | 'auto') switches the color scheme for a look or a screenshot. */
(() => {
  // Retarget the prefers-color-scheme rules, since many preview tools cannot emulate dark mode.
  const original = new WeakMap();
  const scheme = (name) => {
    for (const sheet of document.styleSheets) {
      let rules = [];
      try { rules = sheet.cssRules; } catch { continue; }
      for (const rule of rules) {
        if (!(rule instanceof CSSMediaRule)) continue;
        if (!original.has(rule)) original.set(rule, rule.media.mediaText);
        const text = original.get(rule);
        const target = text.match(/prefers-color-scheme:\s*(dark|light)/)?.[1];
        if (target) rule.media.mediaText = name === 'auto' ? text : target === name ? 'all' : 'not all';
      }
    }
  };

  const rgba = (value) => {
    const m = /^rgba?\(([^)]+)\)/.exec(value ?? '');
    if (!m) return null;
    const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: v[0], g: v[1], b: v[2], a: v[3] ?? 1 };
  };
  const over = (c, a, bg) => ({ r: c.r * a + bg.r * (1 - a), g: c.g * a + bg.g * (1 - a), b: c.b * a + bg.b * (1 - a) });
  const lum = ({ r, g, b }) => {
    const f = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  // The opaque color behind an element; null over a background image, where contrast cannot be read.
  const backdrop = (el) => {
    if (!el) return { r: 255, g: 255, b: 255 };
    const cs = getComputedStyle(el);
    if (cs.backgroundImage !== 'none') return null;
    const c = rgba(cs.backgroundColor);
    if (c && c.a >= 0.99) return c;
    const below = backdrop(el.parentElement);
    return below && c && c.a > 0 ? over(c, c.a, below) : below;
  };
  const quote = (el, max = 24) => `"${el.textContent.trim().replace(/\s+/g, ' ').slice(0, max)}"`;

  // Figure geometry, label placement and contrast.
  const figures = () => {
    const out = new Set();
    document.querySelectorAll('svg').forEach((svg, i) => {
      const toSvg = svg.getScreenCTM()?.inverse();
      const bg = backdrop(svg);
      if (!svg.getClientRects().length || !toSvg || !bg) return;
      const name = svg.closest('figure')?.querySelector('.fig-no')?.textContent.trim() || `svg ${i + 1}`;
      const add = (issue) => out.add(`${name}: ${issue}`);
      // Bounding box in viewBox coordinates, so <g transform> groups are measured where they render.
      const boxOf = (el) => {
        const b = el.getBBox();
        const m = toSvg.multiply(el.getScreenCTM());
        const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
          .map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
        const xs = pts.map((p) => p.x);
        const ys = pts.map((p) => p.y);
        return { x: Math.min(...xs), y: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) };
      };
      // Definitions and hidden groups have local geometry but no visible marks here.
      const visible = (el) => !el.closest('defs,marker,clipPath,mask,pattern,symbol')
        && el.getClientRects().length && getComputedStyle(el).visibility === 'visible' && el.getScreenCTM();
      const labels = [...svg.querySelectorAll('text')].filter((el) => el.textContent.trim() && visible(el))
        .map((el) => ({ el, text: quote(el), box: boxOf(el) }));
      const rects = [...svg.querySelectorAll('rect')].filter(visible).map(boxOf);
      const vb = svg.viewBox.baseVal;
      const outside = ({ x, y, r = x, b = y }) => vb.width && (
        x < vb.x - 0.5 || y < vb.y - 0.5 || r > vb.x + vb.width + 0.5 || b > vb.y + vb.height + 0.5
      );
      labels.forEach(({ text, box }, at) => {
        if (outside(box)) add(`${text} runs outside the viewBox`);
        const cx = (box.x + box.r) / 2;
        const cy = (box.y + box.b) / 2;
        const around = rects.filter((r) => cx > r.x && cx < r.r && cy > r.y && cy < r.b)
          .sort((p, q) => (p.r - p.x) * (p.b - p.y) - (q.r - q.x) * (q.b - q.y))[0];
        if (around && (box.x < around.x - 1 || box.r > around.r + 1)) add(`${text} sticks out of its box`);
        for (const other of labels.slice(at + 1)) {
          const o = other.box;
          if (box.x < o.r - 1 && o.x < box.r - 1 && box.y < o.b - 1 && o.y < box.b - 1) add(`${text} overlaps ${other.text}`);
        }
      });

      const opacity = (el) => {
        let a = 1;
        for (let n = el; n && n !== svg.parentNode; n = n.parentNode) a *= Number(getComputedStyle(n).opacity);
        return a;
      };
      const paint = (el, prop) => {
        const cs = getComputedStyle(el);
        const c = rgba(cs[prop]);
        const a = c ? c.a * opacity(el) * Number(cs[`${prop}Opacity`]) : 0;
        return a > 0.05 ? over(c, a, bg) : null;
      };
      const shapes = [...svg.querySelectorAll('rect,circle,ellipse,line,polyline,polygon,path')]
        .filter(visible)
        .map((el) => ({
          el, stroke: paint(el, 'stroke'), fill: paint(el, 'fill'),
          toEl: el.getScreenCTM().inverse(), box: el.getBoundingClientRect(),
        }))
        .filter((s) => s.stroke || s.fill);
      // A rotated bounding box can extend past the viewBox even when the path fits.
      // Confirm clipping on the actual outline, including the last point of each arrow.
      const lines = [];
      for (const { el, stroke, box } of shapes) {
        let checkEdge = outside(boxOf(el));
        // Hairlines close to the paper color are dividers, not lines a label can collide with.
        const checkLine = labels.length && stroke && ratio(stroke, bg) >= 2;
        if (!checkEdge && !checkLine) continue;
        const toScreen = el.getScreenCTM();
        const points = [];
        const length = el.getTotalLength();
        for (let d = 0; d <= Math.ceil(length); d += 1) {
          const p = el.getPointAtLength(Math.min(d, length)).matrixTransform(toScreen);
          if (checkLine) points.push(p);
          if (checkEdge && outside(p.matrixTransform(toSvg))) {
            add(`<${el.localName}> ${(el.getAttribute('d') || el.getAttribute('class') || '').slice(0, 32)} runs outside the viewBox`);
            if (!checkLine) break;
            checkEdge = false;
          }
        }
        if (checkLine) lines.push({ box, points });
      }
      for (const { el, text } of labels) {
        const cs = getComputedStyle(el);
        const color = paint(el, 'fill');
        const R = el.getBoundingClientRect();
        if (!color || R.width < 2 || R.height < 2) continue;
        const [x0, x1, y0, y1] = [R.left + 1, R.right - 1, R.top + R.height * 0.2, R.bottom - R.height * 0.2];
        const haloed = cs.stroke !== 'none' && parseFloat(cs.strokeWidth) >= 2 && cs.paintOrder.startsWith('stroke');
        if (!haloed && lines.some(({ box, points }) => {
          if (box.right <= x0 || box.left >= x1 || box.bottom <= y0 || box.top >= y1) return false;
          let hits = 0;
          for (const p of points) {
            if (p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && ++hits === 3) return true;
          }
          return false;
        })) {
          add(`${text} sits on a line`);
        }
        // Fills painted before the label, topmost first. Washes close to the paper color count as paper;
        // deeper fills need readable text on them.
        const fills = shapes.filter((s) => s.fill && (el.compareDocumentPosition(s.el) & Node.DOCUMENT_POSITION_PRECEDING)
          && s.box.left < x1 && s.box.right > x0 && s.box.top < y1 && s.box.bottom > y0).reverse();
        if (!fills.length) {
          if (!haloed && ratio(color, bg) < 3) add(`${text} has contrast ${ratio(color, bg).toFixed(1)} against the background`);
          continue;
        }
        const hits = new Map();
        for (let y = y0; y <= y1 + 0.01; y += (y1 - y0) / 4) {
          for (let x = x0; x <= x1; x += 2) {
            const s = fills.find((f) => f.el.isPointInFill(new DOMPoint(x, y).matrixTransform(f.toEl)));
            if (s) hits.set(s, (hits.get(s) ?? 0) + 1);
          }
        }
        for (const [s, n] of hits) {
          if (n >= 2 && ratio(s.fill, bg) >= 1.2 && ratio(s.fill, color) < 4.2) {
            add(`${text} has contrast ${ratio(s.fill, color).toFixed(1)} on the fill under it`);
          }
        }
      }
    });
    return [...out];
  };

  // Page text that nearly vanishes into its background.
  const contrast = () => {
    const out = [];
    document.querySelectorAll('.wrap *, .hero *, .quiz *').forEach((el) => {
      if (el.closest('svg') || !el.getClientRects().length) return;
      if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
      const bg = backdrop(el);
      const fg = rgba(getComputedStyle(el).color);
      if (!bg || !fg) return;
      const value = ratio(over(fg, fg.a, bg), bg);
      if (value < 3) out.push(`text contrast ${value.toFixed(1)}: <${el.tagName.toLowerCase()} class="${el.className}"> ${quote(el, 40)}`);
    });
    return out;
  };

  // Horizontal overflow at the current width, with the first elements that cause it.
  const overflow = () => {
    const root = document.documentElement;
    if (root.scrollWidth <= root.clientWidth + 1) return [];
    const scrolls = (el) => {
      for (let n = el.parentElement; n && n !== root; n = n.parentElement) {
        if (/auto|scroll|hidden/.test(getComputedStyle(n).overflowX)) return true;
      }
      return false;
    };
    const wide = [...document.body.querySelectorAll('*')]
      .filter((el) => el.getBoundingClientRect().right > root.clientWidth + 1 && !scrolls(el))
      .slice(0, 3).map((el) => `<${el.tagName.toLowerCase()} class="${el.getAttribute('class') ?? ''}">`);
    return [`horizontal overflow at ${root.clientWidth}px (content ${root.scrollWidth}px wide): ${wide.join(', ')}`];
  };

  // Monthly calendar chips that leave their day cell.
  const chips = () => [...document.querySelectorAll('.cal-grid .chip')]
    .filter((chip) => {
      const cell = chip.parentElement.getBoundingClientRect();
      const r = chip.getBoundingClientRect();
      return r.right > cell.right + 1 || r.bottom > cell.bottom + 1;
    })
    .map((chip) => `calendar chip outside its day cell: ${quote(chip, 16)}`);

  const layouts = () => {
    const out = [];
    for (const frame of document.querySelectorAll('.fig')) {
      if (!frame.getClientRects().length) continue;
      const caption = frame.querySelector('figcaption');
      if (caption && getComputedStyle(caption).display === 'flex' &&
          [...caption.childNodes].filter((n) => n.textContent.trim()).length > 2) {
        out.push(`split caption: ${quote(caption)}`);
      }
      const variants = [...frame.querySelectorAll(':scope > .fig-wide,:scope > .fig-tall')];
      const shown = variants.filter((svg) => svg.getClientRects().length);
      const expected = matchMedia('(max-width:767px)').matches ? 'fig-tall' : 'fig-wide';
      if (variants.length && (shown.length !== 1 || !shown[0].classList.contains(expected))) {
        out.push(`${quote(frame)}: expected only .${expected} to be visible`);
      }
    }
    for (const column of document.querySelectorAll('.gc-col')) {
      if (!column.getClientRects().length) continue;
      const events = [...column.querySelectorAll('.ev')];
      const start = (e) => Number(e.style.getPropertyValue('--s'));
      const end = (e) => Number(e.style.getPropertyValue('--e'));
      for (const extra of column.parentElement.querySelectorAll('.gc-extra .ev:not([data-secondary])')) {
        if (events.filter((e) => start(e) <= start(extra) && end(e) > start(extra)).length < 2) {
          out.push(`event missing from time axis: ${quote(extra)}`);
        }
      }
      events.forEach((el, i) => {
        if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1) out.push(`event overflow: ${quote(el)}`);
        const r = el.getBoundingClientRect();
        for (const other of events.slice(i + 1)) {
          const s = other.getBoundingClientRect();
          if (r.right > s.left + 1 && r.left < s.right - 1 && r.bottom > s.top + 1 && r.top < s.bottom - 1) {
            out.push(`events overlap: ${quote(el)} and ${quote(other)}`);
          }
        }
      });
    }
    return out;
  };

  const run = () => [...figures(), ...contrast(), ...overflow(), ...chips(), ...layouts()];
  window.briefChecks = () => {
    try {
      scheme('light');
      const light = run();
      scheme('dark');
      const dark = run().filter((issue) => !light.includes(issue)).map((issue) => `dark: ${issue}`);
      return [...light, ...dark];
    } finally {
      scheme('auto');
    }
  };
  window.briefChecks.scheme = scheme;

  // Measure the assembled DOM at real layout widths. Do not replay page-specific scripts or
  // interact with the reader's controls. Only the clock needs to lay out its events again.
  window.briefChecks.widths = async (widths = [1280, 768, 767, 390, 320]) => {
    await document.fonts.ready;
    const root = document.documentElement.cloneNode(true);
    root.querySelectorAll('script:not([data-brief-checks],[data-brief-clock])').forEach((s) => s.remove());
    const source = '<!doctype html>' + root.outerHTML;
    const issues = [];
    for (const width of widths) {
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;top:0;left:0;border:0;height:900px;opacity:0;pointer-events:none';
      frame.style.width = width + 'px';
      frame.inert = true;
      try {
        await new Promise((resolve) => {
          frame.onload = resolve;
          frame.srcdoc = source;
          document.body.append(frame);
        });
        const view = frame.contentWindow;
        await view.document.fonts.ready;
        if (view.innerWidth !== width) throw new Error('unexpected frame width: ' + view.innerWidth);
        const check = () => view.briefChecks().forEach((issue) => issues.push(width + 'px: ' + issue));
        check();
        for (const tabs of view.document.querySelectorAll('.gc-tabs:not([hidden])')) {
          const active = tabs.querySelector('button[aria-pressed="true"]');
          for (const tab of tabs.querySelectorAll('button[aria-pressed="false"]')) { tab.click(); check(); }
          if (active) { active.click(); check(); }
        }
      } finally {
        frame.remove();
      }
    }
    return [...new Set(issues)];
  };
})();
