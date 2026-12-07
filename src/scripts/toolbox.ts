const toolbox = document.querySelector<HTMLDetailsElement>('[data-toolbox]');

if (toolbox) {
  const tools = Array.from(toolbox.querySelectorAll<HTMLButtonElement>('[data-tool]'));
  const panels = Array.from(toolbox.querySelectorAll<HTMLElement>('[data-tool-panel]'));

  const select = (id: string) => {
    for (const button of tools) button.setAttribute('aria-pressed', String(button.dataset.tool === id));
    for (const panel of panels) panel.hidden = panel.id !== id;
  };

  const showAnchor = () => {
    const panel = panels.find(({ id }) => `#${id}` === window.location.hash);
    if (!panel) return;

    select(panel.id);
    toolbox.open = true;
    requestAnimationFrame(() => panel.scrollIntoView({ behavior: 'instant', block: 'start' }));
  };

  select(panels[0].id);
  toolbox.dataset.enhanced = '';

  for (const button of tools) {
    button.addEventListener('click', () => select(button.dataset.tool ?? ''));
  }

  showAnchor();
  window.addEventListener('hashchange', showAnchor);
}
