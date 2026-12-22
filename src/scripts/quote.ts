const add = document.querySelector<HTMLButtonElement>('[data-add-quote-line]');
const lines = document.querySelector<HTMLElement>('[data-quote-lines]');
add?.addEventListener('click', () => {
  if (!lines || lines.children.length >= 20) return;
  const clone = lines.firstElementChild?.cloneNode(true) as HTMLElement | undefined;
  if (!clone) return;
  for (const input of clone.querySelectorAll<HTMLInputElement>('input')) { input.value = ''; input.required = false; }
  lines.append(clone);
  if (lines.children.length >= 20) add.disabled = true;
});
