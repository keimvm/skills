// Retain answers by page and stable item ID. Storage and clipboard can be unavailable on file: URLs.
(() => {
  const answers = [];
  const ja = /^ja\b/i.test(document.documentElement.lang);
  for (const item of document.querySelectorAll('[data-brief-review]')) {
    const key = JSON.stringify(['brief-review', location.pathname, item.dataset.briefReview]);
    let saved;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch {}
    const save = (data) => {
      try { localStorage.setItem(key, JSON.stringify(data)); } catch {}
    };
    const box = item.querySelector('input');
    if (box) {
      box.checked = saved?.checked === true;
      box.addEventListener('change', () => save({ checked: box.checked }));
      continue;
    }
    const buttons = [...item.querySelectorAll('button')];
    const comment = item.querySelector('textarea');
    comment.value = saved?.comment ?? '';
    let choice = buttons.find((b) => b.textContent === saved?.choice);
    const select = (selected) => {
      choice = selected;
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === selected));
    };
    select(choice);
    const update = () => save({ choice: choice?.textContent, comment: comment.value });
    for (const button of buttons) button.addEventListener('click', () => {
      select(choice === button ? undefined : button);
      update();
    });
    comment.addEventListener('input', update);
    answers.push(() => {
      const reply = [choice?.textContent, comment.value.trim()].filter(Boolean);
      if (reply.length) return [item.closest('.card').querySelector('h4').textContent, ...reply].join(' — ');
    });
  }
  const copy = document.querySelector('[data-brief-copy]');
  copy?.addEventListener('click', async () => {
    const out = copy.nextElementSibling;
    const text = answers.map((read) => read()).filter(Boolean).join('\n');
    if (!text) { out.textContent = ja ? '回答がありません' : 'No answers'; return; }
    try {
      await navigator.clipboard.writeText(text);
      out.textContent = ja ? 'コピーしました' : 'Copied';
    } catch {
      out.textContent = text;
    }
  });
})();
