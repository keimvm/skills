// Assign lanes from civil time. Expand the shared axis only where labels need more room.
(() => {
  const minutes = (el, key) => Number(el.style.getPropertyValue(key));
  for (const grid of document.querySelectorAll('[data-brief-schedule]')) {
    const days = [...grid.querySelectorAll('.gc-day')];
    const tabs = grid.querySelector('.gc-tabs');
    const buttons = [...tabs.children];
    const hours = [...grid.querySelectorAll('.gc-hours span')];
    let active = Math.max(0, buttons.findIndex((button) => button.getAttribute('aria-pressed') === 'true'));

    // A render-check frame may already have overflow events at the end of the DOM.
    const columns = days.map((day) => {
      const column = day.querySelector('.gc-col');
      const extra = day.querySelector('.gc-extra');
      const events = [...day.querySelectorAll('.ev')].map((el) => ({
        el, start: minutes(el, '--s'), end: minutes(el, '--e'),
      })).sort((a, b) => a.start - b.start);
      const lanes = [null, null];
      const placed = [];
      for (const event of events) {
        const { el, start } = event;
        el.classList.remove('left', 'right');
        const lane = lanes.findIndex((other) => !other || other.end <= start);
        if (el.hasAttribute('data-secondary') || lane < 0) {
          extra.append(el);
          continue;
        }
        const other = lanes[1 - lane];
        if (other && other.end > start) {
          other.el.classList.add(lane ? 'left' : 'right');
          el.classList.add(lane ? 'right' : 'left');
        }
        lanes[lane] = event;
        column.append(el);
        placed.push(event);
      }
      return { column, placed };
    });

    const layout = () => {
      const width = grid.clientWidth - 48;
      const single = days.length > 1 && width / days.length < 140;
      tabs.hidden = !single;
      days.forEach((day, i) => {
        day.hidden = single && i !== active;
        buttons[i].setAttribute('aria-pressed', String(i === active));
      });

      // Finish visibility and width changes for all days before measuring any of them.
      const visible = columns.filter((_, i) => !days[i].hidden);
      const events = visible.flatMap(({ placed }) => placed);
      const stops = new Set(Array.from({ length: 25 }, (_, i) => i * 60));
      const ending = new Map();
      for (const { el, start, end } of events) {
        el.style.minHeight = '0';
        stops.add(start);
        stops.add(end);
        if (!ending.has(end)) ending.set(end, []);
        ending.get(end).push({ el, start });
      }
      const y = new Map();
      let extra = 0;
      for (const minute of [...stops].sort((a, b) => a - b)) {
        const base = Math.round(minute * 40 / 60);
        for (const { el, start } of ending.get(minute) ?? []) {
          extra = Math.max(extra, y.get(start) + Math.ceil(el.getBoundingClientRect().height) - base);
        }
        y.set(minute, base + extra);
      }
      grid.style.setProperty('--axis-width', Math.max(0, width) + 'px');
      hours.forEach((hour, i) => { hour.style.height = y.get((i + 1) * 60) - y.get(i * 60) + 'px'; });
      for (const { column } of visible) column.style.height = y.get(1440) + 'px';
      for (const { el, start, end } of events) {
        el.style.top = y.get(start) + 'px';
        el.style.minHeight = y.get(end) - y.get(start) + 'px';
      }
    };
    buttons.forEach((button, i) => button.addEventListener('click', () => { active = i; layout(); }));
    let width;
    new ResizeObserver(() => {
      if (width !== grid.clientWidth) { width = grid.clientWidth; layout(); }
    }).observe(grid);
    layout();
    document.fonts.ready.then(layout);
  }
})();
