import { createHash } from 'node:crypto';
import { at, esc, fields, items, required } from './markup.mjs';

// Derive the order from the question, independent of input order or build time.
export function quiz(questions, title, ja) {
  let longest = 0;
  let chance = 0;
  const prompts = items(questions, 'quiz').map((item, i) => at(`quiz[${i}]`, () => {
    fields(item, ['question', 'answer', 'others', 'why'], 'question');
    const question = required(item.question, 'question');
    const choices = [required(item.answer, 'answer'), ...items(item.others, 'distractors')];
    if (new Set(choices).size < choices.length) throw new Error(`duplicate option for ${question}`);
    const lengths = choices.map((v) => [...required(v, 'option')].length);
    if (lengths.slice(1).every((n) => n < lengths[0])) longest++;
    chance += 1 / choices.length;
    const order = choices.map((text) => ({
      text, rank: createHash('sha256').update(JSON.stringify([question, text])).digest('hex'),
    })).sort((a, b) => a.rank < b.rank ? -1 : 1);
    return `<div class="prompt"${i ? ' hidden' : ''}><h2>${esc(question)}</h2>
${order.map(({ text }) => `<button type="button" aria-pressed="false"${text === item.answer ? ' data-answer' : ''}>${esc(text)}</button>`).join('\n')}
<p hidden role="status">${esc(required(item.why, 'why'))}</p></div>`;
  }));
  const hint = longest >= chance ? ' data-long-answers' : '';
  return `<main class="quiz" data-brief-quiz${hint}>
<header><h1>${esc(title)}</h1><output></output></header>
<div class="questions">${prompts.join('\n')}</div>
<div class="controls"><button type="button" disabled>${ja ? '前へ' : 'Back'}</button>
<button type="button">${ja ? '次へ' : 'Next'}</button></div>
<dialog><p></p><button type="button">${ja ? '見直す' : 'Review'}</button></dialog>
</main>`;
}
