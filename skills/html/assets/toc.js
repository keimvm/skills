/* Contents scroll-spy: marks the .toc link of the section being read with aria-current="location".
   new-page.mjs inlines this file before </body> on pages that have a nav.toc. */
(() => {
  const toc = document.querySelector('.wrap>.toc');
  if (!toc) return;
  const items = [...toc.querySelectorAll('a[href^="#"]')]
    .map((a) => ({ a, el: document.getElementById(decodeURIComponent(a.hash.slice(1))) }))
    .filter((i) => i.el);
  if (!items.length) return;
  let current = null;
  let queued = false;
  const update = () => {
    queued = false;
    // The section being read is the last one whose top has passed 30% of the viewport height.
    // At the bottom of the page, the last section wins even if it is too short to reach that line.
    const line = innerHeight * 0.3;
    const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
    let next = atEnd ? items[items.length - 1] : null;
    if (!next) for (const i of items) if (i.el.getBoundingClientRect().top <= line) next = i;
    if (next === current) return;
    current?.a.removeAttribute('aria-current');
    current = next;
    if (!current) return;
    current.a.setAttribute('aria-current', 'location');
    // Keep the marked link visible when the rail itself scrolls.
    const t = toc.getBoundingClientRect(), r = current.a.getBoundingClientRect();
    if (toc.scrollHeight > toc.clientHeight && (r.top < t.top || r.bottom > t.bottom)) {
      toc.scrollTop += r.top - t.top - (t.height - r.height) / 2;
    }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  update();
})();
