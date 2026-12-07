const filterList = document.querySelector<HTMLElement>('[data-project-filters]');
const cards = document.querySelectorAll<HTMLElement>('[data-project]');
const results = document.querySelector<HTMLElement>('[data-project-status]');
const grid = document.querySelector<HTMLElement>('.work-list .project-grid');

if (filterList && cards.length && results && grid) {
  const buttons = filterList.querySelectorAll<HTMLButtonElement>('button[data-filter]');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let endAnimation = 0;

  const select = (filter: string, animate: boolean) => {
    let visible = 0;
    for (const card of cards) {
      card.hidden = filter !== 'all' && card.dataset.project !== filter;
      if (!card.hidden) visible++;
    }
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    grid.dataset.filterActive = filter;
    grid.dataset.count = String(visible);
    results.textContent = visible === 1 ? '1 projet affiché.' : `${visible} projets affichés.`;

    if (animate && !motion.matches && document.documentElement.dataset.motion !== 'off') {
      delete grid.dataset.animating;
      window.clearTimeout(endAnimation);
      requestAnimationFrame(() => {
        grid.dataset.animating = 'true';
        endAnimation = window.setTimeout(() => { delete grid.dataset.animating; }, 400);
      });
    }
  };

  const readHash = () => {
    const requested = window.location.hash.slice(1);
    const match = [...buttons].some((button) => button.dataset.filter === requested);
    select(match ? requested : 'all', false);
  };

  readHash();
  window.addEventListener('hashchange', readHash);
  for (const button of buttons) {
    button.disabled = false;
    button.addEventListener('click', () => {
      const filter = button.dataset.filter ?? 'all';
      if (grid.dataset.filterActive === filter) return;
      select(filter, true);
      const url = new URL(window.location.href);
      url.hash = filter === 'all' ? '' : filter;
      window.history.replaceState(window.history.state, '', url);
    });
  }
}
