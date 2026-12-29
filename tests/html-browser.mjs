// Dedicated WebKit tests. Only page generation runs on the host.
import { spawnSync } from 'node:child_process';
import { homedir } from 'node:os';
import { buildPage } from '../skills/html/scripts/build-page.mjs';
import { checkHtml } from '../skills/html/scripts/check-html.mjs';

const fixtures = [];
const draft = (blocks) => ({ title: '予定', summary: '日程を確認します。', figures: false, sections: [{ title: '予定表', blocks }] });
function fixture(name, data, width, height, test) {
  const html = buildPage(data, { checks: true });
  const { ng } = checkHtml(html);
  if (ng.length) throw new Error(ng.join('\n'));
  fixtures.push({ name, html, width, height, test: `
    const assert = (ok, why) => { if (!ok) throw new Error(why); };
    const all = (sel, root = document) => [...root.querySelectorAll(sel)];
    const one = (sel, root = document) => root.querySelector(sel);
    const tick = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await document.fonts.ready;
    await tick();
    ${test}
    const remaining = briefChecks();
    assert(!remaining.length, remaining.join(' / '));
    return true;` });
}

const timed = draft([{ schedule: [
  { date: '2026-03-01', events: [9, 10, 11, 12].map((hour) => ({
    from: String(hour).padStart(2, '0') + ':00', to: hour + 1 + ':00', label: 'プロジェクト定例会',
  })) },
  { date: '2026-03-02', events: [
    { from: '09:00', to: '09:15', label: '朝会' }, { from: '09:15', to: '09:30', label: '面談' },
    { from: '09:30', to: '09:45', label: '設計レビュー' },
  ] },
  { date: '2026-03-03', events: [
    { from: '09:00', to: '10:00', label: '企画' }, { from: '09:15', to: '09:45', label: '進捗' },
    { from: '09:30', to: '10:00', label: '第三枠' }, { from: '11:00', to: '12:00', label: '面接' },
    { from: '12:00', to: '13:00', label: '予備', secondary: true },
  ] },
  { date: '2026-03-04', events: [
    { from: '09:00', to: '09:30', label: '予算の確認' }, { from: '09:30', to: '10:00', label: '報告' },
    { from: '10:00', to: '10:30', label: '作業の振り返り' },
  ] },
  { date: '2026-03-05', events: [
    { from: '09:00', to: '10:00', label: '朝会' }, { from: '23:50', to: '24:00', label: '終了' },
  ] },
] }]);
fixture('schedule', timed, 1280, 850, `
  const grid = one('.gc');
  const days = all('.gc-day');
  const tabs = all('.gc-tabs button');
  const verify = () => {
    for (const [i, day] of days.entries()) {
      if (day.hidden) continue;
      const extra = all('.gc-extra .ev', day);
      assert(extra.length === (i === 2 ? 2 : 0), 'wrong overflow for day ' + i);
      const events = all('.gc-col .ev', day);
      assert(events.length === [4, 3, 3, 3, 2][i], 'lost event');
      const split = events.filter(el => el.offsetWidth < one('.gc-col', day).clientWidth - 1);
      assert(split.length === (i === 2 ? 2 : 0), 'wrong event widths');
      if (i === 2) assert(extra[0].textContent.includes('第三枠') && extra[1].hasAttribute('data-secondary'), 'wrong extra');
      const nine = one('.gc-hours span:nth-child(10)').getBoundingClientRect().top;
      assert(Math.abs(events[0].getBoundingClientRect().top - nine) < 1, 'axis mismatch');
      if (i === 4) assert(Math.abs(events[1].getBoundingClientRect().bottom -
        one('.gc-hours').getBoundingClientRect().bottom) < 1, 'midnight mismatch');
    }
    assert(!briefChecks().length, 'overlap after layout');
  };
  verify();
  for (const w of [390, 768, 1024, 768, 390, 840]) {
    grid.style.width = w + 'px';
    await tick();
    verify();
    if (!one('.gc-tabs').hidden) {
      for (const day of [4, 3, 2, 1, 0]) { tabs[day].click(); verify(); }
    }
  }
  grid.style.width = '';
  await tick();
  const issues = await briefChecks.widths([1280, 1024, 768, 767, 390, 320]);
  assert(!issues.length, 'cloned timeline: ' + JSON.stringify(issues));
  const event = one('.gc-col .ev');
  one('.gc-extra').append(event);
  assert(briefChecks().some(s => s.includes('missing from time axis')), 'missed misplaced event');
  one('.gc-col').prepend(event);
`);

const caption = ['変更は', { date: '2026-03-02' }, 'からで、編集者の', { b: '承認' },
  'が必要です。詳しくは', { href: 'https://example.org/', text: '運用手順' }, 'を参照してください。'];
const charts = draft([{ figure: { title: '公開までの流れ', alt: '確認後に公開', caption,
  timeline: [{ label: '申請' }, { label: '確認' }, { label: '公開' }] } }]);
charts.figures = true;
fixture('caption', charts, 390, 800, `
  const caption = one('figcaption');
  const text = one('.fig-text', caption);
  assert(text.offsetWidth > 200 && text.offsetHeight < 100, 'fragmented caption');
  assert(text.querySelectorAll('time,b,a').length === 3, 'missing runs');
  const issues = await briefChecks.widths();
  assert(!issues.length, JSON.stringify(issues));
`);

fixture('quiz', { title: '問題', quiz: [1, 2].map(i => ({
  question: '設問' + i, answer: '正解候補'.repeat(12), others: ['Ａ'.repeat(52), 'Ｂ'.repeat(52), 'Ｃ'.repeat(52)], why: '解説。',
})) }, 375, 553, `
  const next = one('.controls button:last-child');
  assert(next.disabled, 'advance without answer');
  for (const [i, prompt] of all('.prompt').entries()) {
    one(i ? 'button:not([data-answer])' : '[data-answer]', prompt).click();
    const panel = one('.questions').getBoundingClientRect();
    const answer = one('p', prompt).getBoundingClientRect();
    assert(answer.top < panel.bottom && answer.bottom > panel.top, 'feedback off screen');
    assert(!next.disabled, 'next still disabled');
    next.click();
  }
  assert(one('dialog').open && one('dialog p').textContent.endsWith('1 / 2'), 'score');
  one('dialog button').click();
  assert(!one('.prompt').hidden, 'review');
`);

const review = draft([{ cards: [
  { review: 'read', title: '校正', body: '確認' },
  { review: 'choice', title: '配信', body: '時間', options: ['午前', '午後'] },
] }]);
for (const restore of [false, true]) fixture('review', review, 390, 800, `
  const option = one('[data-brief-review=choice] button');
  const box = one('.review input');
  const comment = one('.review textarea');
  if (!${restore}) {
    option.click(); box.click();
    comment.value = '確認しました';
    comment.dispatchEvent(new Event('input'));
  }
  assert(option.getAttribute('aria-pressed') === 'true' && box.checked && comment.value === '確認しました', 'persistence');
  if (${restore}) {
    option.click();
    assert(option.getAttribute('aria-pressed') === 'false', 'clear');
    let copied;
    Object.defineProperty(navigator, 'clipboard', {value:{writeText:async v=>{copied=v}}});
    one('[data-brief-copy]').click();
    assert(copied === '配信 — 確認しました', 'copy only answered items');
  }
`);

const run = (cmd) => spawnSync(cmd, ['run', '--stdin', '--', '/usr/bin/swift', 'tests/html-browser.swift'], {
  input: JSON.stringify(fixtures), stdio: ['pipe', 'inherit', 'inherit'],
});
let result = run('macvm');
if (result.error?.code === 'ENOENT') result = run(homedir() + '/.local/bin/macvm');
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
