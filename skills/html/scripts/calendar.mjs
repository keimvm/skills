import { at, day, dateText, esc, fields, items, required, serial } from './markup.mjs';

export function calendar(spec, japanese) {
  fields(spec, ['month', 'through', 'events'], 'calendar');
  const { month, through = month, events = [] } = spec;
  const first = day(`${month}-01`).date;
  const last = day(`${through}-01`).date;
  if (last < first) throw new Error('calendar ends before it starts');
  if (!Array.isArray(events)) throw new Error('expected an array for events');
  const entries = events.map((event, i) => at(`events[${i}]`, () => {
    fields(event, ['date', 'weekday', 'end', 'endWeekday', 'label', 'kind'], 'calendar entry');
    const { date, end = date, kind = 'main', label } = event;
    at('date', () => day(date, event.weekday));
    at('end', () => day(end, event.endWeekday));
    if (date > end) throw new Error(`reversed date range: ${date}–${end}`);
    if (date.slice(0, 7) < month || end.slice(0, 7) > through) throw new Error(`event outside calendar: ${date}–${end}`);
    if (!['main', 'deadline', 'tentative', 'holiday'].includes(kind)) throw new Error(`unknown entry kind: ${kind}`);
    return { date, end, kind, label: esc(required(label, 'calendar entry')) };
  }));
  const months = [];
  for (let cursor = first; cursor <= last; cursor.setUTCMonth(cursor.getUTCMonth() + 1)) {
    months.push(monthGrid(cursor.toISOString().slice(0, 7), entries, japanese));
  }
  return months.join('\n');
}

function monthGrid(month, events, japanese) {
  const start = day(`${month}-01`);
  const last = new Date(start.date);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  const names = japanese ? [...'月火水木金土日'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const cells = names.map((name) => `<div class="dow">${name}</div>`);
  const offset = (start.index + 6) % 7;
  const pad = '<div class="day pad" aria-hidden="true"></div>';
  for (let i = 0; i < offset; i++) cells.push(pad);
  for (let i = 1; i <= last.getUTCDate(); i++) {
    const iso = `${month}-${serial(i)}`;
    const dow = (offset + i - 1) % 7;
    const entries = events.filter((e) => e.date <= iso && iso <= e.end);
    const holidays = entries.filter((e) => e.kind === 'holiday').map((e) => `<i class="hol">${e.label}</i>`);
    const chips = entries.filter((e) => e.kind !== 'holiday').map((e) => `<div class="chip ${e.kind}">${e.label}</div>`);
    cells.push(`<div class="day${chips.length ? ' has' : ''}${holidays.length || dow >= 5 ? ' off' : ''}">
<time class="dn" datetime="${iso}">${i}<i>${names[dow]}</i>${holidays.join('')}</time>${chips.join('')}</div>`);
  }
  while (cells.length % 7) cells.push(pad);
  return `<h3>${month}</h3>\n<div class="cal-grid">\n${cells.join('\n')}\n</div>`;
}

function minutes(time) {
  if (!/^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(time)) throw new Error(`invalid time: ${time}`);
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
}

export function schedule(days, japanese) {
  const columns = [];
  const tabs = [];
  const seen = new Set();
  items(days, 'schedule').forEach((item, i) => at(`days[${i}]`, () => {
    fields(item, ['date', 'weekday', 'events'], 'schedule day');
    const title = dateText(item.date, false, japanese, item.weekday);
    if (seen.has(item.date)) throw new Error(`duplicate day: ${item.date}`);
    seen.add(item.date);
    tabs.push(`<button type="button" aria-pressed="${!tabs.length}">${title}</button>`);
    const { events: entries = [] } = item;
    if (!Array.isArray(entries)) throw new Error('expected an array for events');
    const events = entries.map((event, j) => at(`events[${j}]`, () => {
      fields(event, ['from', 'to', 'label', 'secondary'], 'timed event');
      const from = at('from', () => minutes(event.from));
      const to = at('to', () => minutes(event.to));
      if (from >= to) throw new Error(`invalid interval on ${item.date}: ${event.from}–${event.to}`);
      const html = `<div class="ev" style="--s:${from};--e:${to}"${event.secondary ? ' data-secondary' : ''}><b>${event.from}–${event.to}</b> ${esc(required(event.label, 'event label'))}</div>`;
      return { from, html };
    })).sort((a, b) => a.from - b.from);
    columns.push(`<div class="gc-day"><b>${title}</b><div class="gc-col">${events.map((e) => e.html).join('\n')}</div><div class="gc-extra"></div></div>`);
  }));
  const hours = Array.from({ length: 24 }, (_, i) => `<span>${serial(i)}:00</span>`).join('');
  return `<div class="gc" data-brief-schedule><div class="gc-tabs" hidden>${tabs.join('')}</div>
<div class="gc-days"><div class="gc-hours">${hours}</div>${columns.join('\n')}</div></div>`;
}
