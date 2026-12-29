(() => {
  const quiz = document.querySelector('[data-brief-quiz]');
  const prompts = [...quiz.querySelectorAll('.prompt')];
  const [back, next] = quiz.querySelectorAll('.controls button');
  const dialog = quiz.querySelector('dialog');
  const ja = /^ja\b/i.test(document.documentElement.lang);
  const forward = next.textContent;
  let current = 0;
  const show = (index) => {
    prompts[current].hidden = true;
    current = index;
    const prompt = prompts[current];
    prompt.hidden = false;
    quiz.querySelector('output').textContent = (index + 1) + ' / ' + prompts.length;
    quiz.querySelector('.questions').scrollTop = 0;
    back.disabled = !index;
    next.textContent = index === prompts.length - 1 ? (ja ? '結果' : 'Score') : forward;
    next.disabled = !prompt.querySelector('[aria-pressed=true]');
  };
  for (const prompt of prompts) {
    const buttons = prompt.querySelectorAll('button');
    for (const button of buttons) button.addEventListener('click', () => {
      button.setAttribute('aria-pressed', 'true');
      const correct = button.hasAttribute('data-answer');
      const feedback = prompt.querySelector('p');
      const label = correct ? (ja ? '正解' : 'Correct') : (ja ? '不正解' : 'Incorrect');
      feedback.prepend(label + ' — ' + prompt.querySelector('[data-answer]').textContent + '　');
      feedback.hidden = false;
      for (const option of buttons) option.disabled = true;
      next.disabled = false;
      const panel = quiz.querySelector('.questions');
      const bounds = panel.getBoundingClientRect();
      const answer = feedback.getBoundingClientRect();
      if (answer.top < bounds.top || answer.bottom > bounds.bottom) {
        panel.scrollTop += answer.top - bounds.top;
      }
    });
  }
  back.addEventListener('click', () => show(current - 1));
  next.addEventListener('click', () => {
    if (current + 1 < prompts.length) return show(current + 1);
    const score = quiz.querySelectorAll('[data-answer][aria-pressed=true]').length;
    dialog.querySelector('p').textContent = (ja ? '正解数 ' : 'Score ') + score + ' / ' + prompts.length;
    dialog.showModal();
  });
  dialog.querySelector('button').addEventListener('click', () => { dialog.close(); show(0); });
  show(0);
})();
