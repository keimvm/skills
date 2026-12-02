# Browser render checks

Run these checks in a browser **only** when a page adds custom layout mechanisms not covered by `brief.css` (calendars, custom CSS grids, dense multi-branch SVGs), when verifying a complex figure delegated to a subagent (see [figures.md](figures.md)), or when debugging a reported visual defect. Standard pages built from `brief.css` components need only `scripts/check-html.mjs`.

## Contrast across the page

`lowContrast` must be `0` (elements over CSS gradients are skipped):

```javascript
(() => {
  const lum = (c) => { const m = (c.match(/[\d.]+/g) || [0, 0, 0]).map(Number); return 0.299 * m[0] + 0.587 * m[1] + 0.114 * m[2]; };
  const alpha = (c) => { const m = c.match(/[\d.]+/g) || []; return m.length > 3 ? Number(m[3]) : 1; };
  const effectiveBg = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const cs = getComputedStyle(n);
      if (cs.backgroundImage.includes('gradient')) return null;
      if (alpha(cs.backgroundColor) > 0.05) return lum(cs.backgroundColor);
    }
    return 255;
  };
  const bad = [];
  document.querySelectorAll('.wrap *, .hero *').forEach((el) => {
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return;
    const bg = effectiveBg(el);
    if (bg === null) return;
    if (Math.abs(lum(getComputedStyle(el).color) - bg) < 60) bad.push({ tag: el.tagName, cls: el.className, text: el.textContent.trim().slice(0, 40) });
  });
  return { lowContrast: bad.length, bad };
})();
```

## Horizontal overflow at 390 px phone width

`ok` must be `true` (fix causes such as `nowrap`, fixed widths, or missing `min-width: 0`; never mask with `overflow-x: hidden` on `html`/`body`):

```javascript
const f = document.createElement('iframe');
f.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:844px;z-index:99999;border:0';
f.src = location.href;
document.body.appendChild(f);
await new Promise((r) => (f.onload = r));
const de = f.contentDocument.documentElement;
const res = { width: de.clientWidth, scrollWidth: de.scrollWidth, ok: de.scrollWidth <= de.clientWidth + 1 };
f.remove();
res;
```

## SVG label bounds and overlaps

`issues` must be `[]` (transforms each `getBBox()` into the SVG's `viewBox` space via `getScreenCTM()`, so `<g transform>` groups are checked accurately):

```javascript
(() => {
  const issues = [];
  document.querySelectorAll('svg').forEach((svg, i) => {
    if (getComputedStyle(svg).display === 'none') return;
    const vb = svg.viewBox.baseVal;
    const rootM = svg.getScreenCTM()?.inverse();
    const boxOf = (el) => {
      const b = el.getBBox(), ctm = el.getScreenCTM();
      if (!rootM || !ctm) return b;
      const m = rootM.multiply(ctm);
      const pts = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]
        .map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
      const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
      return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    };
    const labels = [...svg.querySelectorAll('text')].map((t) => ({ text: t.textContent.trim().slice(0, 24), b: boxOf(t) }));
    const boxes = [...svg.querySelectorAll('rect')].map((r) => boxOf(r));
    labels.forEach(({ text, b }) => {
      if (vb && vb.width && (b.x < vb.x || b.y < vb.y || b.x + b.width > vb.x + vb.width || b.y + b.height > vb.y + vb.height)) {
        issues.push(`figure ${i + 1}: outside viewBox "${text}"`);
      }
      const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
      const around = boxes.filter((r) => cx > r.x && cx < r.x + r.width && cy > r.y && cy < r.y + r.height);
      if (around.length) {
        const r = around.reduce((m, x) => (x.width * x.height < m.width * m.height ? x : m));
        if (b.x < r.x - 1 || b.x + b.width > r.x + r.width + 1) issues.push(`figure ${i + 1}: sticks out of box "${text}"`);
      }
    });
    for (let a = 0; a < labels.length; a += 1) {
      for (let c = a + 1; c < labels.length; c += 1) {
        const A = labels[a].b, B = labels[c].b;
        if (A.x < B.x + B.width - 1 && B.x < A.x + A.width - 1 && A.y < B.y + B.height - 1 && B.y < A.y + A.height - 1) {
          issues.push(`figure ${i + 1}: "${labels[a].text}" overlaps "${labels[c].text}"`);
        }
      }
    }
  });
  return issues;
})();
```

## Responsive SVG label size

Figure bodies are drawn `862` wide (`.fig-wide`) with a `300`-wide `.fig-tall` version (`brief.css` switches them at 767 px), so 14px labels render at about their own size on both desktop and a 390 px phone. Check that no `.fig-tall` label renders below ~11 px and that the visible version matches the viewport. Run the checks below in both color schemes.

## SVG labels on dark lines and dark fills

`issues` must be `[]` (checks visible SVGs for text colliding with dark strokes or low-contrast dark fills):

```javascript
(() => {
  const issues = [];
  const rgb = (c) => { const m = c && c.match(/^rgba?\(([^)]+)\)/); if (!m) return null; const v = m[1].split(/[\s,/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const dark = (c) => lum(c) < 0.5;
  const onWhite = (c, a) => ({ r: c.r * a + 255 * (1 - a), g: c.g * a + 255 * (1 - a), b: c.b * a + 255 * (1 - a) });
  document.querySelectorAll('svg').forEach((svg, i) => {
    const opacity = (el) => { let o = 1; for (let e = el; e && e !== svg.parentNode; e = e.parentNode) o *= +getComputedStyle(e).opacity; return o; };
    const hidden = (el) => { for (let e = el; e && e !== svg.parentNode; e = e.parentNode) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return true; } return false; };
    if (hidden(svg)) return;
    const paint = (el, prop) => {
      const cs = getComputedStyle(el), v = cs[prop];
      if (!v || v === 'none') return null;
      const a = opacity(el) * +cs[prop + 'Opacity'];
      if (a < 0.05) return null;
      const u = v.match(/url\(["']?#([^"')]+)/);
      if (u) {
        const g = document.getElementById(u[1]);
        if (!g) return null;
        const cols = [...g.querySelectorAll('stop')].map((st) => { const c = rgb(getComputedStyle(st).stopColor); return c && onWhite(c, a * c.a * +getComputedStyle(st).stopOpacity); }).filter(Boolean);
        return cols.length ? cols : null;
      }
      const c = rgb(v);
      return c && c.a > 0 ? [onWhite(c, a * c.a)] : null;
    };
    const shapes = [...svg.querySelectorAll('rect,circle,ellipse,line,polyline,polygon,path')]
      .filter((e) => !e.closest('defs,marker,clipPath,mask,pattern,symbol') && e.getScreenCTM() && !hidden(e))
      .map((e) => ({ e, st: paint(e, 'stroke'), fi: paint(e, 'fill'), sw: parseFloat(getComputedStyle(e).strokeWidth) || 0, m: e.getScreenCTM().inverse(), bb: e.getBoundingClientRect() }))
      .filter((x) => x.st || x.fi);
    const runs = [...svg.querySelectorAll('text,tspan')].filter((e) => e.closest('svg') === svg && !hidden(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()));
    runs.forEach((run) => {
      const cs = getComputedStyle(run), tc = paint(run, 'fill');
      if (!tc) return;
      const halo = cs.stroke !== 'none' && parseFloat(cs.strokeWidth) >= 2 && cs.paintOrder.startsWith('stroke');
      const R = run.getBoundingClientRect();
      if (R.width < 2 || R.height < 2) return;
      const x0 = R.left + 1, x1 = R.right - 1, y0 = R.top + R.height * 0.2, y1 = R.bottom - R.height * 0.2;
      const cand = shapes.filter((x) => { const pad = x.sw * 2; return (run.compareDocumentPosition(x.e) & Node.DOCUMENT_POSITION_PRECEDING) && !x.e.contains(run) && x.bb.left - pad < x1 && x.bb.right + pad > x0 && x.bb.top - pad < y1 && x.bb.bottom + pad > y0; }).reverse();
      if (!cand.length) return;
      const hits = new Map();
      for (let y = y0; y <= y1 + 0.01; y += (y1 - y0) / 4) {
        for (let x = x0; x <= x1; x += 2) {
          for (const c of cand) {
            const pt = new DOMPoint(x, y).matrixTransform(c.m);
            const k = c.st && c.e.isPointInStroke(pt) ? 'line' : c.fi && c.e.isPointInFill(pt) ? 'fill' : null;
            if (!k) continue;
            const key = cand.indexOf(c) + k;
            hits.set(key, { c, k, n: (hits.get(key)?.n || 0) + 1 });
            break;
          }
        }
      }
      const label = (run.tagName === 'tspan' ? run.closest('text') : run).textContent.trim().slice(0, 24);
      hits.forEach(({ c, k, n }) => {
        if (n < 2) return;
        if (k === 'line') {
          if (!halo && c.st.some(dark)) issues.push(`figure ${i + 1}: "${label}" sits on a dark ${c.e.tagName}`);
        } else {
          const f = c.fi.find((f) => dark(f) && lum(tc[0]) <= lum(f) && ratio(f, tc[0]) < 4.5);
          if (f) issues.push(`figure ${i + 1}: dark text "${label}" on a dark fill (contrast ${ratio(f, tc[0]).toFixed(1)})`);
        }
      });
    });
  });
  return [...new Set(issues)];
})();
```

## Calendar and custom frame checks

- **Monthly calendar chips** must stay inside day cells (`[]`):
  ```javascript
  [...document.querySelectorAll('.cal-grid .chip')].filter((c) => {
    const p = c.parentElement.getBoundingClientRect(), r = c.getBoundingClientRect();
    return r.right > p.right + 1 || r.bottom > p.bottom + 1;
  }).map((c) => c.textContent.slice(0, 16));
  ```
- **Background tabs**: Set `el.style.transition = 'none'` before reading `getComputedStyle` when transitions have not settled.
- **Custom badges/illustrations inside cells or cards**: Verify with `getBoundingClientRect()` and `Range.getClientRects()` that top/bottom margins match within `4px`, side-by-side tops align, and elements keep `>= 14px` gap from text without leaving 1–2 orphan characters on the final line.
