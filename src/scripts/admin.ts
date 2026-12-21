for (const form of document.querySelectorAll<HTMLFormElement>('[data-admin-form]')) {
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const feedback = form.querySelector<HTMLElement>('[data-form-feedback]')!;
    const button = form.querySelector<HTMLButtonElement>('button:not([type="button"])')!;
    button.disabled = true;
    feedback.className = '';
    feedback.textContent = 'Enregistrement en cours…';
    try {
      const response = await fetch(form.action, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' }, redirect: 'error' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Enregistrement impossible.');
      if (typeof result.redirect !== 'string' || !result.redirect.startsWith('/admin/')) throw new Error('Réponse invalide.');
      dirty = false;
      window.location.assign(result.redirect);
    } catch (error) {
      feedback.className = 'admin-error';
      feedback.textContent = error instanceof Error ? error.message : 'Enregistrement impossible. Vérifiez votre connexion et votre session.';
      button.disabled = false;
    }
  });
}

let dirty = false;
const editor = document.querySelector<HTMLFormElement>('[data-editor]');
if (editor) {
  const title = editor.elements.namedItem('title') as HTMLInputElement;
  const slug = editor.elements.namedItem('slug') as HTMLInputElement;
  const body = editor.elements.namedItem('body') as HTMLTextAreaElement;
  let autoSlug = !slug.value;
  slug.addEventListener('input', () => { autoSlug = false; });
  title.addEventListener('input', () => {
    if (autoSlug) slug.value = title.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0,150);
  });
  editor.addEventListener('input', () => { dirty = true; });
  window.addEventListener('beforeunload', event => { if (dirty) event.preventDefault(); });
  for (const button of editor.querySelectorAll<HTMLButtonElement>('[data-format]')) {
    button.addEventListener('click', () => {
      const selection = body.value.slice(body.selectionStart, body.selectionEnd) || 'Votre texte';
      const formats: Record<string, string> = { heading: `\n## ${selection}\n`, bold: `**${selection}**`, list: `\n- ${selection}\n`, quote: `\n> ${selection}\n` };
      body.setRangeText(formats[button.dataset.format!], body.selectionStart, body.selectionEnd, 'select');
      body.focus(); dirty = true;
    });
  }
  const cover = editor.querySelector<HTMLSelectElement>('[data-cover-select]')!;
  const preview = editor.querySelector<HTMLImageElement>('[data-cover-preview]')!;
  cover.addEventListener('change', () => { preview.hidden = !cover.value; if (cover.value) preview.src = `/media/${cover.value}/520.webp`; });
}
